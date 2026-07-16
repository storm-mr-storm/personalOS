import type { AppSection } from "@/types";

export const sectionCopy: Record<
  Exclude<AppSection, "overview">,
  {
    title: string;
    kicker: string;
    description: string;
  }
> = {
  news: {
    title: "News",
    kicker: "Signal over noise",
    description:
      "A future news surface for summaries, reading queues, and source-aware briefings.",
  },
  work: {
    title: "Work",
    kicker: "Current commitments",
    description:
      "A focused command view for full-time priorities, side-hustle momentum, and next actions.",
  },
  tasks: {
    title: "Daily Tasks",
    kicker: "Small loops closed",
    description:
      "A daily task queue designed to stay lightweight while still feeding the larger operating system.",
  },
  nutrition: {
    title: "Nutrition",
    kicker: "Personal maintenance",
    description:
      "A compact habit tracker for hydration, supplements, protein, steps, and future health notes.",
  },
  calendar: {
    title: "Calendar",
    kicker: "Time as terrain",
    description:
      "A weekly planning surface that will later connect to events, routines, and availability.",
  },
  goals: {
    title: "Life Goals",
    kicker: "Long arcs",
    description:
      "A progress view for ambition, lifestyle, learning, finances, and endurance goals.",
  },
  notes: {
    title: "Notes",
    kicker: "Inbox and memory",
    description:
      "A placeholder for Obsidian-backed notes, daily briefs, reminders, and recent writing.",
  },
  archive: {
    title: "Archive",
    kicker: "Stored context",
    description:
      "A quiet place for completed projects, inactive goals, past briefs, and reference material.",
  },
  settings: {
    title: "Settings",
    kicker: "System preferences",
    description:
      "A future home for integrations, capture defaults, theme preferences, and vault mapping.",
  },
};
