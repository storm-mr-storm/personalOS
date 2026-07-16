import { readFile } from "node:fs/promises";

import {
  getBooleanFrontmatterValue,
  getNumberFrontmatterValue,
  getStringFrontmatterValue,
  InvalidYamlFrontmatterError,
  MissingFrontmatterError,
  parseMarkdownFrontmatter,
  type ParsedMarkdown,
} from "./frontmatter";
import {
  getFencedCodeBlocks,
  getLiveMarkdownLines,
  getRelativeVaultPath,
  getSection,
  hasMarkdownCheckbox,
  sectionHasContent,
} from "./markdown";
import { getContentTypeSchema } from "./schemas";
import type { RequiredHeading } from "./schemas";
import type {
  ValidationFinding,
  VaultFileInspection,
} from "./types";
import {
  parseAndValidateWeeklySchedule,
  parseDailyScheduleRows,
} from "./schedule";
import { extractWikiLinks } from "./wiki-links";

const approvedManagedBy = new Set([
  "human",
  "agent",
  "shared",
  "integration",
  "derived",
]);

const kebabCasePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timestampPattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const dateFields = new Set([
  "created_at",
  "date",
  "week_start",
  "week_end",
  "meeting_date",
]);

export async function validateFile(
  vaultPath: string,
  filePath: string,
): Promise<VaultFileInspection> {
  const relativePath = getRelativeVaultPath(vaultPath, filePath);
  const markdown = await readFile(filePath, "utf8");

  let parsed: ParsedMarkdown;

  try {
    parsed = parseMarkdownFrontmatter(markdown);
  } catch (error) {
    return inspectionFromFrontmatterError(relativePath, error);
  }

  const type = getStringFrontmatterValue(parsed.data, "type") ?? "unknown";
  const isTemplate =
    type === "template" ||
    getBooleanFrontmatterValue(parsed.data, "is_template") === true;
  const schema = getContentTypeSchema(type);
  const weeklySchedule =
    type === "weekly-schedule" && !isTemplate
      ? parseAndValidateWeeklySchedule(relativePath, markdown, parsed.rawValues)
      : { events: [], findings: [] };
  const findings = [
    ...validateFrontmatter(relativePath, parsed),
    ...validateMarkdownContent(relativePath, markdown, parsed),
    ...validateProhibitedContent(relativePath, markdown),
    ...weeklySchedule.findings,
  ];

  return {
    relativePath,
    id: getStringFrontmatterValue(parsed.data, "id"),
    type,
    isTemplate,
    frontmatter: parsed.data,
    rawFrontmatterValues: parsed.rawValues,
    markdown,
    weeklyEvents: weeklySchedule.events,
    dailyScheduleRows:
      type === "daily-snapshot" && !isTemplate
        ? parseDailyScheduleRows(
            relativePath,
            markdown,
            getStringFrontmatterValue(parsed.data, "date") ??
              parsed.rawValues.date,
          )
        : [],
    wikiLinks: extractWikiLinks(markdown),
    findings:
      schema === undefined
        ? [
            ...findings,
            createFinding(relativePath, parsed, "type", {
              code: "INVALID_CONTENT_TYPE",
              message: `Unknown content type: ${type}`,
            }),
          ]
        : findings,
  };
}

function inspectionFromFrontmatterError(
  relativePath: string,
  error: unknown,
): VaultFileInspection {
  if (error instanceof MissingFrontmatterError) {
    return {
      relativePath,
      type: "unknown",
      isTemplate: false,
      frontmatter: {},
      rawFrontmatterValues: {},
      markdown: "",
      weeklyEvents: [],
      dailyScheduleRows: [],
      wikiLinks: [],
      findings: [
        {
          severity: "error",
          code: "MISSING_FRONTMATTER",
          message: "Markdown file must start with YAML frontmatter",
          file: relativePath,
        },
      ],
    };
  }

  if (error instanceof InvalidYamlFrontmatterError) {
    return {
      relativePath,
      type: "unknown",
      isTemplate: false,
      frontmatter: {},
      rawFrontmatterValues: {},
      markdown: "",
      weeklyEvents: [],
      dailyScheduleRows: [],
      wikiLinks: [],
      findings: [
        {
          severity: "error",
          code: "INVALID_YAML",
          message: error.message,
          file: relativePath,
          line: error.line,
        },
      ],
    };
  }

  throw error;
}

function validateFrontmatter(
  relativePath: string,
  parsed: ParsedMarkdown,
): ValidationFinding[] {
  const type = getStringFrontmatterValue(parsed.data, "type");
  const schema = type ? getContentTypeSchema(type) : undefined;
  const findings: ValidationFinding[] = [];

  const requiredFields = schema?.requiredFields ?? [
    "schema_version",
    "id",
    "type",
    "title",
    "status",
    "managed_by",
    "created_at",
    "updated_at",
  ];

  for (const field of requiredFields) {
    if (!Object.hasOwn(parsed.data, field)) {
      findings.push(
        createFinding(relativePath, parsed, field, {
          code: "MISSING_FIELD",
          message: `Missing required frontmatter field: ${field}`,
        }),
      );
    }
  }

  validateSchemaVersion(relativePath, parsed, findings);
  validateId(relativePath, parsed, findings);
  validateStringField(relativePath, parsed, findings, "type");
  validateStringField(relativePath, parsed, findings, "title");
  validateStringField(relativePath, parsed, findings, "status");
  validateManagedBy(relativePath, parsed, findings);
  validateDatesAndTimestamps(relativePath, parsed, findings);
  validateProgress(relativePath, parsed, findings);

  if (schema?.requiresTemplateFlag) {
    const isTemplate = getBooleanFrontmatterValue(parsed.data, "is_template");

    if (isTemplate !== true) {
      findings.push(
        createFinding(relativePath, parsed, "is_template", {
          code: "TEMPLATE_FLAG_MISSING",
          message: "Template files must include is_template: true",
        }),
      );
    }
  }

  if (schema?.requiresTemplateFor) {
    if (!Object.hasOwn(parsed.data, "template_for")) {
      findings.push(
        createFinding(relativePath, parsed, "template_for", {
          code: "MISSING_FIELD",
          message: "Missing required frontmatter field: template_for",
        }),
      );
    } else {
      validateStringField(relativePath, parsed, findings, "template_for");
    }
  }

  if (schema?.disallowProgress && Object.hasOwn(parsed.data, "progress")) {
    findings.push(
      createFinding(relativePath, parsed, "progress", {
        code: "LIFE_GOAL_HAS_PROGRESS",
        message: "Life goals must not contain a progress field",
      }),
    );
  }

  if (
    schema?.requiredManagedBy &&
    parsed.data.managed_by !== schema.requiredManagedBy
  ) {
    findings.push(
      createFinding(relativePath, parsed, "managed_by", {
        code: "PROTECTED_GOAL_OWNERSHIP",
        message: `${type} must use managed_by: ${schema.requiredManagedBy}`,
      }),
    );
  }

  return findings;
}

function validateMarkdownContent(
  relativePath: string,
  markdown: string,
  parsed: ParsedMarkdown,
) {
  const schema = getMarkdownContentSchema(parsed);
  const findings: ValidationFinding[] = [];

  for (const heading of schema?.requiredHeadings ?? []) {
    const section = getRequiredHeadingSection(markdown, heading);
    const headingLabel = getRequiredHeadingLabel(heading);

    if (!section) {
      findings.push({
        severity: "error",
        code: "MISSING_HEADING",
        message: `Missing required heading: ${headingLabel}`,
        file: relativePath,
      });
      continue;
    }

    if (!sectionHasContent(section)) {
      findings.push({
        severity: "warning",
        code: "EMPTY_SECTION",
        message: `Required section is empty: ${section.heading.title}`,
        file: relativePath,
        line: section.heading.line,
      });
    }
  }

  if (schema?.requiresCheckbox && !hasMarkdownCheckbox(markdown)) {
    findings.push({
      severity: "error",
      code: "MISSING_CHECKBOX",
      message: `${schema.type} must contain at least one Markdown checkbox`,
      file: relativePath,
    });
  }

  return findings;
}

function getRequiredHeadingSection(
  markdown: string,
  heading: RequiredHeading,
) {
  const alternatives = Array.isArray(heading) ? heading : [heading];

  for (const alternative of alternatives) {
    const section = getSection(markdown, alternative);

    if (section) return section;
  }

  return undefined;
}

function getRequiredHeadingLabel(heading: RequiredHeading) {
  return Array.isArray(heading) ? heading.join(" or ") : heading;
}

function getMarkdownContentSchema(parsed: ParsedMarkdown) {
  const type = getStringFrontmatterValue(parsed.data, "type");
  const schema = type ? getContentTypeSchema(type) : undefined;

  if (type === "template") {
    const templateFor = getStringFrontmatterValue(parsed.data, "template_for");
    return templateFor ? getContentTypeSchema(templateFor) : undefined;
  }

  return schema;
}

function validateProhibitedContent(relativePath: string, markdown: string) {
  const findings: ValidationFinding[] = [];

  for (const block of getFencedCodeBlocks(markdown)) {
    if (["dataview", "dataviewjs", "tasks"].includes(block.language)) {
      findings.push({
        severity: "error",
        code: "PROHIBITED_CONTENT",
        message: `Prohibited Obsidian plugin code block: ${block.language}`,
        file: relativePath,
        line: block.startLine,
      });
      continue;
    }

    if (
      ["js", "javascript"].includes(block.language) &&
      /\b(app\.vault|this\.app|dv\.|tp\.)\b/.test(block.content)
    ) {
      findings.push({
        severity: "error",
        code: "PROHIBITED_CONTENT",
        message:
          "Executable JavaScript intended to run inside Obsidian is prohibited",
        file: relativePath,
        line: block.startLine,
      });
    }
  }

  for (const { line, text } of getLiveMarkdownLines(markdown)) {
    if (/<%[\s=*+-]?/.test(text)) {
      findings.push({
        severity: "error",
        code: "PROHIBITED_CONTENT",
        message: "Templater execution tags are prohibited",
        file: relativePath,
        line,
      });
    }

    if (hasMachinePath(text)) {
      findings.push({
        severity: "error",
        code: "PROHIBITED_CONTENT",
        message: "Absolute machine paths are prohibited in vault content",
        file: relativePath,
        line,
      });
    }
  }

  return findings;
}

function hasMachinePath(text: string) {
  return /(?:^|[\s("'`])(?:\/Users\/|\/home\/|[A-Za-z]:\\|file:\/\/)/.test(
    text,
  );
}

function validateSchemaVersion(
  relativePath: string,
  parsed: ParsedMarkdown,
  findings: ValidationFinding[],
) {
  if (
    Object.hasOwn(parsed.data, "schema_version") &&
    parsed.data.schema_version !== 1
  ) {
    findings.push(
      createFinding(relativePath, parsed, "schema_version", {
        code: "INVALID_SCHEMA_VERSION",
        message: "schema_version must equal 1",
      }),
    );
  }
}

function validateId(
  relativePath: string,
  parsed: ParsedMarkdown,
  findings: ValidationFinding[],
) {
  if (!Object.hasOwn(parsed.data, "id")) return;

  const id = parsed.data.id;

  if (
    typeof id !== "string" ||
    id.length === 0 ||
    !kebabCasePattern.test(id)
  ) {
    findings.push(
      createFinding(relativePath, parsed, "id", {
        code: "INVALID_ID",
        message: "id must be a non-empty kebab-case string",
      }),
    );
  }
}

function validateStringField(
  relativePath: string,
  parsed: ParsedMarkdown,
  findings: ValidationFinding[],
  field: string,
) {
  if (!Object.hasOwn(parsed.data, field)) return;

  const value = parsed.data[field];

  if (typeof value !== "string" || value.trim().length === 0) {
    findings.push(
      createFinding(relativePath, parsed, field, {
        code: "INVALID_FIELD",
        message: `${field} must be a non-empty string`,
      }),
    );
  }
}

function validateManagedBy(
  relativePath: string,
  parsed: ParsedMarkdown,
  findings: ValidationFinding[],
) {
  if (!Object.hasOwn(parsed.data, "managed_by")) return;

  const managedBy = parsed.data.managed_by;

  if (typeof managedBy !== "string" || !approvedManagedBy.has(managedBy)) {
    findings.push(
      createFinding(relativePath, parsed, "managed_by", {
        code: "INVALID_MANAGED_BY",
        message:
          "managed_by must be one of human, agent, shared, integration, or derived",
      }),
    );
  }
}

function validateDatesAndTimestamps(
  relativePath: string,
  parsed: ParsedMarkdown,
  findings: ValidationFinding[],
) {
  for (const field of Object.keys(parsed.data)) {
    if (dateFields.has(field)) {
      validateDateField(relativePath, parsed, findings, field);
      continue;
    }

    if (field.endsWith("_at") || field === "generated_at") {
      validateTimestampField(relativePath, parsed, findings, field);
    }
  }
}

function validateDateField(
  relativePath: string,
  parsed: ParsedMarkdown,
  findings: ValidationFinding[],
  field: string,
) {
  const rawValue = parsed.rawValues[field];

  if (!rawValue || !datePattern.test(rawValue) || !isValidDate(rawValue)) {
    findings.push(
      createFinding(relativePath, parsed, field, {
        code: "INVALID_DATE",
        message: `${field} must use YYYY-MM-DD`,
      }),
    );
  }
}

function validateTimestampField(
  relativePath: string,
  parsed: ParsedMarkdown,
  findings: ValidationFinding[],
  field: string,
) {
  const rawValue = parsed.rawValues[field];

  if (
    !rawValue ||
    !timestampPattern.test(rawValue) ||
    Number.isNaN(Date.parse(rawValue))
  ) {
    findings.push(
      createFinding(relativePath, parsed, field, {
        code: "INVALID_TIMESTAMP",
        message: `${field} must be a valid ISO timestamp`,
      }),
    );
  }
}

function validateProgress(
  relativePath: string,
  parsed: ParsedMarkdown,
  findings: ValidationFinding[],
) {
  if (!Object.hasOwn(parsed.data, "progress")) return;

  const progress = getNumberFrontmatterValue(parsed.data, "progress");

  if (progress === undefined || progress < 0 || progress > 100) {
    findings.push(
      createFinding(relativePath, parsed, "progress", {
        code: "INVALID_PROGRESS",
        message: "progress must be a number between 0 and 100",
      }),
    );
  }
}

function isValidDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function createFinding(
  relativePath: string,
  parsed: ParsedMarkdown,
  field: string,
  finding: Pick<ValidationFinding, "code" | "message">,
): ValidationFinding {
  return {
    severity: "error",
    code: finding.code,
    message: finding.message,
    file: relativePath,
    line: parsed.fieldLines[field],
    field,
  };
}
