import path from "node:path";

import {
  buildAndWriteFinanceDashboardState,
} from "@/lib/vault-adapter/build-finance-dashboard-state";
import { isVaultAdapterError } from "@/lib/vault-adapter/errors";
import type {
  BuildAndWriteFinanceDashboardStateResult,
} from "@/lib/vault-adapter/types";
import type {
  ValidationFinding,
  VaultValidationResult,
} from "@/lib/vault-validation/types";
import { validateVault } from "@/lib/vault-validation/validate-vault";

export interface SyncFinanceDataOptions {
  vaultPath: string;
  now?: Date;
  outputDirectory?: string;
}

export interface BuildFinanceArtifactsOptions {
  vaultPath: string;
  now?: Date;
  outputDirectory?: string;
}

export interface BuildFinanceArtifactsResult {
  finance: BuildAndWriteFinanceDashboardStateResult;
}

export interface SyncFinanceDataResult extends BuildFinanceArtifactsResult {
  vaultPath: string;
  validation: VaultValidationResult;
}

export class FinanceSyncError extends Error {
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
    this.name = "FinanceSyncError";
    this.code = code;
    this.exitCode = options.exitCode ?? 1;
    this.findings = options.findings ?? [];
    this.validation = options.validation;
  }
}

export function isFinanceSyncError(error: unknown): error is FinanceSyncError {
  return error instanceof FinanceSyncError;
}

export async function syncFinanceData(
  options: SyncFinanceDataOptions,
): Promise<SyncFinanceDataResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const validation = await validateVault({ vaultPath });
  const validationErrors = validation.findings.filter(
    (finding) => finding.severity === "error",
  );

  if (validationErrors.length > 0) {
    throw new FinanceSyncError(
      "VAULT_VALIDATION_FAILED",
      "Vault validation failed; fix validation errors before syncing Finance data.",
      {
        findings: validationErrors,
        validation,
      },
    );
  }

  let artifacts: BuildFinanceArtifactsResult;

  try {
    artifacts = await buildFinanceArtifacts({ ...options, vaultPath });
  } catch (error) {
    throw normalizeFinanceSyncError(error);
  }

  return {
    vaultPath,
    validation,
    ...artifacts,
  };
}

export async function buildFinanceArtifacts(
  options: BuildFinanceArtifactsOptions,
): Promise<BuildFinanceArtifactsResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const outputDirectory = path.resolve(
    options.outputDirectory ?? path.join(process.cwd(), "generated"),
  );
  const finance = await buildAndWriteFinanceDashboardState({
    vaultPath,
    now: options.now,
    outputPath: path.join(outputDirectory, "finance-dashboard-state.json"),
  });

  return { finance };
}

export function normalizeFinanceSyncError(error: unknown) {
  if (isFinanceSyncError(error)) return error;

  if (isVaultAdapterError(error)) {
    return new FinanceSyncError(error.code, error.message, {
      exitCode: error.exitCode,
      findings: error.findings,
      cause: error,
    });
  }

  return new FinanceSyncError(
    "FINANCE_SYNC_OPERATIONAL_FAILURE",
    error instanceof Error ? error.message : "Unknown Finance sync failure",
    {
      exitCode: 2,
      cause: error,
    },
  );
}

export function formatFinanceSyncSuccess(result: SyncFinanceDataResult) {
  return [
    "Obsidian Finance Sync",
    "",
    `Validation: PASS (${result.validation.summary.markdownFiles} files, ${result.validation.summary.warnings} warnings)`,
    `Finance story count: ${result.finance.storyCountByCategory.finance}`,
    `Tech story count: ${result.finance.storyCountByCategory.tech}`,
    `Politics story count: ${result.finance.storyCountByCategory.politics}`,
    `Market asset count: ${result.finance.assetCountByCategory.market}`,
    `Crypto asset count: ${result.finance.assetCountByCategory.crypto}`,
    `Warnings: ${result.finance.state.warnings.length}`,
    `Output: ${result.finance.outputPath}`,
    "",
    "Result: PASS",
  ].join("\n");
}

export function formatFinanceSyncFailure(error: FinanceSyncError) {
  const lines = [
    "Obsidian Finance Sync",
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

export function formatFinanceSyncJson(result: SyncFinanceDataResult) {
  return JSON.stringify(
    {
      success: true,
      validation: result.validation.summary,
      finance: {
        outputPath: result.finance.outputPath,
        storyCountByCategory: result.finance.storyCountByCategory,
        assetCountByCategory: result.finance.assetCountByCategory,
        warnings: result.finance.state.warnings.length,
      },
    },
    null,
    2,
  );
}

export function formatFinanceSyncFailureJson(error: FinanceSyncError) {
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
