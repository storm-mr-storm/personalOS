import { Briefcase } from "@appica/icons-react";

import { NotesDocumentsCard } from "@/components/dashboard/notes-documents-card";
import { OperatingSection } from "@/components/dashboard/operating-section";
import { TodaySourceIndicator } from "@/components/dashboard/today-source-indicator";
import { WorkCard } from "@/components/dashboard/work-card";
import {
  createDashboardRepository,
  type DashboardRepository,
} from "@/lib/dashboard-repository";
import { mapWorkDashboardDataToSectionProps } from "@/lib/dashboard-repository/work-ui-mapper";

interface WorkDashboardSectionProps {
  repository?: DashboardRepository;
  source?: "mock" | "obsidian";
}

export async function WorkDashboardSection({
  repository,
  source,
}: WorkDashboardSectionProps = {}) {
  const dataSource = source ?? getConfiguredWorkSource();
  const result = await loadWorkSectionProps({ repository, source, dataSource });

  if (!result.ok) return <WorkDashboardErrorState source={dataSource} />;

  return (
    <OperatingSection
      id="work"
      title="Work"
      summary={getSummaryWithSource(result.props.summary, dataSource)}
      icon={Briefcase}
    >
      <WorkCard
        profiles={result.props.profiles}
        displayMode={result.props.displayMode}
      />
      <NotesDocumentsCard recentFiles={result.props.recentFiles} />
    </OperatingSection>
  );
}

async function loadWorkSectionProps({
  repository,
  source,
  dataSource,
}: WorkDashboardSectionProps & {
  dataSource: "mock" | "obsidian";
}) {
  try {
    const workRepository =
      repository ??
      createDashboardRepository(source ? { dataSource: source } : undefined);
    const work = await workRepository.getWork();

    return {
      ok: true as const,
      props: mapWorkDashboardDataToSectionProps(work, {
        source: dataSource,
      }),
    };
  } catch {
    return { ok: false as const };
  }
}

function WorkDashboardErrorState({
  source,
}: {
  source: "mock" | "obsidian";
}) {
  return (
    <OperatingSection
      id="work"
      title="Work"
      summary={getSummaryWithSource("Unavailable", source)}
      icon={Briefcase}
    >
      <section className="rounded-md border border-border bg-background p-5 lg:col-span-2">
        <h3 className="text-sm font-semibold text-foreground-intense">
          Generated Work data is unavailable.
        </h3>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-foreground-strong">
          The Work section could not load the configured data source. Regenerate
          the normalized Work state and refresh the dashboard.
        </p>
        {source === "obsidian" ? (
          <code className="mt-4 block w-fit rounded-md border border-border bg-background-muted px-3 py-2 text-xs text-foreground-strong">
            pnpm vault:build:work
          </code>
        ) : null}
      </section>
    </OperatingSection>
  );
}

function getConfiguredWorkSource() {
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
