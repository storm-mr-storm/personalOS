import type { Task, TaskGroup } from "@/types";

export const taskGroups: TaskGroup[] = [
  {
    id: "work",
    label: "work",
    tasks: [
      {
        id: "roadmap-decision",
        label: "Finalize the Q3 roadmap decision",
        completed: false,
      },
      {
        id: "research-notes",
        label: "Review customer research notes",
        completed: true,
      },
      {
        id: "stakeholder-follow-up",
        label: "Send stakeholder follow-up notes",
        completed: false,
      },
    ],
  },
  {
    id: "personal",
    label: "personal",
    tasks: [
      {
        id: "travel-transfer",
        label: "Move $600 to the travel fund",
        completed: false,
      },
      {
        id: "strength-session",
        label: "Complete upper-body workout",
        completed: false,
      },
      { id: "family-call", label: "Call Mom", completed: false },
    ],
  },
];

export const todayTasks: Task[] = taskGroups.flatMap((group) => group.tasks);
