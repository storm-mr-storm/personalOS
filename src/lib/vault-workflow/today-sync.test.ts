import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  syncDashboardData,
  DashboardSyncError,
  formatDashboardSyncSuccess,
} from "./dashboard-sync";
import {
  createDebouncedDashboardSync,
  getDashboardSyncScopesForPath,
} from "./dashboard-watch";
import { getObsidianDevEnvironment } from "./dev-environment";
import { syncFinanceData, FinanceSyncError } from "./finance-sync";
import { syncFitnessData, FitnessSyncError } from "./fitness-sync";
import { syncGoalsData, GoalsSyncError } from "./goals-sync";
import { syncTodayData, TodaySyncError } from "./today-sync";
import {
  createDebouncedTodaySync,
  isRelevantTodaySourcePath,
} from "./today-watch";
import { syncWorkData, WorkSyncError } from "./work-sync";

const testNow = new Date("2026-07-14T15:00:00.000Z");
const dailyPath = "02 Daily/2026-07-14.md";
const weeklyPath = "02 Daily/Weeks/2026-W29.md";
const fullTimePath = "03 Work/Full-Time Job.md";
const sideHustlePath = "03 Work/Side Hustle.md";
const meetingPath = "03 Work/Meeting Notes/Product Leadership Sync.md";
const documentPath = "03 Work/Documents/Q3 Product Roadmap.md";
const workoutPath = "04 Fitness/Current Workout.md";
const nutritionPath = "04 Fitness/Nutrition.md";
const newsBriefingPath = "05 Finance/News Briefing.md";
const marketsPath = "05 Finance/Markets.md";
const quarterlyGoalPath = "06 Goals/Quarterly/Launch Digital Product.md";
const lifeGoalPath = "06 Goals/Life/Dream Sports Car.md";

test("sync stops after validation errors", async () => {
  await withFixtureVault(
    {
      [dailyPath]: createDailySnapshot(),
      [weeklyPath]: createWeeklySchedule({ omitEventField: "event_id" }),
      "00 System/Dashboard Configuration.md": createDashboardConfig(),
    },
    async (vaultPath, outputDirectory) => {
      await assert.rejects(
        () =>
          syncTodayData({
            vaultPath,
            outputDirectory,
            date: "2026-07-14",
            now: testNow,
          }),
        (error) =>
          error instanceof TodaySyncError &&
          error.code === "VAULT_VALIDATION_FAILED",
      );
    },
  );
});

test("sync produces Today state when valid", async () => {
  await withFixtureVault(
    {
      [dailyPath]: createDailySnapshot(),
      [weeklyPath]: createWeeklySchedule(),
      "00 System/Dashboard Configuration.md": createDashboardConfig(),
    },
    async (vaultPath, outputDirectory) => {
      const result = await syncTodayData({
        vaultPath,
        outputDirectory,
        date: "2026-07-14",
        now: testNow,
      });
      const todayOutput = JSON.parse(
        await readFile(path.join(outputDirectory, "today-dashboard-state.json"), "utf8"),
      );

      assert.equal(result.requestedDate, "2026-07-14");
      assert.equal(result.today.state.today.tasks.work.total, 1);
      assert.equal(todayOutput.today.calendar.eventCount, 1);
    },
  );
});

test("Work sync produces Work state when valid", async () => {
  await withFixtureVault(
    createWorkFixtureFiles(),
    async (vaultPath, outputDirectory) => {
      const result = await syncWorkData({
        vaultPath,
        outputDirectory,
        now: testNow,
      });
      const workOutput = JSON.parse(
        await readFile(
          path.join(outputDirectory, "work-dashboard-state.json"),
          "utf8",
        ),
      );

      assert.equal(result.work.state.work.profiles.length, 2);
      assert.equal(workOutput.work.fullTime.title, "Senior Product Designer");
      assert.equal(workOutput.work.recentFiles.length > 0, true);
    },
  );
});

test("Work sync stops after validation errors", async () => {
  await withFixtureVault(
    {
      ...createWorkFixtureFiles(),
      "Broken.md": createMarkdownFile({
        id: "broken-record",
        type: "mystery-record",
      }),
    },
    async (vaultPath, outputDirectory) => {
      await assert.rejects(
        () =>
          syncWorkData({
            vaultPath,
            outputDirectory,
            now: testNow,
          }),
        (error) =>
          error instanceof WorkSyncError &&
          error.code === "VAULT_VALIDATION_FAILED",
      );
    },
  );
});

test("Fitness sync produces Fitness state when valid", async () => {
  await withFixtureVault(
    createFitnessFixtureFiles(),
    async (vaultPath, outputDirectory) => {
      const result = await syncFitnessData({
        vaultPath,
        outputDirectory,
        now: testNow,
      });
      const fitnessOutput = JSON.parse(
        await readFile(
          path.join(outputDirectory, "fitness-dashboard-state.json"),
          "utf8",
        ),
      );

      assert.equal(result.fitness.state.fitness.workout.title, "Upper-Body Strength");
      assert.equal(result.fitness.state.fitness.workout.totalSteps, 2);
      assert.equal(result.fitness.state.fitness.nutrition.totalTasks, 2);
      assert.equal(fitnessOutput.fitness.nutrition.metrics.length, 4);
    },
  );
});

test("Fitness sync stops after validation errors", async () => {
  await withFixtureVault(
    {
      ...createFitnessFixtureFiles(),
      "Broken.md": createMarkdownFile({
        id: "broken-record",
        type: "mystery-record",
      }),
    },
    async (vaultPath, outputDirectory) => {
      await assert.rejects(
        () =>
          syncFitnessData({
            vaultPath,
            outputDirectory,
            now: testNow,
          }),
        (error) =>
          error instanceof FitnessSyncError &&
          error.code === "VAULT_VALIDATION_FAILED",
      );
    },
  );
});

test("Fitness sync preserves previous output after failure", async () => {
  await withFixtureVault(
    createFitnessFixtureFiles(),
    async (vaultPath, outputDirectory) => {
      await syncFitnessData({
        vaultPath,
        outputDirectory,
        now: testNow,
      });

      const outputPath = path.join(
        outputDirectory,
        "fitness-dashboard-state.json",
      );
      const before = await readFile(outputPath, "utf8");

      await writeFixtureFile(
        vaultPath,
        workoutPath,
        createWorkoutPlan({ durationMinutes: -5 }),
      );

      await assert.rejects(
        () =>
          syncFitnessData({
            vaultPath,
            outputDirectory,
            now: testNow,
          }),
        FitnessSyncError,
      );

      const after = await readFile(outputPath, "utf8");

      assert.equal(after, before);
    },
  );
});

test("Goals sync produces Goals state when valid", async () => {
  await withFixtureVault(
    createGoalsFixtureFiles(),
    async (vaultPath, outputDirectory) => {
      const result = await syncGoalsData({
        vaultPath,
        outputDirectory,
        now: testNow,
      });
      const goalsOutput = JSON.parse(
        await readFile(
          path.join(outputDirectory, "goals-dashboard-state.json"),
          "utf8",
        ),
      );

      assert.equal(result.goals.activeQuarterlyGoals, 1);
      assert.equal(result.goals.featuredQuarterlyGoals, 1);
      assert.equal(result.goals.activeLifeGoals, 1);
      assert.deepEqual(result.goals.lifeGoalCategories, ["lifestyle"]);
      assert.equal(goalsOutput.goals.featuredQuarterlyGoals.length, 1);
    },
  );
});

test("Goals sync stops after validation errors", async () => {
  await withFixtureVault(
    {
      ...createGoalsFixtureFiles(),
      "Broken.md": createMarkdownFile({
        id: "broken-record",
        type: "mystery-record",
      }),
    },
    async (vaultPath, outputDirectory) => {
      await assert.rejects(
        () =>
          syncGoalsData({
            vaultPath,
            outputDirectory,
            now: testNow,
          }),
        (error) =>
          error instanceof GoalsSyncError &&
          error.code === "VAULT_VALIDATION_FAILED",
      );
    },
  );
});

test("Goals sync preserves previous output after failure", async () => {
  await withFixtureVault(
    createGoalsFixtureFiles(),
    async (vaultPath, outputDirectory) => {
      await syncGoalsData({
        vaultPath,
        outputDirectory,
        now: testNow,
      });

      const outputPath = path.join(
        outputDirectory,
        "goals-dashboard-state.json",
      );
      const before = await readFile(outputPath, "utf8");

      await writeFixtureFile(
        vaultPath,
        quarterlyGoalPath,
        createQuarterlyGoal({ progress: 150 }),
      );

      await assert.rejects(
        () =>
          syncGoalsData({
            vaultPath,
            outputDirectory,
            now: testNow,
          }),
        GoalsSyncError,
      );

      const after = await readFile(outputPath, "utf8");

      assert.equal(after, before);
    },
  );
});

test("Finance sync produces Finance state when valid", async () => {
  await withFixtureVault(
    createFinanceFixtureFiles(),
    async (vaultPath, outputDirectory) => {
      const result = await syncFinanceData({
        vaultPath,
        outputDirectory,
        now: testNow,
      });
      const financeOutput = JSON.parse(
        await readFile(
          path.join(outputDirectory, "finance-dashboard-state.json"),
          "utf8",
        ),
      );

      assert.equal(result.finance.storyCountByCategory.finance, 1);
      assert.equal(result.finance.storyCountByCategory.tech, 1);
      assert.equal(result.finance.storyCountByCategory.politics, 1);
      assert.equal(result.finance.assetCountByCategory.market, 2);
      assert.equal(result.finance.assetCountByCategory.crypto, 2);
      assert.equal(
        financeOutput.finance.news.storiesByCategory.finance[0].headline,
        "Regional banks test calmer deposit messaging",
      );
    },
  );
});

test("Finance sync stops after validation errors", async () => {
  await withFixtureVault(
    {
      ...createFinanceFixtureFiles(),
      "Broken.md": createMarkdownFile({
        id: "broken-record",
        type: "mystery-record",
      }),
    },
    async (vaultPath, outputDirectory) => {
      await assert.rejects(
        () =>
          syncFinanceData({
            vaultPath,
            outputDirectory,
            now: testNow,
          }),
        (error) =>
          error instanceof FinanceSyncError &&
          error.code === "VAULT_VALIDATION_FAILED",
      );
    },
  );
});

test("Finance sync preserves previous output after failure", async () => {
  await withFixtureVault(
    createFinanceFixtureFiles(),
    async (vaultPath, outputDirectory) => {
      await syncFinanceData({
        vaultPath,
        outputDirectory,
        now: testNow,
      });

      const outputPath = path.join(
        outputDirectory,
        "finance-dashboard-state.json",
      );
      const before = await readFile(outputPath, "utf8");

      await writeFixtureFile(
        vaultPath,
        marketsPath,
        createMarkets({ includePersonalAccountField: true }),
      );

      await assert.rejects(
        () =>
          syncFinanceData({
            vaultPath,
            outputDirectory,
            now: testNow,
          }),
        FinanceSyncError,
      );

      const after = await readFile(outputPath, "utf8");

      assert.equal(after, before);
    },
  );
});

test("dashboard sync builds Today, Work, Fitness, Goals, and Finance", async () => {
  await withFixtureVault(
    createDashboardFixtureFiles(),
    async (vaultPath, outputDirectory) => {
      const result = await syncDashboardData({
        vaultPath,
        outputDirectory,
        date: "2026-07-14",
        now: testNow,
      });

      assert.equal(result.validation.summary.errors, 0);
      assert.equal(result.today?.today.state.today.tasks.work.total, 1);
      assert.equal(result.work?.work.state.work.profiles.length, 2);
      assert.equal(result.fitness?.fitness.state.fitness.workout.totalSteps, 2);
      assert.equal(result.goals?.goals.activeQuarterlyGoals, 1);
      assert.equal(result.goals?.goals.featuredQuarterlyGoals, 1);
      assert.equal(result.goals?.goals.activeLifeGoals, 1);
      assert.equal(result.finance?.finance.storyCountByCategory.finance, 1);
      assert.equal(result.finance?.finance.assetCountByCategory.market, 2);
      await readFile(
        path.join(outputDirectory, "today-dashboard-state.json"),
        "utf8",
      );
      await readFile(
        path.join(outputDirectory, "work-dashboard-state.json"),
        "utf8",
      );
      await readFile(
        path.join(outputDirectory, "fitness-dashboard-state.json"),
        "utf8",
      );
      await readFile(
        path.join(outputDirectory, "goals-dashboard-state.json"),
        "utf8",
      );
      await readFile(
        path.join(outputDirectory, "finance-dashboard-state.json"),
        "utf8",
      );
    },
  );
});

test("watcher filters relevant Today files", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.equal(
      isRelevantTodaySourcePath(vaultPath, path.join(vaultPath, dailyPath)),
      true,
    );
    assert.equal(
      isRelevantTodaySourcePath(vaultPath, path.join(vaultPath, weeklyPath)),
      true,
    );
    assert.equal(
      isRelevantTodaySourcePath(
        vaultPath,
        path.join(vaultPath, "00 System/Dashboard Configuration.md"),
      ),
      true,
    );
    assert.equal(
      isRelevantTodaySourcePath(vaultPath, path.join(vaultPath, "03 Work/A.md")),
      false,
    );
    assert.equal(
      isRelevantTodaySourcePath(vaultPath, path.join(vaultPath, "02 Daily/.DS_Store")),
      false,
    );
  });
});

test("dashboard watcher maps Today-only changes to Today", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.deepEqual(
      getDashboardSyncScopesForPath(vaultPath, path.join(vaultPath, dailyPath)),
      ["today"],
    );
  });
});

test("dashboard watcher maps Work-only changes to Work", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.deepEqual(
      getDashboardSyncScopesForPath(vaultPath, path.join(vaultPath, fullTimePath)),
      ["work"],
    );
  });
});

test("dashboard watcher maps Fitness-only changes to Fitness", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.deepEqual(
      getDashboardSyncScopesForPath(vaultPath, path.join(vaultPath, workoutPath)),
      ["fitness"],
    );
  });
});

test("dashboard watcher maps Goals-only changes to Goals", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.deepEqual(
      getDashboardSyncScopesForPath(
        vaultPath,
        path.join(vaultPath, quarterlyGoalPath),
      ),
      ["goals"],
    );
  });
});

test("dashboard watcher maps Finance-only changes to Finance", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.deepEqual(
      getDashboardSyncScopesForPath(
        vaultPath,
        path.join(vaultPath, newsBriefingPath),
      ),
      ["finance"],
    );
    assert.deepEqual(
      getDashboardSyncScopesForPath(vaultPath, path.join(vaultPath, marketsPath)),
      ["finance"],
    );
  });
});

test("dashboard watcher maps Today-only changes without Goals", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.deepEqual(
      getDashboardSyncScopesForPath(vaultPath, path.join(vaultPath, dailyPath)),
      ["today"],
    );
  });
});

test("dashboard watcher maps Today-only changes without Finance", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.deepEqual(
      getDashboardSyncScopesForPath(vaultPath, path.join(vaultPath, dailyPath)),
      ["today"],
    );
  });
});

test("dashboard watcher maps Work-only changes without Goals", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.deepEqual(
      getDashboardSyncScopesForPath(
        vaultPath,
        path.join(vaultPath, meetingPath),
      ),
      ["work"],
    );
  });
});

test("dashboard watcher maps Work-only changes without Finance", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.deepEqual(
      getDashboardSyncScopesForPath(
        vaultPath,
        path.join(vaultPath, meetingPath),
      ),
      ["work"],
    );
  });
});

test("dashboard watcher maps Fitness-only changes without Goals", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.deepEqual(
      getDashboardSyncScopesForPath(
        vaultPath,
        path.join(vaultPath, nutritionPath),
      ),
      ["fitness"],
    );
  });
});

test("dashboard watcher maps Fitness-only changes without Finance", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.deepEqual(
      getDashboardSyncScopesForPath(
        vaultPath,
        path.join(vaultPath, nutritionPath),
      ),
      ["fitness"],
    );
  });
});

test("dashboard watcher maps Goals-only changes without Finance", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.deepEqual(
      getDashboardSyncScopesForPath(
        vaultPath,
        path.join(vaultPath, lifeGoalPath),
      ),
      ["goals"],
    );
  });
});

test("dashboard watcher maps configuration changes to all sections", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.deepEqual(
      getDashboardSyncScopesForPath(
        vaultPath,
        path.join(vaultPath, "00 System/Dashboard Configuration.md"),
      ),
      ["today", "work", "fitness", "goals", "finance"],
    );
  });
});

test("dashboard watcher ignores unrelated changes", async () => {
  await withFixtureVault({}, async (vaultPath) => {
    assert.deepEqual(
      getDashboardSyncScopesForPath(
        vaultPath,
        path.join(vaultPath, "01 Inbox/Inbox.md"),
      ),
      [],
    );
  });
});

test("watcher debounces rapid changes", async () => {
  let calls = 0;
  const debounced = createDebouncedTodaySync({
    debounceMs: 15,
    sync: async () => {
      calls += 1;
    },
  });

  debounced.trigger();
  debounced.trigger();
  debounced.trigger();
  await delay(60);
  debounced.close();

  assert.equal(calls, 1);
});

test("dashboard watcher debounces rapid changes", async () => {
  const calls: string[] = [];
  const debounced = createDebouncedDashboardSync({
    debounceMs: 15,
    sync: async (scopes) => {
      calls.push(scopes.join(","));
    },
  });

  debounced.trigger(["today"]);
  debounced.trigger(["work"]);
  debounced.trigger(["today"]);
  await delay(60);
  debounced.close();

  assert.deepEqual(calls, ["today,work"]);
});

test("dashboard watcher rebuilds each affected source group once", async () => {
  const calls: string[] = [];
  const debounced = createDebouncedDashboardSync({
    debounceMs: 15,
    sync: async (scopes) => {
      calls.push(scopes.join(","));
    },
  });

  debounced.trigger(["today"]);
  debounced.trigger(["fitness"]);
  debounced.trigger(["work"]);
  debounced.trigger(["fitness"]);
  await delay(60);
  debounced.close();

  assert.deepEqual(calls, ["today,work,fitness"]);
});

test("dashboard watcher rebuilds multiple affected groups including Goals once", async () => {
  const calls: string[] = [];
  const debounced = createDebouncedDashboardSync({
    debounceMs: 15,
    sync: async (scopes) => {
      calls.push(scopes.join(","));
    },
  });

  debounced.trigger(["goals"]);
  debounced.trigger(["today"]);
  debounced.trigger(["goals"]);
  debounced.trigger(["work"]);
  await delay(60);
  debounced.close();

  assert.deepEqual(calls, ["today,work,goals"]);
});

test("dashboard watcher rebuilds multiple affected groups including Finance once", async () => {
  const calls: string[] = [];
  const debounced = createDebouncedDashboardSync({
    debounceMs: 15,
    sync: async (scopes) => {
      calls.push(scopes.join(","));
    },
  });

  debounced.trigger(["finance"]);
  debounced.trigger(["today"]);
  debounced.trigger(["finance"]);
  debounced.trigger(["goals"]);
  await delay(60);
  debounced.close();

  assert.deepEqual(calls, ["today,goals,finance"]);
});

test("dashboard watcher debounces rapid Fitness saves", async () => {
  const calls: string[] = [];
  const debounced = createDebouncedDashboardSync({
    debounceMs: 15,
    sync: async (scopes) => {
      calls.push(scopes.join(","));
    },
  });

  debounced.trigger(["fitness"]);
  debounced.trigger(["fitness"]);
  debounced.trigger(["fitness"]);
  await delay(60);
  debounced.close();

  assert.deepEqual(calls, ["fitness"]);
});

test("dashboard watcher debounces rapid Goals saves", async () => {
  const calls: string[] = [];
  const debounced = createDebouncedDashboardSync({
    debounceMs: 15,
    sync: async (scopes) => {
      calls.push(scopes.join(","));
    },
  });

  debounced.trigger(["goals"]);
  debounced.trigger(["goals"]);
  debounced.trigger(["goals"]);
  await delay(60);
  debounced.close();

  assert.deepEqual(calls, ["goals"]);
});

test("dashboard watcher debounces rapid Finance saves", async () => {
  const calls: string[] = [];
  const debounced = createDebouncedDashboardSync({
    debounceMs: 15,
    sync: async (scopes) => {
      calls.push(scopes.join(","));
    },
  });

  debounced.trigger(["finance"]);
  debounced.trigger(["finance"]);
  debounced.trigger(["finance"]);
  await delay(60);
  debounced.close();

  assert.deepEqual(calls, ["finance"]);
});

test("watcher preserves previous output after failure", async () => {
  await withFixtureVault(
    {
      [dailyPath]: createDailySnapshot(),
      [weeklyPath]: createWeeklySchedule(),
      "00 System/Dashboard Configuration.md": createDashboardConfig(),
    },
    async (vaultPath, outputDirectory) => {
      await syncTodayData({
        vaultPath,
        outputDirectory,
        date: "2026-07-14",
        now: testNow,
      });

      const outputPath = path.join(outputDirectory, "today-dashboard-state.json");
      const before = await readFile(outputPath, "utf8");

      await writeFixtureFile(vaultPath, dailyPath, createInvalidDailySnapshot());

      await assert.rejects(
        () =>
          syncTodayData({
            vaultPath,
            outputDirectory,
            date: "2026-07-14",
            now: testNow,
          }),
        TodaySyncError,
      );

      const after = await readFile(outputPath, "utf8");

      assert.equal(after, before);
    },
  );
});

test("dashboard sync preserves previous output after build failure", async () => {
  await withFixtureVault(
    createDashboardFixtureFiles(),
    async (vaultPath, outputDirectory) => {
      await syncDashboardData({
        vaultPath,
        outputDirectory,
        date: "2026-07-14",
        now: testNow,
      });

      const workOutputPath = path.join(
        outputDirectory,
        "work-dashboard-state.json",
      );
      const before = await readFile(workOutputPath, "utf8");

      await writeFixtureFile(
        vaultPath,
        fullTimePath,
        createWorkProfile("full-time", {
          areas: [createWorkArea("Product Leadership", ["Define roadmap"], "120")],
        }),
      );

      await assert.rejects(
        () =>
          syncDashboardData({
            vaultPath,
            outputDirectory,
            date: "2026-07-14",
            now: testNow,
          }),
        DashboardSyncError,
      );

      const after = await readFile(workOutputPath, "utf8");

      assert.equal(after, before);
    },
  );
});

test("dashboard sync summary includes Fitness, Goals, and Finance details", async () => {
  await withFixtureVault(
    createDashboardFixtureFiles(),
    async (vaultPath, outputDirectory) => {
      const result = await syncDashboardData({
        vaultPath,
        outputDirectory,
        date: "2026-07-14",
        now: testNow,
      });
      const summary = formatDashboardSyncSuccess(result);

      assert.match(summary, /Today date: 2026-07-14/);
      assert.match(summary, /Work tasks: 1/);
      assert.match(summary, /Personal tasks: 1/);
      assert.match(summary, /Weekly events: 1/);
      assert.match(summary, /Work profiles: 2/);
      assert.match(summary, /Recent Work files: 2/);
      assert.match(summary, /Workout title: Upper-Body Strength/);
      assert.match(summary, /Workout steps: 2/);
      assert.match(summary, /Nutrition tasks: 2/);
      assert.match(summary, /Nutrition metrics: 4/);
      assert.match(summary, /Active quarterly goals: 1/);
      assert.match(summary, /Featured quarterly goals: 1/);
      assert.match(summary, /Active life goals: 1/);
      assert.match(summary, /Life goal categories: lifestyle/);
      assert.match(summary, /Finance story count: 1/);
      assert.match(summary, /Tech story count: 1/);
      assert.match(summary, /Politics story count: 1/);
      assert.match(summary, /Market asset count: 2/);
      assert.match(summary, /Crypto asset count: 2/);
      assert.match(summary, /Total warnings: \d+/);
      assert.match(summary, /Result: PASS/);
    },
  );
});

test("dashboard sync fails when Fitness generation fails", async () => {
  await withFixtureVault(
    {
      ...createDashboardFixtureFiles(),
      [workoutPath]: createWorkoutPlan({ durationMinutes: -5 }),
    },
    async (vaultPath, outputDirectory) => {
      await assert.rejects(
        () =>
          syncDashboardData({
            vaultPath,
            outputDirectory,
            date: "2026-07-14",
            now: testNow,
          }),
        (error) =>
          error instanceof DashboardSyncError &&
          error.code === "FITNESS_SOURCE_VALIDATION_FAILED",
      );
    },
  );
});

test("successful Today and Work outputs remain intact after Fitness failure", async () => {
  await withFixtureVault(
    createDashboardFixtureFiles(),
    async (vaultPath, outputDirectory) => {
      await syncDashboardData({
        vaultPath,
        outputDirectory,
        date: "2026-07-14",
        now: testNow,
      });

      const todayOutputPath = path.join(
        outputDirectory,
        "today-dashboard-state.json",
      );
      const workOutputPath = path.join(
        outputDirectory,
        "work-dashboard-state.json",
      );
      const fitnessOutputPath = path.join(
        outputDirectory,
        "fitness-dashboard-state.json",
      );
      const todayBefore = await readFile(todayOutputPath, "utf8");
      const workBefore = await readFile(workOutputPath, "utf8");
      const fitnessBefore = await readFile(fitnessOutputPath, "utf8");

      await writeFixtureFile(
        vaultPath,
        workoutPath,
        createWorkoutPlan({ durationMinutes: -5 }),
      );

      await assert.rejects(
        () =>
          syncDashboardData({
            vaultPath,
            outputDirectory,
            date: "2026-07-14",
            now: testNow,
          }),
        DashboardSyncError,
      );

      assert.equal(await readFile(todayOutputPath, "utf8"), todayBefore);
      assert.equal(await readFile(workOutputPath, "utf8"), workBefore);
      assert.equal(await readFile(fitnessOutputPath, "utf8"), fitnessBefore);
    },
  );
});

test("dashboard sync fails when Goals generation fails", async () => {
  await withFixtureVault(
    {
      ...createDashboardFixtureFiles(),
      [quarterlyGoalPath]: createQuarterlyGoal({ status: "archived" }),
    },
    async (vaultPath, outputDirectory) => {
      await assert.rejects(
        () =>
          syncDashboardData({
            vaultPath,
            outputDirectory,
            date: "2026-07-14",
            now: testNow,
          }),
        (error) =>
          error instanceof DashboardSyncError &&
          error.code === "GOALS_NO_ACTIVE_QUARTERLY_GOALS",
      );
    },
  );
});

test("successful Today, Work, and Fitness outputs remain intact after Goals failure", async () => {
  await withFixtureVault(
    createDashboardFixtureFiles(),
    async (vaultPath, outputDirectory) => {
      await syncDashboardData({
        vaultPath,
        outputDirectory,
        date: "2026-07-14",
        now: testNow,
      });

      const todayOutputPath = path.join(
        outputDirectory,
        "today-dashboard-state.json",
      );
      const workOutputPath = path.join(
        outputDirectory,
        "work-dashboard-state.json",
      );
      const fitnessOutputPath = path.join(
        outputDirectory,
        "fitness-dashboard-state.json",
      );
      const goalsOutputPath = path.join(
        outputDirectory,
        "goals-dashboard-state.json",
      );
      const todayBefore = await readFile(todayOutputPath, "utf8");
      const workBefore = await readFile(workOutputPath, "utf8");
      const fitnessBefore = await readFile(fitnessOutputPath, "utf8");
      const goalsBefore = await readFile(goalsOutputPath, "utf8");

      await writeFixtureFile(
        vaultPath,
        quarterlyGoalPath,
        createQuarterlyGoal({ status: "archived" }),
      );

      await assert.rejects(
        () =>
          syncDashboardData({
            vaultPath,
            outputDirectory,
            date: "2026-07-14",
            now: testNow,
          }),
        DashboardSyncError,
      );

      assert.equal(await readFile(todayOutputPath, "utf8"), todayBefore);
      assert.equal(await readFile(workOutputPath, "utf8"), workBefore);
      assert.equal(await readFile(fitnessOutputPath, "utf8"), fitnessBefore);
      assert.equal(await readFile(goalsOutputPath, "utf8"), goalsBefore);
    },
  );
});

test("dashboard sync fails when Finance generation fails", async () => {
  await withFixtureVault(
    {
      ...createDashboardFixtureFiles(),
      [marketsPath]: createMarkets({ omitCryptoAssets: true }),
    },
    async (vaultPath, outputDirectory) => {
      await assert.rejects(
        () =>
          syncDashboardData({
            vaultPath,
            outputDirectory,
            date: "2026-07-14",
            now: testNow,
          }),
        (error) =>
          error instanceof DashboardSyncError &&
          error.code === "FINANCE_SOURCE_VALIDATION_FAILED",
      );
    },
  );
});

test("successful Today, Work, Fitness, and Goals outputs remain intact after Finance failure", async () => {
  await withFixtureVault(
    createDashboardFixtureFiles(),
    async (vaultPath, outputDirectory) => {
      await syncDashboardData({
        vaultPath,
        outputDirectory,
        date: "2026-07-14",
        now: testNow,
      });

      const todayOutputPath = path.join(
        outputDirectory,
        "today-dashboard-state.json",
      );
      const workOutputPath = path.join(
        outputDirectory,
        "work-dashboard-state.json",
      );
      const fitnessOutputPath = path.join(
        outputDirectory,
        "fitness-dashboard-state.json",
      );
      const goalsOutputPath = path.join(
        outputDirectory,
        "goals-dashboard-state.json",
      );
      const financeOutputPath = path.join(
        outputDirectory,
        "finance-dashboard-state.json",
      );
      const todayBefore = await readFile(todayOutputPath, "utf8");
      const workBefore = await readFile(workOutputPath, "utf8");
      const fitnessBefore = await readFile(fitnessOutputPath, "utf8");
      const goalsBefore = await readFile(goalsOutputPath, "utf8");
      const financeBefore = await readFile(financeOutputPath, "utf8");

      await writeFixtureFile(
        vaultPath,
        marketsPath,
        createMarkets({ includePersonalAccountField: true }),
      );

      await assert.rejects(
        () =>
          syncDashboardData({
            vaultPath,
            outputDirectory,
            date: "2026-07-14",
            now: testNow,
          }),
        DashboardSyncError,
      );

      assert.equal(await readFile(todayOutputPath, "utf8"), todayBefore);
      assert.equal(await readFile(workOutputPath, "utf8"), workBefore);
      assert.equal(await readFile(fitnessOutputPath, "utf8"), fitnessBefore);
      assert.equal(await readFile(goalsOutputPath, "utf8"), goalsBefore);
      assert.equal(await readFile(financeOutputPath, "utf8"), financeBefore);
    },
  );
});

test("dashboard watcher continues after a failed build", async () => {
  let calls = 0;
  let failures = 0;
  let successes = 0;
  const debounced = createDebouncedDashboardSync({
    debounceMs: 15,
    sync: async () => {
      calls += 1;

      if (calls === 1) {
        throw new Error("temporary build failure");
      }
    },
    onSuccess: () => {
      successes += 1;
    },
    onFailure: () => {
      failures += 1;
    },
  });

  debounced.trigger(["work"]);
  await delay(60);
  debounced.trigger(["work"]);
  await delay(60);
  debounced.close();

  assert.equal(calls, 2);
  assert.equal(failures, 1);
  assert.equal(successes, 1);
});

test("dashboard watcher continues after a Fitness failure", async () => {
  let calls = 0;
  let failures = 0;
  let successes = 0;
  const debounced = createDebouncedDashboardSync({
    debounceMs: 15,
    sync: async (scopes) => {
      calls += 1;

      if (scopes.includes("fitness") && calls === 1) {
        throw new Error("temporary Fitness build failure");
      }
    },
    onSuccess: () => {
      successes += 1;
    },
    onFailure: () => {
      failures += 1;
    },
  });

  debounced.trigger(["fitness"]);
  await delay(60);
  debounced.trigger(["fitness"]);
  await delay(60);
  debounced.close();

  assert.equal(calls, 2);
  assert.equal(failures, 1);
  assert.equal(successes, 1);
});

test("dashboard watcher continues after a Goals failure", async () => {
  let calls = 0;
  let failures = 0;
  let successes = 0;
  const debounced = createDebouncedDashboardSync({
    debounceMs: 15,
    sync: async (scopes) => {
      calls += 1;

      if (scopes.includes("goals") && calls === 1) {
        throw new Error("temporary Goals build failure");
      }
    },
    onSuccess: () => {
      successes += 1;
    },
    onFailure: () => {
      failures += 1;
    },
  });

  debounced.trigger(["goals"]);
  await delay(60);
  debounced.trigger(["goals"]);
  await delay(60);
  debounced.close();

  assert.equal(calls, 2);
  assert.equal(failures, 1);
  assert.equal(successes, 1);
});

test("dashboard watcher continues after a Finance failure", async () => {
  let calls = 0;
  let failures = 0;
  let successes = 0;
  const debounced = createDebouncedDashboardSync({
    debounceMs: 15,
    sync: async (scopes) => {
      calls += 1;

      if (scopes.includes("finance") && calls === 1) {
        throw new Error("temporary Finance build failure");
      }
    },
    onSuccess: () => {
      successes += 1;
    },
    onFailure: () => {
      failures += 1;
    },
  });

  debounced.trigger(["finance"]);
  await delay(60);
  debounced.trigger(["finance"]);
  await delay(60);
  debounced.close();

  assert.equal(calls, 2);
  assert.equal(failures, 1);
  assert.equal(successes, 1);
});

test("environment source selection enables Obsidian mode", () => {
  const env = getObsidianDevEnvironment({
    DASHBOARD_DATA_SOURCE: "mock",
    OBSIDIAN_VAULT_PATH: "/example/vault",
  });

  assert.equal(env.DASHBOARD_DATA_SOURCE, "obsidian");
  assert.equal(env.OBSIDIAN_VAULT_PATH, "/example/vault");
});

async function withFixtureVault(
  files: Record<string, string>,
  callback: (vaultPath: string, outputDirectory: string) => Promise<void>,
) {
  const root = await mkdtemp(path.join(tmpdir(), "vault-workflow-"));
  const vaultPath = path.join(root, "vault");
  const outputDirectory = path.join(root, "generated");

  try {
    await mkdir(vaultPath, { recursive: true });
    await Promise.all(
      Object.entries(files).map(([relativePath, contents]) =>
        writeFixtureFile(vaultPath, relativePath, contents),
      ),
    );
    await callback(vaultPath, outputDirectory);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
}

async function writeFixtureFile(
  vaultPath: string,
  relativePath: string,
  contents: string,
) {
  const filePath = path.join(vaultPath, relativePath);

  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, contents, "utf8");
}

function createDashboardFixtureFiles() {
  return {
    [dailyPath]: createDailySnapshot(),
    [weeklyPath]: createWeeklySchedule(),
    ...createWorkFixtureFiles(),
    ...createFitnessFixtureFiles(),
    ...createGoalsFixtureFiles(),
    ...createFinanceFixtureFiles(),
  };
}

function createFitnessFixtureFiles() {
  return {
    [workoutPath]: createWorkoutPlan(),
    [nutritionPath]: createNutrition(),
    "00 System/Dashboard Configuration.md": createDashboardConfig(),
  };
}

function createGoalsFixtureFiles() {
  return {
    [quarterlyGoalPath]: createQuarterlyGoal(),
    [lifeGoalPath]: createLifeGoal(),
    "00 System/Dashboard Configuration.md": createDashboardConfig(),
  };
}

function createFinanceFixtureFiles() {
  return {
    [newsBriefingPath]: createNewsBriefing(),
    [marketsPath]: createMarkets(),
    "00 System/Dashboard Configuration.md": createDashboardConfig(),
  };
}

function createWorkFixtureFiles() {
  return {
    [fullTimePath]: createWorkProfile("full-time"),
    [sideHustlePath]: createWorkProfile("side-hustle"),
    [meetingPath]: createMeetingNote(),
    [documentPath]: createDocument(),
    "00 System/Dashboard Configuration.md": createDashboardConfig(),
  };
}

function createDailySnapshot() {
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
    "",
    "## Work Tasks",
    "- [ ] Review prototype",
    "",
    "## Personal Tasks",
    "- [ ] Water plants",
    "",
    "## Schedule",
    "- 9:00 AM - Team Sync",
    "",
    "## Attention",
    "- Protect focus time",
    "",
    "## Related",
    "No related files.",
  ].join("\n");
}

function createInvalidDailySnapshot() {
  return [
    "---",
    "schema_version: 1",
    "id: daily-2026-07-14",
    "type: daily-snapshot",
    "title: [Broken",
    "---",
    "# Broken",
  ].join("\n");
}

function createWeeklySchedule(
  options: {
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
    createEventBlock(options.omitEventField),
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
    "No related files.",
  ].join("\n");
}

function createEventBlock(omitField?: string) {
  return [
    "### Team Sync",
    "",
    ...Object.entries({
      event_id: "team-sync",
      start: "2026-07-14T09:00:00-07:00",
      end: "2026-07-14T09:30:00-07:00",
      category: "work",
      source: "demo",
      status: "confirmed",
      all_day: "false",
    })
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
    "recent_document_limit: 3",
    "quarterly_goal_limit: 3",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T07:00:00-07:00",
    "---",
    "# Dashboard Configuration",
  ].join("\n");
}

function createWorkoutPlan(
  options: {
    durationMinutes?: number;
  } = {},
) {
  return [
    "---",
    "schema_version: 1",
    "id: current-workout",
    "type: workout-plan",
    "title: Upper-Body Strength",
    "date: 2026-07-14",
    "status: planned",
    "managed_by: shared",
    `duration_minutes: ${options.durationMinutes ?? 45}`,
    "equipment:",
    "- dumbbells",
    "intensity: moderate",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T06:30:00-07:00",
    "---",
    "# Upper-Body Strength",
    "",
    "## Workout Steps",
    "- [ ] Five-minute mobility warmup",
    "- [ ] Dumbbell bench press - 3 x 10",
    "",
    "## Notes",
    "Keep the session compact.",
    "",
    "## Modifications",
    "Use lighter dumbbells if needed.",
    "",
    "## Completion Summary",
    "Not completed yet.",
  ].join("\n");
}

function createNutrition() {
  return [
    "---",
    "schema_version: 1",
    "id: nutrition-2026-07-14",
    "type: nutrition",
    "title: Nutrition",
    "date: 2026-07-14",
    "status: active",
    "managed_by: shared",
    "water_current_oz: 64",
    "water_goal_oz: 128",
    "protein_current_g: 78",
    "protein_goal_g: 100",
    "calories_current: 1450",
    "calories_goal: 2200",
    "steps_current: 8432",
    "steps_goal: 12000",
    "weight_trend: stable",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T12:00:00-07:00",
    "---",
    "# Nutrition",
    "",
    "## Tasks",
    "- [ ] Take multivitamin",
    "- [ ] Fill water bottle",
    "",
    "## Metrics",
    "| Metric | Current | Goal |",
    "| --- | ---: | ---: |",
    "| Water | 64 oz | 128 oz |",
    "| Protein | 78 g | 100 g |",
    "| Calories | 1450 | 2200 |",
    "| Steps | 8432 | 12000 |",
  ].join("\n");
}

function createQuarterlyGoal(
  options: {
    status?: string;
    managedBy?: string;
    progress?: number | string;
  } = {},
) {
  return [
    "---",
    "schema_version: 1",
    "id: launch-digital-product",
    "type: quarterly-goal",
    "title: Launch Digital Product",
    `status: ${options.status ?? "on-track"}`,
    `managed_by: ${options.managedBy ?? "human"}`,
    "quarter: 2026-Q3",
    `progress: ${options.progress ?? 65}`,
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T13:45:00-07:00",
    "---",
    "# Launch Digital Product",
    "",
    "## Description",
    "Create and publish a useful command-center template.",
    "",
    "## Why It Matters",
    "It proves the local-first workflow can become a shareable product.",
    "",
    "## Current Status",
    "The prototype is moving steadily.",
    "",
    "## Next Milestone",
    "Complete the responsive dashboard prototype.",
    "",
    "## Related Projects",
    "No related projects.",
    "",
    "## Agent Suggestions",
    "Agents may suggest packaging improvements but must not rewrite the goal.",
  ].join("\n");
}

function createLifeGoal(
  options: {
    status?: string;
    managedBy?: string;
    category?: string;
  } = {},
) {
  return [
    "---",
    "schema_version: 1",
    "id: dream-sports-car",
    "type: life-goal",
    "title: Own a Dream Sports Car",
    `status: ${options.status ?? "active"}`,
    `managed_by: ${options.managedBy ?? "human"}`,
    `goal_category: ${options.category ?? "lifestyle"}`,
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T13:45:00-07:00",
    "---",
    "# Own a Dream Sports Car",
    "",
    "## Vision",
    "Keep a vivid long-term milestone in view.",
    "",
    "## Why It Matters",
    "It gives the system a human-owned aspiration to protect.",
    "",
    "## What This Represents",
    "A fictional symbol of creative freedom and patience.",
    "",
    "## Related Goals",
    "No related goals.",
  ].join("\n");
}

function createNewsBriefing() {
  return [
    "---",
    "schema_version: 1",
    "id: news-briefing",
    "type: news-briefing",
    "title: News Briefing",
    "date: 2026-07-14",
    "status: active",
    "managed_by: integration",
    "categories:",
    "- finance",
    "- tech",
    "- politics",
    "story_limit_per_category: 3",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T12:00:00-07:00",
    "---",
    "# News Briefing",
    "",
    "All stories are fictional demo content.",
    "",
    "## Finance",
    "### Finance story",
    "- Headline: Regional banks test calmer deposit messaging",
    "- Publisher: Fictional Finance Review",
    "- Relative timestamp: 2h ago",
    "- Summary: Fictional analysts describe quieter communication strategy.",
    "",
    "## Tech",
    "### Tech story",
    "- Headline: Local-first AI tools gain attention from productivity teams",
    "- Publisher: Fictional Tech Ledger",
    "- Relative timestamp: 1h ago",
    "- Summary: A fictional product note describes local-first workflows.",
    "",
    "## Politics",
    "### Politics story",
    "- Headline: City council pilots a public feedback dashboard",
    "- Publisher: Fictional Civic Wire",
    "- Relative timestamp: 2h ago",
    "- Summary: A fictional city program tests resident-comment summaries.",
  ].join("\n");
}

function createMarkets(
  options: {
    dataStatus?: string;
    includePersonalAccountField?: boolean;
    omitCryptoAssets?: boolean;
  } = {},
) {
  return [
    "---",
    "schema_version: 1",
    "id: markets",
    "type: market-snapshot",
    "title: Markets",
    "status: active",
    "managed_by: integration",
    `data_status: ${options.dataStatus ?? "demo"}`,
    "captured_at: 2026-07-14T10:42:00-07:00",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T10:42:00-07:00",
    "---",
    "# Markets",
    "",
    "These values are fictional demo placeholders and not live financial data.",
    options.includePersonalAccountField ? "account_number: 123456" : "",
    "",
    "## Market Data",
    "- S&P 500 (SPX) — 6,284.42 — +0.62%",
    "- Gold — $3,324.80 — -0.17%",
    "",
    "## Crypto",
    ...(options.omitCryptoAssets
      ? ["No crypto demo rows."]
      : [
          "- Bitcoin (BTC) — $108,420 — +1.84%",
          "- Solana (SOL) — $162.40 — -0.72%",
        ]),
  ].join("\n");
}

function createWorkProfile(
  workType: "full-time" | "side-hustle",
  options: {
    areas?: string[];
  } = {},
) {
  const isFullTime = workType === "full-time";
  const title = isFullTime ? "Senior Product Designer" : "Independent App";
  const id = isFullTime ? "full-time-job" : "side-hustle";
  const profileKind = isFullTime ? "full_time" : "side_hustle";

  return [
    "---",
    "schema_version: 1",
    `id: ${id}`,
    "type: work-profile",
    `title: ${title}`,
    "status: active",
    "managed_by: shared",
    `profile_kind: ${profileKind}`,
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T13:32:00-07:00",
    "---",
    `# ${title}`,
    "",
    "## Current Focus",
    "Improve onboarding.",
    "",
    "## Next Milestone",
    "Present validated direction.",
    "",
    "## Active Priorities",
    "- Review prototype",
    "- Prepare readout",
    "",
    "## Risk",
    "Engineering estimates may affect rollout.",
    "",
    "## Areas of Focus",
    ...(options.areas ?? [
      createWorkArea("Product Leadership", ["Define Q3 roadmap"], "65"),
      createWorkArea("User Experience", ["Research user needs"], "50"),
    ]),
    "",
    "## Related Notes",
    "- [[03 Work/Meeting Notes/Product Leadership Sync]]",
  ].join("\n");
}

function createWorkArea(title: string, tasks: string[], progress: string) {
  return [
    `### ${title}`,
    "",
    ...tasks.map((task) => `- ${task}`),
    "",
    `Progress: ${progress}`,
  ].join("\n");
}

function createMeetingNote() {
  return [
    "---",
    "schema_version: 1",
    "id: product-leadership-sync",
    "type: meeting-note",
    "title: Product Leadership Sync",
    "status: active",
    "managed_by: shared",
    "meeting_date: 2026-07-14",
    "related_work: full-time-job",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T09:30:00-07:00",
    "---",
    "# Product Leadership Sync",
    "",
    "## Summary",
    "Discussed roadmap.",
    "",
    "## Decisions",
    "- Focus on activation.",
    "",
    "## Action Items",
    "- [ ] Review prototype",
    "",
    "## Open Questions",
    "- What should ship first?",
    "",
    "## Related Files",
    "- [[03 Work/Full-Time Job]]",
  ].join("\n");
}

function createDocument() {
  return [
    "---",
    "schema_version: 1",
    "id: q3-product-roadmap",
    "type: document",
    "title: Q3 Product Roadmap",
    "status: active",
    "managed_by: shared",
    "document_category: roadmap",
    "related_work: full-time-job",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-13T15:00:00-07:00",
    "---",
    "# Q3 Product Roadmap",
    "",
    "A fictional document.",
  ].join("\n");
}

function createMarkdownFile(options: { id: string; type: string }) {
  return [
    "---",
    "schema_version: 1",
    `id: ${options.id}`,
    `type: ${options.type}`,
    "title: Test File",
    "status: active",
    "managed_by: human",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T07:00:00-07:00",
    "---",
    "# Test File",
  ].join("\n");
}

function delay(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
