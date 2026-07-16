import { stat } from "node:fs/promises";
import path from "node:path";

import { findMarkdownFiles } from "./markdown";
import type {
  ValidationFinding,
  ValidateVaultOptions,
  VaultTypeCounts,
  VaultValidationResult,
} from "./types";
import { VaultValidationConfigError } from "./types";
import { validateFile } from "./validate-file";

type VaultFileInspection = Awaited<ReturnType<typeof validateFile>>;

async function assertReadableDirectory(vaultPath: string) {
  let stats;

  try {
    stats = await stat(vaultPath);
  } catch {
    throw new VaultValidationConfigError(
      `Vault path does not exist or is not readable: ${vaultPath}`,
    );
  }

  if (!stats.isDirectory()) {
    throw new VaultValidationConfigError(
      `Vault path must be a directory: ${vaultPath}`,
    );
  }
}

export async function validateVault(options: ValidateVaultOptions) {
  const vaultPath = path.resolve(options.vaultPath);

  await assertReadableDirectory(vaultPath);

  const markdownFiles = await findMarkdownFiles(vaultPath);
  const inspections = await Promise.all(
    markdownFiles.map((filePath) => validateFile(vaultPath, filePath)),
  );
  const findings = sortFindings([
    ...inspections.flatMap((inspection) => inspection.findings),
    ...getDuplicateIdFindings(inspections),
    ...getDuplicateEventIdFindings(inspections),
    ...getDuplicateBasenameFindings(inspections),
    ...getWikiLinkFindings(inspections),
    ...getDailyWeeklyConsistencyFindings(inspections),
    ...getCrossFileFindings(inspections),
  ]);
  const errors = countFindings(findings, "error");
  const warnings = countFindings(findings, "warning");
  const templates = inspections.filter((inspection) => inspection.isTemplate);
  const liveRecords = inspections.length - templates.length;
  const typeCounts = countTypes(inspections.map((inspection) => inspection.type));
  const strict = options.strict === true;

  return {
    valid: errors === 0 && (!strict || warnings === 0),
    strict,
    vaultPath,
    scannedAt: new Date().toISOString(),
    summary: {
      markdownFiles: markdownFiles.length,
      liveRecords,
      templates: templates.length,
      errors,
      warnings,
    },
    typeCounts,
    findings,
  } satisfies VaultValidationResult;
}

function countFindings(
  findings: ValidationFinding[],
  severity: ValidationFinding["severity"],
) {
  return findings.filter((finding) => finding.severity === severity).length;
}

function countTypes(types: string[]) {
  const counts: VaultTypeCounts = {};

  for (const type of [...types].sort((a, b) => a.localeCompare(b))) {
    counts[type] = (counts[type] ?? 0) + 1;
  }

  return counts;
}

function getDuplicateIdFindings(inspections: VaultFileInspection[]) {
  const filesById = new Map<string, VaultFileInspection[]>();

  for (const inspection of inspections) {
    if (!inspection.id) continue;

    const files = filesById.get(inspection.id) ?? [];
    files.push(inspection);
    filesById.set(inspection.id, files);
  }

  const findings: ValidationFinding[] = [];

  for (const [id, files] of filesById.entries()) {
    if (files.length < 2) continue;

    for (const file of files) {
      findings.push({
        severity: "error",
        code: "DUPLICATE_ID",
        message: `Duplicate id used by ${files.length} files: ${id}`,
        file: file.relativePath,
        field: "id",
      });
    }
  }

  return findings;
}

function getDuplicateEventIdFindings(inspections: VaultFileInspection[]) {
  const eventsById = new Map<
    string,
    Array<{ file: string; line: number; fieldLine?: number }>
  >();

  for (const inspection of inspections) {
    for (const event of inspection.weeklyEvents) {
      if (!event.eventId) continue;

      const events = eventsById.get(event.eventId) ?? [];
      events.push({
        file: event.file,
        line: event.line,
        fieldLine: event.fieldLines.event_id,
      });
      eventsById.set(event.eventId, events);
    }
  }

  const findings: ValidationFinding[] = [];

  for (const [eventId, events] of eventsById.entries()) {
    if (events.length < 2) continue;

    for (const event of events) {
      findings.push({
        severity: "error",
        code: "DUPLICATE_EVENT_ID",
        message: `Duplicate weekly event_id used by ${events.length} events: ${eventId}`,
        file: event.file,
        line: event.fieldLine ?? event.line,
        field: "event_id",
      });
    }
  }

  return findings;
}

function getDuplicateBasenameFindings(inspections: VaultFileInspection[]) {
  const filesByBasename = getFilesByBasename(inspections);
  const findings: ValidationFinding[] = [];

  for (const [basename, files] of filesByBasename.entries()) {
    if (files.length < 2) continue;

    for (const file of files) {
      findings.push({
        severity: "warning",
        code: "DUPLICATE_BASENAME",
        message: `Duplicate Markdown basename used by ${files.length} files: ${basename}`,
        file: file.relativePath,
      });
    }
  }

  return findings;
}

function getWikiLinkFindings(inspections: VaultFileInspection[]) {
  const paths = new Set(
    inspections.map((inspection) => stripMarkdownExtension(inspection.relativePath)),
  );
  const filesByBasename = getFilesByBasename(inspections);
  const findings: ValidationFinding[] = [];

  for (const inspection of inspections) {
    for (const link of inspection.wikiLinks) {
      const target = stripMarkdownExtension(link.fileTarget);

      if (target.includes("/")) {
        if (!paths.has(target)) {
          findings.push({
            severity: "error",
            code: "BROKEN_WIKI_LINK",
            message: `Broken wiki-link target: ${link.fileTarget}`,
            file: inspection.relativePath,
            line: link.line,
          });
        }
        continue;
      }

      const matches = filesByBasename.get(target) ?? [];

      if (matches.length === 0) {
        findings.push({
          severity: "error",
          code: "BROKEN_WIKI_LINK",
          message: `Broken wiki-link target: ${link.fileTarget}`,
          file: inspection.relativePath,
          line: link.line,
        });
        continue;
      }

      if (matches.length > 1) {
        findings.push({
          severity: "error",
          code: "AMBIGUOUS_WIKI_LINK",
          message: `Ambiguous basename-only wiki-link target: ${link.fileTarget}`,
          file: inspection.relativePath,
          line: link.line,
        });
      }
    }
  }

  return findings;
}

function getDailyWeeklyConsistencyFindings(inspections: VaultFileInspection[]) {
  const weeklySchedules = inspections
    .filter((inspection) => inspection.type === "weekly-schedule")
    .map((inspection) => ({
      inspection,
      weekStart: parseDateOnly(inspection.rawFrontmatterValues.week_start),
      weekEnd: parseDateOnly(inspection.rawFrontmatterValues.week_end),
    }))
    .filter(
      (schedule): schedule is {
        inspection: VaultFileInspection;
        weekStart: Date;
        weekEnd: Date;
      } => Boolean(schedule.weekStart && schedule.weekEnd),
    );
  const findings: ValidationFinding[] = [];

  for (const inspection of inspections) {
    for (const row of inspection.dailyScheduleRows) {
      const rowDate = parseDateOnly(row.date);
      if (!rowDate) continue;

      const matchingWeek = weeklySchedules.find(
        (schedule) => rowDate >= schedule.weekStart && rowDate <= schedule.weekEnd,
      );

      if (!matchingWeek) continue;

      const eventsOnDate = matchingWeek.inspection.weeklyEvents.filter(
        (event) => event.start?.slice(0, 10) === row.date,
      );
      const titleMatches = eventsOnDate.filter(
        (event) => event.title === row.title,
      );

      if (titleMatches.length === 0) {
        findings.push({
          severity: "warning",
          code: "DAILY_SCHEDULE_EVENT_MISSING",
          message: `Daily schedule row has no matching weekly event: ${row.title}`,
          file: row.file,
          line: row.line,
        });
        continue;
      }

      if (
        !titleMatches.some(
          (event) => event.start?.slice(11, 16) === row.normalizedTime,
        )
      ) {
        findings.push({
          severity: "warning",
          code: "DAILY_SCHEDULE_TIME_MISMATCH",
          message: `Daily schedule time differs from weekly event: ${row.title}`,
          file: row.file,
          line: row.line,
        });
      }
    }
  }

  return findings;
}

function getCrossFileFindings(inspections: VaultFileInspection[]) {
  return [
    ...getWorkDocumentTimestampFindings(inspections),
    ...getAgentLogFindings(inspections),
    ...getAgentPermissionsFindings(inspections),
    ...getFinanceFindings(inspections),
    ...getDemoLabelFindings(inspections),
  ];
}

function getWorkDocumentTimestampFindings(inspections: VaultFileInspection[]) {
  const findings: ValidationFinding[] = [];

  for (const inspection of inspections) {
    if (
      inspection.type !== "document" ||
      !inspection.relativePath.startsWith("03 Work/Documents/")
    ) {
      continue;
    }

    const updatedAt = inspection.rawFrontmatterValues.updated_at;

    if (!isValidIsoTimestamp(updatedAt)) {
      findings.push({
        severity: "error",
        code: "INVALID_TIMESTAMP",
        message: "Work documents must have parseable updated_at timestamps",
        file: inspection.relativePath,
        field: "updated_at",
      });
    }
  }

  return findings;
}

function getAgentLogFindings(inspections: VaultFileInspection[]) {
  const agentLog = inspections.find((inspection) => inspection.type === "agent_log");

  if (!agentLog || /append[-\s]only/i.test(agentLog.markdown)) {
    return [];
  }

  return [
    {
      severity: "warning",
      code: "AGENT_LOG_APPEND_ONLY_MISSING",
      message: "Agent Log should state that it is append-only",
      file: agentLog.relativePath,
    } satisfies ValidationFinding,
  ];
}

function getAgentPermissionsFindings(inspections: VaultFileInspection[]) {
  const permissions = inspections.find(
    (inspection) => inspection.type === "agent_permissions",
  );

  if (!permissions) return [];

  const findings: ValidationFinding[] = [];
  const text = permissions.markdown.toLowerCase();

  if (
    !(
      text.includes("quarterly goals") &&
      (text.includes("suggestion-only") ||
        text.includes("suggestions only") ||
        text.includes("propose"))
    )
  ) {
    findings.push({
      severity: "warning",
      code: "GOAL_PERMISSION_MISSING",
      message: "Agent Permissions should protect quarterly goals as suggestion-only",
      file: permissions.relativePath,
    });
  }

  if (
    !(
      text.includes("life goals") &&
      (text.includes("read-only") || text.includes("read only"))
    )
  ) {
    findings.push({
      severity: "warning",
      code: "GOAL_PERMISSION_MISSING",
      message: "Agent Permissions should protect life goals as read-only",
      file: permissions.relativePath,
    });
  }

  return findings;
}

function getFinanceFindings(inspections: VaultFileInspection[]) {
  const findings: ValidationFinding[] = [];
  const prohibitedFieldPattern =
    /\b(account_number|routing_number|bank_balance|credit_card_number)\b/i;

  for (const inspection of inspections) {
    if (!inspection.relativePath.startsWith("05 Finance/")) continue;

    for (const [index, line] of inspection.markdown.split(/\r?\n/).entries()) {
      const match = prohibitedFieldPattern.exec(line);
      if (!match) continue;

      findings.push({
        severity: "error",
        code: "FINANCE_PERSONAL_ACCOUNT_FIELD",
        message: `Finance files must not contain personal account field: ${match[1]}`,
        file: inspection.relativePath,
        line: index + 1,
      });
    }
  }

  return findings;
}

function getDemoLabelFindings(inspections: VaultFileInspection[]) {
  const findings: ValidationFinding[] = [];

  for (const inspection of inspections) {
    if (!["news-briefing", "market-snapshot"].includes(inspection.type)) {
      continue;
    }

    const frontmatterLabel = [
      inspection.rawFrontmatterValues.data_status,
      inspection.rawFrontmatterValues.demo_data,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    const markdownLabel = inspection.markdown.toLowerCase();

    if (
      !frontmatterLabel.includes("demo") &&
      !markdownLabel.includes("demo") &&
      !markdownLabel.includes("fictional")
    ) {
      findings.push({
        severity: "warning",
        code: "DEMO_LABEL_MISSING",
        message: `${inspection.type} should clearly identify data as demo or fictional`,
        file: inspection.relativePath,
      });
    }
  }

  return findings;
}

function getFilesByBasename(inspections: VaultFileInspection[]) {
  const filesByBasename = new Map<string, VaultFileInspection[]>();

  for (const inspection of inspections) {
    const basename = path.posix.basename(
      stripMarkdownExtension(inspection.relativePath),
    );
    const files = filesByBasename.get(basename) ?? [];

    files.push(inspection);
    filesByBasename.set(basename, files);
  }

  return filesByBasename;
}

function stripMarkdownExtension(value: string) {
  return value.replace(/\.md$/i, "");
}

function parseDateOnly(value: string | undefined) {
  if (!value) return undefined;

  const date = new Date(`${value}T00:00:00Z`);

  return Number.isNaN(date.getTime()) ? undefined : date;
}

function isValidIsoTimestamp(value: string | undefined) {
  if (!value) return false;

  return (
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value,
    ) && !Number.isNaN(Date.parse(value))
  );
}

function sortFindings(findings: ValidationFinding[]) {
  const severityRank: Record<ValidationFinding["severity"], number> = {
    error: 0,
    warning: 1,
    info: 2,
  };

  return [...findings].sort(
    (a, b) =>
      severityRank[a.severity] - severityRank[b.severity] ||
      (a.file ?? "").localeCompare(b.file ?? "") ||
      (a.line ?? 0) - (b.line ?? 0) ||
      a.code.localeCompare(b.code),
  );
}
