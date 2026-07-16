import { GeneratedJsonDashboardRepository } from "./generated-json-dashboard-repository";
import { MockDashboardRepository } from "./mock-dashboard-repository";
import { UnsupportedDashboardDataSourceError } from "./errors";
import type { DashboardDataSource, DashboardRepository } from "./types";

export interface CreateDashboardRepositoryOptions {
  dataSource?: string;
  generatedFilePath?: string;
  todayGeneratedFilePath?: string;
  workGeneratedFilePath?: string;
  fitnessGeneratedFilePath?: string;
  goalsGeneratedFilePath?: string;
  financeGeneratedFilePath?: string;
}

export function createDashboardRepository(
  options: CreateDashboardRepositoryOptions = {},
): DashboardRepository {
  const source = normalizeDataSource(
    options.dataSource ?? process.env.DASHBOARD_DATA_SOURCE ?? "mock",
  );

  switch (source) {
    case "mock":
      return new MockDashboardRepository();
    case "obsidian":
      return new GeneratedJsonDashboardRepository({
        todayFilePath:
          options.todayGeneratedFilePath ?? options.generatedFilePath,
        workFilePath: options.workGeneratedFilePath,
        fitnessFilePath: options.fitnessGeneratedFilePath,
        goalsFilePath: options.goalsGeneratedFilePath,
        financeFilePath: options.financeGeneratedFilePath,
      });
    default:
      throw new UnsupportedDashboardDataSourceError(source);
  }
}

function normalizeDataSource(value: string): DashboardDataSource | string {
  return value.trim().toLowerCase();
}
