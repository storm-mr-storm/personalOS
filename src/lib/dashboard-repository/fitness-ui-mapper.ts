import type { FitnessDashboardData } from "./types";

export interface FitnessSectionProps {
  workout: FitnessDashboardData["workout"];
  nutrition: FitnessDashboardData["nutrition"];
  summary: string;
}

export function mapFitnessDashboardDataToSectionProps(
  fitness: FitnessDashboardData,
  options: { source: "mock" | "obsidian" },
): FitnessSectionProps {
  return {
    workout: fitness.workout,
    nutrition: fitness.nutrition,
    summary:
      options.source === "mock"
        ? "1 session planned"
        : `${fitness.workout.totalSteps} workout steps`,
  };
}
