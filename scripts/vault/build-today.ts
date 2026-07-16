import path from "node:path";

import {
  buildAndWriteTodayDashboardState,
} from "@/lib/vault-adapter/build-today-state";
import {
  isVaultAdapterError,
  VaultAdapterError,
} from "@/lib/vault-adapter/errors";
import type {
  AdapterFailureJson,
  BuildAndWriteTodayDashboardStateResult,
} from "@/lib/vault-adapter/types";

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
          throw new VaultAdapterError(
            "MISSING_VAULT_ARGUMENT",
            "--vault requires a path value",
            { exitCode: 2 },
          );
        }

        options.vaultPath = value;
        index += 1;
        break;
      }
      case "--date": {
        const value = argv[index + 1];

        if (!value || value.startsWith("--")) {
          throw new VaultAdapterError(
            "MISSING_DATE_ARGUMENT",
            "--date requires a YYYY-MM-DD value",
            { exitCode: 2 },
          );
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
        throw new VaultAdapterError(
          "UNKNOWN_ARGUMENT",
          `Unknown argument: ${arg}`,
          { exitCode: 2 },
        );
    }
  }

  return options;
}

function resolveVaultPath(options: CliOptions, env: NodeJS.ProcessEnv) {
  const configuredPath = options.vaultPath ?? env.OBSIDIAN_VAULT_PATH;

  if (!configuredPath) {
    throw new VaultAdapterError(
      "VAULT_PATH_MISSING",
      "Provide a vault path with --vault or OBSIDIAN_VAULT_PATH",
      { exitCode: 2 },
    );
  }

  return path.resolve(configuredPath);
}

function getHelpText() {
  return [
    "Usage: pnpm vault:build:today -- --vault \"/path/to/vault\" [--date YYYY-MM-DD] [--json]",
    "",
    "Options",
    "  --vault <path>  Path to the Obsidian vault. Takes precedence over OBSIDIAN_VAULT_PATH.",
    "  --date <date>   Requested date in YYYY-MM-DD format. Defaults to the vault timezone's current date.",
    "  --json          Print a machine-readable build result.",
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

    const vaultPath = resolveVaultPath(options, process.env);
    const outputPath = path.resolve(
      process.cwd(),
      "generated",
      "today-dashboard-state.json",
    );
    const result = await buildAndWriteTodayDashboardState({
      vaultPath,
      date: options.date,
      outputPath,
    });

    console.log(formatSuccess(result, options.json));
  } catch (error) {
    const json = wantsJson(process.argv.slice(2));
    const adapterError = normalizeError(error);

    process.exitCode = adapterError.exitCode;

    if (json) {
      console.log(formatFailureJson(adapterError));
      return;
    }

    console.error(formatFailure(adapterError));
  }
}

void main();

function wantsJson(argv: string[]) {
  return argv.includes("--json");
}

function normalizeError(error: unknown) {
  if (isVaultAdapterError(error)) return error;

  return new VaultAdapterError(
    "OPERATIONAL_FAILURE",
    error instanceof Error ? error.message : "Unknown Today adapter error",
    { exitCode: 2 },
  );
}

function formatSuccess(
  result: BuildAndWriteTodayDashboardStateResult,
  json: boolean,
) {
  if (json) {
    return JSON.stringify(
      {
        success: true,
        outputPath: result.outputPath,
        requestedDate: result.requestedDate,
        dailySourceFile: result.dailySourceFile,
        weeklySourceFile: result.weeklySourceFile,
        summary: {
          workTasks: result.state.today.tasks.work.total,
          personalTasks: result.state.today.tasks.personal.total,
          weeklyEvents: result.state.today.calendar.eventCount,
          selectedDateEvents:
            result.state.today.calendar.selectedDateEvents.length,
          warnings: result.state.warnings.length,
        },
        state: result.state,
      },
      null,
      2,
    );
  }

  return [
    "Obsidian Today Dashboard Builder",
    "",
    `Requested date: ${result.requestedDate}`,
    `Daily source: ${result.dailySourceFile}`,
    `Weekly source: ${result.weeklySourceFile ?? "missing"}`,
    `Work tasks: ${result.state.today.tasks.work.total}`,
    `Personal tasks: ${result.state.today.tasks.personal.total}`,
    `Weekly events: ${result.state.today.calendar.eventCount}`,
    `Selected-date events: ${result.state.today.calendar.selectedDateEvents.length}`,
    `Warnings: ${result.state.warnings.length}`,
    `Output path: ${result.outputPath}`,
    "",
    "Result: PASS",
  ].join("\n");
}

function formatFailure(error: VaultAdapterError) {
  const lines = [
    "Obsidian Today Dashboard Builder",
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

function formatFailureJson(error: VaultAdapterError) {
  return JSON.stringify(
    {
      success: false,
      exitCode: error.exitCode,
      code: error.code,
      message: error.message,
      findings: error.findings.length > 0 ? error.findings : undefined,
    } satisfies AdapterFailureJson,
    null,
    2,
  );
}
