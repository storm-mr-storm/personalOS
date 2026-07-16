import path from "node:path";
import { readdir } from "node:fs/promises";

import {
  isVaultAdapterError,
} from "@/lib/vault-adapter/errors";
import type {
  ValidationFinding,
  VaultValidationResult,
} from "@/lib/vault-validation/types";
import { validateVault } from "@/lib/vault-validation/validate-vault";

import {
  buildTodayArtifacts,
  type BuildTodayArtifactsResult,
} from "./today-sync";
import {
  buildWorkArtifacts,
  type BuildWorkArtifactsResult,
} from "./work-sync";
import {
  buildFitnessArtifacts,
  type BuildFitnessArtifactsResult,
} from "./fitness-sync";
import {
  buildGoalsArtifacts,
  type BuildGoalsArtifactsResult,
} from "./goals-sync";
import {
  buildFinanceArtifacts,
  type BuildFinanceArtifactsResult,
} from "./finance-sync";

export type DashboardSyncScope =
  | "today"
  | "work"
  | "fitness"
  | "goals"
  | "finance";

export interface SyncDashboardDataOptions {
  vaultPath: string;
  date?: string;
  now?: Date;
  outputDirectory?: string;
  scopes?: DashboardSyncScope[];
}

export interface SyncDashboardDataResult {
  vaultPath: string;
  scopes: DashboardSyncScope[];
  validation: VaultValidationResult;
  today: BuildTodayArtifactsResult | null;
  work: BuildWorkArtifactsResult | null;
  fitness: BuildFitnessArtifactsResult | null;
  goals: BuildGoalsArtifactsResult | null;
  finance: BuildFinanceArtifactsResult | null;
}

export class DashboardSyncError extends Error {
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
    this.name = "DashboardSyncError";
    this.code = code;
    this.exitCode = options.exitCode ?? 1;
    this.findings = options.findings ?? [];
    this.validation = options.validation;
  }
}

export function isDashboardSyncError(
  error: unknown,
): error is DashboardSyncError {
  return error instanceof DashboardSyncError;
}

export async function syncDashboardData(
  options: SyncDashboardDataOptions,
): Promise<SyncDashboardDataResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const scopes = normalizeScopes(options.scopes);
  const validation = await validateVault({ vaultPath });
  const validationErrors = validation.findings.filter(
    (finding) => finding.severity === "error",
  );

  if (validationErrors.length > 0) {
    throw new DashboardSyncError(
      "VAULT_VALIDATION_FAILED",
      "Vault validation failed; fix validation errors before syncing dashboard data.",
      {
        findings: validationErrors,
        validation,
      },
    );
  }

  try {
    const dashboardDate = scopes.includes("today")
      ? await resolveDashboardDate(vaultPath, options.date)
      : options.date;
    const today = scopes.includes("today")
      ? await buildTodayArtifacts({
          vaultPath,
          date: dashboardDate,
          now: options.now,
          outputDirectory: options.outputDirectory,
        })
      : null;
    const work = scopes.includes("work")
      ? await buildWorkArtifacts({
          vaultPath,
          now: options.now,
          outputDirectory: options.outputDirectory,
        })
      : null;
    const fitness = scopes.includes("fitness")
      ? await buildFitnessArtifacts({
          vaultPath,
          now: options.now,
          outputDirectory: options.outputDirectory,
        })
      : null;
    const goals = scopes.includes("goals")
      ? await buildGoalsArtifacts({
          vaultPath,
          now: options.now,
          outputDirectory: options.outputDirectory,
        })
      : null;
    const finance = scopes.includes("finance")
      ? await buildFinanceArtifacts({
          vaultPath,
          now: options.now,
          outputDirectory: options.outputDirectory,
        })
      : null;

    return {
      vaultPath,
      scopes,
      validation,
      today,
      work,
      fitness,
      goals,
      finance,
    };
  } catch (error) {
    throw normalizeDashboardSyncError(error);
  }
}

export function normalizeDashboardSyncError(error: unknown) {
  if (isDashboardSyncError(error)) return error;

  if (isVaultAdapterError(error)) {
    return new DashboardSyncError(error.code, error.message, {
      exitCode: error.exitCode,
      findings: error.findings,
      cause: error,
    });
  }

  return new DashboardSyncError(
    "DASHBOARD_SYNC_OPERATIONAL_FAILURE",
    error instanceof Error ? error.message : "Unknown dashboard sync failure",
    {
      exitCode: 2,
      cause: error,
    },
  );
}

export function formatDashboardSyncSuccess(result: SyncDashboardDataResult) {
  const lines = [
    "Obsidian Dashboard Sync",
    "",
    `Validation: PASS (${result.validation.summary.markdownFiles} files, ${result.validation.summary.warnings} warnings)`,
    `Scopes: ${result.scopes.join(", ")}`,
  ];

  if (result.today) {
    lines.push(
      "",
      "Today",
      `- Today date: ${result.today.requestedDate}`,
      `- Daily: ${result.today.daily.sourceFile}`,
      `- Weekly: ${result.today.weekly?.sourceFile ?? "missing"}`,
      `- Work tasks: ${result.today.today.state.today.tasks.work.total}`,
      `- Personal tasks: ${result.today.today.state.today.tasks.personal.total}`,
      `- Weekly events: ${result.today.today.state.today.calendar.eventCount}`,
      `- Output: ${result.today.today.outputPath}`,
    );
  }

  if (result.work) {
    lines.push(
      "",
      "Work",
      `- Full-time profile: ${result.work.work.fullTimeProfileSource}`,
      `- Side-hustle profile: ${result.work.work.sideHustleProfileSource}`,
      `- Work profiles: ${result.work.work.state.work.profiles.length}`,
      `- Recent Work files: ${result.work.work.state.work.recentFiles.length}`,
      `- Output: ${result.work.work.outputPath}`,
    );
  }

  if (result.fitness) {
    lines.push(
      "",
      "Fitness",
      `- Workout title: ${result.fitness.fitness.state.fitness.workout.title}`,
      `- Workout steps: ${result.fitness.fitness.state.fitness.workout.totalSteps}`,
      `- Nutrition tasks: ${result.fitness.fitness.state.fitness.nutrition.totalTasks}`,
      `- Nutrition metrics: ${result.fitness.fitness.state.fitness.nutrition.metrics.length}`,
      `- Output: ${result.fitness.fitness.outputPath}`,
    );
  }

  if (result.goals) {
    lines.push(
      "",
      "Goals",
      `- Active quarterly goals: ${result.goals.goals.activeQuarterlyGoals}`,
      `- Featured quarterly goals: ${result.goals.goals.featuredQuarterlyGoals}`,
      `- Active life goals: ${result.goals.goals.activeLifeGoals}`,
      `- Life goal categories: ${result.goals.goals.lifeGoalCategories.join(", ")}`,
      `- Output: ${result.goals.goals.outputPath}`,
    );
  }

  if (result.finance) {
    lines.push(
      "",
      "Finance",
      `- Finance story count: ${result.finance.finance.storyCountByCategory.finance}`,
      `- Tech story count: ${result.finance.finance.storyCountByCategory.tech}`,
      `- Politics story count: ${result.finance.finance.storyCountByCategory.politics}`,
      `- Market asset count: ${result.finance.finance.assetCountByCategory.market}`,
      `- Crypto asset count: ${result.finance.finance.assetCountByCategory.crypto}`,
      `- Output: ${result.finance.finance.outputPath}`,
    );
  }

  lines.push("", `Total warnings: ${getTotalWarnings(result)}`);
  lines.push("", "Result: PASS");

  return lines.join("\n");
}

export function formatDashboardSyncFailure(error: DashboardSyncError) {
  const lines = [
    "Obsidian Dashboard Sync",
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

export function formatDashboardSyncJson(result: SyncDashboardDataResult) {
  return JSON.stringify(
    {
      success: true,
      scopes: result.scopes,
      validation: result.validation.summary,
      today: result.today
        ? {
            requestedDate: result.today.requestedDate,
            dailyOutputPath: result.today.daily.outputPath,
            weeklyOutputPath: result.today.weekly?.outputPath ?? null,
            todayOutputPath: result.today.today.outputPath,
            workTasks: result.today.today.state.today.tasks.work.total,
            personalTasks: result.today.today.state.today.tasks.personal.total,
            weeklyEvents: result.today.today.state.today.calendar.eventCount,
          }
        : null,
      work: result.work
        ? {
            outputPath: result.work.work.outputPath,
            fullTimeProfileSource: result.work.work.fullTimeProfileSource,
            sideHustleProfileSource: result.work.work.sideHustleProfileSource,
            profiles: result.work.work.state.work.profiles.length,
            recentFiles: result.work.work.state.work.recentFiles.length,
          }
        : null,
      fitness: result.fitness
        ? {
            outputPath: result.fitness.fitness.outputPath,
            workoutTitle: result.fitness.fitness.state.fitness.workout.title,
            workoutSteps:
              result.fitness.fitness.state.fitness.workout.totalSteps,
            nutritionTasks:
              result.fitness.fitness.state.fitness.nutrition.totalTasks,
            nutritionMetrics:
              result.fitness.fitness.state.fitness.nutrition.metrics.length,
            warnings: result.fitness.fitness.state.warnings.length,
          }
        : null,
      goals: result.goals
        ? {
            outputPath: result.goals.goals.outputPath,
            activeQuarterlyGoals: result.goals.goals.activeQuarterlyGoals,
            featuredQuarterlyGoals: result.goals.goals.featuredQuarterlyGoals,
            activeLifeGoals: result.goals.goals.activeLifeGoals,
            lifeGoalCategories: result.goals.goals.lifeGoalCategories,
            warnings: result.goals.goals.state.warnings.length,
          }
        : null,
      finance: result.finance
        ? {
            outputPath: result.finance.finance.outputPath,
            storyCountByCategory:
              result.finance.finance.storyCountByCategory,
            assetCountByCategory:
              result.finance.finance.assetCountByCategory,
            warnings: result.finance.finance.state.warnings.length,
          }
        : null,
      totalWarnings: getTotalWarnings(result),
    },
    null,
    2,
  );
}

export function formatDashboardSyncFailureJson(error: DashboardSyncError) {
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

function normalizeScopes(
  scopes: DashboardSyncScope[] | undefined,
): DashboardSyncScope[] {
  const allScopes = [
    "today",
    "work",
    "fitness",
    "goals",
    "finance",
  ] satisfies DashboardSyncScope[];
  const unique = new Set(scopes ?? allScopes);
  const normalized: DashboardSyncScope[] = [];

  if (unique.has("today")) normalized.push("today");
  if (unique.has("work")) normalized.push("work");
  if (unique.has("fitness")) normalized.push("fitness");
  if (unique.has("goals")) normalized.push("goals");
  if (unique.has("finance")) normalized.push("finance");

  return normalized.length > 0 ? normalized : allScopes;
}

function getTotalWarnings(result: SyncDashboardDataResult) {
  return (
    result.validation.summary.warnings +
    (result.today?.today.state.warnings.length ?? 0) +
    (result.work?.work.state.warnings.length ?? 0) +
    (result.fitness?.fitness.state.warnings.length ?? 0) +
    (result.goals?.goals.state.warnings.length ?? 0) +
    (result.finance?.finance.state.warnings.length ?? 0)
  );
}

async function resolveDashboardDate(
  vaultPath: string,
  configuredDate: string | undefined,
) {
  if (configuredDate) return configuredDate;

  try {
    const entries = await readdir(path.join(vaultPath, "02 Daily"), {
      withFileTypes: true,
    });
    const dates = entries
      .filter((entry) => entry.isFile())
      .map((entry) => /^(\d{4}-\d{2}-\d{2})\.md$/.exec(entry.name)?.[1])
      .filter((date): date is string => Boolean(date))
      .sort();

    return dates.at(-1);
  } catch {
    return undefined;
  }
}
