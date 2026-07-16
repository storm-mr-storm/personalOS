import { Barbell } from "@appica/icons-react";

import { NutritionCard } from "@/components/dashboard/nutrition-card";
import { OperatingSection } from "@/components/dashboard/operating-section";
import { TodaySourceIndicator } from "@/components/dashboard/today-source-indicator";
import { WorkoutCard } from "@/components/dashboard/workout-card";
import {
  createDashboardRepository,
  type DashboardRepository,
} from "@/lib/dashboard-repository";
import { mapFitnessDashboardDataToSectionProps } from "@/lib/dashboard-repository/fitness-ui-mapper";

interface FitnessDashboardSectionProps {
  repository?: DashboardRepository;
  source?: "mock" | "obsidian";
}

export async function FitnessDashboardSection({
  repository,
  source,
}: FitnessDashboardSectionProps = {}) {
  const dataSource = source ?? getConfiguredFitnessSource();
  const result = await loadFitnessSectionProps({
    repository,
    source,
    dataSource,
  });

  if (!result.ok) return <FitnessDashboardErrorState source={dataSource} />;

  return (
    <OperatingSection
      id="fitness"
      title="Fitness"
      summary={getSummaryWithSource(result.props.summary, dataSource)}
      icon={Barbell}
    >
      <WorkoutCard workout={result.props.workout} />
      <NutritionCard nutrition={result.props.nutrition} />
    </OperatingSection>
  );
}

async function loadFitnessSectionProps({
  repository,
  source,
  dataSource,
}: FitnessDashboardSectionProps & {
  dataSource: "mock" | "obsidian";
}) {
  try {
    const fitnessRepository =
      repository ??
      createDashboardRepository(source ? { dataSource: source } : undefined);
    const fitness = await fitnessRepository.getFitness();

    return {
      ok: true as const,
      props: mapFitnessDashboardDataToSectionProps(fitness, {
        source: dataSource,
      }),
    };
  } catch {
    return { ok: false as const };
  }
}

function FitnessDashboardErrorState({
  source,
}: {
  source: "mock" | "obsidian";
}) {
  return (
    <OperatingSection
      id="fitness"
      title="Fitness"
      summary={getSummaryWithSource("Unavailable", source)}
      icon={Barbell}
    >
      <section className="rounded-md border border-border bg-background p-5 lg:col-span-2">
        <h3 className="text-sm font-semibold text-foreground-intense">
          Generated Fitness data is unavailable.
        </h3>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-foreground-strong">
          The Fitness section could not load the configured data source.
          Regenerate the normalized Fitness state and refresh the dashboard.
        </p>
        {source === "obsidian" ? (
          <code className="mt-4 block w-fit rounded-md border border-border bg-background-muted px-3 py-2 text-xs text-foreground-strong">
            pnpm vault:build:fitness
          </code>
        ) : null}
      </section>
    </OperatingSection>
  );
}

function getConfiguredFitnessSource() {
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
