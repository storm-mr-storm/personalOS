import { Checklist } from "@appica/icons-react";

import { CalendarCard } from "@/components/dashboard/calendar-card";
import { ChiefOfStaffBrief } from "@/components/dashboard/chief-of-staff-brief";
import { OperatingSection } from "@/components/dashboard/operating-section";
import { TasksCard } from "@/components/dashboard/tasks-card";
import { TodaySourceIndicator } from "@/components/dashboard/today-source-indicator";
import {
  createDashboardRepository,
  type DashboardRepository,
} from "@/lib/dashboard-repository";
import { mapTodayDashboardDataToSectionProps } from "@/lib/dashboard-repository/today-ui-mapper";

interface TodayDashboardSectionProps {
  repository?: DashboardRepository;
  source?: "mock" | "obsidian";
}

export async function TodayDashboardSection({
  repository,
  source,
}: TodayDashboardSectionProps = {}) {
  const dataSource = source ?? getConfiguredTodaySource();
  const result = await loadTodaySectionProps({ repository, source, dataSource });

  if (!result.ok) return <TodayDashboardErrorState source={dataSource} />;

  return (
    <>
      <ChiefOfStaffBrief brief={result.props.brief} />

      <OperatingSection
        id="today"
        title="Today at a Glance"
        summary={getSummaryWithSource(result.props.summary, dataSource)}
        icon={Checklist}
      >
        <CalendarCard calendar={result.props.calendar} />
        <TasksCard groups={result.props.taskGroups} />
      </OperatingSection>
    </>
  );
}

async function loadTodaySectionProps({
  repository,
  source,
  dataSource,
}: TodayDashboardSectionProps & {
  dataSource: "mock" | "obsidian";
}) {
  try {
    const todayRepository =
      repository ??
      createDashboardRepository(source ? { dataSource: source } : undefined);
    const today = await todayRepository.getToday();

    return {
      ok: true as const,
      props: mapTodayDashboardDataToSectionProps(today, {
        source: dataSource,
      }),
    };
  } catch {
    return { ok: false as const };
  }
}

function TodayDashboardErrorState({
  source,
}: {
  source: "mock" | "obsidian";
}) {
  return (
    <OperatingSection
      id="today"
      title="Today at a Glance"
      summary={getSummaryWithSource("Unavailable", source)}
      icon={Checklist}
    >
      <section className="rounded-md border border-border bg-background p-5 lg:col-span-2">
        <h3 className="text-sm font-semibold text-foreground-intense">
          Generated Today data is unavailable.
        </h3>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-foreground-strong">
          The Today section could not load the configured data source. Regenerate
          the normalized state and refresh the dashboard.
        </p>
        {source === "obsidian" ? (
          <code className="mt-4 block w-fit rounded-md border border-border bg-background-muted px-3 py-2 text-xs text-foreground-strong">
            pnpm vault:build:today
          </code>
        ) : null}
      </section>
    </OperatingSection>
  );
}

function getConfiguredTodaySource() {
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
