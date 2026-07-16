import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  buildAndWriteFitnessDashboardState,
  buildFitnessDashboardState,
} from "./build-fitness-dashboard-state";
import { VaultAdapterError } from "./errors";

const testNow = new Date("2026-07-14T15:00:00.000Z");
const workoutPath = "04 Fitness/Current Workout.md";
const nutritionPath = "04 Fitness/Nutrition.md";

test("parses a valid workout plan", async () => {
  const result = await buildFitnessFixture();

  assert.equal(result.state.fitness.workout.title, "Upper-Body Strength");
  assert.equal(result.state.fitness.workout.durationMinutes, 45);
  assert.deepEqual(result.state.fitness.workout.equipment, ["dumbbells"]);
  assert.equal(result.workoutSourceFile, workoutPath);
});

test("fails when the workout file is missing", async () => {
  await withFixtureVault(
    {
      [nutritionPath]: createNutritionFile(),
    },
    async (vaultPath) => {
      await assertAdapterError(
        () => buildFitnessDashboardState({ vaultPath, now: testNow }),
        "WORKOUT_SOURCE_MISSING",
      );
    },
  );
});

test("fails on invalid workout frontmatter", async () => {
  await withFixtureVault(
    createFitnessFiles({
      workout: createWorkoutFile({ durationMinutes: -5 }),
    }),
    async (vaultPath) => {
      await assertAdapterError(
        () => buildFitnessDashboardState({ vaultPath, now: testNow }),
        "FITNESS_SOURCE_VALIDATION_FAILED",
      );
    },
  );
});

test("parses workout checkboxes", async () => {
  const result = await buildFitnessFixture({
    workout: createWorkoutFile({
      steps: ["- [ ] Warm up", "- [ ] Press", "- [ ] Cooldown"],
    }),
  });

  assert.deepEqual(
    result.state.fitness.workout.steps.map((step) => step.title),
    ["Warm up", "Press", "Cooldown"],
  );
});

test("parses completed workout steps", async () => {
  const result = await buildFitnessFixture({
    workout: createWorkoutFile({
      steps: ["- [x] Warm up", "- [X] Press", "- [ ] Cooldown"],
    }),
  });

  assert.deepEqual(
    result.state.fitness.workout.steps.map((step) => step.completed),
    [true, true, false],
  );
  assert.equal(result.state.fitness.workout.completedSteps, 2);
});

test("uses deterministic workout step IDs", async () => {
  const first = await buildFitnessFixture();
  const second = await buildFitnessFixture();

  assert.equal(
    first.state.fitness.workout.steps[0].id,
    second.state.fitness.workout.steps[0].id,
  );
});

test("suffixes duplicate workout step titles and warns", async () => {
  const result = await buildFitnessFixture({
    workout: createWorkoutFile({
      steps: ["- [ ] Warm up", "- [ ] Warm up"],
    }),
  });

  assert.match(result.state.fitness.workout.steps[1].id, /-2$/);
  assert.equal(
    result.state.warnings.some(
      (warning) => warning.code === "DUPLICATE_WORKOUT_STEP_TITLE",
    ),
    true,
  );
});

test("calculates workout progress", async () => {
  const result = await buildFitnessFixture({
    workout: createWorkoutFile({
      steps: ["- [x] Warm up", "- [ ] Press"],
    }),
  });

  assert.equal(result.state.fitness.workout.totalSteps, 2);
  assert.equal(result.state.fitness.workout.completedSteps, 1);
  assert.equal(result.state.fitness.workout.progress, 50);
});

test("parses workout text sections", async () => {
  const result = await buildFitnessFixture({
    workout: createWorkoutFile({
      notes: "Keep it compact.",
      modifications: "Use lighter dumbbells.",
      completionSummary: "Not completed yet.",
    }),
  });

  assert.equal(result.state.fitness.workout.notes, "Keep it compact.");
  assert.equal(
    result.state.fitness.workout.modifications,
    "Use lighter dumbbells.",
  );
  assert.equal(
    result.state.fitness.workout.completionSummary,
    "Not completed yet.",
  );
});

test("parses a valid nutrition file", async () => {
  const result = await buildFitnessFixture();

  assert.equal(result.state.fitness.nutrition.title, "Nutrition");
  assert.equal(result.state.fitness.nutrition.sourceFile, nutritionPath);
  assert.equal(result.nutritionSourceFile, nutritionPath);
});

test("fails when the nutrition file is missing", async () => {
  await withFixtureVault(
    {
      [workoutPath]: createWorkoutFile(),
    },
    async (vaultPath) => {
      await assertAdapterError(
        () => buildFitnessDashboardState({ vaultPath, now: testNow }),
        "NUTRITION_SOURCE_MISSING",
      );
    },
  );
});

test("parses nutrition tasks", async () => {
  const result = await buildFitnessFixture({
    nutrition: createNutritionFile({
      tasks: ["- [ ] Fill water bottle", "- [ ] Eat vegetables"],
    }),
  });

  assert.deepEqual(
    result.state.fitness.nutrition.tasks.map((task) => task.title),
    ["Fill water bottle", "Eat vegetables"],
  );
});

test("parses completed nutrition tasks", async () => {
  const result = await buildFitnessFixture({
    nutrition: createNutritionFile({
      tasks: ["- [x] Fill water bottle", "- [X] Eat vegetables", "- [ ] Walk"],
    }),
  });

  assert.deepEqual(
    result.state.fitness.nutrition.tasks.map((task) => task.completed),
    [true, true, false],
  );
  assert.equal(result.state.fitness.nutrition.completedTasks, 2);
  assert.equal(result.state.fitness.nutrition.taskProgress, 67);
});

test("uses deterministic nutrition task IDs", async () => {
  const first = await buildFitnessFixture();
  const second = await buildFitnessFixture();

  assert.equal(
    first.state.fitness.nutrition.tasks[0].id,
    second.state.fitness.nutrition.tasks[0].id,
  );
});

test("normalizes the water metric", async () => {
  const metric = await getMetric("water");

  assert.deepEqual(metric, {
    id: "water",
    label: "Water",
    current: 64,
    goal: 128,
    unit: "oz",
    progress: 50,
    displayValue: "64 oz / 128 oz",
  });
});

test("normalizes the protein metric", async () => {
  const metric = await getMetric("protein");

  assert.equal(metric.current, 78);
  assert.equal(metric.goal, 100);
  assert.equal(metric.unit, "g");
  assert.equal(metric.progress, 78);
});

test("normalizes the calorie metric", async () => {
  const metric = await getMetric("calories");

  assert.equal(metric.current, 1450);
  assert.equal(metric.goal, 2200);
  assert.equal(metric.unit, "calories");
  assert.equal(metric.progress, 66);
});

test("normalizes the steps metric", async () => {
  const metric = await getMetric("steps");

  assert.equal(metric.current, 8432);
  assert.equal(metric.goal, 12000);
  assert.equal(metric.unit, "steps");
  assert.equal(metric.progress, 70);
});

test("clamps metric progress to 100", async () => {
  const result = await buildFitnessFixture({
    nutrition: createNutritionFile({
      metrics: {
        water_current_oz: 160,
        water_goal_oz: 128,
      },
    }),
  });
  const water = result.state.fitness.nutrition.metrics.find(
    (metric) => metric.id === "water",
  );

  assert.equal(water?.current, 160);
  assert.equal(water?.progress, 100);
});

test("warns when a current metric exceeds its goal", async () => {
  const result = await buildFitnessFixture({
    nutrition: createNutritionFile({
      metrics: {
        water_current_oz: 160,
        water_goal_oz: 128,
      },
    }),
  });

  assert.equal(
    result.state.warnings.some(
      (warning) => warning.code === "NUTRITION_METRIC_EXCEEDS_GOAL",
    ),
    true,
  );
});

test("parses weight trend", async () => {
  const result = await buildFitnessFixture({
    nutrition: createNutritionFile({ weightTrend: "rising" }),
  });

  assert.equal(result.state.fitness.nutrition.weightTrend, "rising");
});

test("warns when Markdown metrics disagree with frontmatter", async () => {
  const result = await buildFitnessFixture({
    nutrition: createNutritionFile({
      metricsMarkdown: [
        "| Metric | Current | Goal |",
        "| --- | --- | --- |",
        "| Water | 99 oz | 128 oz |",
      ].join("\n"),
    }),
  });

  assert.equal(
    result.state.warnings.some(
      (warning) => warning.code === "NUTRITION_METRIC_MARKDOWN_MISMATCH",
    ),
    true,
  );
});

test("ignores workout checkboxes inside fenced code blocks", async () => {
  const result = await buildFitnessFixture({
    workout: createWorkoutFile({
      steps: [
        "```md",
        "- [x] Example only",
        "```",
        "- [ ] Real step",
      ],
    }),
  });

  assert.deepEqual(
    result.state.fitness.workout.steps.map((step) => step.title),
    ["Real step"],
  );
});

test("generated JSON contains no absolute vault path", async () => {
  await withFixtureVault(createFitnessFiles(), async (vaultPath, outputDirectory) => {
    const outputPath = path.join(outputDirectory, "fitness-dashboard-state.json");
    await buildAndWriteFitnessDashboardState({
      vaultPath,
      outputPath,
      now: testNow,
    });

    const generated = await readFile(outputPath, "utf8");

    assert.equal(generated.includes(vaultPath), false);
    assert.equal(/(?:\/Users\/|\/home\/|[A-Za-z]:\\|file:\/\/)/.test(generated), false);
  });
});

test("preserves previous output after failure", async () => {
  await withFixtureVault(createFitnessFiles(), async (vaultPath, outputDirectory) => {
    const outputPath = path.join(outputDirectory, "fitness-dashboard-state.json");

    await buildAndWriteFitnessDashboardState({
      vaultPath,
      outputPath,
      now: testNow,
    });

    const before = await readFile(outputPath, "utf8");

    await writeFixtureFile(
      vaultPath,
      workoutPath,
      createWorkoutFile({ durationMinutes: -5 }),
    );

    await assertAdapterError(
      () =>
        buildAndWriteFitnessDashboardState({
          vaultPath,
          outputPath,
          now: testNow,
        }),
      "FITNESS_SOURCE_VALIDATION_FAILED",
    );

    const after = await readFile(outputPath, "utf8");

    assert.equal(after, before);
  });
});

async function getMetric(id: string) {
  const result = await buildFitnessFixture();
  const metric = result.state.fitness.nutrition.metrics.find(
    (candidate) => candidate.id === id,
  );

  if (!metric) throw new Error(`Missing metric: ${id}`);

  return metric;
}

async function buildFitnessFixture(
  options: Parameters<typeof createFitnessFiles>[0] = {},
) {
  let result: Awaited<ReturnType<typeof buildFitnessDashboardState>> | undefined;

  await withFixtureVault(createFitnessFiles(options), async (vaultPath) => {
    result = await buildFitnessDashboardState({ vaultPath, now: testNow });
  });

  if (!result) throw new Error("Fixture callback did not build Fitness state");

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
  callback: (vaultPath: string, outputDirectory: string) => Promise<void>,
) {
  const root = await mkdtemp(path.join(tmpdir(), "vault-fitness-adapter-"));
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

function createFitnessFiles(
  options: {
    workout?: string;
    nutrition?: string;
  } = {},
) {
  return {
    [workoutPath]: options.workout ?? createWorkoutFile(),
    [nutritionPath]: options.nutrition ?? createNutritionFile(),
  };
}

function createWorkoutFile(
  options: {
    durationMinutes?: number;
    steps?: string[];
    notes?: string;
    modifications?: string;
    completionSummary?: string;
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
    "  - dumbbells",
    "intensity: moderate",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T06:30:00-07:00",
    "---",
    "# Upper-Body Strength",
    "",
    "## Workout Steps",
    ...(options.steps ?? [
      "- [ ] Five-minute mobility warmup",
      "- [ ] Dumbbell bench press",
      "- [ ] Five-minute cooldown",
    ]),
    "",
    "## Notes",
    options.notes ?? "Keep the session compact.",
    "",
    "## Modifications",
    options.modifications ?? "Use lighter dumbbells if needed.",
    "",
    "## Completion Summary",
    options.completionSummary ?? "Not completed yet.",
  ].join("\n");
}

function createNutritionFile(
  options: {
    tasks?: string[];
    metrics?: Partial<Record<string, number>>;
    metricsMarkdown?: string;
    weightTrend?: string;
  } = {},
) {
  const metrics = {
    water_current_oz: 64,
    water_goal_oz: 128,
    protein_current_g: 78,
    protein_goal_g: 100,
    calories_current: 1450,
    calories_goal: 2200,
    steps_current: 8432,
    steps_goal: 12000,
    ...options.metrics,
  };

  return [
    "---",
    "schema_version: 1",
    "id: nutrition-2026-07-14",
    "type: nutrition",
    "title: Nutrition",
    "date: 2026-07-14",
    "status: active",
    "managed_by: shared",
    `water_current_oz: ${metrics.water_current_oz}`,
    `water_goal_oz: ${metrics.water_goal_oz}`,
    `protein_current_g: ${metrics.protein_current_g}`,
    `protein_goal_g: ${metrics.protein_goal_g}`,
    `calories_current: ${metrics.calories_current}`,
    `calories_goal: ${metrics.calories_goal}`,
    `steps_current: ${metrics.steps_current}`,
    `steps_goal: ${metrics.steps_goal}`,
    `weight_trend: ${options.weightTrend ?? "stable"}`,
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T12:00:00-07:00",
    "---",
    "# Nutrition",
    "",
    "## Tasks",
    ...(options.tasks ?? [
      "- [ ] Take multivitamin",
      "- [ ] Fill water bottle",
      "- [ ] Eat vegetables",
    ]),
    "",
    "## Metrics",
    options.metricsMarkdown ??
      [
        "| Metric | Current | Goal |",
        "| --- | --- | --- |",
        "| Water | 64 oz | 128 oz |",
        "| Protein | 78 g | 100 g |",
        "| Calories | 1,450 | 2,200 |",
        "| Steps | 8,432 | 12,000 |",
      ].join("\n"),
  ].join("\n");
}
