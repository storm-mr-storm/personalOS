import path from "node:path";

import {
  formatFitnessSyncFailure,
  formatFitnessSyncFailureJson,
  formatFitnessSyncJson,
  formatFitnessSyncSuccess,
  normalizeFitnessSyncError,
  syncFitnessData,
} from "@/lib/vault-workflow/fitness-sync";

interface CliOptions {
  vaultPath?: string;
  json: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    json: false,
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
          throw new Error("--vault requires a path value");
        }

        options.vaultPath = value;
        index += 1;
        break;
      }
      case "--json":
        options.json = true;
        break;
      case "--help":
      case "-h":
        options.help = true;
        break;
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function resolveVaultPath(options: CliOptions, env: NodeJS.ProcessEnv) {
  const configuredPath = options.vaultPath ?? env.OBSIDIAN_VAULT_PATH;

  if (!configuredPath) {
    throw new Error("Provide a vault path with --vault or OBSIDIAN_VAULT_PATH");
  }

  return path.resolve(configuredPath);
}

function getHelpText() {
  return [
    "Usage: pnpm vault:sync:fitness -- --vault \"/path/to/vault\" [--json]",
    "",
    "Options",
    "  --vault <path>  Path to the Obsidian vault. Takes precedence over OBSIDIAN_VAULT_PATH.",
    "  --json          Print a machine-readable sync result.",
    "  --help          Show this help text.",
  ].join("\n");
}

async function main() {
  try {
    const options = parseArgs(process.argv.slice(2));

    if (options.help) {
      console.log(getHelpText());
      return;
    }

    const result = await syncFitnessData({
      vaultPath: resolveVaultPath(options, process.env),
    });

    console.log(
      options.json
        ? formatFitnessSyncJson(result)
        : formatFitnessSyncSuccess(result),
    );
  } catch (error) {
    const syncError = normalizeFitnessSyncError(error);

    process.exitCode = syncError.exitCode;

    if (process.argv.includes("--json")) {
      console.log(formatFitnessSyncFailureJson(syncError));
      return;
    }

    console.error(formatFitnessSyncFailure(syncError));
  }
}

void main();
