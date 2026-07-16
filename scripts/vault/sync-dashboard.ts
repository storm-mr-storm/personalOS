import path from "node:path";

import {
  formatDashboardSyncFailure,
  formatDashboardSyncFailureJson,
  formatDashboardSyncJson,
  formatDashboardSyncSuccess,
  normalizeDashboardSyncError,
  syncDashboardData,
} from "@/lib/vault-workflow/dashboard-sync";

interface CliOptions {
  vaultPath?: string;
  date?: string;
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
      case "--date": {
        const value = argv[index + 1];

        if (!value || value.startsWith("--")) {
          throw new Error("--date requires a YYYY-MM-DD value");
        }

        options.date = value;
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
    "Usage: pnpm vault:sync:dashboard -- --vault \"/path/to/vault\" [--date YYYY-MM-DD] [--json]",
    "",
    "Options",
    "  --vault <path>  Path to the Obsidian vault. Takes precedence over OBSIDIAN_VAULT_PATH.",
    "  --date <date>   Requested date in YYYY-MM-DD format. Defaults to the latest available daily note.",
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

    const result = await syncDashboardData({
      vaultPath: resolveVaultPath(options, process.env),
      date: options.date,
    });

    console.log(
      options.json
        ? formatDashboardSyncJson(result)
        : formatDashboardSyncSuccess(result),
    );
  } catch (error) {
    const syncError = normalizeDashboardSyncError(error);

    process.exitCode = syncError.exitCode;

    if (process.argv.includes("--json")) {
      console.log(formatDashboardSyncFailureJson(syncError));
      return;
    }

    console.error(formatDashboardSyncFailure(syncError));
  }
}

void main();
