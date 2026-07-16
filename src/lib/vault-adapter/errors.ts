import type { ValidationFinding } from "@/lib/vault-validation/types";

import type { AdapterExitCode } from "./types";

export class VaultAdapterError extends Error {
  readonly code: string;
  readonly exitCode: AdapterExitCode;
  readonly findings: ValidationFinding[];

  constructor(
    code: string,
    message: string,
    options: {
      exitCode?: AdapterExitCode;
      findings?: ValidationFinding[];
    } = {},
  ) {
    super(message);
    this.name = "VaultAdapterError";
    this.code = code;
    this.exitCode = options.exitCode ?? 1;
    this.findings = options.findings ?? [];
  }
}

export function isVaultAdapterError(error: unknown): error is VaultAdapterError {
  return error instanceof VaultAdapterError;
}
