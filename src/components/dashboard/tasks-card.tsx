"use client";

import Link from "next/link";
import { Checklist } from "@appica/icons-react";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@appica/ui-react/tabs";
import { useMemo, useState } from "react";
import { taskGroups } from "@/data/tasks";
import { CardShell } from "@/components/dashboard/card-shell";
import { TaskList } from "@/components/dashboard/task-list";
import type { Task, TaskGroup, TaskGroupId } from "@/types";

interface TasksCardProps {
  groups?: TaskGroup[];
}

function getTasksByGroup(groups: TaskGroup[]) {
  return Object.fromEntries(
    groups.map((group) => [group.id, group.tasks]),
  ) as Record<TaskGroupId, Task[]>;
}

function cloneTaskGroups(groups: TaskGroup[]) {
  return groups.map((group) => ({
    ...group,
    tasks: group.tasks.map((task) => ({ ...task })),
  }));
}

export function TasksCard({ groups = taskGroups }: TasksCardProps) {
  const taskGroupsForView = useMemo(() => cloneTaskGroups(groups), [groups]);
  const [tasksByGroup, setTasksByGroup] = useState<Record<TaskGroupId, Task[]>>(
    () => getTasksByGroup(taskGroupsForView),
  );

  return (
    <CardShell
      title="Tasks"
      icon={Checklist}
      action={
        <Link
          href="/tasks"
          className="rounded-sm text-sm text-foreground-strong outline-none hover:text-foreground-intense focus-visible:ring-2 focus-visible:ring-ring"
        >
          Open list
        </Link>
      }
      className="flex h-full flex-col overflow-hidden"
      contentClassName="flex flex-1 flex-col px-0 pb-0"
    >
      <Tabs
        defaultValue="work"
        variant="line"
        size="sm"
        className="flex flex-1 flex-col gap-0"
      >
        <div className="border-b border-border px-5">
          <TabsList
            aria-label="Task category"
            className="self-start justify-start gap-6"
          >
            {taskGroupsForView.map((group) => (
              <TabsTrigger key={group.id} value={group.id}>
                {group.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {taskGroupsForView.map((group) => {
          const tasks = tasksByGroup[group.id];
          const completedCount = tasks.filter((task) => task.completed).length;

          return (
            <TabsContent
              key={group.id}
              value={group.id}
              className="w-full flex-1 px-5 py-4"
            >
              <div className="flex h-full min-h-0 flex-col">
                <TaskList
                  tasks={tasks}
                  onToggle={(taskId, completed) =>
                    setTasksByGroup((groups) => ({
                      ...groups,
                      [group.id]: groups[group.id].map((task) =>
                        task.id === taskId ? { ...task, completed } : task,
                      ),
                    }))
                  }
                />
                <div className="mt-auto flex items-center justify-between border-t border-border pt-4 text-xs text-foreground-muted">
                  <span>{completedCount} complete</span>
                  <span>{tasks.length - completedCount} remaining</span>
                </div>
              </div>
            </TabsContent>
          );
        })}
      </Tabs>
    </CardShell>
  );
}
