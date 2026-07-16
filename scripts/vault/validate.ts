import path from "node:path";

import { formatReport } from "@/lib/vault-validation/format-report";
import {
  validateVault,
} from "@/lib/vault-validation/validate-vault";
import { VaultValidationConfigError } from "@/lib/vault-validation/types";

interface CliOptions {
  vaultPath?: string;
  json: boolean;
  strict: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    json: false,
    strict: false,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    switch (arg) {
      case "--":
        break;
      case "--vault": {
        const value = argv[index + 1];

        if (!value || value.startsWith("--")) {
          throw new VaultValidationConfigError("--vault requires a path value");
        }

        options.vaultPath = value;
        index += 1;
        break;
      }
      case "--json":
        options.json = true;
        break;
      case "--strict":
        options.strict = true;
        break;
      case "--help":
      case "-h":
        options.help = true;
        break;
      default:
        throw new VaultValidationConfigError(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function resolveVaultPath(options: CliOptions, env: NodeJS.ProcessEnv) {
  const configuredPath = options.vaultPath ?? env.OBSIDIAN_VAULT_PATH;

  if (!configuredPath) {
    throw new VaultValidationConfigError(
      "Provide a vault path with --vault or OBSIDIAN_VAULT_PATH",
    );
  }

  return path.resolve(configuredPath);
}

function getHelpText() {
  return [
    "Usage: pnpm vault:validate -- --vault \"/path/to/vault\" [--json] [--strict]",
    "",
    "Options",
    "  --vault <path>  Path to the Obsidian vault. Takes precedence over OBSIDIAN_VAULT_PATH.",
    "  --json          Print the validation result as JSON.",
    "  --strict        Enable strict validation mode for future checks.",
    "  --help          Show this help text.",
  ].join("\n");
}

async function main() {
  let options: CliOptions;

  try {
    options = parseArgs(process.argv.slice(2));

    if (options.help) {
      console.log(getHelpText());
      return;
    }

    const vaultPath = resolveVaultPath(options, process.env);
    const result = await validateVault({
      vaultPath,
      strict: options.strict,
    });

    console.log(formatReport(result, options));
    process.exitCode = result.valid ? 0 : 1;
  } catch (error) {
    const json = wantsJson(process.argv.slice(2));
    process.exitCode = 2;

    const message =
      error instanceof Error ? error.message : "Unknown vault validation error";

    if (json) {
      console.log(formatOperationalError(message, process.argv.slice(2)));
      return;
    }

    if (error instanceof VaultValidationConfigError) {
      console.error(`Configuration error: ${message}`);
      return;
    }

    console.error(`Operational error: ${message}`);
  }
}

void main();

function wantsJson(argv: string[]) {
  return argv.includes("--json");
}

function formatOperationalError(message: string, argv: string[]) {
  return JSON.stringify(
    {
      valid: false,
      strict: argv.includes("--strict"),
      error: {
        code: "CONFIGURATION_ERROR",
        message,
      },
    },
    null,
    2,
  );
}
