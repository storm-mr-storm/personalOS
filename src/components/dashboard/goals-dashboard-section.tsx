import { Target } from "@appica/icons-react";

import { LifeGoalsCard } from "@/components/dashboard/life-goals-card";
import { OperatingSection } from "@/components/dashboard/operating-section";
import { QuarterlyGoalsCard } from "@/components/dashboard/quarterly-goals-card";
import { TodaySourceIndicator } from "@/components/dashboard/today-source-indicator";
import {
  createDashboardRepository,
  type DashboardRepository,
} from "@/lib/dashboard-repository";
import { mapGoalsDashboardDataToSectionProps } from "@/lib/dashboard-repository/goals-ui-mapper";

interface GoalsDashboardSectionProps {
  repository?: DashboardRepository;
  source?: "mock" | "obsidian";
}

export async function GoalsDashboardSection({
  repository,
  source,
}: GoalsDashboardSectionProps = {}) {
  const dataSource = source ?? getConfiguredGoalsSource();
  const result = await loadGoalsSectionProps({ repository, source });

  if (!result.ok) return <GoalsDashboardErrorState source={dataSource} />;

  return (
    <OperatingSection
      id="goals"
      title="Goals"
      summary={getSummaryWithSource(result.props.summary, dataSource)}
      icon={Target}
    >
      <QuarterlyGoalsCard goals={result.props.quarterlyGoals} />
      <LifeGoalsCard goals={result.props.lifeGoals} />
    </OperatingSection>
  );
}

async function loadGoalsSectionProps({
  repository,
  source,
}: GoalsDashboardSectionProps) {
  try {
    const goalsRepository =
      repository ??
      createDashboardRepository(source ? { dataSource: source } : undefined);
    const goals = await goalsRepository.getGoals();

    return {
      ok: true as const,
      props: mapGoalsDashboardDataToSectionProps(goals),
    };
  } catch {
    return { ok: false as const };
  }
}

function GoalsDashboardErrorState({
  source,
}: {
  source: "mock" | "obsidian";
}) {
  return (
    <OperatingSection
      id="goals"
      title="Goals"
      summary={getSummaryWithSource("Unavailable", source)}
      icon={Target}
    >
      <section className="rounded-md border border-border bg-background p-5 lg:col-span-2">
        <h3 className="text-sm font-semibold text-foreground-intense">
          Generated Goals data is unavailable.
        </h3>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-foreground-strong">
          The Goals section could not load the configured data source.
          Regenerate the normalized Goals state and refresh the dashboard.
        </p>
        {source === "obsidian" ? (
          <code className="mt-4 block w-fit rounded-md border border-border bg-background-muted px-3 py-2 text-xs text-foreground-strong">
            pnpm vault:build:goals
          </code>
        ) : null}
      </section>
    </OperatingSection>
  );
}

function getConfiguredGoalsSource() {
  return process.env.DASHBOARD_DATA_SOURCE === "obsidian" ? "obsidian" : "mock";
}

function getSummaryWithSource(summary: string, source: "mock" | "obsidian") {
  if (process.env.NODE_ENV === "production") return summary;

  return (
    <>
      {summary}
      <TodaySourceIndicator source={source} />
    </>
  );
}
