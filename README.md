# Command Center Dashboard

This repository contains the Command Center dashboard application and supporting
tooling for validating the companion Obsidian source vault.

The dashboard uses local mock data by default. The Today, Work, Fitness,
Goals, and Finance sections can also read normalized JSON generated from the
Obsidian vault when `DASHBOARD_DATA_SOURCE` is set to `obsidian`.

## Getting Started

First, run the development server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Obsidian Vault Validator

The validator is a read-only command-line tool for checking the structure of a
portable Obsidian vault before a future adapter reads it into dashboard data.
It scans Markdown files, YAML frontmatter, required sections, wiki-links,
weekly schedule events, and starter-vault safety rules.

Set the vault path with an environment variable:

```bash
OBSIDIAN_VAULT_PATH="/absolute/path/to/your/obsidian-vault"
```

Run validation with either the environment variable or an explicit argument:

```bash
pnpm vault:validate
pnpm vault:validate -- --vault "/absolute/path/to/your/obsidian-vault"
pnpm vault:validate -- --vault "/absolute/path/to/your/obsidian-vault" --json
pnpm vault:validate -- --vault "/absolute/path/to/your/obsidian-vault" --strict
```

The `--vault` argument takes precedence over `OBSIDIAN_VAULT_PATH`.

For machine parsing JSON from commands that may fail validation, use pnpm's
silent mode to suppress pnpm lifecycle footers:

```bash
pnpm --silent vault:validate -- --vault "/absolute/path/to/your/obsidian-vault" --json
```

Exit codes:

- `0`: validation passed. In normal mode, warnings alone still pass.
- `1`: validation failed. In strict mode, warnings are treated as failures.
- `2`: configuration, argument, or filesystem failure.

The validator is read-only. It never creates, edits, renames, moves, or deletes
vault files. It also does not connect calendar, email, market, LLM, or Obsidian
APIs.

## Obsidian Today Adapter

The adapter commands read Markdown from the Obsidian vault, validate the source
files, and write normalized JSON into this repository's `generated/` directory.
The Obsidian vault remains the source of truth.

Configure the vault path with:

```bash
OBSIDIAN_VAULT_PATH="/absolute/path/to/your/obsidian-vault"
```

You can also pass `--vault` directly; that argument takes precedence over the
environment variable.

Build for a specific date:

```bash
pnpm vault:build:daily -- --vault "/absolute/path/to/your/obsidian-vault" --date 2026-07-14
pnpm vault:build:week -- --vault "/absolute/path/to/your/obsidian-vault" --date 2026-07-14
pnpm vault:build:today -- --vault "/absolute/path/to/your/obsidian-vault" --date 2026-07-14
```

What each command does:

- `vault:build:daily`: builds `generated/daily-snapshot.json` from one daily note.
- `vault:build:week`: builds `generated/weekly-schedule.json` from the matching ISO week schedule.
- `vault:build:today`: combines the daily snapshot and weekly schedule into `generated/today-dashboard-state.json`.
- `vault:build:work`: builds `generated/work-dashboard-state.json` from Work profiles, meeting notes, and documents.
- `vault:build:fitness`: builds `generated/fitness-dashboard-state.json` from the current workout and nutrition files.
- `vault:build:goals`: builds `generated/goals-dashboard-state.json` from quarterly and life goals.
- `vault:build:finance`: builds `generated/finance-dashboard-state.json` from local demo news and market files.
- `vault:sync:today`: validates the vault, builds the daily snapshot, builds the weekly schedule when available, then builds the combined Today state.
- `vault:sync:work`: validates the vault, then builds the generated Work dashboard state.
- `vault:sync:fitness`: validates the vault, then builds the generated Fitness dashboard state.
- `vault:sync:goals`: validates the vault, then builds the generated Goals dashboard state.
- `vault:sync:finance`: validates the vault, then builds the generated Finance dashboard state.
- `vault:sync:dashboard`: validates the vault once, then builds Today, Work, Fitness, Goals, and Finance dashboard state.
- `vault:watch:today`: watches Today source files and rebuilds Today state after relevant changes.
- `vault:watch:dashboard`: watches Today, Work, Fitness, Goals, and Finance source files and selectively rebuilds the affected generated state.

All adapter commands are read-only with respect to the vault. They may create or
replace files only inside this repository's `generated/` directory, using an
atomic write so a failed build preserves the last valid output. A missing or
invalid daily note fails Today generation. A missing weekly schedule still
produces a Today state with an empty calendar and a warning, while an invalid
weekly schedule fails generation.

All visible dashboard sections can currently switch from mock data to generated
Obsidian data. Finance remains local-file and demo-only; it does not connect to
live news, market, brokerage, banking, or personal finance APIs.

## Local Personal OS Workflow

Set the vault path in your local environment:

```bash
OBSIDIAN_VAULT_PATH="/absolute/path/to/your/obsidian-vault"
```

Build Today data once:

```bash
pnpm vault:sync:today
```

Build Work data once:

```bash
pnpm vault:sync:work
```

Build Fitness data once:

```bash
pnpm vault:sync:fitness
```

Build Goals data once:

```bash
pnpm vault:sync:goals
```

Build Finance data once:

```bash
pnpm vault:sync:finance
```

Build all connected dashboard data with one validation pass. If no date is
provided, the dashboard sync uses the latest available daily note and builds
Today, Work, Fitness, Goals, and Finance:

```bash
pnpm vault:sync:dashboard
```

For a starter vault or historical demo date, pass the date explicitly:

```bash
pnpm vault:sync:today -- --date 2026-07-14
pnpm vault:sync:dashboard -- --date 2026-07-14
```

Start the dashboard with generated Obsidian data for connected sections:

```bash
pnpm dev:obsidian
```

Run the general dashboard watcher by itself:

```bash
pnpm vault:watch:dashboard
```

Run the general watcher and Obsidian-mode dev server together:

```bash
pnpm dev:personal-os
```

The dashboard watcher observes only:

- `02 Daily`
- `02 Daily/Weeks`
- `00 System/Dashboard Configuration.md`
- `03 Work`
- `04 Fitness`
- `05 Finance`
- `06 Goals/Quarterly`
- `06 Goals/Life`

Today-only changes rebuild Today data. Work-only changes rebuild Work data.
Fitness-only changes rebuild Fitness data. Goals-only changes rebuild Goals
data. Finance-only changes rebuild Finance data. Dashboard configuration
changes rebuild Today, Work, Fitness, Goals, and Finance. Unrelated vault files
are ignored. Rapid saves are debounced. If a source file becomes malformed, the
command prints the validation or parsing error, keeps the development server
running, and preserves the previous valid generated output.

`vault:watch:today` remains available for the older Today-only workflow.

Switch back to mock mode with the normal dev command or by setting the source
explicitly:

```bash
pnpm dev
DASHBOARD_DATA_SOURCE=mock pnpm dev
```

Dashboard checkbox changes are local UI state only. They are not written back to
Obsidian yet, so refreshing the page may restore the generated task state.
Workout and nutrition checkbox changes are also local UI state only. Work
priorities and file rows are read-only; dashboard interactions do not write back
to Obsidian. Goals remain read-only and human-owned. Finance remains demo-only
and local-file driven, with no live news APIs, no market APIs, no personal
finance data, and no write-back yet.

## Project Scripts

```bash
pnpm lint
pnpm test:vault
pnpm build
```

## Learn More

To learn more about the framework, see the [Next.js Documentation](https://nextjs.org/docs).
