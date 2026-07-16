import type { WorkDashboardData } from "./types";

export interface WorkSectionProps {
  profiles: WorkDashboardData["profiles"];
  recentFiles: WorkDashboardData["recentFiles"];
  summary: string;
  displayMode: "compact" | "detailed";
}

export function mapWorkDashboardDataToSectionProps(
  work: WorkDashboardData,
  options: { source: "mock" | "obsidian" },
): WorkSectionProps {
  return {
    profiles: work.profiles,
    recentFiles: work.recentFiles,
    summary:
      options.source === "mock"
        ? "3 active priorities"
        : `${work.profiles.length} active profiles`,
    displayMode: options.source === "mock" ? "compact" : "detailed",
  };
}

