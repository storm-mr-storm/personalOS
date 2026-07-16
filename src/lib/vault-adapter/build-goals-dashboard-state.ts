import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

import {
  getNumberFrontmatterValue,
  getStringFrontmatterValue,
  parseMarkdownFrontmatter,
} from "@/lib/vault-validation/frontmatter";
import { validateFile } from "@/lib/vault-validation/validate-file";
import type {
  ValidationFinding,
  VaultFileInspection,
} from "@/lib/vault-validation/types";

import { VaultAdapterError } from "./errors";
import {
  getLiveSectionLines,
  getSectionText,
} from "./parse-section";
import {
  createVaultWikiLinkResolver,
  parseWikiLinksFromText,
} from "./wiki-link-resolver";
import { writeGeneratedState } from "./write-generated-state";
import type {
  AdapterWarning,
  BuildAndWriteGoalsDashboardStateOptions,
  BuildAndWriteGoalsDashboardStateResult,
  BuildGoalsDashboardStateOptions,
  GoalsDashboardBuildResult,
  GoalsDashboardOutput,
  LifeGoal,
  QuarterlyGoal,
  ResolvedVaultLink,
} from "./types";

const quarterlyDirectory = "06 Goals/Quarterly";
const lifeDirectory = "06 Goals/Life";
const configurationFile = "00 System/Dashboard Configuration.md";
const defaultQuarterlyGoalLimit = 3;
const categoryOrder = [
  "lifestyle",
  "home",
  "education",
  "fitness",
  "financial",
  "creative",
];
const inactiveStatuses = new Set(["archived", "completed", "paused", "draft"]);
const kebabCasePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const statusPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const timestampPattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const quarterPattern = /^\d{4}-Q[1-4]$/;
const quarterlyRequiredSections = [
  "Description",
  "Why It Matters",
  "Current Status",
  "Next Milestone",
  "Related Projects",
  "Agent Suggestions",
] as const;
const lifeRequiredSections = [
  "Vision",
  "Why It Matters",
  "What This Represents",
  "Related Goals",
] as const;

export async function buildGoalsDashboardState(
  options: BuildGoalsDashboardStateOptions,
): Promise<GoalsDashboardBuildResult> {
  const vaultPath = path.resolve(options.vaultPath);

  await assertReadableDirectory(vaultPath);

  const [quarterlyFiles, lifeFiles, limitResult, resolveWikiLink] =
    await Promise.all([
      discoverGoalFiles(vaultPath, quarterlyDirectory),
      discoverGoalFiles(vaultPath, lifeDirectory),
      readQuarterlyGoalLimit(vaultPath),
      createVaultWikiLinkResolver(vaultPath),
    ]);

  const quarterlyInspections = await inspectGoalFiles(vaultPath, quarterlyFiles);
  const lifeInspections = await inspectGoalFiles(vaultPath, lifeFiles);
  const quarterlyBuild = buildQuarterlyGoals({
    inspections: quarterlyInspections,
    resolveWikiLink,
  });
  const lifeBuild = buildLifeGoals({
    inspections: lifeInspections,
    resolveWikiLink,
  });
  const duplicateFindings = findDuplicateGoalIds([
    ...quarterlyBuild.goals,
    ...lifeBuild.goals,
  ]);
  const errors = [
    ...quarterlyBuild.errors,
    ...lifeBuild.errors,
    ...duplicateFindings,
  ];

  if (errors.length > 0) {
    throw new VaultAdapterError(
      "GOALS_SOURCE_VALIDATION_FAILED",
      "Goal source files contain validation errors.",
      { findings: sortFindings(errors) },
    );
  }

  if (quarterlyBuild.goals.length === 0) {
    throw new VaultAdapterError(
      "GOALS_NO_ACTIVE_QUARTERLY_GOALS",
      "No active quarterly goals were found.",
      {
        findings: [
          {
            severity: "error",
            code: "MISSING_FIELD",
            message: "At least one active quarterly goal is required",
            file: quarterlyDirectory,
          },
        ],
      },
    );
  }

  if (lifeBuild.goals.length === 0) {
    throw new VaultAdapterError(
      "GOALS_NO_ACTIVE_LIFE_GOALS",
      "No active life goals were found.",
      {
        findings: [
          {
            severity: "error",
            code: "MISSING_FIELD",
            message: "At least one active life goal is required",
            file: lifeDirectory,
          },
        ],
      },
    );
  }

  const quarterlyGoals = sortQuarterlyGoals(quarterlyBuild.goals);
  const lifeGoals = sortLifeGoals(lifeBuild.goals);
  const featuredQuarterlyGoals = quarterlyGoals.slice(0, limitResult.limit);
  const lifeGoalCategories = getLifeGoalCategories(lifeGoals);
  const state: GoalsDashboardOutput = {
    schemaVersion: 1,
    generatedAt: (options.now ?? new Date()).toISOString(),
    source: {
      type: "obsidian",
      quarterlyDirectory,
      lifeDirectory,
      quarterlyFiles,
      lifeFiles,
    },
    warnings: sortWarnings([
      ...limitResult.warnings,
      ...quarterlyBuild.warnings,
      ...lifeBuild.warnings,
    ]),
    goals: {
      quarterlyGoals,
      featuredQuarterlyGoals,
      quarterlyGoalCount: quarterlyGoals.length,
      lifeGoals,
      lifeGoalCount: lifeGoals.length,
      lifeGoalCategories,
    },
  };

  return {
    quarterlyGoalFilesScanned: quarterlyFiles.length,
    activeQuarterlyGoals: quarterlyGoals.length,
    featuredQuarterlyGoals: featuredQuarterlyGoals.length,
    lifeGoalFilesScanned: lifeFiles.length,
    activeLifeGoals: lifeGoals.length,
    lifeGoalCategories,
    state,
  };
}

export async function buildAndWriteGoalsDashboardState(
  options: BuildAndWriteGoalsDashboardStateOptions,
): Promise<BuildAndWriteGoalsDashboardStateResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const outputPath = path.resolve(options.outputPath);

  if (isPathInside(outputPath, vaultPath)) {
    throw new VaultAdapterError(
      "OUTPUT_INSIDE_VAULT",
      "Generated dashboard state must not be written inside the Obsidian vault",
      { exitCode: 2 },
    );
  }

  const result = await buildGoalsDashboardState({ ...options, vaultPath });

  await writeGeneratedState(outputPath, result.state);

  return {
    ...result,
    outputPath,
  };
}

async function discoverGoalFiles(vaultPath: string, relativeDirectory: string) {
  const absoluteDirectory = path.join(vaultPath, relativeDirectory);

  await assertReadableDirectory(absoluteDirectory, relativeDirectory);

  const entries = await readdir(absoluteDirectory, { withFileTypes: true });

  return entries
    .filter(
      (entry) =>
        entry.isFile() &&
        !entry.name.startsWith(".") &&
        entry.name.toLowerCase().endsWith(".md"),
    )
    .map((entry) => path.posix.join(relativeDirectory, entry.name))
    .sort((a, b) => a.localeCompare(b));
}

async function inspectGoalFiles(vaultPath: string, files: string[]) {
  return Promise.all(
    files.map((relativePath) =>
      validateFile(vaultPath, path.join(vaultPath, relativePath)),
    ),
  );
}

function buildQuarterlyGoals(options: {
  inspections: VaultFileInspection[];
  resolveWikiLink: Awaited<ReturnType<typeof createVaultWikiLinkResolver>>;
}) {
  const goals: Array<QuarterlyGoal & { dashboardOrder?: number }> = [];
  const warnings: AdapterWarning[] = [];
  const errors: ValidationFinding[] = [];

  for (const inspection of options.inspections) {
    if (shouldSkipGoalInspection(inspection)) continue;

    if (inspection.type !== "quarterly-goal") {
      errors.push(
        createFieldFinding(inspection, "type", {
          code: "INVALID_CONTENT_TYPE",
          message: `Expected quarterly-goal but found ${inspection.type}`,
        }),
      );
      continue;
    }

    const goalErrors = validateQuarterlyGoalInspection(inspection);
    errors.push(...goalErrors);

    if (goalErrors.length > 0) continue;

    const relatedProjects = parseGoalLinks({
      inspection,
      heading: "Related Projects",
      resolveWikiLink: options.resolveWikiLink,
      warningPrefix: "GOAL_RELATED_PROJECT",
    });
    warnings.push(...relatedProjects.warnings);
    goals.push({
      id: getRequiredString(inspection, "id"),
      title: getRequiredString(inspection, "title"),
      quarter: getRequiredString(inspection, "quarter"),
      status: getRequiredString(inspection, "status"),
      progress: getRequiredNumber(inspection, "progress"),
      description: getSectionText(inspection.markdown, "Description"),
      whyItMatters: getSectionText(inspection.markdown, "Why It Matters"),
      currentStatus: getSectionText(inspection.markdown, "Current Status"),
      nextMilestone: getSectionText(inspection.markdown, "Next Milestone"),
      relatedProjects: relatedProjects.links,
      agentSuggestions: getSectionText(
        inspection.markdown,
        "Agent Suggestions",
      ),
      updatedAt: getRequiredRawValue(inspection, "updated_at"),
      sourceFile: inspection.relativePath,
      dashboardOrder: getNumberFrontmatterValue(
        inspection.frontmatter,
        "dashboard_order",
      ),
    });
  }

  return { goals, warnings, errors };
}

function buildLifeGoals(options: {
  inspections: VaultFileInspection[];
  resolveWikiLink: Awaited<ReturnType<typeof createVaultWikiLinkResolver>>;
}) {
  const goals: Array<LifeGoal & { dashboardOrder?: number }> = [];
  const warnings: AdapterWarning[] = [];
  const errors: ValidationFinding[] = [];

  for (const inspection of options.inspections) {
    if (shouldSkipGoalInspection(inspection)) continue;

    if (inspection.type !== "life-goal") {
      errors.push(
        createFieldFinding(inspection, "type", {
          code: "INVALID_CONTENT_TYPE",
          message: `Expected life-goal but found ${inspection.type}`,
        }),
      );
      continue;
    }

    const goalErrors = validateLifeGoalInspection(inspection);
    errors.push(...goalErrors);

    if (goalErrors.length > 0) continue;

    const relatedGoals = parseGoalLinks({
      inspection,
      heading: "Related Goals",
      resolveWikiLink: options.resolveWikiLink,
      warningPrefix: "GOAL_RELATED_GOAL",
    });
    warnings.push(...relatedGoals.warnings);
    goals.push({
      id: getRequiredString(inspection, "id"),
      title: getRequiredString(inspection, "title"),
      category: getLifeGoalCategory(inspection),
      status: "active",
      vision: getSectionText(inspection.markdown, "Vision"),
      whyItMatters: getSectionText(inspection.markdown, "Why It Matters"),
      whatThisRepresents: getSectionText(
        inspection.markdown,
        "What This Represents",
      ),
      relatedGoals: relatedGoals.links,
      updatedAt: getRequiredRawValue(inspection, "updated_at"),
      sourceFile: inspection.relativePath,
      dashboardOrder: getNumberFrontmatterValue(
        inspection.frontmatter,
        "dashboard_order",
      ),
    });
  }

  return { goals, warnings, errors };
}

function shouldSkipGoalInspection(inspection: VaultFileInspection) {
  if (inspection.isTemplate) return true;

  const status = getStringFrontmatterValue(inspection.frontmatter, "status");

  return typeof status === "string" && inactiveStatuses.has(status);
}

function validateQuarterlyGoalInspection(
  inspection: VaultFileInspection,
): ValidationFinding[] {
  const findings = validationErrors(inspection);

  validateRequiredType(inspection, findings, "quarterly-goal");
  validateRequiredStringField(inspection, findings, "id");
  validateKebabCaseId(inspection, findings);
  validateRequiredStringField(inspection, findings, "title");
  validateRequiredStringField(inspection, findings, "quarter");
  validateQuarterValue(inspection, findings);
  validateRequiredStringField(inspection, findings, "status");
  validateStatusValue(inspection, findings);
  validateManagedByHuman(inspection, findings);
  validateRequiredNumberField(inspection, findings, "progress");
  validateProgressValue(inspection, findings);
  validateRequiredTimestamp(inspection, findings, "updated_at");
  validateRequiredSections(inspection, findings, quarterlyRequiredSections);

  return sortFindings(findings);
}

function validateLifeGoalInspection(
  inspection: VaultFileInspection,
): ValidationFinding[] {
  const findings = validationErrors(inspection);

  validateRequiredType(inspection, findings, "life-goal");
  validateRequiredStringField(inspection, findings, "id");
  validateKebabCaseId(inspection, findings);
  validateRequiredStringField(inspection, findings, "title");
  validateRequiredStringField(inspection, findings, "status");
  validateLifeGoalStatus(inspection, findings);
  validateManagedByHuman(inspection, findings);
  validateLifeGoalCategory(inspection, findings);
  validateNoProgress(inspection, findings);
  validateRequiredTimestamp(inspection, findings, "updated_at");
  validateRequiredSections(inspection, findings, lifeRequiredSections);

  return sortFindings(findings);
}

function validationErrors(inspection: VaultFileInspection) {
  return inspection.findings.filter((finding) => finding.severity === "error");
}

function validateRequiredType(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
  expectedType: string,
) {
  if (inspection.type === expectedType) return;

  findings.push(
    createFieldFinding(inspection, "type", {
      code: "INVALID_CONTENT_TYPE",
      message: `Expected ${expectedType} but found ${inspection.type}`,
    }),
  );
}

function validateRequiredStringField(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
  field: string,
) {
  const value = getStringFrontmatterValue(inspection.frontmatter, field);

  if (value && value.trim().length > 0) return;

  findings.push(
    createFieldFinding(inspection, field, {
      code: "MISSING_FIELD",
      message: `Missing required frontmatter field: ${field}`,
    }),
  );
}

function validateRequiredNumberField(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
  field: string,
) {
  if (typeof inspection.frontmatter[field] === "number") return;

  findings.push(
    createFieldFinding(inspection, field, {
      code: "MISSING_FIELD",
      message: `Missing required numeric frontmatter field: ${field}`,
    }),
  );
}

function validateKebabCaseId(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
) {
  const id = getStringFrontmatterValue(inspection.frontmatter, "id");

  if (!id || kebabCasePattern.test(id)) return;

  findings.push(
    createFieldFinding(inspection, "id", {
      code: "INVALID_ID",
      message: "Goal id must be kebab-case",
    }),
  );
}

function validateQuarterValue(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
) {
  const quarter = getStringFrontmatterValue(inspection.frontmatter, "quarter");

  if (!quarter || quarterPattern.test(quarter)) return;

  findings.push(
    createFieldFinding(inspection, "quarter", {
      code: "INVALID_FIELD",
      message: "quarter must use YYYY-Qn format",
    }),
  );
}

function validateStatusValue(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
) {
  const status = getStringFrontmatterValue(inspection.frontmatter, "status");

  if (!status || statusPattern.test(status)) return;

  findings.push(
    createFieldFinding(inspection, "status", {
      code: "INVALID_FIELD",
      message: "status must be documented as a kebab-case value",
    }),
  );
}

function validateLifeGoalStatus(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
) {
  const status = getStringFrontmatterValue(inspection.frontmatter, "status");

  if (!status || status === "active") return;

  findings.push(
    createFieldFinding(inspection, "status", {
      code: "INVALID_FIELD",
      message: "Life goals included in the dashboard must use status: active",
    }),
  );
}

function validateManagedByHuman(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
) {
  const managedBy = getStringFrontmatterValue(
    inspection.frontmatter,
    "managed_by",
  );

  if (managedBy === "human") return;

  findings.push(
    createFieldFinding(inspection, "managed_by", {
      code: "PROTECTED_GOAL_OWNERSHIP",
      message: "Goals must be managed by human",
    }),
  );
}

function validateProgressValue(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
) {
  const progress = inspection.frontmatter.progress;

  if (
    typeof progress === "number" &&
    Number.isFinite(progress) &&
    progress >= 0 &&
    progress <= 100
  ) {
    return;
  }

  findings.push(
    createFieldFinding(inspection, "progress", {
      code: "INVALID_PROGRESS",
      message: "Quarterly goal progress must be a number between 0 and 100",
    }),
  );
}

function validateNoProgress(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
) {
  if (!Object.hasOwn(inspection.frontmatter, "progress")) return;

  findings.push(
    createFieldFinding(inspection, "progress", {
      code: "LIFE_GOAL_HAS_PROGRESS",
      message: "Life goals must not contain a progress field",
    }),
  );
}

function validateRequiredTimestamp(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
  field: string,
) {
  const value = inspection.rawFrontmatterValues[field];

  if (value && timestampPattern.test(value) && !Number.isNaN(Date.parse(value))) {
    return;
  }

  findings.push(
    createFieldFinding(inspection, field, {
      code: value ? "INVALID_TIMESTAMP" : "MISSING_FIELD",
      message: `${field} must be a valid ISO timestamp`,
    }),
  );
}

function validateLifeGoalCategory(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
) {
  if (getLifeGoalCategory(inspection)) return;

  findings.push(
    createFieldFinding(inspection, "category", {
      code: "MISSING_FIELD",
      message: "Life goals must include category or goal_category",
    }),
  );
}

function validateRequiredSections(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
  headings: readonly string[],
) {
  for (const heading of headings) {
    const lines = getLiveSectionLines(inspection.markdown, heading);

    if (lines.length === 0) {
      findings.push({
        severity: "error",
        code: "MISSING_HEADING",
        message: `Missing required heading: ${heading}`,
        file: inspection.relativePath,
      });
      continue;
    }

    if (!lines.some(({ text }) => text.trim().length > 0)) {
      findings.push({
        severity: "error",
        code: "EMPTY_SECTION",
        message: `Required section is empty: ${heading}`,
        file: inspection.relativePath,
        line: lines[0]?.line,
      });
    }
  }
}

function parseGoalLinks(options: {
  inspection: VaultFileInspection;
  heading: string;
  resolveWikiLink: Awaited<ReturnType<typeof createVaultWikiLinkResolver>>;
  warningPrefix: string;
}): { links: ResolvedVaultLink[]; warnings: AdapterWarning[] } {
  const sectionLines = getLiveSectionLines(
    options.inspection.markdown,
    options.heading,
  );
  const text = sectionLines.map(({ text }) => text).join("\n");

  return parseWikiLinksFromText({
    text,
    resolve: options.resolveWikiLink,
    sourceFile: options.inspection.relativePath,
    line: sectionLines[0]?.line,
    warningPrefix: options.warningPrefix,
  });
}

async function readQuarterlyGoalLimit(vaultPath: string): Promise<{
  limit: number;
  warnings: AdapterWarning[];
}> {
  const filePath = path.join(vaultPath, configurationFile);

  try {
    const parsed = parseMarkdownFrontmatter(await readFile(filePath, "utf8"));
    const limit = getNumberFrontmatterValue(parsed.data, "quarterly_goal_limit");

    if (typeof limit === "number" && Number.isInteger(limit) && limit > 0) {
      return { limit, warnings: [] };
    }
  } catch {
    return {
      limit: defaultQuarterlyGoalLimit,
      warnings: [createQuarterlyGoalLimitFallbackWarning()],
    };
  }

  return {
    limit: defaultQuarterlyGoalLimit,
    warnings: [createQuarterlyGoalLimitFallbackWarning()],
  };
}

function createQuarterlyGoalLimitFallbackWarning(): AdapterWarning {
  return {
    code: "QUARTERLY_GOAL_LIMIT_FALLBACK",
    message:
      "Dashboard Configuration does not define a usable quarterly_goal_limit; defaulted to 3",
    file: configurationFile,
    field: "quarterly_goal_limit",
  };
}

function findDuplicateGoalIds(
  goals: Array<{ id: string; sourceFile: string }>,
): ValidationFinding[] {
  const byId = new Map<string, Array<{ id: string; sourceFile: string }>>();

  for (const goal of goals) {
    const matches = byId.get(goal.id) ?? [];
    matches.push(goal);
    byId.set(goal.id, matches);
  }

  return [...byId.values()]
    .filter((matches) => matches.length > 1)
    .flatMap((matches) =>
      matches.map((goal) => ({
        severity: "error" as const,
        code: "DUPLICATE_ID" as const,
        message: `Duplicate goal id: ${goal.id}`,
        file: goal.sourceFile,
        field: "id",
      })),
    );
}

function getLifeGoalCategory(inspection: VaultFileInspection) {
  return (
    getStringFrontmatterValue(inspection.frontmatter, "category") ??
    getStringFrontmatterValue(inspection.frontmatter, "goal_category") ??
    ""
  );
}

function sortQuarterlyGoals(
  goals: Array<QuarterlyGoal & { dashboardOrder?: number }>,
): QuarterlyGoal[] {
  return [...goals]
    .sort(
      (a, b) =>
        compareDashboardOrder(a.dashboardOrder, b.dashboardOrder) ||
        Date.parse(b.updatedAt) - Date.parse(a.updatedAt) ||
        a.title.localeCompare(b.title) ||
        a.id.localeCompare(b.id),
    )
    .map(stripDashboardOrder);
}

function sortLifeGoals(
  goals: Array<LifeGoal & { dashboardOrder?: number }>,
): LifeGoal[] {
  return [...goals]
    .sort(
      (a, b) =>
        compareDashboardOrder(a.dashboardOrder, b.dashboardOrder) ||
        getCategorySortIndex(a.category) - getCategorySortIndex(b.category) ||
        a.title.localeCompare(b.title) ||
        a.id.localeCompare(b.id),
    )
    .map(stripDashboardOrder);
}

function compareDashboardOrder(a?: number, b?: number) {
  const aHasOrder = typeof a === "number" && Number.isFinite(a);
  const bHasOrder = typeof b === "number" && Number.isFinite(b);

  if (aHasOrder && bHasOrder) return a - b;
  if (aHasOrder) return -1;
  if (bHasOrder) return 1;

  return 0;
}

function getCategorySortIndex(category: string) {
  const index = categoryOrder.indexOf(category);

  return index === -1 ? categoryOrder.length : index;
}

function stripDashboardOrder<T extends { dashboardOrder?: number }>(
  goal: T,
): Omit<T, "dashboardOrder"> {
  const withoutOrder = { ...goal };

  delete withoutOrder.dashboardOrder;

  return withoutOrder;
}

function getLifeGoalCategories(lifeGoals: LifeGoal[]) {
  const seen = new Set<string>();
  const categories: string[] = [];

  for (const goal of lifeGoals) {
    if (seen.has(goal.category)) continue;

    seen.add(goal.category);
    categories.push(goal.category);
  }

  return categories;
}

async function assertReadableDirectory(
  directory: string,
  displayPath = directory,
) {
  let stats;

  try {
    stats = await stat(directory);
  } catch {
    throw new VaultAdapterError(
      "VAULT_PATH_UNREADABLE",
      `Required directory does not exist or is not readable: ${displayPath}`,
      { exitCode: 2 },
    );
  }

  if (!stats.isDirectory()) {
    throw new VaultAdapterError(
      "VAULT_PATH_NOT_DIRECTORY",
      `Required path must be a directory: ${displayPath}`,
      { exitCode: 2 },
    );
  }
}

function getRequiredString(inspection: VaultFileInspection, field: string) {
  const value = getStringFrontmatterValue(inspection.frontmatter, field);

  if (!value) {
    throw new VaultAdapterError(
      "MISSING_GOAL_FIELD",
      `Missing required frontmatter field ${field} in ${inspection.relativePath}`,
      {
        findings: [
          createFieldFinding(inspection, field, {
            code: "MISSING_FIELD",
            message: `Missing required frontmatter field: ${field}`,
          }),
        ],
      },
    );
  }

  return value;
}

function getRequiredNumber(inspection: VaultFileInspection, field: string) {
  const value = getNumberFrontmatterValue(inspection.frontmatter, field);

  if (typeof value !== "number") {
    throw new VaultAdapterError(
      "MISSING_GOAL_FIELD",
      `Missing required numeric frontmatter field ${field} in ${inspection.relativePath}`,
      {
        findings: [
          createFieldFinding(inspection, field, {
            code: "MISSING_FIELD",
            message: `Missing required numeric frontmatter field: ${field}`,
          }),
        ],
      },
    );
  }

  return value;
}

function getRequiredRawValue(inspection: VaultFileInspection, field: string) {
  const value = inspection.rawFrontmatterValues[field];

  if (!value) {
    throw new VaultAdapterError(
      "MISSING_GOAL_FIELD",
      `Missing required frontmatter field ${field} in ${inspection.relativePath}`,
      {
        findings: [
          createFieldFinding(inspection, field, {
            code: "MISSING_FIELD",
            message: `Missing required frontmatter field: ${field}`,
          }),
        ],
      },
    );
  }

  return value;
}

function createFieldFinding(
  inspection: VaultFileInspection,
  field: string,
  options: Pick<ValidationFinding, "code" | "message">,
): ValidationFinding {
  return {
    severity: "error",
    code: options.code,
    message: options.message,
    file: inspection.relativePath,
    line: getFrontmatterLine(inspection, field),
    field,
  };
}

function getFrontmatterLine(inspection: VaultFileInspection, field: string) {
  const rawFrontmatter = inspection.markdown.startsWith("---")
    ? inspection.markdown.split("---", 3)[1]
    : "";
  const lines = rawFrontmatter.split(/\r?\n/);
  const index = lines.findIndex((line) =>
    new RegExp(`^${escapeRegExp(field)}:`).test(line),
  );

  return index === -1 ? undefined : index + 2;
}

function sortWarnings(warnings: AdapterWarning[]) {
  return [...warnings].sort(
    (a, b) =>
      (a.file ?? "").localeCompare(b.file ?? "") ||
      (a.line ?? 0) - (b.line ?? 0) ||
      a.code.localeCompare(b.code) ||
      a.message.localeCompare(b.message),
  );
}

function sortFindings(findings: ValidationFinding[]) {
  return [...findings].sort(
    (a, b) =>
      severityRank(a.severity) - severityRank(b.severity) ||
      (a.file ?? "").localeCompare(b.file ?? "") ||
      (a.line ?? 0) - (b.line ?? 0) ||
      a.code.localeCompare(b.code),
  );
}

function severityRank(severity: ValidationFinding["severity"]) {
  return severity === "error" ? 0 : severity === "warning" ? 1 : 2;
}

function isPathInside(filePath: string, directory: string) {
  const relative = path.relative(directory, filePath);

  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
