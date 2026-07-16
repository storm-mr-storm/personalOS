import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

import type { CalendarEvent, Task, TaskGroup } from "@/types";

import {
  GeneratedFitnessFileMissingError,
  GeneratedFitnessJsonMalformedError,
  GeneratedFitnessReadFailureError,
  GeneratedFitnessSchemaMismatchError,
  GeneratedFinanceFileMissingError,
  GeneratedFinanceJsonMalformedError,
  GeneratedFinanceReadFailureError,
  GeneratedFinanceSchemaMismatchError,
  GeneratedGoalsFileMissingError,
  GeneratedGoalsJsonMalformedError,
  GeneratedGoalsReadFailureError,
  GeneratedGoalsSchemaMismatchError,
  GeneratedTodayFileMissingError,
  GeneratedTodayJsonMalformedError,
  GeneratedTodayReadFailureError,
  GeneratedTodaySchemaMismatchError,
  GeneratedWorkFileMissingError,
  GeneratedWorkJsonMalformedError,
  GeneratedWorkReadFailureError,
  GeneratedWorkSchemaMismatchError,
} from "./errors";
import {
  generatedFitnessDashboardStateSchema,
  generatedFinanceDashboardStateSchema,
  generatedGoalsDashboardStateSchema,
  generatedTodayDashboardStateSchema,
  generatedWorkDashboardStateSchema,
  type GeneratedFitnessDashboardState,
  type GeneratedFinanceDashboardState,
  type GeneratedGoalsDashboardState,
  type GeneratedTodayDashboardState,
  type GeneratedWorkDashboardState,
} from "./generated-schema";
import type {
  DashboardRepository,
  FitnessDashboardData,
  FitnessNutritionMetricData,
  FinanceDashboardData,
  FinanceMarketAssetData,
  FinanceNewsStoryData,
  GoalsDashboardData,
  RecentWorkFileData,
  TodayDashboardData,
  WorkDashboardData,
  WorkProfileData,
} from "./types";

export interface GeneratedJsonDashboardRepositoryOptions {
  filePath?: string;
  todayFilePath?: string;
  workFilePath?: string;
  fitnessFilePath?: string;
  goalsFilePath?: string;
  financeFilePath?: string;
}

export class GeneratedJsonDashboardRepository implements DashboardRepository {
  private readonly todayFilePath: string;
  private readonly workFilePath: string;
  private readonly fitnessFilePath: string;
  private readonly goalsFilePath: string;
  private readonly financeFilePath: string;

  constructor(options: GeneratedJsonDashboardRepositoryOptions = {}) {
    this.todayFilePath =
      options.todayFilePath ??
      options.filePath ??
      path.resolve(process.cwd(), "generated", "today-dashboard-state.json");
    this.workFilePath =
      options.workFilePath ??
      path.resolve(process.cwd(), "generated", "work-dashboard-state.json");
    this.fitnessFilePath =
      options.fitnessFilePath ??
      path.resolve(process.cwd(), "generated", "fitness-dashboard-state.json");
    this.goalsFilePath =
      options.goalsFilePath ??
      path.resolve(process.cwd(), "generated", "goals-dashboard-state.json");
    this.financeFilePath =
      options.financeFilePath ??
      path.resolve(process.cwd(), "generated", "finance-dashboard-state.json");
  }

  async getToday(date?: string): Promise<TodayDashboardData> {
    const generated = await this.readGeneratedTodayState();

    if (date && generated.today.date !== date) {
      throw new GeneratedTodaySchemaMismatchError(
        `requested date ${date} does not match generated date ${generated.today.date}`,
      );
    }

    return mapGeneratedTodayToDashboardData(generated);
  }

  async getWork(): Promise<WorkDashboardData> {
    const generated = await this.readGeneratedWorkState();

    return mapGeneratedWorkToDashboardData(generated);
  }

  async getFitness(): Promise<FitnessDashboardData> {
    const generated = await this.readGeneratedFitnessState();

    return mapGeneratedFitnessToDashboardData(generated);
  }

  async getGoals(): Promise<GoalsDashboardData> {
    const generated = await this.readGeneratedGoalsState();

    return mapGeneratedGoalsToDashboardData(generated);
  }

  async getFinance(): Promise<FinanceDashboardData> {
    const generated = await this.readGeneratedFinanceState();

    return mapGeneratedFinanceToDashboardData(generated);
  }

  private async readGeneratedTodayState() {
    let raw: string;

    try {
      raw = await readFile(this.todayFilePath, "utf8");
    } catch (error) {
      if (isMissingFileError(error)) {
        throw new GeneratedTodayFileMissingError(this.todayFilePath);
      }

      throw new GeneratedTodayReadFailureError(
        this.todayFilePath,
        error instanceof Error ? error.message : "Unknown filesystem error",
      );
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new GeneratedTodayJsonMalformedError(this.todayFilePath);
    }

    const result = generatedTodayDashboardStateSchema.safeParse(parsed);

    if (!result.success) {
      throw new GeneratedTodaySchemaMismatchError(
        result.error.issues
          .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
          .join("; "),
      );
    }

    return result.data;
  }

  private async readGeneratedWorkState() {
    let raw: string;

    try {
      raw = await readFile(this.workFilePath, "utf8");
    } catch (error) {
      if (isMissingFileError(error)) {
        throw new GeneratedWorkFileMissingError(this.workFilePath);
      }

      throw new GeneratedWorkReadFailureError(
        this.workFilePath,
        error instanceof Error ? error.message : "Unknown filesystem error",
      );
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new GeneratedWorkJsonMalformedError(this.workFilePath);
    }

    const result = generatedWorkDashboardStateSchema.safeParse(parsed);

    if (!result.success) {
      throw new GeneratedWorkSchemaMismatchError(
        result.error.issues
          .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
          .join("; "),
      );
    }

    return result.data;
  }

  private async readGeneratedFitnessState() {
    let raw: string;

    try {
      raw = await readFile(this.fitnessFilePath, "utf8");
    } catch (error) {
      if (isMissingFileError(error)) {
        throw new GeneratedFitnessFileMissingError(this.fitnessFilePath);
      }

      throw new GeneratedFitnessReadFailureError(
        this.fitnessFilePath,
        error instanceof Error ? error.message : "Unknown filesystem error",
      );
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new GeneratedFitnessJsonMalformedError(this.fitnessFilePath);
    }

    const result = generatedFitnessDashboardStateSchema.safeParse(parsed);

    if (!result.success) {
      throw new GeneratedFitnessSchemaMismatchError(
        result.error.issues
          .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
          .join("; "),
      );
    }

    return result.data;
  }

  private async readGeneratedGoalsState() {
    let raw: string;

    try {
      raw = await readFile(this.goalsFilePath, "utf8");
    } catch (error) {
      if (isMissingFileError(error)) {
        throw new GeneratedGoalsFileMissingError(this.goalsFilePath);
      }

      throw new GeneratedGoalsReadFailureError(
        this.goalsFilePath,
        error instanceof Error ? error.message : "Unknown filesystem error",
      );
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new GeneratedGoalsJsonMalformedError(this.goalsFilePath);
    }

    const result = generatedGoalsDashboardStateSchema.safeParse(parsed);

    if (!result.success) {
      throw new GeneratedGoalsSchemaMismatchError(
        result.error.issues
          .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
          .join("; "),
      );
    }

    return result.data;
  }

  private async readGeneratedFinanceState() {
    let raw: string;

    try {
      raw = await readFile(this.financeFilePath, "utf8");
    } catch (error) {
      if (isMissingFileError(error)) {
        throw new GeneratedFinanceFileMissingError(this.financeFilePath);
      }

      throw new GeneratedFinanceReadFailureError(
        this.financeFilePath,
        error instanceof Error ? error.message : "Unknown filesystem error",
      );
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new GeneratedFinanceJsonMalformedError(this.financeFilePath);
    }

    const result = generatedFinanceDashboardStateSchema.safeParse(parsed);

    if (!result.success) {
      throw new GeneratedFinanceSchemaMismatchError(
        result.error.issues
          .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
          .join("; "),
      );
    }

    return result.data;
  }
}

function mapGeneratedTodayToDashboardData(
  generated: GeneratedTodayDashboardState,
): TodayDashboardData {
  const { today } = generated;
  const taskGroups = [
    {
      id: "work",
      label: "work",
      tasks: today.tasks.work.items.map(mapGeneratedTaskToTask),
    },
    {
      id: "personal",
      label: "personal",
      tasks: today.tasks.personal.items.map(mapGeneratedTaskToTask),
    },
  ] satisfies TaskGroup[];
  const todayTasks = taskGroups.flatMap((group) => group.tasks);

  return {
    date: today.date,
    title: today.title,
    timezone: today.timezone,
    chiefOfStaffBrief: {
      headline: today.chiefOfStaffBrief,
      detail: "",
      priorities: today.focus.map((item, index) => ({
        id: createStableId("focus", item, String(index)),
        label: item,
        detail: "",
        category: "work",
      })),
    },
    focus: today.focus,
    taskGroups,
    todayTasks,
    taskSummary: {
      work: {
        total: today.tasks.work.total,
        completed: today.tasks.work.completed,
        remaining: today.tasks.work.remaining,
      },
      personal: {
        total: today.tasks.personal.total,
        completed: today.tasks.personal.completed,
        remaining: today.tasks.personal.remaining,
      },
      total: today.tasks.total,
      completed: today.tasks.completed,
      remaining: today.tasks.remaining,
    },
    calendar: {
      weekLabel: formatWeekLabel(today.calendar.weekStart, today.calendar.weekEnd),
      weekStart: today.calendar.weekStart ?? today.date,
      selectedDate: today.calendar.selectedDate,
      days: buildCalendarDays(today.calendar.weekStart, today.date),
      hours: getCalendarHours(today.calendar.events),
      events: today.calendar.events.map(mapGeneratedEventToCalendarEvent),
      selectedDateEvents: today.calendar.selectedDateEvents.map(
        mapGeneratedEventToCalendarEvent,
      ),
      eventCount: today.calendar.eventCount,
      hasAdjacentWeekData: false,
    },
    dailySchedule: today.dailySchedule.map((item) => ({
      id: item.id,
      title: item.title,
      startTime: item.startTime,
      ...(item.eventId ? { eventId: item.eventId } : {}),
    })),
    attention: today.attention,
    relatedLinks: today.related.map((link, index) => ({
      id: createStableId("related", link.resolvedPath ?? link.target, String(index)),
      label: link.alias ?? getLinkLabel(link.target),
    })),
  };
}

function mapGeneratedWorkToDashboardData(
  generated: GeneratedWorkDashboardState,
): WorkDashboardData {
  const profiles = generated.work.profiles
    .map(mapGeneratedWorkProfile)
    .sort((a, b) => getWorkTypeSort(a.workType) - getWorkTypeSort(b.workType));
  const fullTime = profiles.find((profile) => profile.workType === "full-time");
  const sideHustle = profiles.find(
    (profile) => profile.workType === "side-hustle",
  );

  if (!fullTime || !sideHustle) {
    throw new GeneratedWorkSchemaMismatchError(
      "Work state must include full-time and side-hustle profiles",
    );
  }

  return {
    profiles,
    fullTime,
    sideHustle,
    recentFiles: generated.work.recentFiles.map(mapGeneratedRecentWorkFile),
  };
}

function mapGeneratedWorkProfile(
  profile: GeneratedWorkDashboardState["work"]["profiles"][number],
): WorkProfileData {
  return {
    id: profile.workType,
    label: profile.workType === "full-time" ? "Full-Time Job" : "Side Hustle",
    title: profile.title,
    heading:
      profile.workType === "full-time"
        ? "FULL-TIME JOB"
        : "SIDE HUSTLE",
    workType: profile.workType,
    currentFocus: profile.currentFocus,
    nextMilestone: profile.nextMilestone,
    activePriorities: profile.activePriorities,
    risk: profile.risk,
    areas: profile.areasOfFocus.map((area) => ({
      id: area.id,
      title: area.title,
      tasks: area.tasks,
      progress: area.progress,
    })),
  };
}

function mapGeneratedRecentWorkFile(
  file: GeneratedWorkDashboardState["work"]["recentFiles"][number],
): RecentWorkFileData {
  return {
    id: file.id,
    fileName: file.fileName,
    title: file.title,
    fileType: file.fileType,
    updatedAt: file.updatedAt,
    updatedLabel: formatUpdatedLabel(file.updatedAt),
  };
}

function mapGeneratedFitnessToDashboardData(
  generated: GeneratedFitnessDashboardState,
): FitnessDashboardData {
  const { workout, nutrition } = generated.fitness;
  const equipmentLabel = formatListLabel(workout.equipment.map(capitalizeLabel));
  const intensityLabel = capitalizeLabel(workout.intensity);

  return {
    workout: {
      id: workout.id,
      title: workout.title,
      date: workout.date,
      durationMinutes: workout.durationMinutes,
      durationLabel: `${workout.durationMinutes} minutes`,
      equipment: workout.equipment,
      equipmentLabel,
      intensity: workout.intensity,
      intensityLabel,
      metadataLabel: [intensityLabel, equipmentLabel].filter(Boolean).join(" · "),
      actionLabel: `${workout.durationMinutes} minutes`,
      steps: workout.steps.map((step) => ({
        id: step.id,
        label: step.title,
        completed: step.completed,
      })),
      completedSteps: workout.completedSteps,
      totalSteps: workout.totalSteps,
      progress: workout.progress,
      notes: workout.notes,
      modifications: workout.modifications,
      completionSummary: workout.completionSummary,
    },
    nutrition: {
      id: nutrition.id,
      title: nutrition.title,
      date: nutrition.date,
      tasks: nutrition.tasks.map((task) => ({
        id: task.id,
        label: task.title,
        completed: task.completed,
      })),
      completedTasks: nutrition.completedTasks,
      totalTasks: nutrition.totalTasks,
      taskProgress: nutrition.taskProgress,
      metrics: nutrition.metrics.map(mapGeneratedNutritionMetric),
      weightTrend: nutrition.weightTrend,
    },
  };
}

function mapGeneratedGoalsToDashboardData(
  generated: GeneratedGoalsDashboardState,
): GoalsDashboardData {
  return {
    quarterlyGoals: generated.goals.featuredQuarterlyGoals.map((goal) => ({
      id: goal.id,
      title: goal.title,
      description: goal.description,
      progress: clampProgress(goal.progress),
      status: goal.status,
      statusLabel: formatStatusLabel(goal.status),
      nextMilestone: goal.nextMilestone,
    })),
    lifeGoals: generated.goals.lifeGoals.map((goal) => ({
      id: goal.id,
      title: goal.title,
      category: goal.category,
      categoryLabel: formatCategoryLabel(goal.category),
    })),
  };
}

function mapGeneratedFinanceToDashboardData(
  generated: GeneratedFinanceDashboardState,
): FinanceDashboardData {
  const { finance } = generated;

  return {
    dataStatus: finance.dataStatus,
    news: {
      categories: finance.news.categories.map((category) => ({
        id: category,
        label: formatFinanceNewsCategoryLabel(category),
      })),
      storiesByCategory: {
        finance: sortByOrder(finance.news.storiesByCategory.finance).map(
          mapGeneratedFinanceStory,
        ),
        tech: sortByOrder(finance.news.storiesByCategory.tech).map(
          mapGeneratedFinanceStory,
        ),
        politics: sortByOrder(finance.news.storiesByCategory.politics).map(
          mapGeneratedFinanceStory,
        ),
      },
      storyCountByCategory: finance.news.storyCountByCategory,
      storyLimitPerCategory: finance.news.storyLimitPerCategory,
      demoLabel: "Demo news",
    },
    markets: {
      categories: finance.markets.categories.map((category) => ({
        id: category,
        label: formatFinanceMarketCategoryLabel(category),
      })),
      assetsByCategory: {
        market: sortByOrder(finance.markets.assetsByCategory.market).map(
          mapGeneratedFinanceAsset,
        ),
        crypto: sortByOrder(finance.markets.assetsByCategory.crypto).map(
          mapGeneratedFinanceAsset,
        ),
      },
      assetCountByCategory: finance.markets.assetCountByCategory,
      demoLabel: "Demo market data",
    },
  };
}

function mapGeneratedFinanceStory(
  story: GeneratedFinanceDashboardState["finance"]["news"]["storiesByCategory"]["finance"][number],
): FinanceNewsStoryData {
  return {
    id: story.id,
    headline: story.headline,
    publisher: story.publisher,
    timestamp: story.relativeTime,
    summary: story.summary,
    category: story.category,
    order: story.order,
  };
}

function mapGeneratedFinanceAsset(
  asset: GeneratedFinanceDashboardState["finance"]["markets"]["assetsByCategory"]["market"][number],
): FinanceMarketAssetData {
  const movementLabel = formatSignedPercent(asset.dailyChangePercent);

  return {
    id: asset.id,
    name: asset.name,
    ...(asset.symbol ? { symbol: asset.symbol } : {}),
    displayPrice: asset.displayPrice,
    dailyChangePercent: asset.dailyChangePercent,
    direction: asset.direction,
    movementLabel,
    movementAriaLabel: formatMovementAriaLabel(asset.direction, movementLabel),
    category: asset.category,
    order: asset.order,
  };
}

function mapGeneratedNutritionMetric(
  metric: GeneratedFitnessDashboardState["fitness"]["nutrition"]["metrics"][number],
): FitnessNutritionMetricData {
  return {
    id: metric.id,
    label: metric.label,
    current: metric.current,
    goal: metric.goal,
    unit: metric.unit,
    progress: metric.progress,
    displayValue: formatFitnessMetricValue(metric),
  };
}

function getWorkTypeSort(workType: WorkProfileData["workType"]) {
  return workType === "full-time" ? 0 : 1;
}

function mapGeneratedTaskToTask(task: {
  id: string;
  title: string;
  completed: boolean;
}): Task {
  return {
    id: task.id,
    label: task.title,
    completed: task.completed,
  };
}

function mapGeneratedEventToCalendarEvent(event: {
  id: string;
  title: string;
  start: string;
  end: string;
  date: string;
  category: "work" | "personal" | "health" | "family" | "focus";
}): CalendarEvent {
  return {
    id: event.id,
    title: event.title,
    category: mapEventCategory(event.category),
    dayIndex: getDayIndex(event.date),
    startHour: getDecimalHour(event.start),
    durationHours: getDurationHours(event.start, event.end),
  };
}

function mapEventCategory(
  category: "work" | "personal" | "health" | "family" | "focus",
): CalendarEvent["category"] {
  return category === "work" || category === "focus" ? "work" : "personal";
}

function buildCalendarDays(weekStart: string | undefined, selectedDate: string) {
  if (!weekStart) return [];

  const start = parseDateOnly(weekStart);
  const selected = parseDateOnly(selectedDate);
  const labels = ["M", "T", "W", "T", "F", "S", "S"];

  return labels.map((label, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);

    return {
      label,
      date: date.getUTCDate(),
      ...(sameUtcDate(date, selected) ? { isCurrent: true } : {}),
    };
  });
}

function formatWeekLabel(weekStart: string | undefined, weekEnd: string | undefined) {
  if (!weekStart || !weekEnd) return "";

  const start = parseDateOnly(weekStart);
  const end = parseDateOnly(weekEnd);
  const month = new Intl.DateTimeFormat("en-US", {
    month: "short",
    timeZone: "UTC",
  }).format(start);
  const endMonth = new Intl.DateTimeFormat("en-US", {
    month: "short",
    timeZone: "UTC",
  }).format(end);

  return `${month} ${start.getUTCDate()} - ${
    month === endMonth ? "" : `${endMonth} `
  }${end.getUTCDate()}, ${end.getUTCFullYear()}`;
}

function getCalendarHours(events: GeneratedTodayDashboardState["today"]["calendar"]["events"]) {
  const hours = new Set<number>();

  for (const event of events) {
    hours.add(Math.floor(getDecimalHour(event.start)));
    hours.add(Math.ceil(getDecimalHour(event.end)));
  }

  if (hours.size === 0) return [9, 10, 11, 12, 13, 14, 15, 16, 17];

  const min = Math.min(...hours);
  const max = Math.max(...hours);
  const result: number[] = [];

  for (let hour = min; hour <= max; hour += 1) {
    result.push(hour);
  }

  return result;
}

function getDayIndex(date: string) {
  const parsed = parseDateOnly(date);
  const day = parsed.getUTCDay();

  return day === 0 ? 6 : day - 1;
}

function getDecimalHour(timestamp: string) {
  const match = /T(\d{2}):(\d{2})/.exec(timestamp);

  if (!match) return 0;

  return Number(match[1]) + Number(match[2]) / 60;
}

function getDurationHours(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / 3600000;
}

function parseDateOnly(date: string) {
  return new Date(`${date}T00:00:00Z`);
}

function sameUtcDate(a: Date, b: Date) {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

function getLinkLabel(target: string) {
  return target.split("/").at(-1) ?? target;
}

function formatUpdatedLabel(timestamp: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

function formatFitnessMetricValue(
  metric: GeneratedFitnessDashboardState["fitness"]["nutrition"]["metrics"][number],
) {
  const current = formatNumber(metric.current);
  const goal = formatNumber(metric.goal);

  if (metric.id === "calories" || metric.id === "steps") {
    return `${current} / ${goal}`;
  }

  return `${current} ${metric.unit} / ${goal} ${metric.unit}`;
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 1,
  }).format(value);
}

function clampProgress(progress: number) {
  return Math.min(100, Math.max(0, progress));
}

function formatStatusLabel(status: string) {
  switch (status) {
    case "on-track":
      return "On track";
    case "in-progress":
      return "In progress";
    case "paused":
      return "Paused";
    case "completed":
      return "Completed";
    default:
      return status
        .split("-")
        .filter(Boolean)
        .map(capitalizeLabel)
        .join(" ");
  }
}

function formatCategoryLabel(category: string) {
  return category
    .split("-")
    .filter(Boolean)
    .map(capitalizeLabel)
    .join(" ");
}

function formatFinanceNewsCategoryLabel(category: string) {
  return formatCategoryLabel(category);
}

function formatFinanceMarketCategoryLabel(category: string) {
  return category === "market" ? "Market Data" : formatCategoryLabel(category);
}

function formatSignedPercent(value: number) {
  const absolute = Math.abs(value).toFixed(2);

  if (value > 0) return `+${absolute}%`;
  if (value < 0) return `-${absolute}%`;

  return "0.00%";
}

function formatMovementAriaLabel(direction: string, movementLabel: string) {
  switch (direction) {
    case "up":
      return `Up ${movementLabel}`;
    case "down":
      return `Down ${movementLabel}`;
    default:
      return `Flat ${movementLabel}`;
  }
}

function formatListLabel(values: string[]) {
  if (values.length === 0) return "";
  if (values.length === 1) return values[0];

  return `${values.slice(0, -1).join(", ")} and ${values.at(-1)}`;
}

function capitalizeLabel(value: string) {
  if (!value) return value;

  return value.charAt(0).toUpperCase() + value.slice(1);
}

function sortByOrder<T extends { order: number }>(items: T[]) {
  return [...items].sort((a, b) => a.order - b.order);
}

function createStableId(prefix: string, ...parts: string[]) {
  const hash = createHash("sha256").update(parts.join("|")).digest("hex");

  return `${prefix}-${hash.slice(0, 12)}`;
}

function isMissingFileError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}
