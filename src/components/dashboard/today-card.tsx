"use client";

import Link from "next/link";
import { Button } from "@appica/ui-react/button";
import { Checklist } from "@appica/icons-react";
import { useState } from "react";
import { todayTasks } from "@/data/tasks";
import { CardShell } from "@/components/dashboard/card-shell";
import { NutritionProgress } from "@/components/dashboard/nutrition-progress";
import { TaskList } from "@/components/dashboard/task-list";

export function TodayCard() {
  const [tasks, setTasks] = useState(todayTasks);

  return (
    <CardShell
      title="Today at a Glance"
      icon={Checklist}
      className="min-h-[286px]"
      contentClassName="pt-1"
    >
      <div className="grid gap-6 md:grid-cols-[0.88fr_1.12fr] md:divide-x md:divide-border">
        <div className="flex min-h-48 flex-col md:pr-6">
          <h3 className="mb-4 text-xs font-semibold uppercase tracking-normal text-foreground-intense">
            Today&apos;s Tasks
          </h3>
          <TaskList
            tasks={tasks}
            onToggle={(taskId, completed) =>
              setTasks((items) =>
                items.map((task) =>
                  task.id === taskId ? { ...task, completed } : task,
                ),
              )
            }
          />
          <div className="mt-auto pt-6">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-40"
              nativeButton={false}
              render={<Link href="/tasks" />}
            >
              View all tasks
            </Button>
          </div>
        </div>
        <div className="flex min-h-48 flex-col md:pl-6">
          <h3 className="mb-4 text-xs font-semibold uppercase tracking-normal text-foreground-intense">
            Nutrition Progress
          </h3>
          <NutritionProgress />
          <div className="mt-auto pt-6">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-40"
              nativeButton={false}
              render={<Link href="/nutrition" />}
            >
              View all nutrition
            </Button>
          </div>
        </div>
      </div>
    </CardShell>
  );
}
