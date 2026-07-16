import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { validateVault } from "./validate-vault";
import type { ValidationCode } from "./types";

test("accepts valid frontmatter", async () => {
  await withFixtureVault(
    {
      "Document.md": createMarkdownFile({
        id: "document-test",
        type: "document",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assert.equal(result.valid, true);
      assert.equal(result.summary.markdownFiles, 1);
      assert.deepEqual(result.findings, []);
    },
  );
});

test("reports invalid YAML", async () => {
  await withFixtureVault(
    {
      "Broken.md": [
        "---",
        "schema_version: 1",
        "id: broken-file",
        "type: daily-snapshot",
        "title: [Broken",
        "---",
        "# Broken",
      ].join("\n"),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["INVALID_YAML"]);
    },
  );
});

test("reports duplicate IDs", async () => {
  await withFixtureVault(
    {
      "A.md": createMarkdownFile({ id: "duplicate-id", type: "document" }),
      "B.md": createMarkdownFile({ id: "duplicate-id", type: "document" }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["DUPLICATE_ID", "DUPLICATE_ID"]);
    },
  );
});

test("reports invalid managed_by", async () => {
  await withFixtureVault(
    {
      "Bad Owner.md": createMarkdownFile({
        id: "bad-owner",
        type: "document",
        managedBy: "robot",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["INVALID_MANAGED_BY"]);
    },
  );
});

test("reports progress below 0", async () => {
  await withFixtureVault(
    {
      "Low Progress.md": createMarkdownFile({
        id: "low-progress",
        type: "quarterly-goal",
        progress: "-1",
        body: createQuarterlyGoalBody(),
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["INVALID_PROGRESS"]);
    },
  );
});

test("reports progress above 100", async () => {
  await withFixtureVault(
    {
      "High Progress.md": createMarkdownFile({
        id: "high-progress",
        type: "quarterly-goal",
        progress: "101",
        body: createQuarterlyGoalBody(),
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["INVALID_PROGRESS"]);
    },
  );
});

test("reports progress stored as a percentage string", async () => {
  await withFixtureVault(
    {
      "String Progress.md": createMarkdownFile({
        id: "string-progress",
        type: "quarterly-goal",
        progress: '"65%"',
        body: createQuarterlyGoalBody(),
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["INVALID_PROGRESS"]);
    },
  );
});

test("reports progress on life goals", async () => {
  await withFixtureVault(
    {
      "Life Goal.md": createMarkdownFile({
        id: "life-goal",
        type: "life-goal",
        progress: "50",
        body: createLifeGoalBody(),
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["LIFE_GOAL_HAS_PROGRESS"]);
    },
  );
});

test("reports quarterly goals not owned by human", async () => {
  await withFixtureVault(
    {
      "Quarterly Goal.md": createMarkdownFile({
        id: "quarterly-goal",
        type: "quarterly-goal",
        managedBy: "shared",
        body: createQuarterlyGoalBody(),
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["PROTECTED_GOAL_OWNERSHIP"]);
    },
  );
});

test("reports templates missing is_template", async () => {
  await withFixtureVault(
    {
      "Template.md": createMarkdownFile({
        id: "daily-template",
        type: "template",
        managedBy: "human",
        extraFrontmatter: "template_for: document",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assert.equal(result.summary.templates, 1);
      assertFindingCodes(result, ["TEMPLATE_FLAG_MISSING"]);
    },
  );
});

test("reports unknown content types", async () => {
  await withFixtureVault(
    {
      "Unknown.md": createMarkdownFile({
        id: "unknown-record",
        type: "mystery-record",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["INVALID_CONTENT_TYPE"]);
    },
  );
});

test("reports missing required headings", async () => {
  await withFixtureVault(
    {
      "Daily.md": createMarkdownFile({
        id: "daily-test",
        type: "daily-snapshot",
        body: createDailySnapshotBody({ omit: "Attention" }),
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["MISSING_HEADING"]);
    },
  );
});

test("reports empty required sections", async () => {
  await withFixtureVault(
    {
      "Daily.md": createMarkdownFile({
        id: "daily-test",
        type: "daily-snapshot",
        body: createDailySnapshotBody({ empty: "Chief of Staff Brief" }),
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assert.equal(result.valid, true);
      assertFindingCodes(result, ["EMPTY_SECTION"], { valid: true });
    },
  );
});

test("reports missing checkboxes in workout plans", async () => {
  await withFixtureVault(
    {
      "Workout.md": createMarkdownFile({
        id: "workout",
        type: "workout-plan",
        body: [
          "# Workout",
          "",
          "## Notes",
          "Planned session.",
          "",
          "## Modifications",
          "None.",
          "",
          "## Completion Summary",
          "Not completed yet.",
        ].join("\n"),
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["MISSING_CHECKBOX"]);
    },
  );
});

test("accepts valid wiki-links", async () => {
  await withFixtureVault(
    {
      "Source.md": createMarkdownFile({
        id: "source",
        type: "document",
        body: "# Source\n\nSee [[Target]].",
      }),
      "Target.md": createMarkdownFile({ id: "target", type: "document" }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assert.equal(result.valid, true);
      assert.deepEqual(result.findings, []);
    },
  );
});

test("reports broken wiki-links", async () => {
  await withFixtureVault(
    {
      "Source.md": createMarkdownFile({
        id: "source",
        type: "document",
        body: "# Source\n\nSee [[Missing]].",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["BROKEN_WIKI_LINK"]);
    },
  );
});

test("reports ambiguous basename wiki-links", async () => {
  await withFixtureVault(
    {
      "Source.md": createMarkdownFile({
        id: "source",
        type: "document",
        body: "# Source\n\nSee [[Target]].",
      }),
      "A/Target.md": createMarkdownFile({ id: "target-a", type: "document" }),
      "B/Target.md": createMarkdownFile({ id: "target-b", type: "document" }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertContainsFindingCodes(result, [
        "AMBIGUOUS_WIKI_LINK",
        "DUPLICATE_BASENAME",
      ]);
    },
  );
});

test("accepts alias wiki-links", async () => {
  await withFixtureVault(
    {
      "Source.md": createMarkdownFile({
        id: "source",
        type: "document",
        body: "# Source\n\nSee [[Target|the target]].",
      }),
      "Target.md": createMarkdownFile({ id: "target", type: "document" }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assert.equal(result.valid, true);
      assert.deepEqual(result.findings, []);
    },
  );
});

test("accepts heading-fragment wiki-links", async () => {
  await withFixtureVault(
    {
      "Source.md": createMarkdownFile({
        id: "source",
        type: "document",
        body: "# Source\n\nSee [[Target#Details]].",
      }),
      "Target.md": createMarkdownFile({
        id: "target",
        type: "document",
        body: "# Target\n\n## Details\n\nUseful details.",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assert.equal(result.valid, true);
      assert.deepEqual(result.findings, []);
    },
  );
});

test("ignores wiki-links inside fenced code blocks", async () => {
  await withFixtureVault(
    {
      "Source.md": createMarkdownFile({
        id: "source",
        type: "document",
        body: ["# Source", "", "```markdown", "[[Missing]]", "```"].join("\n"),
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assert.equal(result.valid, true);
      assert.deepEqual(result.findings, []);
    },
  );
});

test("reports absolute machine paths", async () => {
  await withFixtureVault(
    {
      "Source.md": createMarkdownFile({
        id: "source",
        type: "document",
        body: "# Source\n\nLocal path: /Users/example/Documents/Vault.",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["PROHIBITED_CONTENT"]);
    },
  );
});

test("reports real Dataview code blocks", async () => {
  await withFixtureVault(
    {
      "Source.md": createMarkdownFile({
        id: "source",
        type: "document",
        body: ["# Source", "", "```dataview", "TABLE file.name", "```"].join(
          "\n",
        ),
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["PROHIBITED_CONTENT"]);
    },
  );
});

test("reports real Templater execution tags", async () => {
  await withFixtureVault(
    {
      "Source.md": createMarkdownFile({
        id: "source",
        type: "document",
        body: "# Source\n\n<% tp.file.title %>",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["PROHIBITED_CONTENT"]);
    },
  );
});

test("does not flag plain-language plugin documentation", async () => {
  await withFixtureVault(
    {
      "Source.md": createMarkdownFile({
        id: "source",
        type: "document",
        body: [
          "# Source",
          "",
          "This starter vault does not require Dataview, Templater, Tasks, or embedded JavaScript plugins.",
        ].join("\n"),
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assert.equal(result.valid, true);
      assert.deepEqual(result.findings, []);
    },
  );
});

test("accepts valid weekly events", async () => {
  await withFixtureVault(
    {
      "Weeks/2026-W29.md": createWeeklyScheduleFile({
        id: "week-2026-w29",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assert.equal(result.valid, true);
      assert.deepEqual(result.findings, []);
    },
  );
});

test("reports missing weekly event fields", async () => {
  await withFixtureVault(
    {
      "Weeks/2026-W29.md": createWeeklyScheduleFile({
        id: "week-2026-w29",
        omitEventField: "source",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["MISSING_EVENT_FIELD"]);
    },
  );
});

test("reports weekly event end before start", async () => {
  await withFixtureVault(
    {
      "Weeks/2026-W29.md": createWeeklyScheduleFile({
        id: "week-2026-w29",
        eventOverrides: { end: "2026-07-14T08:30:00-07:00" },
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["EVENT_END_BEFORE_START"]);
    },
  );
});

test("reports duplicate weekly event IDs", async () => {
  await withFixtureVault(
    {
      "Weeks/2026-W29.md": createWeeklyScheduleFile({
        id: "week-2026-w29",
        eventOverrides: { event_id: "duplicate-event" },
      }),
      "Weeks/2026-W30.md": createWeeklyScheduleFile({
        id: "week-2026-w30",
        week: "2026-W30",
        weekStart: "2026-07-20",
        weekEnd: "2026-07-26",
        eventOverrides: {
          event_id: "duplicate-event",
          start: "2026-07-20T09:00:00-07:00",
          end: "2026-07-20T09:30:00-07:00",
        },
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["DUPLICATE_EVENT_ID", "DUPLICATE_EVENT_ID"]);
    },
  );
});

test("reports weekly events outside the week", async () => {
  await withFixtureVault(
    {
      "Weeks/2026-W29.md": createWeeklyScheduleFile({
        id: "week-2026-w29",
        eventOverrides: {
          start: "2026-07-22T09:00:00-07:00",
          end: "2026-07-22T09:30:00-07:00",
        },
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["EVENT_OUTSIDE_WEEK"]);
    },
  );
});

test("reports invalid weekly event categories", async () => {
  await withFixtureVault(
    {
      "Weeks/2026-W29.md": createWeeklyScheduleFile({
        id: "week-2026-w29",
        eventOverrides: { category: "errand" },
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["INVALID_EVENT_CATEGORY"]);
    },
  );
});

test("reports invalid all_day values", async () => {
  await withFixtureVault(
    {
      "Weeks/2026-W29.md": createWeeklyScheduleFile({
        id: "week-2026-w29",
        eventOverrides: { all_day: "no" },
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["INVALID_ALL_DAY_VALUE"]);
    },
  );
});

test("accepts matching daily and weekly schedules", async () => {
  await withFixtureVault(
    {
      "Daily.md": createMarkdownFile({
        id: "daily",
        type: "daily-snapshot",
        extraFrontmatter: "date: 2026-07-14",
        body: createDailySnapshotBody({
          scheduleRows: ["- 9:00 AM — Team Sync"],
        }),
      }),
      "Weeks/2026-W29.md": createWeeklyScheduleFile({
        id: "week-2026-w29",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assert.equal(result.valid, true);
      assert.deepEqual(result.findings, []);
    },
  );
});

test("warns when daily schedule rows are missing from weekly schedule", async () => {
  await withFixtureVault(
    {
      "Daily.md": createMarkdownFile({
        id: "daily",
        type: "daily-snapshot",
        extraFrontmatter: "date: 2026-07-14",
        body: createDailySnapshotBody({
          scheduleRows: ["- 11:00 AM — Missing Event"],
        }),
      }),
      "Weeks/2026-W29.md": createWeeklyScheduleFile({
        id: "week-2026-w29",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["DAILY_SCHEDULE_EVENT_MISSING"], {
        valid: true,
      });
    },
  );
});

test("warns when daily schedule title matches but time differs", async () => {
  await withFixtureVault(
    {
      "Daily.md": createMarkdownFile({
        id: "daily",
        type: "daily-snapshot",
        extraFrontmatter: "date: 2026-07-14",
        body: createDailySnapshotBody({
          scheduleRows: ["- 10:00 AM — Team Sync"],
        }),
      }),
      "Weeks/2026-W29.md": createWeeklyScheduleFile({
        id: "week-2026-w29",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["DAILY_SCHEDULE_TIME_MISMATCH"], {
        valid: true,
      });
    },
  );
});

test("warns when Agent Log lacks append-only language", async () => {
  await withFixtureVault(
    {
      "Agent Log.md": createMarkdownFile({
        id: "agent-log",
        type: "agent_log",
        managedBy: "agent",
        body: "# Agent Log\n\nAgent entries go here.",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["AGENT_LOG_APPEND_ONLY_MISSING"], {
        valid: true,
      });
    },
  );
});

test("warns when goal permissions are missing", async () => {
  await withFixtureVault(
    {
      "Agent Permissions.md": createMarkdownFile({
        id: "agent-permissions",
        type: "agent_permissions",
        managedBy: "human",
        body: "# Agent Permissions\n\nAgents may maintain shared files.",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(
        result,
        ["GOAL_PERMISSION_MISSING", "GOAL_PERMISSION_MISSING"],
        { valid: true },
      );
    },
  );
});

test("reports prohibited finance account fields", async () => {
  await withFixtureVault(
    {
      "05 Finance/Markets.md": createMarkdownFile({
        id: "markets",
        type: "market-snapshot",
        managedBy: "integration",
        body: "# Markets\n\naccount_number: 12345\n\nFictional demo data.",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["FINANCE_PERSONAL_ACCOUNT_FIELD"]);
    },
  );
});

test("warns when demo data lacks fictional labeling", async () => {
  await withFixtureVault(
    {
      "05 Finance/Markets.md": createMarkdownFile({
        id: "markets",
        type: "market-snapshot",
        managedBy: "integration",
        body: "# Markets\n\nMarket snapshot.",
      }),
    },
    async (vaultPath) => {
      const result = await validateVault({ vaultPath });

      assertFindingCodes(result, ["DEMO_LABEL_MISSING"], { valid: true });
    },
  );
});

async function withFixtureVault(
  files: Record<string, string>,
  callback: (vaultPath: string) => Promise<void>,
) {
  const vaultPath = await mkdtemp(path.join(tmpdir(), "vault-validation-"));

  try {
    await Promise.all(
      Object.entries(files).map(async ([relativePath, contents]) => {
        const filePath = path.join(vaultPath, relativePath);

        await mkdir(path.dirname(filePath), { recursive: true });
        await writeFile(filePath, contents, "utf8");
      }),
    );

    await callback(vaultPath);
  } finally {
    await rm(vaultPath, { force: true, recursive: true });
  }
}

function createMarkdownFile(options: {
  id: string;
  type: string;
  title?: string;
  status?: string;
  managedBy?: string;
  progress?: string;
  extraFrontmatter?: string;
  body?: string;
}) {
  const title = options.title ?? "Test Record";
  const status = options.status ?? "active";
  const managedBy =
    options.managedBy ??
    (options.type === "quarterly-goal" || options.type === "life-goal"
      ? "human"
      : "shared");
  const progressLine =
    options.progress === undefined ? "" : `progress: ${options.progress}\n`;
  const extraFrontmatter =
    options.extraFrontmatter === undefined
      ? ""
      : `${options.extraFrontmatter}\n`;

  return [
    "---",
    "schema_version: 1",
    `id: ${options.id}`,
    `type: ${options.type}`,
    `title: ${title}`,
    `status: ${status}`,
    `managed_by: ${managedBy}`,
    progressLine.trimEnd(),
    extraFrontmatter.trimEnd(),
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T07:00:00-07:00",
    "---",
    options.body ?? `# ${title}`,
    "",
  ]
    .filter((line) => line.length > 0)
    .join("\n");
}

function assertFindingCodes(
  result: Awaited<ReturnType<typeof validateVault>>,
  expectedCodes: ValidationCode[],
  options: { valid?: boolean } = {},
) {
  assert.equal(result.valid, options.valid ?? false);
  assert.deepEqual(
    result.findings.map((finding) => finding.code),
    expectedCodes,
  );
}

function assertContainsFindingCodes(
  result: Awaited<ReturnType<typeof validateVault>>,
  expectedCodes: ValidationCode[],
) {
  const codes = new Set(result.findings.map((finding) => finding.code));

  for (const code of expectedCodes) {
    assert.equal(codes.has(code), true, `Expected finding code ${code}`);
  }
}

function createDailySnapshotBody(
  options: {
    omit?: string;
    empty?: string;
    scheduleRows?: string[];
  } = {},
) {
  const sections = [
    "Chief of Staff Brief",
    "Focus",
    "Work Tasks",
    "Personal Tasks",
    "Schedule",
    "Attention",
    "Related",
  ];

  return [
    "# Daily",
    "",
    ...sections.flatMap((section) => {
      if (section === options.omit) return [];

      return [
        `## ${section}`,
        "",
        getDailySectionContent(section, options),
        "",
      ];
    }),
  ].join("\n");
}

function getDailySectionContent(
  section: string,
  options: {
    empty?: string;
    scheduleRows?: string[];
  },
) {
  if (section === options.empty) return "";
  if (section === "Schedule" && options.scheduleRows) {
    return options.scheduleRows.join("\n");
  }

  return `Content for ${section}.`;
}

function createQuarterlyGoalBody() {
  return [
    "# Quarterly Goal",
    "",
    "## Description",
    "Description.",
    "",
    "## Why It Matters",
    "Reason.",
    "",
    "## Current Status",
    "Status.",
    "",
    "## Next Milestone",
    "Milestone.",
    "",
    "## Related Projects",
    "- Project.",
    "",
    "## Agent Suggestions",
    "- Suggestion.",
  ].join("\n");
}

function createLifeGoalBody() {
  return [
    "# Life Goal",
    "",
    "## Vision",
    "Vision.",
    "",
    "## Why It Matters",
    "Reason.",
    "",
    "## What This Represents",
    "Meaning.",
    "",
    "## Related Goals",
    "- Related.",
  ].join("\n");
}

function createWeeklyScheduleFile(options: {
  id: string;
  week?: string;
  weekStart?: string;
  weekEnd?: string;
  eventOverrides?: Partial<Record<string, string>>;
  omitEventField?: string;
}) {
  const week = options.week ?? "2026-W29";
  const weekStart = options.weekStart ?? "2026-07-13";
  const weekEnd = options.weekEnd ?? "2026-07-19";

  return createMarkdownFile({
    id: options.id,
    type: "weekly-schedule",
    managedBy: "integration",
    extraFrontmatter: [
      `week: ${week}`,
      `week_start: ${weekStart}`,
      `week_end: ${weekEnd}`,
      "timezone: America/Los_Angeles",
      "data_status: demo",
    ].join("\n"),
    body: createWeeklyScheduleBody(options),
  });
}

function createWeeklyScheduleBody(options: {
  eventOverrides?: Partial<Record<string, string>>;
  omitEventField?: string;
} = {}) {
  const event = {
    event_id: "team-sync-2026-07-14",
    start: "2026-07-14T09:00:00-07:00",
    end: "2026-07-14T09:30:00-07:00",
    category: "work",
    source: "demo",
    status: "confirmed",
    all_day: "false",
    ...options.eventOverrides,
  };
  const eventFields = Object.entries(event)
    .filter(([field]) => field !== options.omitEventField)
    .map(([field, value]) => `- ${field}: ${value}`)
    .join("\n");

  return [
    "# Weekly Schedule",
    "",
    "## Weekly Focus",
    "Focus.",
    "",
    "## Monday",
    "No events.",
    "",
    "## Tuesday",
    "",
    "### Team Sync",
    "",
    eventFields,
    "",
    "## Wednesday",
    "No events.",
    "",
    "## Thursday",
    "No events.",
    "",
    "## Friday",
    "No events.",
    "",
    "## Saturday",
    "No events.",
    "",
    "## Sunday",
    "No events.",
    "",
    "## Unscheduled Priorities",
    "- [ ] Review.",
    "",
    "## Notes",
    "Fictional demo schedule.",
    "",
    "## Related",
    "None.",
  ].join("\n");
}
