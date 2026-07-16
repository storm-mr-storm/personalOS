import path from "node:path";

import {
  createDefaultDashboardWatchHandlers,
  watchDashboardSources,
} from "@/lib/vault-workflow/dashboard-watch";

interface CliOptions {
  vaultPath?: string;
  date?: string;
  debounceMs?: number;
  help: boolean;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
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
      case "--debounce-ms": {
        const value = Number(argv[index + 1]);

        if (!Number.isFinite(value) || value < 0) {
          throw new Error("--debounce-ms requires a non-negative number");
        }

        options.debounceMs = value;
        index += 1;
        break;
      }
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
    "Usage: pnpm vault:watch:dashboard -- --vault \"/path/to/vault\" [--date YYYY-MM-DD]",
    "",
    "Options",
    "  --vault <path>       Path to the Obsidian vault. Takes precedence over OBSIDIAN_VAULT_PATH.",
    "  --date <date>        Requested date in YYYY-MM-DD format. Defaults to the latest available daily note.",
    "  --debounce-ms <ms>   Debounce window for rapid file changes. Defaults to 300.",
    "  --help               Show this help text.",
  ].join("\n");
}

async function main() {
  try {
    const options = parseArgs(process.argv.slice(2));

    if (options.help) {
      console.log(getHelpText());
      return;
    }

    const vaultPath = resolveVaultPath(options, process.env);
    const handlers = createDefaultDashboardWatchHandlers();
    const controller = watchDashboardSources({
      vaultPath,
      date: options.date,
      debounceMs: options.debounceMs,
      ...handlers,
    });

    console.log("Obsidian Dashboard Watch");
    console.log(`Watching ${controller.watchedPaths.length} source paths.`);
    for (const watchedPath of controller.watchedPaths) {
      console.log(`- ${watchedPath}`);
    }
    console.log("Press Ctrl+C to stop.");

    controller.trigger(["today", "work", "fitness", "goals", "finance"]);

    const close = () => {
      controller.close();
      process.exit(0);
    };

    process.on("SIGINT", close);
    process.on("SIGTERM", close);
  } catch (error) {
    process.exitCode = 2;
    console.error(error instanceof Error ? error.message : String(error));
  }
}

void main();
