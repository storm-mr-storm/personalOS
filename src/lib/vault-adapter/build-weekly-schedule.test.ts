import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  buildAndWriteWeeklySchedule,
  buildWeeklySchedule,
} from "./build-weekly-schedule";
import { VaultAdapterError } from "./errors";

const testNow = new Date("2026-07-14T15:00:00.000Z");
const weeklyPath = "02 Daily/Weeks/2026-W29.md";

test("builds a valid weekly schedule", async () => {
  await withFixtureVault(
    {
      [weeklyPath]: createWeeklySchedule(),
      "Related.md": createDocument("related"),
    },
    async (vaultPath) => {
      const result = await buildWeeklySchedule({
        vaultPath,
        date: "2026-07-14",
        now: testNow,
      });

      assert.equal(result.selectedIsoWeek, "2026-W29");
      assert.equal(result.sourceFile, weeklyPath);
      assert.equal(result.state.weeklySchedule.week, "2026-W29");
      assert.equal(result.state.weeklySchedule.events.length, 1);
      assert.equal(result.state.weeklySchedule.unscheduledPriorities.length, 1);
      assert.deepEqual(result.state.warnings, []);
    },
  );
});

test("selects the correct week from the requested date", async () => {
  await withFixtureVault(
    {
      [weeklyPath]: createWeeklySchedule(),
    },
    async (vaultPath) => {
      const result = await buildWeeklySchedule({
        vaultPath,
        date: "2026-07-19",
        now: testNow,
      });

      assert.equal(result.selectedIsoWeek, "2026-W29");
      assert.equal(result.sourceFile, weeklyPath);
    },
  );
});

test("fails when no weekly source exists", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    await assertAdapterError(
      () => buildWeeklySchedule({ vaultPath, date: "2026-07-14", now: testNow }),
      "WEEKLY_SOURCE_NOT_FOUND",
    );
  });
});

test("fails when multiple active weeks cover one date", async () => {
  await withFixtureVault(
    {
      [weeklyPath]: createWeeklySchedule(),
      "02 Daily/Weeks/Overlapping Week.md": createWeeklySchedule({
        id: "week-overlap",
        week: "2026-W29",
      }),
    },
    async (vaultPath) => {
      await assertAdapterError(
        () => buildWeeklySchedule({ vaultPath, date: "2026-07-14", now: testNow }),
        "MULTIPLE_WEEKLY_SOURCES",
      );
    },
  );
});

test("fails on invalid week range", async () => {
  await withFixtureVault(
    {
      [weeklyPath]: createWeeklySchedule({
        weekStart: "2026-07-19",
        weekEnd: "2026-07-13",
      }),
    },
    async (vaultPath) => {
      await assertAdapterError(
        () => buildWeeklySchedule({ vaultPath, date: "2026-07-14", now: testNow }),
        "WEEKLY_SOURCE_VALIDATION_FAILED",
      );
    },
  );
});

test("parses weekly events", async () => {
  const result = await buildWeeklyFixture({
    eventOverrides: {
      category: "focus",
      start: "2026-07-14T13:00:00-07:00",
      end: "2026-07-14T14:30:00-07:00",
      all_day: "false",
    },
  });
  const event = result.state.weeklySchedule.events[0];

  assert.equal(event.id, "team-sync-2026-07-14");
  assert.equal(event.eventId, "team-sync-2026-07-14");
  assert.equal(event.title, "Team Sync");
  assert.equal(event.start, "2026-07-14T13:00:00-07:00");
  assert.equal(event.end, "2026-07-14T14:30:00-07:00");
  assert.equal(event.date, "2026-07-14");
  assert.equal(event.day, "Tuesday");
  assert.equal(event.category, "focus");
  assert.equal(event.allDay, false);
});

test("parses optional event fields", async () => {
  const result = await buildWeeklyFixture({
    eventOverrides: {
      location: "Studio room",
      notes: "Bring the prototype notes.",
    },
  });
  const event = result.state.weeklySchedule.events[0];

  assert.equal(event.location, "Studio room");
  assert.equal(event.notes, "Bring the prototype notes.");
});

test("preserves cancelled events", async () => {
  const result = await buildWeeklyFixture({
    eventOverrides: {
      status: "cancelled",
    },
  });

  assert.equal(result.state.weeklySchedule.events[0].status, "cancelled");
});

test("prevents output when an event is invalid", async () => {
  await withFixtureVault(
    {
      [weeklyPath]: createWeeklySchedule({ omitEventField: "event_id" }),
    },
    async (vaultPath) => {
      await assertAdapterError(
        () => buildWeeklySchedule({ vaultPath, date: "2026-07-14", now: testNow }),
        "WEEKLY_SOURCE_VALIDATION_FAILED",
      );
    },
  );
});

test("parses weekly focus", async () => {
  const result = await buildWeeklyFixture({
    weeklyFocus: ["Resolve Q3 tradeoff", "Protect family time"],
  });

  assert.deepEqual(result.state.weeklySchedule.weeklyFocus, [
    "Resolve Q3 tradeoff",
    "Protect family time",
  ]);
});

test("parses unscheduled priorities", async () => {
  const result = await buildWeeklyFixture({
    priorities: ["- [ ] Review newsletter archive", "- [x] File notes"],
  });

  assert.deepEqual(
    result.state.weeklySchedule.unscheduledPriorities.map((priority) => ({
      title: priority.title,
      completed: priority.completed,
    })),
    [
      { title: "Review newsletter archive", completed: false },
      { title: "File notes", completed: true },
    ],
  );
});

test("uses deterministic unscheduled priority IDs", async () => {
  const first = await buildWeeklyFixture({
    priorities: ["- [ ] Review newsletter archive"],
  });
  const second = await buildWeeklyFixture({
    priorities: ["- [ ] Review newsletter archive"],
  });

  assert.equal(
    first.state.weeklySchedule.unscheduledPriorities[0].id,
    second.state.weeklySchedule.unscheduledPriorities[0].id,
  );
});

test("resolves related wiki-links", async () => {
  await withFixtureVault(
    {
      [weeklyPath]: createWeeklySchedule({
        eventOverrides: {
          related: "[[Related|Related Alias]]",
        },
        related: "- [[Related]]",
      }),
      "Related.md": createDocument("related"),
    },
    async (vaultPath) => {
      const result = await buildWeeklySchedule({
        vaultPath,
        date: "2026-07-14",
        now: testNow,
      });

      assert.deepEqual(result.state.weeklySchedule.events[0].related, [
        {
          target: "Related",
          alias: "Related Alias",
          resolvedPath: "Related.md",
          resolved: true,
        },
      ]);
      assert.deepEqual(result.state.weeklySchedule.related, [
        {
          target: "Related",
          resolvedPath: "Related.md",
          resolved: true,
        },
      ]);
    },
  );
});

test("ignores fenced code while parsing weekly content", async () => {
  const result = await buildWeeklyFixture({
    extraTuesdayContent: [
      "```markdown",
      "### Hidden Event",
      "- event_id: hidden-event",
      "- start: 2026-07-14T16:00:00-07:00",
      "- end: 2026-07-14T16:30:00-07:00",
      "- category: work",
      "- source: demo",
      "- status: confirmed",
      "- all_day: false",
      "```",
    ].join("\n"),
    priorities: [
      "```markdown",
      "- [ ] Hidden priority",
      "```",
      "- [ ] Visible priority",
    ],
  });

  assert.deepEqual(
    result.state.weeklySchedule.events.map((event) => event.title),
    ["Team Sync"],
  );
  assert.deepEqual(
    result.state.weeklySchedule.unscheduledPriorities.map(
      (priority) => priority.title,
    ),
    ["Visible priority"],
  );
});

test("leaves previous generated file untouched after failure", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    const outputPath = path.join(vaultPath, "..", "weekly-schedule.json");
    const previous = '{"previous":true}\n';

    await writeFile(outputPath, previous, "utf8");

    await assertAdapterError(
      () =>
        buildAndWriteWeeklySchedule({
          vaultPath,
          date: "2026-07-14",
          outputPath,
          now: testNow,
        }),
      "WEEKLY_SOURCE_NOT_FOUND",
    );

    assert.equal(await readFile(outputPath, "utf8"), previous);
  });
});

test("generated JSON contains no absolute vault path", async () => {
  await withFixtureVault(
    {
      [weeklyPath]: createWeeklySchedule(),
    },
    async (vaultPath) => {
      const outputPath = path.join(vaultPath, "..", "weekly-schedule.json");

      await buildAndWriteWeeklySchedule({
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

async function buildWeeklyFixture(
  options: Parameters<typeof createWeeklySchedule>[0] = {},
) {
  let result: Awaited<ReturnType<typeof buildWeeklySchedule>> | undefined;

  await withFixtureVault(
    {
      [weeklyPath]: createWeeklySchedule(options),
    },
    async (vaultPath) => {
      result = await buildWeeklySchedule({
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
  const vaultPath = await mkdtemp(path.join(tmpdir(), "vault-week-adapter-"));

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

function createWeeklySchedule(
  options: {
    id?: string;
    week?: string;
    weekStart?: string;
    weekEnd?: string;
    eventOverrides?: Partial<Record<string, string>>;
    omitEventField?: string;
    weeklyFocus?: string[];
    priorities?: string[];
    related?: string;
    extraTuesdayContent?: string;
  } = {},
) {
  const id = options.id ?? "week-2026-w29";
  const week = options.week ?? "2026-W29";
  const weekStart = options.weekStart ?? "2026-07-13";
  const weekEnd = options.weekEnd ?? "2026-07-19";

  return [
    "---",
    "schema_version: 1",
    `id: ${id}`,
    "type: weekly-schedule",
    "title: July 13-19, 2026",
    `week: ${week}`,
    `week_start: ${weekStart}`,
    `week_end: ${weekEnd}`,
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
    ...(options.weeklyFocus ?? ["Resolve Q3 tradeoff"]).map(
      (item) => `- ${item}`,
    ),
    "",
    "## Monday",
    "No events.",
    "",
    "## Tuesday",
    "",
    "### Team Sync",
    "",
    createEventFields(options),
    "",
    options.extraTuesdayContent ?? "",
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
    ...(options.priorities ?? ["- [ ] Review newsletter archive"]),
    "",
    "## Notes",
    "Fictional demo schedule.",
    "",
    "## Related",
    options.related ?? "No related files.",
  ].join("\n");
}

function createEventFields(options: {
  eventOverrides?: Partial<Record<string, string>>;
  omitEventField?: string;
}) {
  const event = {
    event_id: "team-sync-2026-07-14",
    start: "2026-07-14T09:00:00-07:00",
    end: "2026-07-14T09:30:00-07:00",
    category: "work",
    source: "demo",
    status: "confirmed",
    all_day: "false",
    related: "[[Related]]",
    ...options.eventOverrides,
  };

  return Object.entries(event)
    .filter(([field]) => field !== options.omitEventField)
    .map(([field, value]) => `- ${field}: ${value}`)
    .join("\n");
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
