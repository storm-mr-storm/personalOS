import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  buildAndWriteTodayDashboardState,
  buildTodayDashboardState,
} from "./build-today-state";
import { VaultAdapterError } from "./errors";

const testNow = new Date("2026-07-14T15:00:00.000Z");
const dailyPath = "02 Daily/2026-07-14.md";
const weeklyPath = "02 Daily/Weeks/2026-W29.md";

test("builds a valid combined Today state", async () => {
  const result = await buildTodayFixture();

  assert.equal(result.requestedDate, "2026-07-14");
  assert.equal(result.dailySourceFile, dailyPath);
  assert.equal(result.weeklySourceFile, weeklyPath);
  assert.equal(result.state.today.chiefOfStaffBrief, "Brief for the day.");
  assert.deepEqual(result.state.today.focus, ["Morning focus", "Afternoon focus"]);
  assert.deepEqual(result.state.today.attention, ["Protect focus time"]);
  assert.equal(result.state.today.tasks.work.total, 1);
  assert.equal(result.state.today.tasks.personal.total, 1);
  assert.equal(result.state.today.calendar.eventCount, 1);
  assert.equal(result.state.today.calendar.selectedDateEvents.length, 1);
});

test("fails when the daily source is missing", async () => {
  await withFixtureVault(
    {
      [weeklyPath]: createWeeklySchedule(),
    },
    async (vaultPath) => {
      await assertAdapterError(
        () =>
          buildTodayDashboardState({
            vaultPath,
            date: "2026-07-14",
            now: testNow,
          }),
        "DAILY_SOURCE_MISSING",
      );
    },
  );
});

test("continues when weekly source is missing", async () => {
  await withFixtureVault(
    {
      [dailyPath]: createDailySnapshot(),
      "00 System/Dashboard Configuration.md": createDashboardConfig(),
    },
    async (vaultPath) => {
      const result = await buildTodayDashboardState({
        vaultPath,
        date: "2026-07-14",
        now: testNow,
      });

      assert.equal(result.weeklySourceFile, null);
      assert.equal(result.state.source.weekly, null);
      assert.deepEqual(result.state.today.calendar.events, []);
      assert.equal(
        result.state.warnings.some(
          (warning) => warning.code === "WEEKLY_SOURCE_MISSING",
        ),
        true,
      );
    },
  );
});

test("fails when the weekly source is invalid", async () => {
  await withFixtureVault(
    {
      [dailyPath]: createDailySnapshot(),
      [weeklyPath]: createWeeklySchedule({ omitEventField: "event_id" }),
    },
    async (vaultPath) => {
      await assertAdapterError(
        () =>
          buildTodayDashboardState({
            vaultPath,
            date: "2026-07-14",
            now: testNow,
          }),
        "WEEKLY_SOURCE_VALIDATION_FAILED",
      );
    },
  );
});

test("calculates work and personal task summaries", async () => {
  const result = await buildTodayFixture({
    daily: {
      workTasks: ["- [ ] Review prototype", "- [ ] Draft roadmap"],
      personalTasks: ["- [ ] Water plants", "- [ ] Buy groceries"],
    },
  });

  assert.equal(result.state.today.tasks.work.total, 2);
  assert.equal(result.state.today.tasks.work.remaining, 2);
  assert.equal(result.state.today.tasks.personal.total, 2);
  assert.equal(result.state.today.tasks.personal.remaining, 2);
  assert.equal(result.state.today.tasks.total, 4);
  assert.equal(result.state.today.tasks.remaining, 4);
});

test("calculates completed task counts", async () => {
  const result = await buildTodayFixture({
    daily: {
      workTasks: ["- [x] Review prototype", "- [ ] Draft roadmap"],
      personalTasks: ["- [X] Water plants", "- [ ] Buy groceries"],
    },
  });

  assert.equal(result.state.today.tasks.work.completed, 1);
  assert.equal(result.state.today.tasks.personal.completed, 1);
  assert.equal(result.state.today.tasks.completed, 2);
  assert.equal(result.state.today.tasks.remaining, 2);
});

test("sorts weekly calendar events", async () => {
  const result = await buildTodayFixture({
    weekly: {
      events: [
        createEventBlock("Later Event", {
          event_id: "later-event",
          start: "2026-07-14T14:00:00-07:00",
          end: "2026-07-14T14:30:00-07:00",
        }),
        createEventBlock("Earlier Event", {
          event_id: "earlier-event",
          start: "2026-07-14T08:00:00-07:00",
          end: "2026-07-14T08:30:00-07:00",
        }),
      ],
    },
  });

  assert.deepEqual(
    result.state.today.calendar.events.map((event) => event.eventId),
    ["earlier-event", "later-event"],
  );
});

test("filters selected-date events", async () => {
  const result = await buildTodayFixture({
    weekly: {
      events: [
        createEventBlock("Today Event", {
          event_id: "today-event",
          start: "2026-07-14T09:00:00-07:00",
          end: "2026-07-14T09:30:00-07:00",
        }),
        createEventBlock("Tomorrow Event", {
          event_id: "tomorrow-event",
          start: "2026-07-15T09:00:00-07:00",
          end: "2026-07-15T09:30:00-07:00",
        }),
      ],
    },
  });

  assert.deepEqual(
    result.state.today.calendar.selectedDateEvents.map((event) => event.eventId),
    ["today-event"],
  );
});

test("excludes cancelled events from selected-date events", async () => {
  const result = await buildTodayFixture({
    weekly: {
      events: [
        createEventBlock("Cancelled Event", {
          event_id: "cancelled-event",
          status: "cancelled",
        }),
      ],
    },
  });

  assert.equal(result.state.today.calendar.events[0].status, "cancelled");
  assert.deepEqual(result.state.today.calendar.selectedDateEvents, []);
});

test("preserves tentative events", async () => {
  const result = await buildTodayFixture({
    weekly: {
      events: [
        createEventBlock("Tentative Event", {
          event_id: "tentative-event",
          status: "tentative",
        }),
      ],
    },
  });

  assert.equal(result.state.today.calendar.events[0].status, "tentative");
  assert.equal(result.state.today.calendar.selectedDateEvents[0].status, "tentative");
});

test("records matching weekly event IDs on daily schedule rows", async () => {
  const result = await buildTodayFixture();

  assert.equal(result.state.today.dailySchedule[0].eventId, "team-sync");
  assert.equal(result.state.warnings.length, 0);
});

test("warns when matching daily and weekly titles have different times", async () => {
  const result = await buildTodayFixture({
    daily: {
      scheduleRows: ["- 10:00 AM - Team Sync"],
    },
  });

  assert.equal(
    result.state.warnings.some(
      (warning) => warning.code === "DAILY_WEEKLY_TIME_MISMATCH",
    ),
    true,
  );
});

test("warns when a daily event is missing from the weekly schedule", async () => {
  const result = await buildTodayFixture({
    daily: {
      scheduleRows: ["- 11:00 AM - Missing Event"],
    },
  });

  assert.equal(
    result.state.warnings.some(
      (warning) => warning.code === "DAILY_EVENT_MISSING_IN_WEEKLY",
    ),
    true,
  );
});

test("deduplicates related links and preserves origins", async () => {
  await withFixtureVault(
    {
      [dailyPath]: createDailySnapshot({ related: "- [[Related]]" }),
      [weeklyPath]: createWeeklySchedule({ related: "- [[Related]]" }),
      "Related.md": createDocument("related"),
    },
    async (vaultPath) => {
      const result = await buildTodayDashboardState({
        vaultPath,
        date: "2026-07-14",
        now: testNow,
      });

      assert.deepEqual(result.state.today.related, [
        {
          target: "Related",
          resolvedPath: "Related.md",
          resolved: true,
          origins: ["daily", "weekly"],
        },
      ]);
    },
  );
});

test("deduplicates repeated warnings", async () => {
  const result = await buildTodayFixture({
    daily: {
      scheduleRows: ["- 11:00 AM - Missing Event", "- 11:00 AM - Missing Event"],
    },
  });

  assert.equal(
    result.state.warnings.filter(
      (warning) => warning.code === "DAILY_EVENT_MISSING_IN_WEEKLY",
    ).length,
    1,
  );
});

test("produces deterministic JSON output for the same inputs", async () => {
  const first = await buildTodayFixture();
  const second = await buildTodayFixture();

  assert.equal(JSON.stringify(first.state), JSON.stringify(second.state));
});

test("generated JSON contains no absolute vault path", async () => {
  await withFixtureVault(
    {
      [dailyPath]: createDailySnapshot(),
      [weeklyPath]: createWeeklySchedule(),
    },
    async (vaultPath) => {
      const outputPath = path.join(vaultPath, "..", "today-dashboard-state.json");

      await buildAndWriteTodayDashboardState({
        vaultPath,
        date: "2026-07-14",
        outputPath,
        now: testNow,
      });

      const generated = await readFile(outputPath, "utf8");
      assert.equal(
        /(?:\/Users\/|\/home\/|[A-Za-z]:\\|file:\/\/)/.test(generated),
        false,
      );
    },
  );
});

test("preserves previous Today output after failure", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    const outputPath = path.join(vaultPath, "..", "today-dashboard-state.json");
    const previous = '{"previous":true}\n';

    await writeFile(outputPath, previous, "utf8");

    await assertAdapterError(
      () =>
        buildAndWriteTodayDashboardState({
          vaultPath,
          date: "2026-07-14",
          outputPath,
          now: testNow,
        }),
      "DAILY_SOURCE_MISSING",
    );

    assert.equal(await readFile(outputPath, "utf8"), previous);
  });
});

async function buildTodayFixture(
  options: {
    daily?: Parameters<typeof createDailySnapshot>[0];
    weekly?: Parameters<typeof createWeeklySchedule>[0];
  } = {},
) {
  let result: Awaited<ReturnType<typeof buildTodayDashboardState>> | undefined;

  await withFixtureVault(
    {
      [dailyPath]: createDailySnapshot(options.daily),
      [weeklyPath]: createWeeklySchedule(options.weekly),
    },
    async (vaultPath) => {
      result = await buildTodayDashboardState({
        vaultPath,
        date: "2026-07-14",
        now: testNow,
      });
    },
  );

  if (!result) throw new Error("Fixture callback did not build state");

  return result;
}

async function assertAdapterError(
  callback: () => Promise<unknown>,
  code: string,
) {
  await assert.rejects(
    callback,
    (error) => error instanceof VaultAdapterError && error.code === code,
  );
}

async function withFixtureVault(
  files: Record<string, string>,
  callback: (vaultPath: string) => Promise<void>,
) {
  const vaultPath = await mkdtemp(path.join(tmpdir(), "vault-today-adapter-"));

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

function createDailySnapshot(
  options: {
    workTasks?: string[];
    personalTasks?: string[];
    scheduleRows?: string[];
    related?: string;
  } = {},
) {
  return [
    "---",
    "schema_version: 1",
    "id: daily-2026-07-14",
    "type: daily-snapshot",
    "title: July 14, 2026",
    "date: 2026-07-14",
    "status: active",
    "managed_by: agent",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T07:00:00-07:00",
    "---",
    "# July 14, 2026",
    "",
    "## Chief of Staff Brief",
    "Brief for the day.",
    "",
    "## Focus",
    "- Morning focus",
    "- Afternoon focus",
    "",
    "## Work Tasks",
    ...(options.workTasks ?? ["- [ ] Review prototype"]),
    "",
    "## Personal Tasks",
    ...(options.personalTasks ?? ["- [ ] Water plants"]),
    "",
    "## Schedule",
    ...(options.scheduleRows ?? ["- 9:00 AM - Team Sync"]),
    "",
    "## Attention",
    "- Protect focus time",
    "",
    "## Related",
    options.related ?? "No related files.",
  ].join("\n");
}

function createWeeklySchedule(
  options: {
    events?: string[];
    related?: string;
    omitEventField?: string;
  } = {},
) {
  return [
    "---",
    "schema_version: 1",
    "id: week-2026-w29",
    "type: weekly-schedule",
    "title: July 13-19, 2026",
    "week: 2026-W29",
    "week_start: 2026-07-13",
    "week_end: 2026-07-19",
    "timezone: America/Los_Angeles",
    "status: active",
    "managed_by: integration",
    "data_status: demo",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T07:00:00-07:00",
    "---",
    "# Weekly Schedule",
    "",
    "## Weekly Focus",
    "- Resolve Q3 tradeoff",
    "",
    "## Monday",
    "No events.",
    "",
    "## Tuesday",
    "",
    ...(options.events ?? [
      createEventBlock("Team Sync", {
        event_id: "team-sync",
        omitField: options.omitEventField,
      }),
    ]),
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
    "- [ ] Review newsletter archive",
    "",
    "## Notes",
    "Fictional demo schedule.",
    "",
    "## Related",
    options.related ?? "No related files.",
  ].join("\n");
}

function createEventBlock(
  title: string,
  fields: Record<string, string | undefined> = {},
) {
  const omitField = fields.omitField;
  const eventFields = {
    event_id: fields.event_id ?? "team-sync",
    start: fields.start ?? "2026-07-14T09:00:00-07:00",
    end: fields.end ?? "2026-07-14T09:30:00-07:00",
    category: fields.category ?? "work",
    source: fields.source ?? "demo",
    status: fields.status ?? "confirmed",
    all_day: fields.all_day ?? "false",
  };

  return [
    `### ${title}`,
    "",
    ...Object.entries(eventFields)
      .filter(([field]) => field !== omitField)
      .map(([field, value]) => `- ${field}: ${value}`),
  ].join("\n");
}

function createDashboardConfig() {
  return [
    "---",
    "schema_version: 1",
    "id: dashboard-configuration",
    "type: dashboard-config",
    "title: Dashboard Configuration",
    "status: active",
    "managed_by: human",
    "timezone: America/Los_Angeles",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T07:00:00-07:00",
    "---",
    "# Dashboard Configuration",
  ].join("\n");
}

function createDocument(id: string) {
  return [
    "---",
    "schema_version: 1",
    `id: ${id}`,
    "type: document",
    "title: Fixture Document",
    "status: active",
    "managed_by: shared",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T07:00:00-07:00",
    "---",
    "# Fixture Document",
  ].join("\n");
}
