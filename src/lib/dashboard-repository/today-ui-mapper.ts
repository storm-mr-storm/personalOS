import type { TodayDashboardData } from "./types";

export interface TodaySectionProps {
  brief: TodayDashboardData["chiefOfStaffBrief"];
  taskGroups: TodayDashboardData["taskGroups"];
  calendar: TodayDashboardData["calendar"];
  summary: string;
}

export function mapTodayDashboardDataToSectionProps(
  today: TodayDashboardData,
  options: { source: "mock" | "obsidian" },
): TodaySectionProps {
  return {
    brief: today.chiefOfStaffBrief,
    taskGroups: today.taskGroups,
    calendar: today.calendar,
    summary:
      options.source === "mock"
        ? "4 tasks open"
        : `${today.taskSummary.remaining} tasks open`,
  };
}
