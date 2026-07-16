import { BuildingBank } from "@appica/icons-react";

import { MarketsCard } from "@/components/dashboard/markets-card";
import { NewsCard } from "@/components/dashboard/news-card";
import { OperatingSection } from "@/components/dashboard/operating-section";
import { TodaySourceIndicator } from "@/components/dashboard/today-source-indicator";
import {
  createDashboardRepository,
  type DashboardRepository,
} from "@/lib/dashboard-repository";
import { mapFinanceDashboardDataToSectionProps } from "@/lib/dashboard-repository/finance-ui-mapper";

interface FinanceDashboardSectionProps {
  repository?: DashboardRepository;
  source?: "mock" | "obsidian";
}

export async function FinanceDashboardSection({
  repository,
  source,
}: FinanceDashboardSectionProps = {}) {
  const dataSource = source ?? getConfiguredFinanceSource();
  const result = await loadFinanceSectionProps({
    repository,
    source,
    dataSource,
  });

  if (!result.ok) return <FinanceDashboardErrorState source={dataSource} />;

  return (
    <OperatingSection
      id="finance"
      title="Finance"
      summary={getSummaryWithSource(result.props.summary, dataSource)}
      icon={BuildingBank}
    >
      <NewsCard news={result.props.news} />
      <MarketsCard markets={result.props.markets} />
    </OperatingSection>
  );
}

async function loadFinanceSectionProps({
  repository,
  source,
  dataSource,
}: FinanceDashboardSectionProps & {
  dataSource: "mock" | "obsidian";
}) {
  try {
    const financeRepository =
      repository ??
      createDashboardRepository(source ? { dataSource: source } : undefined);
    const finance = await financeRepository.getFinance();

    return {
      ok: true as const,
      props: mapFinanceDashboardDataToSectionProps(finance, {
        source: dataSource,
      }),
    };
  } catch {
    return { ok: false as const };
  }
}

function FinanceDashboardErrorState({
  source,
}: {
  source: "mock" | "obsidian";
}) {
  return (
    <OperatingSection
      id="finance"
      title="Finance"
      summary={getSummaryWithSource("Unavailable", source)}
      icon={BuildingBank}
    >
      <section className="rounded-md border border-border bg-background p-5 lg:col-span-2">
        <h3 className="text-sm font-semibold text-foreground-intense">
          Generated Finance data is unavailable.
        </h3>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-foreground-strong">
          The Finance section could not load the configured data source.
          Regenerate the normalized Finance state and refresh the dashboard.
        </p>
        {source === "obsidian" ? (
          <code className="mt-4 block w-fit rounded-md border border-border bg-background-muted px-3 py-2 text-xs text-foreground-strong">
            pnpm vault:build:finance
          </code>
        ) : null}
      </section>
    </OperatingSection>
  );
}

function getConfiguredFinanceSource() {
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
