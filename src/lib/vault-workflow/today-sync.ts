import path from "node:path";

import {
  buildAndWriteDailyState,
} from "@/lib/vault-adapter/build-daily-state";
import {
  buildAndWriteTodayDashboardState,
} from "@/lib/vault-adapter/build-today-state";
import {
  buildAndWriteWeeklySchedule,
} from "@/lib/vault-adapter/build-weekly-schedule";
import {
  isVaultAdapterError,
} from "@/lib/vault-adapter/errors";
import type {
  BuildAndWriteDailyStateResult,
  BuildAndWriteTodayDashboardStateResult,
  BuildAndWriteWeeklyScheduleResult,
} from "@/lib/vault-adapter/types";
import { validateVault } from "@/lib/vault-validation/validate-vault";
import type {
  ValidationFinding,
  VaultValidationResult,
} from "@/lib/vault-validation/types";

export interface SyncTodayDataOptions {
  vaultPath: string;
  date?: string;
  now?: Date;
  outputDirectory?: string;
}

export interface BuildTodayArtifactsOptions {
  vaultPath: string;
  date?: string;
  now?: Date;
  outputDirectory?: string;
}

export interface BuildTodayArtifactsResult {
  requestedDate: string;
  daily: BuildAndWriteDailyStateResult;
  weekly: BuildAndWriteWeeklyScheduleResult | null;
  today: BuildAndWriteTodayDashboardStateResult;
}

export interface SyncTodayDataResult {
  vaultPath: string;
  requestedDate: string;
  validation: VaultValidationResult;
  daily: BuildAndWriteDailyStateResult;
  weekly: BuildAndWriteWeeklyScheduleResult | null;
  today: BuildAndWriteTodayDashboardStateResult;
}

export class TodaySyncError extends Error {
  readonly code: string;
  readonly exitCode: 1 | 2;
  readonly findings: ValidationFinding[];
  readonly validation?: VaultValidationResult;

  constructor(
    code: string,
    message: string,
    options: {
      exitCode?: 1 | 2;
      findings?: ValidationFinding[];
      validation?: VaultValidationResult;
      cause?: unknown;
    } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "TodaySyncError";
    this.code = code;
    this.exitCode = options.exitCode ?? 1;
    this.findings = options.findings ?? [];
    this.validation = options.validation;
  }
}

export function isTodaySyncError(error: unknown): error is TodaySyncError {
  return error instanceof TodaySyncError;
}

export async function syncTodayData(
  options: SyncTodayDataOptions,
): Promise<SyncTodayDataResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const validation = await validateVault({ vaultPath });
  const validationErrors = validation.findings.filter(
    (finding) => finding.severity === "error",
  );

  if (validationErrors.length > 0) {
    throw new TodaySyncError(
      "VAULT_VALIDATION_FAILED",
      "Vault validation failed; fix validation errors before syncing Today data.",
      {
        findings: validationErrors,
        validation,
      },
    );
  }

  const artifacts = await buildTodayArtifacts({ ...options, vaultPath });

  return {
    vaultPath,
    validation,
    ...artifacts,
  };
}

export async function buildTodayArtifacts(
  options: BuildTodayArtifactsOptions,
): Promise<BuildTodayArtifactsResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const outputDirectory = path.resolve(
    options.outputDirectory ?? path.join(process.cwd(), "generated"),
  );
  const daily = await buildAndWriteDailyState({
    vaultPath,
    date: options.date,
    now: options.now,
    outputPath: path.join(outputDirectory, "daily-snapshot.json"),
  });
  const weekly = await buildWeeklyWhenAvailable({
    vaultPath,
    date: daily.requestedDate,
    now: options.now,
    outputPath: path.join(outputDirectory, "weekly-schedule.json"),
  });
  const today = await buildAndWriteTodayDashboardState({
    vaultPath,
    date: daily.requestedDate,
    now: options.now,
    outputPath: path.join(outputDirectory, "today-dashboard-state.json"),
  });

  return {
    requestedDate: daily.requestedDate,
    daily,
    weekly,
    today,
  };
}

async function buildWeeklyWhenAvailable(options: {
  vaultPath: string;
  date: string;
  now?: Date;
  outputPath: string;
}) {
  try {
    return await buildAndWriteWeeklySchedule(options);
  } catch (error) {
    if (isVaultAdapterError(error) && error.code === "WEEKLY_SOURCE_NOT_FOUND") {
      return null;
    }

    throw error;
  }
}

export function normalizeTodaySyncError(error: unknown) {
  if (isTodaySyncError(error)) return error;

  if (isVaultAdapterError(error)) {
    return new TodaySyncError(error.code, error.message, {
      exitCode: error.exitCode,
      findings: error.findings,
      cause: error,
    });
  }

  return new TodaySyncError(
    "TODAY_SYNC_OPERATIONAL_FAILURE",
    error instanceof Error ? error.message : "Unknown Today sync failure",
    {
      exitCode: 2,
      cause: error,
    },
  );
}

export function formatTodaySyncSuccess(result: SyncTodayDataResult) {
  return [
    "Obsidian Today Sync",
    "",
    `Validation: PASS (${result.validation.summary.markdownFiles} files, ${result.validation.summary.warnings} warnings)`,
    `Requested date: ${result.requestedDate}`,
    `Daily: ${result.daily.sourceFile}`,
    `Weekly: ${result.weekly?.sourceFile ?? "missing"}`,
    `Work tasks: ${result.today.state.today.tasks.work.total}`,
    `Personal tasks: ${result.today.state.today.tasks.personal.total}`,
    `Weekly events: ${result.today.state.today.calendar.eventCount}`,
    `Warnings: ${result.today.state.warnings.length}`,
    `Output: ${result.today.outputPath}`,
    "",
    "Result: PASS",
  ].join("\n");
}

export function formatTodaySyncFailure(error: TodaySyncError) {
  const lines = [
    "Obsidian Today Sync",
    "",
    `Result: FAIL - ${error.message}`,
  ];

  if (error.findings.length > 0) {
    lines.push("", "Findings");
    lines.push(
      ...error.findings.map((finding) => {
        const location = [finding.file, finding.line, finding.field]
          .filter(Boolean)
          .join(":");

        return `- [${finding.severity}] ${finding.code}: ${finding.message}${
          location ? ` (${location})` : ""
        }`;
      }),
    );
  }

  return lines.join("\n");
}

export function formatTodaySyncJson(result: SyncTodayDataResult) {
  return JSON.stringify(
    {
      success: true,
      requestedDate: result.requestedDate,
      validation: result.validation.summary,
      daily: {
        sourceFile: result.daily.sourceFile,
        outputPath: result.daily.outputPath,
      },
      weekly: result.weekly
        ? {
            sourceFile: result.weekly.sourceFile,
            outputPath: result.weekly.outputPath,
          }
        : null,
      today: {
        outputPath: result.today.outputPath,
        workTasks: result.today.state.today.tasks.work.total,
        personalTasks: result.today.state.today.tasks.personal.total,
        weeklyEvents: result.today.state.today.calendar.eventCount,
        warnings: result.today.state.warnings.length,
      },
    },
    null,
    2,
  );
}

export function formatTodaySyncFailureJson(error: TodaySyncError) {
  return JSON.stringify(
    {
      success: false,
      exitCode: error.exitCode,
      code: error.code,
      message: error.message,
      findings: error.findings.length > 0 ? error.findings : undefined,
    },
    null,
    2,
  );
}
