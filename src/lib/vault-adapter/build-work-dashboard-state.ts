import { createHash } from "node:crypto";
import { access, stat } from "node:fs/promises";
import path from "node:path";

import {
  getNumberFrontmatterValue,
  getStringFrontmatterValue,
  parseMarkdownFrontmatter,
} from "@/lib/vault-validation/frontmatter";
import {
  findMarkdownFiles,
  getRelativeVaultPath,
} from "@/lib/vault-validation/markdown";
import { validateFile } from "@/lib/vault-validation/validate-file";
import type {
  ValidationFinding,
  VaultFileInspection,
} from "@/lib/vault-validation/types";

import { VaultAdapterError } from "./errors";
import {
  getLiveSectionLines,
  getSectionText,
  parseBulletList,
} from "./parse-section";
import {
  createVaultWikiLinkResolver,
  parseWikiLinksFromText,
} from "./wiki-link-resolver";
import { writeGeneratedState } from "./write-generated-state";
import type {
  AdapterWarning,
  BuildAndWriteWorkDashboardStateOptions,
  BuildAndWriteWorkDashboardStateResult,
  BuildWorkDashboardStateOptions,
  RecentWorkFile,
  WorkDashboardBuildResult,
  WorkDashboardOutput,
  WorkFocusArea,
  WorkProfileState,
  WorkType,
} from "./types";

const profileFiles = [
  "03 Work/Full-Time Job.md",
  "03 Work/Side Hustle.md",
] as const;
const recentFileDirectories = [
  "03 Work/Meeting Notes",
  "03 Work/Documents",
] as const;
const defaultRecentFileLimit = 3;

export async function buildWorkDashboardState(
  options: BuildWorkDashboardStateOptions,
): Promise<WorkDashboardBuildResult> {
  const vaultPath = path.resolve(options.vaultPath);

  await assertReadableDirectory(vaultPath);

  const resolveWikiLink = await createVaultWikiLinkResolver(vaultPath);
  const limitResult = await readRecentFileLimit(vaultPath);
  const profileInspections = await Promise.all(
    profileFiles.map((relativePath) =>
      inspectRequiredWorkProfile(vaultPath, relativePath),
    ),
  );
  const profiles = profileInspections.map((inspection) =>
    parseWorkProfile({
      inspection,
      resolveWikiLink,
    }),
  );

  validateWorkProfileSet(profiles);

  const recentResult = await buildRecentFiles({
    vaultPath,
    limit: limitResult.limit,
  });
  const fullTime = profiles.find((profile) => profile.workType === "full-time");
  const sideHustle = profiles.find(
    (profile) => profile.workType === "side-hustle",
  );

  if (!fullTime || !sideHustle) {
    throw new VaultAdapterError(
      "WORK_PROFILE_TYPE_MISSING",
      "Both full-time and side-hustle work profiles are required.",
      {
        findings: [
          {
            severity: "error",
            code: "MISSING_FIELD",
            message: "Missing required full-time or side-hustle work profile",
            field: "profile_kind",
          },
        ],
      },
    );
  }

  const state: WorkDashboardOutput = {
    schemaVersion: 1,
    generatedAt: (options.now ?? new Date()).toISOString(),
    source: {
      type: "obsidian",
      profileFiles: [...profileFiles],
      recentFileDirectories: [...recentFileDirectories],
    },
    warnings: sortWarnings([
      ...limitResult.warnings,
      ...recentResult.warnings,
    ]),
    work: {
      profiles: profiles.sort((a, b) => a.workType.localeCompare(b.workType)),
      fullTime,
      sideHustle,
      recentFiles: recentResult.files,
    },
  };

  return {
    fullTimeProfileSource: fullTime.sourceFile,
    sideHustleProfileSource: sideHustle.sourceFile,
    recentFilesScanned: recentResult.scanned,
    state,
  };
}

export async function buildAndWriteWorkDashboardState(
  options: BuildAndWriteWorkDashboardStateOptions,
): Promise<BuildAndWriteWorkDashboardStateResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const outputPath = path.resolve(options.outputPath);

  if (isPathInside(outputPath, vaultPath)) {
    throw new VaultAdapterError(
      "OUTPUT_INSIDE_VAULT",
      "Generated dashboard state must not be written inside the Obsidian vault",
      { exitCode: 2 },
    );
  }

  const result = await buildWorkDashboardState({ ...options, vaultPath });

  await writeGeneratedState(outputPath, result.state);

  return {
    ...result,
    outputPath,
  };
}

async function inspectRequiredWorkProfile(
  vaultPath: string,
  relativePath: string,
) {
  const filePath = path.join(vaultPath, relativePath);

  try {
    await access(filePath);
  } catch {
    throw new VaultAdapterError(
      "WORK_PROFILE_MISSING",
      `Required work profile is missing: ${relativePath}`,
      {
        findings: [
          {
            severity: "error",
            code: "MISSING_FIELD",
            message: "Required work profile file is missing",
            file: relativePath,
          },
        ],
      },
    );
  }

  const inspection = await validateFile(vaultPath, filePath);
  const errors = inspection.findings.filter(
    (finding) =>
      finding.severity === "error" &&
      !isWorkProfileRelatedNotesFallbackFinding(inspection, finding),
  );

  if (errors.length > 0) {
    throw new VaultAdapterError(
      "WORK_PROFILE_VALIDATION_FAILED",
      `Work profile has validation errors: ${relativePath}`,
      { findings: errors },
    );
  }

  return inspection;
}

function parseWorkProfile(options: {
  inspection: VaultFileInspection;
  resolveWikiLink: Awaited<ReturnType<typeof createVaultWikiLinkResolver>>;
}): WorkProfileState {
  const { inspection } = options;
  const workType = getWorkType(inspection);
  const relatedNotes = parseRelatedNotes({
    inspection,
    resolveWikiLink: options.resolveWikiLink,
  });
  const profile = {
    id: getRequiredString(inspection, "id"),
    title: getRequiredString(inspection, "title"),
    workType,
    status: getRequiredString(inspection, "status"),
    managedBy: getRequiredString(inspection, "managed_by"),
    currentFocus: getSectionText(inspection.markdown, "Current Focus"),
    nextMilestone: getSectionText(inspection.markdown, "Next Milestone"),
    activePriorities: parseBulletList(inspection.markdown, "Active Priorities"),
    risk: getSectionText(inspection.markdown, "Risk"),
    areasOfFocus: parseAreasOfFocus(inspection),
    relatedNotes: relatedNotes.links,
    updatedAt: getRequiredRawValue(inspection, "updated_at"),
    sourceFile: inspection.relativePath,
  } satisfies WorkProfileState;

  if (relatedNotes.errors.length > 0) {
    throw new VaultAdapterError(
      "WORK_PROFILE_RELATED_LINK_FAILED",
      `Work profile has unresolved related wiki-links: ${inspection.relativePath}`,
      { findings: relatedNotes.errors },
    );
  }

  return profile;
}

function getWorkType(inspection: VaultFileInspection): WorkType {
  const rawType =
    getStringFrontmatterValue(inspection.frontmatter, "profile_kind") ??
    inspection.id ??
    inspection.relativePath;
  const normalized = rawType.toLowerCase().replace(/[_\s]+/g, "-");

  if (normalized.includes("full-time")) return "full-time";
  if (normalized.includes("side-hustle")) return "side-hustle";

  throw new VaultAdapterError(
    "INVALID_WORK_TYPE",
    `Could not determine work type for ${inspection.relativePath}`,
    {
      findings: [
        {
          severity: "error",
          code: "INVALID_FIELD",
          message:
            "Work profile must identify a full-time or side-hustle work type",
          file: inspection.relativePath,
          field: "profile_kind",
        },
      ],
    },
  );
}

function parseAreasOfFocus(inspection: VaultFileInspection) {
  const lines = getLiveSectionLines(inspection.markdown, "Areas of Focus");
  const areas: WorkFocusArea[] = [];
  let current:
    | {
        title: string;
        tasks: string[];
        progress?: number;
        line: number;
      }
    | undefined;

  function flush() {
    if (!current) return;

    if (current.progress === undefined) {
      throw new VaultAdapterError(
        "WORK_AREA_PROGRESS_MISSING",
        `Work focus area is missing progress: ${current.title}`,
        {
          findings: [
            {
              severity: "error",
              code: "MISSING_FIELD",
              message: "Work focus area must include a numeric progress value",
              file: inspection.relativePath,
              line: current.line,
              field: "progress",
            },
          ],
        },
      );
    }

    areas.push({
      id: createDeterministicAreaId(
        getRequiredString(inspection, "id"),
        current.title,
      ),
      title: current.title,
      tasks: current.tasks,
      progress: current.progress,
    });
  }

  for (const { line, text } of lines) {
    const heading = /^###\s+(.+?)\s*$/.exec(text);

    if (heading) {
      flush();
      current = {
        title: heading[1].replace(/\s+#+\s*$/, "").trim(),
        tasks: [],
        line,
      };
      continue;
    }

    if (!current) continue;

    const task = /^\s*[-*]\s+(?!\[[ xX]\]\s+)(.+?)\s*$/.exec(text);
    if (task) {
      current.tasks.push(task[1].trim());
      continue;
    }

    const progress = /^\s*Progress:\s*(.+?)\s*$/.exec(text);
    if (progress) {
      current.progress = parseProgressValue({
        rawValue: progress[1],
        file: inspection.relativePath,
        line,
      });
    }
  }

  flush();

  if (areas.length === 0) {
    throw new VaultAdapterError(
      "WORK_AREAS_MISSING",
      `Work profile has no areas of focus: ${inspection.relativePath}`,
      {
        findings: [
          {
            severity: "error",
            code: "MISSING_FIELD",
            message: "Work profile must include at least one area of focus",
            file: inspection.relativePath,
            field: "areasOfFocus",
          },
        ],
      },
    );
  }

  return areas;
}

function parseProgressValue(options: {
  rawValue: string;
  file: string;
  line: number;
}) {
  const trimmed = options.rawValue.trim();
  const progress = Number(trimmed);

  if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
    throw new VaultAdapterError(
      "INVALID_WORK_AREA_PROGRESS",
      `Work focus area progress must be a number between 0 and 100: ${trimmed}`,
      {
        findings: [
          {
            severity: "error",
            code: "INVALID_PROGRESS",
            message:
              "Work focus area progress must be a number between 0 and 100",
            file: options.file,
            line: options.line,
            field: "progress",
          },
        ],
      },
    );
  }

  return progress;
}

function parseRelatedNotes(options: {
  inspection: VaultFileInspection;
  resolveWikiLink: Awaited<ReturnType<typeof createVaultWikiLinkResolver>>;
}) {
  const text = [
    getRelatedSectionText(options.inspection, "Related Notes"),
    getRelatedSectionText(options.inspection, "Related Meeting Notes"),
    getRelatedSectionText(options.inspection, "Related Documents"),
  ]
    .filter(Boolean)
    .join("\n");
  const links = parseWikiLinksFromText({
    text,
    resolve: options.resolveWikiLink,
    sourceFile: options.inspection.relativePath,
    warningPrefix: "WORK_PROFILE_RELATED",
  });

  return {
    links: links.links,
    errors: links.warnings.map((warning) => ({
      severity: "error",
      code: warning.code.startsWith("AMBIGUOUS")
        ? "AMBIGUOUS_WIKI_LINK"
        : "BROKEN_WIKI_LINK",
      message: warning.message,
      file: warning.file,
      line: warning.line,
    })) satisfies ValidationFinding[],
  };
}

function getRelatedSectionText(
  inspection: VaultFileInspection,
  heading: string,
) {
  return getLiveSectionLines(inspection.markdown, heading)
    .map(({ text }) => text)
    .join("\n");
}

function isWorkProfileRelatedNotesFallbackFinding(
  inspection: VaultFileInspection,
  finding: ValidationFinding,
) {
  if (
    finding.code !== "MISSING_HEADING" ||
    finding.message !== "Missing required heading: Related Notes"
  ) {
    return false;
  }

  return (
    getRelatedSectionText(inspection, "Related Meeting Notes").trim().length >
      0 ||
    getRelatedSectionText(inspection, "Related Documents").trim().length > 0
  );
}

function validateWorkProfileSet(profiles: WorkProfileState[]) {
  const profilesByType = new Map<WorkType, WorkProfileState[]>();

  for (const profile of profiles) {
    const group = profilesByType.get(profile.workType) ?? [];
    group.push(profile);
    profilesByType.set(profile.workType, group);
  }

  for (const workType of ["full-time", "side-hustle"] as const) {
    const matches = profilesByType.get(workType) ?? [];

    if (matches.length === 0) {
      throw new VaultAdapterError(
        "WORK_PROFILE_TYPE_MISSING",
        `Missing required ${workType} work profile.`,
        {
          findings: [
            {
              severity: "error",
              code: "MISSING_FIELD",
              message: `Missing required ${workType} work profile`,
              field: "profile_kind",
            },
          ],
        },
      );
    }

    if (matches.length > 1) {
      throw new VaultAdapterError(
        "DUPLICATE_WORK_TYPE",
        `Multiple ${workType} work profiles were found.`,
        {
          findings: matches.map((profile) => ({
            severity: "error",
            code: "INVALID_FIELD",
            message: `Duplicate work profile type: ${workType}`,
            file: profile.sourceFile,
            field: "profile_kind",
          })),
        },
      );
    }
  }
}

async function buildRecentFiles(options: {
  vaultPath: string;
  limit: number;
}) {
  const markdownFiles = await findMarkdownFiles(options.vaultPath);
  const recentFilePaths = markdownFiles.filter((filePath) =>
    isRecentFilePath(options.vaultPath, filePath),
  );
  const warnings: AdapterWarning[] = [];
  const files: RecentWorkFile[] = [];

  for (const filePath of recentFilePaths) {
    const inspection = await validateFile(options.vaultPath, filePath);
    const type = inspection.type;
    const status = getStringFrontmatterValue(inspection.frontmatter, "status");

    validateRecentFileInspection(inspection);

    if (type !== "meeting-note" && type !== "document") continue;
    if (status !== "active") continue;

    const timestamp = await getRecentFileTimestamp({
      inspection,
      filePath,
      warnings,
    });

    files.push({
      id: getRequiredString(inspection, "id"),
      fileName: path.posix.basename(inspection.relativePath),
      title: getRequiredString(inspection, "title"),
      fileType: type,
      updatedAt: timestamp,
      relatedWork:
        getStringFrontmatterValue(inspection.frontmatter, "related_work") ?? "",
      sourceFile: inspection.relativePath,
    });
  }

  return {
    scanned: recentFilePaths.length,
    files: sortRecentFiles(files).slice(0, options.limit),
    warnings,
  };
}

function validateRecentFileInspection(inspection: VaultFileInspection) {
  const errors = inspection.findings.filter(
    (finding) =>
      finding.severity === "error" && !isTimestampFallbackFinding(finding),
  );

  if (errors.length > 0) {
    throw new VaultAdapterError(
      "RECENT_WORK_FILE_VALIDATION_FAILED",
      `Recent work file has validation errors: ${inspection.relativePath}`,
      { findings: errors },
    );
  }
}

async function getRecentFileTimestamp(options: {
  inspection: VaultFileInspection;
  filePath: string;
  warnings: AdapterWarning[];
}) {
  const rawTimestamp = options.inspection.rawFrontmatterValues.updated_at;

  if (rawTimestamp && isValidTimestamp(rawTimestamp)) return rawTimestamp;

  const stats = await stat(options.filePath);
  const fallback = stats.mtime.toISOString();

  options.warnings.push({
    code: "RECENT_FILE_TIMESTAMP_FALLBACK",
    message:
      "Used filesystem modification time because updated_at was unavailable or invalid",
    file: options.inspection.relativePath,
    field: "updated_at",
  });

  return fallback;
}

async function readRecentFileLimit(vaultPath: string): Promise<{
  limit: number;
  warnings: AdapterWarning[];
}> {
  const relativeFile = "00 System/Dashboard Configuration.md";
  const filePath = path.join(vaultPath, relativeFile);

  try {
    const { readFile } = await import("node:fs/promises");
    const parsed = parseMarkdownFrontmatter(await readFile(filePath, "utf8"));
    const limit = getNumberFrontmatterValue(parsed.data, "recent_document_limit");

    if (typeof limit === "number" && Number.isInteger(limit) && limit > 0) {
      return { limit, warnings: [] };
    }
  } catch {
    return {
      limit: defaultRecentFileLimit,
      warnings: [createRecentLimitFallbackWarning(relativeFile)],
    };
  }

  return {
    limit: defaultRecentFileLimit,
    warnings: [createRecentLimitFallbackWarning(relativeFile)],
  };
}

function createRecentLimitFallbackWarning(file: string): AdapterWarning {
  return {
    code: "RECENT_FILE_LIMIT_FALLBACK",
    message:
      "Dashboard Configuration does not define a usable recent_document_limit; defaulted to 3",
    file,
    field: "recent_document_limit",
  };
}

async function assertReadableDirectory(vaultPath: string) {
  let stats;

  try {
    stats = await stat(vaultPath);
  } catch {
    throw new VaultAdapterError(
      "VAULT_PATH_UNREADABLE",
      `Vault path does not exist or is not readable: ${vaultPath}`,
      { exitCode: 2 },
    );
  }

  if (!stats.isDirectory()) {
    throw new VaultAdapterError(
      "VAULT_PATH_NOT_DIRECTORY",
      `Vault path must be a directory: ${vaultPath}`,
      { exitCode: 2 },
    );
  }
}

function getRequiredString(inspection: VaultFileInspection, field: string) {
  const value = getStringFrontmatterValue(inspection.frontmatter, field);

  if (!value) {
    throw new VaultAdapterError(
      "MISSING_WORK_FIELD",
      `Missing required frontmatter field ${field} in ${inspection.relativePath}`,
      {
        findings: [
          {
            severity: "error",
            code: "MISSING_FIELD",
            message: `Missing required frontmatter field: ${field}`,
            file: inspection.relativePath,
            field,
          },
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
      "MISSING_WORK_FIELD",
      `Missing required frontmatter field ${field} in ${inspection.relativePath}`,
      {
        findings: [
          {
            severity: "error",
            code: "MISSING_FIELD",
            message: `Missing required frontmatter field: ${field}`,
            file: inspection.relativePath,
            field,
          },
        ],
      },
    );
  }

  return value;
}

function isRecentFilePath(vaultPath: string, filePath: string) {
  const relativePath = getRelativeVaultPath(vaultPath, filePath);

  return recentFileDirectories.some((directory) =>
    relativePath.startsWith(`${directory}/`),
  );
}

function isTimestampFallbackFinding(finding: ValidationFinding) {
  return (
    finding.field === "updated_at" &&
    (finding.code === "MISSING_FIELD" || finding.code === "INVALID_TIMESTAMP")
  );
}

function isValidTimestamp(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value,
    ) && !Number.isNaN(Date.parse(value))
  );
}

function sortRecentFiles(files: RecentWorkFile[]) {
  return [...files].sort(
    (a, b) =>
      Date.parse(b.updatedAt) - Date.parse(a.updatedAt) ||
      a.fileName.localeCompare(b.fileName) ||
      a.id.localeCompare(b.id),
  );
}

function sortWarnings(warnings: AdapterWarning[]) {
  return [...warnings].sort(
    (a, b) =>
      (a.file ?? "").localeCompare(b.file ?? "") ||
      a.code.localeCompare(b.code) ||
      a.message.localeCompare(b.message),
  );
}

function createDeterministicAreaId(profileId: string, title: string) {
  const hash = createHash("sha256")
    .update(`${profileId}|${normalizeText(title)}`)
    .digest("hex");

  return `work-area-${hash.slice(0, 12)}`;
}

function normalizeText(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function isPathInside(filePath: string, directory: string) {
  const relative = path.relative(directory, filePath);

  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}
