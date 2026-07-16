"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Checkbox } from "@appica/ui-react/checkbox";
import { Progress } from "@appica/ui-react/progress";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@appica/ui-react/tabs";
import { Utensils } from "@appica/icons-react";
import { CardShell } from "@/components/dashboard/card-shell";
import { NutritionProgress } from "@/components/dashboard/nutrition-progress";
import { nutritionHabits } from "@/data/nutrition";
import type { FitnessDashboardData } from "@/lib/dashboard-repository/types";

interface NutritionCardProps {
  nutrition?: FitnessDashboardData["nutrition"];
}

const defaultNutrition = createDefaultNutrition();

export function NutritionCard({
  nutrition = defaultNutrition,
}: NutritionCardProps = {}) {
  const initialTasks = useMemo(
    () => nutrition.tasks.map((task) => ({ ...task })),
    [nutrition.tasks],
  );
  const [tasks, setTasks] = useState(() => initialTasks);
  const completedTasks = tasks.filter((task) => task.completed).length;
  const taskProgress = calculateProgress(completedTasks, tasks.length);
  const calories = getMetric(nutrition, "calories");
  const protein = getMetric(nutrition, "protein");
  const water = getMetric(nutrition, "water");

  return (
    <CardShell
      title="Nutrition"
      icon={Utensils}
      action={
        <Link
          href="/nutrition"
          className="rounded-sm text-sm text-foreground-strong outline-none hover:text-foreground-intense focus-visible:ring-2 focus-visible:ring-ring"
        >
          View details
        </Link>
      }
      className="h-full overflow-hidden"
      contentClassName="flex h-full flex-col px-0 pb-0"
    >
      <div className="mx-5 mb-5 grid grid-cols-3 divide-x divide-border rounded-md bg-background-muted py-3 text-center">
        <MetricSummary label="Calories" value={formatSummaryValue(calories)} />
        <MetricSummary label="Protein" value={formatSummaryValue(protein)} />
        <MetricSummary label="Water" value={formatSummaryValue(water)} />
      </div>

      <Tabs
        defaultValue="tasks"
        variant="line"
        size="sm"
        className="flex flex-1 flex-col gap-0"
      >
        <div className="border-b border-border px-5">
          <TabsList
            aria-label="Nutrition view"
            className="self-start justify-start gap-6"
          >
            <TabsTrigger value="tasks">Tasks</TabsTrigger>
            <TabsTrigger value="metrics">Metrics</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="tasks" className="w-full flex-1 px-5 py-4">
          <div className="flex h-full min-h-0 flex-col">
            <ul className="space-y-3">
              {tasks.map((task) => (
                <li key={task.id}>
                  <label className="flex cursor-pointer items-center gap-3 text-sm">
                    <Checkbox
                      checked={task.completed}
                      onCheckedChange={(checked) =>
                        setTasks((currentTasks) =>
                          currentTasks.map((currentTask) =>
                            currentTask.id === task.id
                              ? { ...currentTask, completed: checked === true }
                              : currentTask,
                          ),
                        )
                      }
                      aria-label={task.label}
                      className="text-base"
                    />
                    <span className="text-foreground-strong">{task.label}</span>
                  </label>
                </li>
              ))}
            </ul>

            <div className="mt-auto border-t border-border pt-4">
              <div className="mb-2 flex items-center justify-between text-xs text-foreground-muted">
                <span>
                  {completedTasks}/{tasks.length} complete
                </span>
                <span>{taskProgress}%</span>
              </div>
              <Progress
                value={taskProgress}
                aria-label={`Nutrition task progress ${taskProgress}%`}
                thickness={6}
                indicatorColor="var(--accent)"
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="metrics" className="w-full flex-1 px-5 py-4">
          <NutritionProgress metrics={nutrition.metrics} />
          <div className="mt-5 rounded-md bg-background-muted px-3 py-2.5">
            <p className="text-xs font-semibold uppercase tracking-normal text-foreground-muted">
              Weight trend
            </p>
            <p className="mt-1 text-sm font-medium capitalize text-foreground-strong">
              {nutrition.weightTrend}
            </p>
          </div>
        </TabsContent>
      </Tabs>
    </CardShell>
  );
}

function MetricSummary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-foreground-muted">{label}</p>
      <p className="mt-1 text-sm font-semibold text-foreground-intense">
        {value}
      </p>
    </div>
  );
}

function createDefaultNutrition(): FitnessDashboardData["nutrition"] {
  const tasks = nutritionHabits.map((habit) => ({
    id: habit.id,
    label: habit.label,
    completed: habit.progress >= 100,
  }));
  const completedTasks = tasks.filter((task) => task.completed).length;

  return {
    id: "mock-nutrition",
    title: "Nutrition",
    date: "2026-07-10",
    tasks,
    completedTasks,
    totalTasks: tasks.length,
    taskProgress: calculateProgress(completedTasks, tasks.length),
    metrics: [
      {
        id: "water",
        label: "Water",
        current: 82,
        goal: 128,
        unit: "oz",
        progress: 64,
        displayValue: "82 oz / 128 oz",
      },
      {
        id: "protein",
        label: "Protein",
        current: 78,
        goal: 100,
        unit: "g",
        progress: 78,
        displayValue: "78 g / 100 g",
      },
      {
        id: "calories",
        label: "Calories",
        current: 1640,
        goal: 2200,
        unit: "calories",
        progress: 75,
        displayValue: "1,640 / 2,200",
      },
      {
        id: "steps",
        label: "Steps",
        current: 8432,
        goal: 20000,
        unit: "steps",
        progress: 42,
        displayValue: "8,432 / 20,000",
      },
    ],
    weightTrend: "Stable",
  };
}

function getMetric(
  nutrition: FitnessDashboardData["nutrition"],
  metricId: FitnessDashboardData["nutrition"]["metrics"][number]["id"],
) {
  return nutrition.metrics.find((metric) => metric.id === metricId);
}

function formatSummaryValue(
  metric: FitnessDashboardData["nutrition"]["metrics"][number] | undefined,
) {
  if (!metric) return "—";
  const value = new Intl.NumberFormat("en-US").format(metric.current);

  if (metric.id === "protein" || metric.id === "water") {
    return `${value} ${metric.unit}`;
  }

  return value;
}

function calculateProgress(completed: number, total: number) {
  if (total === 0) return 0;

  return Math.min(100, Math.round((completed / total) * 100));
}
