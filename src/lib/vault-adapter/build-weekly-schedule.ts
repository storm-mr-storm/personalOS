import { stat } from "node:fs/promises";
import path from "node:path";

import {
  getStringFrontmatterValue,
} from "@/lib/vault-validation/frontmatter";
import { findMarkdownFiles } from "@/lib/vault-validation/markdown";
import { validateFile } from "@/lib/vault-validation/validate-file";
import type {
  ValidationFinding,
  VaultFileInspection,
} from "@/lib/vault-validation/types";

import { VaultAdapterError } from "./errors";
import { parseWeeklySchedule } from "./parse-weekly-schedule";
import type {
  AdapterWarning,
  BuildAndWriteWeeklyScheduleOptions,
  BuildAndWriteWeeklyScheduleResult,
  BuildWeeklyScheduleOptions,
  WeeklyScheduleBuildResult,
} from "./types";
import { writeGeneratedState } from "./write-generated-state";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export async function buildWeeklySchedule(
  options: BuildWeeklyScheduleOptions,
): Promise<WeeklyScheduleBuildResult> {
  const vaultPath = path.resolve(options.vaultPath);

  await assertReadableDirectory(vaultPath);

  const requestedDate = validateDateArgument(options.date);
  const selectedIsoWeek = getIsoWeek(requestedDate);
  const selected = await selectWeeklySource({
    vaultPath,
    requestedDate,
    selectedIsoWeek,
  });
  const validationErrors = selected.inspection.findings.filter(
    (finding) => finding.severity === "error",
  );

  validateSelectedWeeklySource({
    inspection: selected.inspection,
    requestedDate,
    selectedIsoWeek,
    validationErrors,
  });

  const warnings = selected.inspection.findings
    .filter((finding) => finding.severity === "warning")
    .map(adapterWarningFromValidationFinding);
  const generatedAt = (options.now ?? new Date()).toISOString();
  const state = await parseWeeklySchedule({
    vaultPath,
    inspection: selected.inspection,
    generatedAt,
    initialWarnings: warnings,
  });

  return {
    requestedDate,
    selectedIsoWeek,
    sourceFile: selected.inspection.relativePath,
    state,
  };
}

export async function buildAndWriteWeeklySchedule(
  options: BuildAndWriteWeeklyScheduleOptions,
): Promise<BuildAndWriteWeeklyScheduleResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const outputPath = path.resolve(options.outputPath);

  if (isPathInside(outputPath, vaultPath)) {
    throw new VaultAdapterError(
      "OUTPUT_INSIDE_VAULT",
      "Generated dashboard state must not be written inside the Obsidian vault",
      { exitCode: 2 },
    );
  }

  const result = await buildWeeklySchedule({ ...options, vaultPath });

  await writeGeneratedState(outputPath, result.state);

  return {
    ...result,
    outputPath,
  };
}

async function selectWeeklySource(options: {
  vaultPath: string;
  requestedDate: string;
  selectedIsoWeek: string;
}) {
  const expectedRelativePath = path.posix.join(
    "02 Daily",
    "Weeks",
    `${options.selectedIsoWeek}.md`,
  );
  const markdownFiles = await findMarkdownFiles(options.vaultPath);
  const inspections = await Promise.all(
    markdownFiles.map((filePath) => validateFile(options.vaultPath, filePath)),
  );
  const exactInspection = inspections.find(
    (inspection) => inspection.relativePath === expectedRelativePath,
  );
  const activeCoveringSchedules = inspections.filter(
    (inspection) =>
      inspection.type === "weekly-schedule" &&
      getStringFrontmatterValue(inspection.frontmatter, "status") === "active" &&
      dateInRange(
        options.requestedDate,
        inspection.rawFrontmatterValues.week_start,
        inspection.rawFrontmatterValues.week_end,
      ),
  );

  if (activeCoveringSchedules.length > 1) {
    throw new VaultAdapterError(
      "MULTIPLE_WEEKLY_SOURCES",
      `Multiple active weekly schedules cover ${options.requestedDate}`,
      {
        findings: activeCoveringSchedules.map((inspection) => ({
          severity: "error",
          code: "INVALID_FIELD",
          message: `Active weekly schedule also covers ${options.requestedDate}`,
          file: inspection.relativePath,
          field: "week_start",
        })),
      },
    );
  }

  if (exactInspection) {
    return { inspection: exactInspection };
  }

  const fallback = activeCoveringSchedules[0];

  if (fallback) {
    return { inspection: fallback };
  }

  throw new VaultAdapterError(
    "WEEKLY_SOURCE_NOT_FOUND",
    `No active weekly schedule found for ${options.requestedDate}`,
  );
}

function validateSelectedWeeklySource(options: {
  inspection: VaultFileInspection;
  requestedDate: string;
  selectedIsoWeek: string;
  validationErrors: ValidationFinding[];
}) {
  const { inspection } = options;
  const type = getStringFrontmatterValue(inspection.frontmatter, "type");

  if (type !== "weekly-schedule") {
    throw new VaultAdapterError(
      "INVALID_WEEKLY_SOURCE_TYPE",
      `Expected weekly-schedule but found ${type ?? "missing type"} in ${inspection.relativePath}`,
      {
        findings: [
          {
            severity: "error",
            code: "INVALID_CONTENT_TYPE",
            message: "Requested weekly source must use type: weekly-schedule",
            file: inspection.relativePath,
            field: "type",
          },
        ],
      },
    );
  }

  const status = getStringFrontmatterValue(inspection.frontmatter, "status");
  if (status !== "active") {
    throw new VaultAdapterError(
      "WEEKLY_SOURCE_INACTIVE",
      `Weekly schedule must be active: ${inspection.relativePath}`,
      {
        findings: [
          {
            severity: "error",
            code: "INVALID_FIELD",
            message: "Weekly schedule status must be active",
            file: inspection.relativePath,
            field: "status",
          },
        ],
      },
    );
  }

  if (options.validationErrors.length > 0) {
    throw new VaultAdapterError(
      "WEEKLY_SOURCE_VALIDATION_FAILED",
      `Weekly schedule has validation errors: ${inspection.relativePath}`,
      {
        findings: options.validationErrors,
      },
    );
  }

  if (
    !dateInRange(
      options.requestedDate,
      inspection.rawFrontmatterValues.week_start,
      inspection.rawFrontmatterValues.week_end,
    )
  ) {
    throw new VaultAdapterError(
      "WEEKLY_DATE_OUTSIDE_RANGE",
      `Weekly schedule date range does not include ${options.requestedDate}`,
      {
        findings: [
          {
            severity: "error",
            code: "EVENT_OUTSIDE_WEEK",
            message: "Requested date must fall between week_start and week_end",
            file: inspection.relativePath,
            field: "week_start",
          },
        ],
      },
    );
  }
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

function validateDateArgument(date: string) {
  if (!datePattern.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
    throw new VaultAdapterError(
      "INVALID_DATE_ARGUMENT",
      "--date must use YYYY-MM-DD",
      { exitCode: 2 },
    );
  }

  return date;
}

export function getIsoWeek(date: string) {
  const parsed = new Date(`${date}T00:00:00Z`);
  const day = parsed.getUTCDay() || 7;
  const thursday = new Date(parsed);
  thursday.setUTCDate(parsed.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const week = Math.ceil(
    ((thursday.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  );

  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function dateInRange(date: string, start: string | undefined, end: string | undefined) {
  const parsedDate = parseDateOnly(date);
  const parsedStart = parseDateOnly(start);
  const parsedEnd = parseDateOnly(end);

  if (!parsedDate || !parsedStart || !parsedEnd) return false;

  return parsedDate >= parsedStart && parsedDate <= parsedEnd;
}

function parseDateOnly(value: string | undefined) {
  if (!value) return undefined;

  const date = new Date(`${value}T00:00:00Z`);

  return Number.isNaN(date.getTime()) ? undefined : date;
}

function adapterWarningFromValidationFinding(finding: ValidationFinding) {
  return {
    code: finding.code,
    message: finding.message,
    file: finding.file,
    line: finding.line,
    field: finding.field,
  } satisfies AdapterWarning;
}

function isPathInside(filePath: string, directory: string) {
  const relative = path.relative(directory, filePath);

  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}
