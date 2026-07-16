import path from "node:path";

import {
  buildAndWriteGoalsDashboardState,
} from "@/lib/vault-adapter/build-goals-dashboard-state";
import { isVaultAdapterError } from "@/lib/vault-adapter/errors";
import type {
  BuildAndWriteGoalsDashboardStateResult,
} from "@/lib/vault-adapter/types";
import type {
  ValidationFinding,
  VaultValidationResult,
} from "@/lib/vault-validation/types";
import { validateVault } from "@/lib/vault-validation/validate-vault";

export interface SyncGoalsDataOptions {
  vaultPath: string;
  now?: Date;
  outputDirectory?: string;
}

export interface BuildGoalsArtifactsOptions {
  vaultPath: string;
  now?: Date;
  outputDirectory?: string;
}

export interface BuildGoalsArtifactsResult {
  goals: BuildAndWriteGoalsDashboardStateResult;
}

export interface SyncGoalsDataResult extends BuildGoalsArtifactsResult {
  vaultPath: string;
  validation: VaultValidationResult;
}

export class GoalsSyncError extends Error {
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
    this.name = "GoalsSyncError";
    this.code = code;
    this.exitCode = options.exitCode ?? 1;
    this.findings = options.findings ?? [];
    this.validation = options.validation;
  }
}

export function isGoalsSyncError(error: unknown): error is GoalsSyncError {
  return error instanceof GoalsSyncError;
}

export async function syncGoalsData(
  options: SyncGoalsDataOptions,
): Promise<SyncGoalsDataResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const validation = await validateVault({ vaultPath });
  const validationErrors = validation.findings.filter(
    (finding) => finding.severity === "error",
  );

  if (validationErrors.length > 0) {
    throw new GoalsSyncError(
      "VAULT_VALIDATION_FAILED",
      "Vault validation failed; fix validation errors before syncing Goals data.",
      {
        findings: validationErrors,
        validation,
      },
    );
  }

  let artifacts: BuildGoalsArtifactsResult;

  try {
    artifacts = await buildGoalsArtifacts({ ...options, vaultPath });
  } catch (error) {
    throw normalizeGoalsSyncError(error);
  }

  return {
    vaultPath,
    validation,
    ...artifacts,
  };
}

export async function buildGoalsArtifacts(
  options: BuildGoalsArtifactsOptions,
): Promise<BuildGoalsArtifactsResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const outputDirectory = path.resolve(
    options.outputDirectory ?? path.join(process.cwd(), "generated"),
  );
  const goals = await buildAndWriteGoalsDashboardState({
    vaultPath,
    now: options.now,
    outputPath: path.join(outputDirectory, "goals-dashboard-state.json"),
  });

  return { goals };
}

export function normalizeGoalsSyncError(error: unknown) {
  if (isGoalsSyncError(error)) return error;

  if (isVaultAdapterError(error)) {
    return new GoalsSyncError(error.code, error.message, {
      exitCode: error.exitCode,
      findings: error.findings,
      cause: error,
    });
  }

  return new GoalsSyncError(
    "GOALS_SYNC_OPERATIONAL_FAILURE",
    error instanceof Error ? error.message : "Unknown Goals sync failure",
    {
      exitCode: 2,
      cause: error,
    },
  );
}

export function formatGoalsSyncSuccess(result: SyncGoalsDataResult) {
  return [
    "Obsidian Goals Sync",
    "",
    `Validation: PASS (${result.validation.summary.markdownFiles} files, ${result.validation.summary.warnings} warnings)`,
    `Active quarterly goals: ${result.goals.activeQuarterlyGoals}`,
    `Featured quarterly goals: ${result.goals.featuredQuarterlyGoals}`,
    `Active life goals: ${result.goals.activeLifeGoals}`,
    `Life goal categories: ${result.goals.lifeGoalCategories.join(", ")}`,
    `Warnings: ${result.goals.state.warnings.length}`,
    `Output: ${result.goals.outputPath}`,
    "",
    "Result: PASS",
  ].join("\n");
}

export function formatGoalsSyncFailure(error: GoalsSyncError) {
  const lines = [
    "Obsidian Goals Sync",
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

export function formatGoalsSyncJson(result: SyncGoalsDataResult) {
  return JSON.stringify(
    {
      success: true,
      validation: result.validation.summary,
      goals: {
        outputPath: result.goals.outputPath,
        activeQuarterlyGoals: result.goals.activeQuarterlyGoals,
        featuredQuarterlyGoals: result.goals.featuredQuarterlyGoals,
        activeLifeGoals: result.goals.activeLifeGoals,
        lifeGoalCategories: result.goals.lifeGoalCategories,
        warnings: result.goals.state.warnings.length,
      },
    },
    null,
    2,
  );
}

export function formatGoalsSyncFailureJson(error: GoalsSyncError) {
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
