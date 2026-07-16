import type { GoalsDashboardData } from "./types";

export interface GoalsSectionProps {
  quarterlyGoals: GoalsDashboardData["quarterlyGoals"];
  lifeGoals: GoalsDashboardData["lifeGoals"];
  summary: string;
}

export function mapGoalsDashboardDataToSectionProps(
  goals: GoalsDashboardData,
): GoalsSectionProps {
  return {
    quarterlyGoals: goals.quarterlyGoals,
    lifeGoals: goals.lifeGoals,
    summary: `${goals.quarterlyGoals.length} quarterly goals`,
  };
}
