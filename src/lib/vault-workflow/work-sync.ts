import path from "node:path";

import {
  buildAndWriteWorkDashboardState,
} from "@/lib/vault-adapter/build-work-dashboard-state";
import { isVaultAdapterError } from "@/lib/vault-adapter/errors";
import type {
  BuildAndWriteWorkDashboardStateResult,
} from "@/lib/vault-adapter/types";
import type {
  ValidationFinding,
  VaultValidationResult,
} from "@/lib/vault-validation/types";
import { validateVault } from "@/lib/vault-validation/validate-vault";

export interface SyncWorkDataOptions {
  vaultPath: string;
  now?: Date;
  outputDirectory?: string;
}

export interface BuildWorkArtifactsOptions {
  vaultPath: string;
  now?: Date;
  outputDirectory?: string;
}

export interface BuildWorkArtifactsResult {
  work: BuildAndWriteWorkDashboardStateResult;
}

export interface SyncWorkDataResult extends BuildWorkArtifactsResult {
  vaultPath: string;
  validation: VaultValidationResult;
}

export class WorkSyncError extends Error {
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
    this.name = "WorkSyncError";
    this.code = code;
    this.exitCode = options.exitCode ?? 1;
    this.findings = options.findings ?? [];
    this.validation = options.validation;
  }
}

export function isWorkSyncError(error: unknown): error is WorkSyncError {
  return error instanceof WorkSyncError;
}

export async function syncWorkData(
  options: SyncWorkDataOptions,
): Promise<SyncWorkDataResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const validation = await validateVault({ vaultPath });
  const validationErrors = validation.findings.filter(
    (finding) => finding.severity === "error",
  );

  if (validationErrors.length > 0) {
    throw new WorkSyncError(
      "VAULT_VALIDATION_FAILED",
      "Vault validation failed; fix validation errors before syncing Work data.",
      {
        findings: validationErrors,
        validation,
      },
    );
  }

  const artifacts = await buildWorkArtifacts({ ...options, vaultPath });

  return {
    vaultPath,
    validation,
    ...artifacts,
  };
}

export async function buildWorkArtifacts(
  options: BuildWorkArtifactsOptions,
): Promise<BuildWorkArtifactsResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const outputDirectory = path.resolve(
    options.outputDirectory ?? path.join(process.cwd(), "generated"),
  );
  const work = await buildAndWriteWorkDashboardState({
    vaultPath,
    now: options.now,
    outputPath: path.join(outputDirectory, "work-dashboard-state.json"),
  });

  return { work };
}

export function normalizeWorkSyncError(error: unknown) {
  if (isWorkSyncError(error)) return error;

  if (isVaultAdapterError(error)) {
    return new WorkSyncError(error.code, error.message, {
      exitCode: error.exitCode,
      findings: error.findings,
      cause: error,
    });
  }

  return new WorkSyncError(
    "WORK_SYNC_OPERATIONAL_FAILURE",
    error instanceof Error ? error.message : "Unknown Work sync failure",
    {
      exitCode: 2,
      cause: error,
    },
  );
}

export function formatWorkSyncSuccess(result: SyncWorkDataResult) {
  return [
    "Obsidian Work Sync",
    "",
    `Validation: PASS (${result.validation.summary.markdownFiles} files, ${result.validation.summary.warnings} warnings)`,
    `Full-time profile: ${result.work.fullTimeProfileSource}`,
    `Side-hustle profile: ${result.work.sideHustleProfileSource}`,
    `Full-time focus areas: ${result.work.state.work.fullTime.areasOfFocus.length}`,
    `Side-hustle focus areas: ${result.work.state.work.sideHustle.areasOfFocus.length}`,
    `Recent files: ${result.work.state.work.recentFiles.length}`,
    `Warnings: ${result.work.state.warnings.length}`,
    `Output: ${result.work.outputPath}`,
    "",
    "Result: PASS",
  ].join("\n");
}

export function formatWorkSyncFailure(error: WorkSyncError) {
  const lines = [
    "Obsidian Work Sync",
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

export function formatWorkSyncJson(result: SyncWorkDataResult) {
  return JSON.stringify(
    {
      success: true,
      validation: result.validation.summary,
      work: {
        outputPath: result.work.outputPath,
        fullTimeProfileSource: result.work.fullTimeProfileSource,
        sideHustleProfileSource: result.work.sideHustleProfileSource,
        fullTimeFocusAreas:
          result.work.state.work.fullTime.areasOfFocus.length,
        sideHustleFocusAreas:
          result.work.state.work.sideHustle.areasOfFocus.length,
        recentFiles: result.work.state.work.recentFiles.length,
        warnings: result.work.state.warnings.length,
      },
    },
    null,
    2,
  );
}

export function formatWorkSyncFailureJson(error: WorkSyncError) {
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
