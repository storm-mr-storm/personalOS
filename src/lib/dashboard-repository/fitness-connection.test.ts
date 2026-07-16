import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { MockDashboardRepository } from "./mock-dashboard-repository";
import { mapFitnessDashboardDataToSectionProps } from "./fitness-ui-mapper";

test("Fitness mapper preserves mock-mode summary and data", async () => {
  const fitness = await new MockDashboardRepository().getFitness();
  const props = mapFitnessDashboardDataToSectionProps(fitness, {
    source: "mock",
  });

  assert.equal(props.summary, "1 session planned");
  assert.equal(props.workout.title, "Strength A");
  assert.equal(props.workout.steps.length, 4);
  assert.equal(props.nutrition.metrics.length, 4);
});

test("Fitness mapper returns generated-source summary", async () => {
  const fitness = await new MockDashboardRepository().getFitness();
  const props = mapFitnessDashboardDataToSectionProps(fitness, {
    source: "obsidian",
  });

  assert.match(props.summary, /\d+ workout steps/);
});

test("Workout card renders workout title and metadata from props", async () => {
  const source = await readFile(
    "src/components/dashboard/workout-card.tsx",
    "utf8",
  );

  assert.match(source, /workout\.title/);
  assert.match(source, /workout\.actionLabel/);
  assert.match(source, /workout\.metadataLabel/);
});

test("Workout card renders workout steps from repository data", async () => {
  const source = await readFile(
    "src/components/dashboard/workout-card.tsx",
    "utf8",
  );

  assert.match(source, /steps\.map/);
  assert.match(source, /step\.label/);
  assert.match(source, /step\.detail/);
});

test("Workout checkbox interaction remains local", async () => {
  const source = await readFile(
    "src/components/dashboard/workout-card.tsx",
    "utf8",
  );

  assert.match(source, /useState/);
  assert.match(source, /setSteps/);
  assert.match(source, /onCheckedChange/);
  assert.doesNotMatch(source, /writeFile|fetch\(|vault:build|sourceFile/);
});

test("Workout progress updates from local completion state", async () => {
  const source = await readFile(
    "src/components/dashboard/workout-card.tsx",
    "utf8",
  );

  assert.match(source, /completedCount/);
  assert.match(source, /calculateProgress\(completedCount, totalSteps\)/);
  assert.match(source, /\{completedCount\}\/\{totalSteps\}/);
});

test("Nutrition Tasks tab is selected by default", async () => {
  const source = await readFile(
    "src/components/dashboard/nutrition-card.tsx",
    "utf8",
  );

  assert.match(source, /defaultValue="tasks"/);
  assert.match(source, /TabsTrigger value="tasks"/);
  assert.match(source, /TabsTrigger value="metrics"/);
});

test("Nutrition task rendering and checkbox interaction are local", async () => {
  const source = await readFile(
    "src/components/dashboard/nutrition-card.tsx",
    "utf8",
  );

  assert.match(source, /tasks\.map/);
  assert.match(source, /task\.label/);
  assert.match(source, /setTasks/);
  assert.match(source, /onCheckedChange/);
  assert.doesNotMatch(source, /writeFile|fetch\(|vault:build|sourceFile/);
});

test("Nutrition Metrics tab renders normalized metrics", async () => {
  const cardSource = await readFile(
    "src/components/dashboard/nutrition-card.tsx",
    "utf8",
  );
  const progressSource = await readFile(
    "src/components/dashboard/nutrition-progress.tsx",
    "utf8",
  );

  assert.match(cardSource, /TabsContent value="metrics"/);
  assert.match(cardSource, /MetricSummary label="Water"/);
  assert.match(cardSource, /MetricSummary label="Protein"/);
  assert.match(cardSource, /MetricSummary label="Calories"/);
  assert.match(progressSource, /case "water"/);
  assert.match(progressSource, /case "protein"/);
  assert.match(progressSource, /case "calories"/);
  assert.match(progressSource, /case "steps"/);
});

test("Nutrition card renders weight trend", async () => {
  const source = await readFile(
    "src/components/dashboard/nutrition-card.tsx",
    "utf8",
  );

  assert.match(source, /Weight trend/);
  assert.match(source, /nutrition\.weightTrend/);
});

test("Fitness section has a generated-data error state", async () => {
  const source = await readFile(
    "src/components/dashboard/fitness-dashboard-section.tsx",
    "utf8",
  );

  assert.match(source, /Generated Fitness data is unavailable/);
  assert.match(source, /pnpm vault:build:fitness/);
  assert.match(source, /try/);
  assert.match(source, /catch/);
});

test("Today and Work remain separate when Fitness fails", async () => {
  const gridSource = await readFile(
    "src/components/dashboard/dashboard-grid.tsx",
    "utf8",
  );
  const fitnessSource = await readFile(
    "src/components/dashboard/fitness-dashboard-section.tsx",
    "utf8",
  );

  assert.match(gridSource, /TodayDashboardSection/);
  assert.match(gridSource, /WorkDashboardSection/);
  assert.match(gridSource, /FitnessDashboardSection/);
  assert.match(fitnessSource, /FitnessDashboardErrorState/);
});

test("Fitness rendered components do not expose filesystem paths", async () => {
  const sources = await Promise.all([
    readFile("src/components/dashboard/fitness-dashboard-section.tsx", "utf8"),
    readFile("src/components/dashboard/workout-card.tsx", "utf8"),
    readFile("src/components/dashboard/nutrition-card.tsx", "utf8"),
    readFile("src/components/dashboard/nutrition-progress.tsx", "utf8"),
  ]);
  const combined = sources.join("\n");

  assert.equal(
    /(?:\/Users\/|\/home\/|[A-Za-z]:\\|file:\/\/)/.test(combined),
    false,
  );
  assert.doesNotMatch(combined, /sourceFile|relativeFile|resolvedPath/);
});

test("Finance uses its repository section while Goals remains connected", async () => {
  const gridSource = await readFile(
    "src/components/dashboard/dashboard-grid.tsx",
    "utf8",
  );

  assert.match(gridSource, /FinanceDashboardSection/);
  assert.match(gridSource, /GoalsDashboardSection/);
});
