import type { FinanceDashboardData } from "./types";

export interface FinanceSectionProps {
  news: FinanceDashboardData["news"];
  markets: FinanceDashboardData["markets"];
  summary: string;
}

export function mapFinanceDashboardDataToSectionProps(
  finance: FinanceDashboardData,
  options: { source: "mock" | "obsidian" },
): FinanceSectionProps {
  return {
    news: finance.news,
    markets: finance.markets,
    summary:
      options.source === "mock"
        ? "Monthly review due"
        : `${getStoryCount(finance)} demo stories`,
  };
}

function getStoryCount(finance: FinanceDashboardData) {
  return Object.values(finance.news.storyCountByCategory).reduce(
    (total, count) => total + count,
    0,
  );
}
