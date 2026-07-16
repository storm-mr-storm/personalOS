import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { MockDashboardRepository } from "./mock-dashboard-repository";
import { mapWorkDashboardDataToSectionProps } from "./work-ui-mapper";

test("Work mapper preserves mock-mode compact data", async () => {
  const work = await new MockDashboardRepository().getWork();
  const props = mapWorkDashboardDataToSectionProps(work, { source: "mock" });

  assert.equal(props.summary, "3 active priorities");
  assert.equal(props.displayMode, "compact");
  assert.equal(props.profiles[0].workType, "full-time");
  assert.equal(props.profiles[1].workType, "side-hustle");
  assert.equal(props.profiles[0].areas[0].nextUp, "Review roadmap feedback");
});

test("Work mapper enables generated-source detailed data", async () => {
  const work = await new MockDashboardRepository().getWork();
  const props = mapWorkDashboardDataToSectionProps(work, {
    source: "obsidian",
  });

  assert.equal(props.summary, "2 active profiles");
  assert.equal(props.displayMode, "detailed");
});

test("Work card renders full-time and side-hustle tabs", async () => {
  const source = await readFile("src/components/dashboard/work-card.tsx", "utf8");

  assert.match(source, /defaultValue="full-time"/);
  assert.match(source, /TabsTrigger/);
  assert.match(source, /profile\.label/);
  assert.match(source, /DetailedProfile/);
});

test("Work card renders detailed profile fields", async () => {
  const source = await readFile("src/components/dashboard/work-card.tsx", "utf8");

  assert.match(source, /Current Focus/);
  assert.match(source, /Next Milestone/);
  assert.match(source, /Active Priorities/);
  assert.match(source, /Risk/);
  assert.match(source, /profile\.areas\.map/);
});

test("Work priorities remain informational", async () => {
  const source = await readFile("src/components/dashboard/work-card.tsx", "utf8");

  assert.doesNotMatch(source, /onCheckedChange|useState|writeFile|fetch\(/);
});

test("Notes and Documents supports generated recent files", async () => {
  const source = await readFile(
    "src/components/dashboard/notes-documents-card.tsx",
    "utf8",
  );

  assert.match(source, /recentFiles/);
  assert.match(source, /file\.fileName/);
  assert.match(source, /Meeting note/);
  assert.match(source, /Document/);
  assert.doesNotMatch(source, /file:\/\/|sourceFile|resolvedPath/);
});

test("Work section has generated-data error state", async () => {
  const source = await readFile(
    "src/components/dashboard/work-dashboard-section.tsx",
    "utf8",
  );

  assert.match(source, /Generated Work data is unavailable/);
  assert.match(source, /pnpm vault:build:work/);
});

test("Work failure is scoped to Work section", async () => {
  const workSectionSource = await readFile(
    "src/components/dashboard/work-dashboard-section.tsx",
    "utf8",
  );
  const gridSource = await readFile(
    "src/components/dashboard/dashboard-grid.tsx",
    "utf8",
  );

  assert.match(workSectionSource, /try/);
  assert.match(workSectionSource, /catch/);
  assert.match(gridSource, /TodayDashboardSection/);
  assert.match(gridSource, /WorkDashboardSection/);
  assert.match(gridSource, /FitnessDashboardSection/);
  assert.match(gridSource, /FinanceDashboardSection/);
  assert.match(gridSource, /GoalsDashboardSection/);
});
