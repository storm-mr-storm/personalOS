"use client";

import { Checkbox } from "@appica/ui-react/checkbox";
import { cn } from "@/lib/utils";
import type { Task } from "@/types";

interface TaskListProps {
  tasks: Task[];
  onToggle: (taskId: string, completed: boolean) => void;
}

export function TaskList({ tasks, onToggle }: TaskListProps) {
  return (
    <ul className="space-y-3">
      {tasks.map((task) => (
        <li key={task.id}>
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <Checkbox
              checked={task.completed}
              onCheckedChange={(checked) => onToggle(task.id, checked === true)}
              aria-label={task.label}
              className="text-base"
            />
            <span
              className={cn(
                "text-foreground-strong transition-colors",
                task.completed && "text-foreground-subtle line-through",
              )}
            >
              {task.label}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}
