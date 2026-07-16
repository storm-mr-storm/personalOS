import path from "node:path";

import {
  buildAndWriteFitnessDashboardState,
} from "@/lib/vault-adapter/build-fitness-dashboard-state";
import { isVaultAdapterError } from "@/lib/vault-adapter/errors";
import type {
  BuildAndWriteFitnessDashboardStateResult,
} from "@/lib/vault-adapter/types";
import type {
  ValidationFinding,
  VaultValidationResult,
} from "@/lib/vault-validation/types";
import { validateVault } from "@/lib/vault-validation/validate-vault";

export interface SyncFitnessDataOptions {
  vaultPath: string;
  now?: Date;
  outputDirectory?: string;
}

export interface BuildFitnessArtifactsOptions {
  vaultPath: string;
  now?: Date;
  outputDirectory?: string;
}

export interface BuildFitnessArtifactsResult {
  fitness: BuildAndWriteFitnessDashboardStateResult;
}

export interface SyncFitnessDataResult extends BuildFitnessArtifactsResult {
  vaultPath: string;
  validation: VaultValidationResult;
}

export class FitnessSyncError extends Error {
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
    this.name = "FitnessSyncError";
    this.code = code;
    this.exitCode = options.exitCode ?? 1;
    this.findings = options.findings ?? [];
    this.validation = options.validation;
  }
}

export function isFitnessSyncError(error: unknown): error is FitnessSyncError {
  return error instanceof FitnessSyncError;
}

export async function syncFitnessData(
  options: SyncFitnessDataOptions,
): Promise<SyncFitnessDataResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const validation = await validateVault({ vaultPath });
  const validationErrors = validation.findings.filter(
    (finding) => finding.severity === "error",
  );

  if (validationErrors.length > 0) {
    throw new FitnessSyncError(
      "VAULT_VALIDATION_FAILED",
      "Vault validation failed; fix validation errors before syncing Fitness data.",
      {
        findings: validationErrors,
        validation,
      },
    );
  }

  let artifacts: BuildFitnessArtifactsResult;

  try {
    artifacts = await buildFitnessArtifacts({ ...options, vaultPath });
  } catch (error) {
    throw normalizeFitnessSyncError(error);
  }

  return {
    vaultPath,
    validation,
    ...artifacts,
  };
}

export async function buildFitnessArtifacts(
  options: BuildFitnessArtifactsOptions,
): Promise<BuildFitnessArtifactsResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const outputDirectory = path.resolve(
    options.outputDirectory ?? path.join(process.cwd(), "generated"),
  );
  const fitness = await buildAndWriteFitnessDashboardState({
    vaultPath,
    now: options.now,
    outputPath: path.join(outputDirectory, "fitness-dashboard-state.json"),
  });

  return { fitness };
}

export function normalizeFitnessSyncError(error: unknown) {
  if (isFitnessSyncError(error)) return error;

  if (isVaultAdapterError(error)) {
    return new FitnessSyncError(error.code, error.message, {
      exitCode: error.exitCode,
      findings: error.findings,
      cause: error,
    });
  }

  return new FitnessSyncError(
    "FITNESS_SYNC_OPERATIONAL_FAILURE",
    error instanceof Error ? error.message : "Unknown Fitness sync failure",
    {
      exitCode: 2,
      cause: error,
    },
  );
}

export function formatFitnessSyncSuccess(result: SyncFitnessDataResult) {
  return [
    "Obsidian Fitness Sync",
    "",
    `Validation: PASS (${result.validation.summary.markdownFiles} files, ${result.validation.summary.warnings} warnings)`,
    `Workout title: ${result.fitness.state.fitness.workout.title}`,
    `Workout steps: ${result.fitness.state.fitness.workout.totalSteps}`,
    `Nutrition tasks: ${result.fitness.state.fitness.nutrition.totalTasks}`,
    `Nutrition metrics: ${result.fitness.state.fitness.nutrition.metrics.length}`,
    `Warnings: ${result.fitness.state.warnings.length}`,
    `Output: ${result.fitness.outputPath}`,
    "",
    "Result: PASS",
  ].join("\n");
}

export function formatFitnessSyncFailure(error: FitnessSyncError) {
  const lines = [
    "Obsidian Fitness Sync",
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

export function formatFitnessSyncJson(result: SyncFitnessDataResult) {
  return JSON.stringify(
    {
      success: true,
      validation: result.validation.summary,
      fitness: {
        outputPath: result.fitness.outputPath,
        workoutTitle: result.fitness.state.fitness.workout.title,
        workoutSteps: result.fitness.state.fitness.workout.totalSteps,
        nutritionTasks: result.fitness.state.fitness.nutrition.totalTasks,
        nutritionMetrics: result.fitness.state.fitness.nutrition.metrics.length,
        warnings: result.fitness.state.warnings.length,
      },
    },
    null,
    2,
  );
}

export function formatFitnessSyncFailureJson(error: FitnessSyncError) {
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
