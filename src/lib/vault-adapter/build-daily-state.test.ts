import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  buildAndWriteDailyState,
  buildDailyState,
} from "./build-daily-state";
import { VaultAdapterError } from "./errors";
import type { DailySnapshotOutput } from "./types";

const testNow = new Date("2026-07-14T15:00:00.000Z");

test("builds a valid daily snapshot state", async () => {
  await withFixtureVault(
    {
      "02 Daily/2026-07-14.md": createDailySnapshot(),
    },
    async (vaultPath) => {
      const result = await buildDailyState({
        vaultPath,
        date: "2026-07-14",
        now: testNow,
      });

      assert.equal(result.requestedDate, "2026-07-14");
      assert.equal(result.sourceFile, "02 Daily/2026-07-14.md");
      assert.equal(result.state.schemaVersion, 1);
      assert.equal(result.state.generatedAt, testNow.toISOString());
      assert.equal(result.state.daily.date, "2026-07-14");
      assert.equal(result.state.daily.chiefOfStaffBrief, "Brief for the day.");
      assert.deepEqual(result.state.warnings, []);
    },
  );
});

test("fails when the requested daily file is missing", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    await assertAdapterError(
      () => buildDailyState({ vaultPath, date: "2026-07-14", now: testNow }),
      "DAILY_SOURCE_MISSING",
    );
  });
});

test("fails when frontmatter date does not match requested date", async () => {
  await withFixtureVault(
    {
      "02 Daily/2026-07-14.md": createDailySnapshot({
        frontmatterDate: "2026-07-13",
      }),
    },
    async (vaultPath) => {
      await assertAdapterError(
        () => buildDailyState({ vaultPath, date: "2026-07-14", now: testNow }),
        "DAILY_DATE_MISMATCH",
      );
    },
  );
});

test("fails when a required daily section is missing", async () => {
  await withFixtureVault(
    {
      "02 Daily/2026-07-14.md": createDailySnapshot({ omitSection: "Attention" }),
    },
    async (vaultPath) => {
      await assertAdapterError(
        () => buildDailyState({ vaultPath, date: "2026-07-14", now: testNow }),
        "DAILY_SOURCE_VALIDATION_FAILED",
      );
    },
  );
});

test("warns when the chief of staff brief is empty", async () => {
  await withFixtureVault(
    {
      "02 Daily/2026-07-14.md": createDailySnapshot({
        sectionOverrides: { "Chief of Staff Brief": "" },
      }),
    },
    async (vaultPath) => {
      const result = await buildDailyState({
        vaultPath,
        date: "2026-07-14",
        now: testNow,
      });

      assert.deepEqual(
        result.state.warnings.map((warning) => warning.code),
        ["EMPTY_CHIEF_OF_STAFF_BRIEF", "EMPTY_SECTION"],
      );
    },
  );
});

test("parses work tasks", async () => {
  const state = await buildStateFromDaily(
    createDailySnapshot({
      sectionOverrides: {
        "Work Tasks": ["- [ ] Draft roadmap", "- [ ] Review prototype"].join("\n"),
      },
    }),
  );

  assert.deepEqual(
    state.daily.workTasks.map((task) => task.title),
    ["Draft roadmap", "Review prototype"],
  );
  assert.deepEqual(
    state.daily.workTasks.map((task) => task.category),
    ["work", "work"],
  );
});

test("parses personal tasks", async () => {
  const state = await buildStateFromDaily(
    createDailySnapshot({
      sectionOverrides: {
        "Personal Tasks": ["- [ ] Water plants", "- [ ] Buy groceries"].join("\n"),
      },
    }),
  );

  assert.deepEqual(
    state.daily.personalTasks.map((task) => task.title),
    ["Water plants", "Buy groceries"],
  );
  assert.deepEqual(
    state.daily.personalTasks.map((task) => task.category),
    ["personal", "personal"],
  );
});

test("parses completed checkboxes", async () => {
  const state = await buildStateFromDaily(
    createDailySnapshot({
      sectionOverrides: {
        "Work Tasks": ["- [x] Sent notes", "- [X] Filed update"].join("\n"),
      },
    }),
  );

  assert.deepEqual(
    state.daily.workTasks.map((task) => task.completed),
    [true, true],
  );
});

test("uses deterministic task IDs", async () => {
  const daily = createDailySnapshot({
    sectionOverrides: {
      "Work Tasks": "- [ ] Draft roadmap",
    },
  });
  const first = await buildStateFromDaily(daily);
  const second = await buildStateFromDaily(daily);

  assert.equal(first.daily.workTasks[0].id, second.daily.workTasks[0].id);
});

test("warns and suffixes duplicate task labels", async () => {
  const state = await buildStateFromDaily(
    createDailySnapshot({
      sectionOverrides: {
        "Work Tasks": ["- [ ] Draft roadmap", "- [ ] Draft roadmap"].join("\n"),
      },
    }),
  );

  assert.match(state.daily.workTasks[1].id, /-2$/);
  assert.equal(
    state.warnings.some((warning) => warning.code === "DUPLICATE_TASK_TITLE"),
    true,
  );
});

test("normalizes valid 12-hour schedule times", async () => {
  const state = await buildStateFromDaily(
    createDailySnapshot({
      sectionOverrides: {
        Schedule: [
          "- 12:05 AM \u2014 Early focus",
          "- 12:30 PM \u2014 Lunch",
        ].join("\n"),
      },
    }),
  );

  assert.deepEqual(
    state.daily.dailySchedule.map((item) => item.startTime),
    ["00:05", "12:30"],
  );
});

test("parses schedule rows with an em dash separator", async () => {
  const state = await buildStateFromDaily(
    createDailySnapshot({
      sectionOverrides: { Schedule: "- 9:00 AM \u2014 Team Sync" },
    }),
  );

  assert.equal(state.daily.dailySchedule[0].title, "Team Sync");
  assert.equal(state.daily.dailySchedule[0].startTime, "09:00");
});

test("parses schedule rows with a hyphen separator", async () => {
  const state = await buildStateFromDaily(
    createDailySnapshot({
      sectionOverrides: { Schedule: "- 9:00 AM - Team Sync" },
    }),
  );

  assert.equal(state.daily.dailySchedule[0].title, "Team Sync");
  assert.equal(state.daily.dailySchedule[0].startTime, "09:00");
});

test("warns for invalid schedule rows and keeps valid rows", async () => {
  const state = await buildStateFromDaily(
    createDailySnapshot({
      sectionOverrides: {
        Schedule: ["- 9:00 AM - Team Sync", "- 25:99 - Broken"].join("\n"),
      },
    }),
  );

  assert.equal(state.daily.dailySchedule.length, 1);
  assert.equal(
    state.warnings.some(
      (warning) => warning.code === "INVALID_DAILY_SCHEDULE_ROW",
    ),
    true,
  );
});

test("parses focus list items", async () => {
  const state = await buildStateFromDaily(
    createDailySnapshot({
      sectionOverrides: {
        Focus: ["- Morning focus", "- Afternoon focus"].join("\n"),
      },
    }),
  );

  assert.deepEqual(state.daily.focus, ["Morning focus", "Afternoon focus"]);
});

test("parses attention list items", async () => {
  const state = await buildStateFromDaily(
    createDailySnapshot({
      sectionOverrides: {
        Attention: ["- Risk one", "- Risk two"].join("\n"),
      },
    }),
  );

  assert.deepEqual(state.daily.attention, ["Risk one", "Risk two"]);
});

test("parses resolved related wiki-links", async () => {
  await withFixtureVault(
    {
      "02 Daily/2026-07-14.md": createDailySnapshot({
        sectionOverrides: { Related: "- [[Projects/Launch|Launch]]" },
      }),
      "Projects/Launch.md": createDocument("launch"),
    },
    async (vaultPath) => {
      const result = await buildDailyState({
        vaultPath,
        date: "2026-07-14",
        now: testNow,
      });

      assert.deepEqual(result.state.daily.related, [
        {
          target: "Projects/Launch",
          alias: "Launch",
          resolvedPath: "Projects/Launch.md",
          resolved: true,
        },
      ]);
    },
  );
});

test("warns for broken related wiki-links", async () => {
  const state = await buildStateFromDaily(
    createDailySnapshot({
      sectionOverrides: { Related: "- [[Missing Target]]" },
    }),
  );

  assert.deepEqual(state.daily.related, [
    {
      target: "Missing Target",
      resolved: false,
    },
  ]);
  assert.equal(
    state.warnings.some((warning) => warning.code === "BROKEN_RELATED_WIKI_LINK"),
    true,
  );
});

test("ignores fenced code while parsing daily sections", async () => {
  const state = await buildStateFromDaily(
    createDailySnapshot({
      sectionOverrides: {
        "Work Tasks": [
          "```markdown",
          "- [ ] Hidden task",
          "```",
          "- [ ] Visible task",
        ].join("\n"),
        Schedule: [
          "```markdown",
          "- 8:00 AM - Hidden Event",
          "```",
          "- 9:00 AM - Visible Event",
        ].join("\n"),
      },
    }),
  );

  assert.deepEqual(
    state.daily.workTasks.map((task) => task.title),
    ["Visible task"],
  );
  assert.deepEqual(
    state.daily.dailySchedule.map((item) => item.title),
    ["Visible Event"],
  );
});

test("leaves previous generated file untouched after failure", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    const outputPath = path.join(vaultPath, "..", "daily-snapshot.json");
    const previous = '{"previous":true}\n';

    await writeFile(outputPath, previous, "utf8");

    await assertAdapterError(
      () =>
        buildAndWriteDailyState({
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

async function buildStateFromDaily(markdown: string) {
  let state: DailySnapshotOutput | undefined;

  await withFixtureVault(
    {
      "02 Daily/2026-07-14.md": markdown,
    },
    async (vaultPath) => {
      const result = await buildDailyState({
        vaultPath,
        date: "2026-07-14",
        now: testNow,
      });

      state = result.state;
    },
  );

  if (!state) throw new Error("Fixture callback did not build state");

  return state;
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
  const vaultPath = await mkdtemp(path.join(tmpdir(), "vault-adapter-"));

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
    frontmatterDate?: string;
    omitSection?: string;
    sectionOverrides?: Record<string, string>;
  } = {},
) {
  const sections: Record<string, string> = {
    "Chief of Staff Brief": "Brief for the day.",
    Focus: "- Morning focus\n- Afternoon focus",
    "Work Tasks": "- [ ] Review onboarding prototype",
    "Personal Tasks": "- [ ] Water plants",
    Schedule: "- 9:00 AM \u2014 Team Sync",
    Attention: "- Protect focus time",
    Related: "No related files.",
    ...options.sectionOverrides,
  };
  const body = Object.entries(sections)
    .filter(([heading]) => heading !== options.omitSection)
    .flatMap(([heading, content]) => [`## ${heading}`, "", content, ""])
    .join("\n");

  return [
    "---",
    "schema_version: 1",
    "id: daily-2026-07-14",
    "type: daily-snapshot",
    "title: July 14, 2026",
    `date: ${options.frontmatterDate ?? "2026-07-14"}`,
    "status: active",
    "managed_by: agent",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T07:00:00-07:00",
    "---",
    "# July 14, 2026",
    "",
    body,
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
