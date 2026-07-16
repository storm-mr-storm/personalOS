import type { IconComponent } from "@appica/icons-react";

export type AppSection =
  | "overview"
  | "news"
  | "work"
  | "tasks"
  | "nutrition"
  | "calendar"
  | "goals"
  | "notes"
  | "archive"
  | "settings";

export interface NewsStory {
  id: string;
  rank: number;
  headline: string;
  publisher: string;
  timestamp: string;
}

export interface Task {
  id: string;
  label: string;
  completed: boolean;
}

export type TaskGroupId = "work" | "personal";

export interface TaskGroup {
  id: TaskGroupId;
  label: string;
  tasks: Task[];
}

export interface NutritionHabit {
  id: string;
  label: string;
  valueLabel: string;
  progress: number;
  icon: IconComponent;
}

export interface WorkArea {
  id: string;
  title: string;
  tasks: string[];
  nextUp: string;
  progress: number;
}

export interface WorkProfile {
  id: string;
  label: string;
  heading: string;
  areas: WorkArea[];
}

export interface CalendarDay {
  label: string;
  date: number;
  isCurrent?: boolean;
}

export interface CalendarEvent {
  id: string;
  title: string;
  category: "work" | "personal";
  dayIndex: number;
  startHour: number;
  durationHours: number;
}

export interface LifeGoal {
  id: string;
  name: string;
  progress: number;
  icon: IconComponent;
}

export interface BriefPriority {
  id: string;
  label: string;
  detail: string;
  category: "work" | "fitness" | "finance" | "personal";
}

export interface DocumentItem {
  id: string;
  title: string;
  type: string;
  updated: string;
}

export interface DocumentItemGroup {
  id: "notes" | "documents";
  label: string;
  items: DocumentItem[];
}

export interface WorkoutExercise {
  id: string;
  name: string;
  prescription: string;
  completed: boolean;
}

export interface MarketQuote {
  id: string;
  name: string;
  symbol: string;
  value: string;
  change: string;
  direction: "up" | "down";
}

export interface MarketQuoteGroup {
  id: "markets" | "crypto";
  label: string;
  quotes: MarketQuote[];
}

export interface QuarterlyGoal {
  id: string;
  title: string;
  area: string;
  progress: number;
  nextMilestone: string;
}

export interface QuickLink {
  id: string;
  label: string;
  description: string;
  href: string;
  icon: IconComponent;
}

export interface NavItem {
  label: string;
  href: string;
  section: AppSection;
  icon: IconComponent;
}
