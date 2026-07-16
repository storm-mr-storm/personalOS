import { access, stat } from "node:fs/promises";
import path from "node:path";

import {
  getStringFrontmatterValue,
  parseMarkdownFrontmatter,
} from "@/lib/vault-validation/frontmatter";
import { validateFile } from "@/lib/vault-validation/validate-file";
import type { ValidationFinding } from "@/lib/vault-validation/types";

import { VaultAdapterError } from "./errors";
import { parseDailySnapshot } from "./parse-daily-snapshot";
import { writeGeneratedState } from "./write-generated-state";
import type {
  AdapterWarning,
  BuildAndWriteDailyStateOptions,
  BuildAndWriteDailyStateResult,
  BuildDailyStateOptions,
  BuildDailyStateResult,
} from "./types";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export async function buildDailyState(
  options: BuildDailyStateOptions,
): Promise<BuildDailyStateResult> {
  const vaultPath = path.resolve(options.vaultPath);

  await assertReadableDirectory(vaultPath);

  const resolvedDate = await resolveRequestedDate(vaultPath, options);
  const relativeFile = path.posix.join("02 Daily", `${resolvedDate.date}.md`);
  const sourceFile = path.join(vaultPath, "02 Daily", `${resolvedDate.date}.md`);

  await assertReadableFile(sourceFile, relativeFile);

  const inspection = await validateFile(vaultPath, sourceFile);
  const validationErrors = inspection.findings.filter(
    (finding) => finding.severity === "error",
  );

  if (validationErrors.length > 0) {
    throw new VaultAdapterError(
      "DAILY_SOURCE_VALIDATION_FAILED",
      `Daily snapshot has validation errors: ${relativeFile}`,
      {
        exitCode: 1,
        findings: validationErrors,
      },
    );
  }

  const type = getStringFrontmatterValue(inspection.frontmatter, "type");
  if (type !== "daily-snapshot") {
    throw new VaultAdapterError(
      "INVALID_DAILY_SOURCE_TYPE",
      `Expected daily-snapshot but found ${type ?? "missing type"} in ${relativeFile}`,
      {
        findings: [
          {
            severity: "error",
            code: "INVALID_CONTENT_TYPE",
            message: "Requested daily source must use type: daily-snapshot",
            file: relativeFile,
            field: "type",
          },
        ],
      },
    );
  }

  const sourceDate = inspection.rawFrontmatterValues.date;
  if (sourceDate !== resolvedDate.date) {
    throw new VaultAdapterError(
      "DAILY_DATE_MISMATCH",
      `Daily source date ${sourceDate ?? "missing"} does not match requested date ${resolvedDate.date}`,
      {
        findings: [
          {
            severity: "error",
            code: "INVALID_DATE",
            message: "Daily snapshot frontmatter date must match the requested date",
            file: relativeFile,
            field: "date",
          },
        ],
      },
    );
  }

  const initialWarnings = [
    ...resolvedDate.warnings,
    ...inspection.findings
      .filter((finding) => finding.severity === "warning")
      .map(adapterWarningFromValidationFinding),
  ];
  const generatedAt = (options.now ?? new Date()).toISOString();
  const state = await parseDailySnapshot({
    vaultPath,
    inspection,
    requestedDate: resolvedDate.date,
    generatedAt,
    initialWarnings,
  });

  return {
    requestedDate: resolvedDate.date,
    sourceFile: relativeFile,
    state,
  };
}

export async function buildAndWriteDailyState(
  options: BuildAndWriteDailyStateOptions,
): Promise<BuildAndWriteDailyStateResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const outputPath = path.resolve(options.outputPath);

  if (isPathInside(outputPath, vaultPath)) {
    throw new VaultAdapterError(
      "OUTPUT_INSIDE_VAULT",
      "Generated dashboard state must not be written inside the Obsidian vault",
      { exitCode: 2 },
    );
  }

  const result = await buildDailyState({ ...options, vaultPath });

  await writeGeneratedState(outputPath, result.state);

  return {
    ...result,
    outputPath,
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

async function assertReadableFile(filePath: string, relativeFile: string) {
  try {
    await access(filePath);
  } catch {
    throw new VaultAdapterError(
      "DAILY_SOURCE_MISSING",
      `Daily snapshot file does not exist: ${relativeFile}`,
      { exitCode: 1 },
    );
  }
}

async function resolveRequestedDate(
  vaultPath: string,
  options: BuildDailyStateOptions,
) {
  if (options.date !== undefined) {
    if (!datePattern.test(options.date)) {
      throw new VaultAdapterError(
        "INVALID_DATE_ARGUMENT",
        "--date must use YYYY-MM-DD",
        { exitCode: 2 },
      );
    }

    return {
      date: options.date,
      warnings: [],
    };
  }

  const now = options.now ?? new Date();
  const timezoneResult = await readDashboardTimezone(vaultPath);

  return {
    date: formatDateInTimezone(now, timezoneResult.timezone),
    warnings: timezoneResult.warning ? [timezoneResult.warning] : [],
  };
}

async function readDashboardTimezone(vaultPath: string) {
  const configPath = path.join(vaultPath, "00 System", "Dashboard Configuration.md");

  try {
    const { readFile } = await import("node:fs/promises");
    const markdown = await readFile(configPath, "utf8");
    const parsed = parseMarkdownFrontmatter(markdown);
    const timezone = getStringFrontmatterValue(parsed.data, "timezone");

    if (timezone) {
      validateTimezone(timezone);
      return { timezone };
    }
  } catch {
    return {
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      warning: {
        code: "TIMEZONE_FALLBACK",
        message:
          "Could not read timezone from Dashboard Configuration; used the system timezone",
        file: "00 System/Dashboard Configuration.md",
      } satisfies AdapterWarning,
    };
  }

  return {
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    warning: {
      code: "TIMEZONE_FALLBACK",
      message:
        "Dashboard Configuration does not define a timezone; used the system timezone",
      file: "00 System/Dashboard Configuration.md",
      field: "timezone",
    } satisfies AdapterWarning,
  };
}

function formatDateInTimezone(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return `${value.year}-${value.month}-${value.day}`;
}

function validateTimezone(timezone: string) {
  new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(new Date());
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
