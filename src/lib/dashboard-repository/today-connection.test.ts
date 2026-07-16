import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { MockDashboardRepository } from "./mock-dashboard-repository";
import { mapTodayDashboardDataToSectionProps } from "./today-ui-mapper";

test("Today mapper returns mock UI props", async () => {
  const today = await new MockDashboardRepository().getToday();
  const props = mapTodayDashboardDataToSectionProps(today, { source: "mock" });

  assert.equal(props.summary, "4 tasks open");
  assert.equal(props.taskGroups.length, 2);
  assert.equal(props.calendar.events.length > 0, true);
  assert.match(props.brief.headline, /Keep the morning focused/);
});

test("Today mapper returns generated-source summary", async () => {
  const today = await new MockDashboardRepository().getToday();
  const props = mapTodayDashboardDataToSectionProps(today, {
    source: "obsidian",
  });

  assert.match(props.summary, /\d+ tasks open/);
});

test("Today task card keeps checkbox state local", async () => {
  const taskCardSource = await readFile(
    "src/components/dashboard/tasks-card.tsx",
    "utf8",
  );
  const taskListSource = await readFile(
    "src/components/dashboard/task-list.tsx",
    "utf8",
  );

  assert.match(taskCardSource, /useState/);
  assert.match(taskCardSource, /setTasksByGroup/);
  assert.match(taskListSource, /onCheckedChange/);
  assert.doesNotMatch(`${taskCardSource}\n${taskListSource}`, /vault:build|writeFile|fetch\(/);
});

test("Today calendar supports empty generated weeks", async () => {
  const source = await readFile("src/components/dashboard/calendar-card.tsx", "utf8");

  assert.match(source, /No schedule data for this week/);
  assert.match(source, /hasAdjacentWeekData/);
});

test("Today section has generated-data error state", async () => {
  const source = await readFile(
    "src/components/dashboard/today-dashboard-section.tsx",
    "utf8",
  );

  assert.match(source, /Generated Today data is unavailable/);
  assert.match(source, /pnpm vault:build:today/);
});
