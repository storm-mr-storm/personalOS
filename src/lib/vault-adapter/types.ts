import type { ValidationFinding } from "@/lib/vault-validation/types";

export type AdapterExitCode = 1 | 2;

export interface AdapterWarning {
  code: string;
  message: string;
  file?: string;
  line?: number;
  field?: string;
}

export interface ResolvedVaultLink {
  target: string;
  alias?: string;
  resolvedPath?: string;
  resolved: boolean;
}

export type RelatedLink = ResolvedVaultLink;

export interface DailyTask {
  id: string;
  title: string;
  completed: boolean;
  category: "work" | "personal";
  sourceFile: string;
}

export interface DailyScheduleItem {
  id: string;
  date: string;
  title: string;
  startTime: string;
  originalText: string;
  sourceFile: string;
  eventId?: string;
}

export interface DailySnapshotState {
  date: string;
  title: string;
  generatedAt: string;
  chiefOfStaffBrief: string;
  focus: string[];
  workTasks: DailyTask[];
  personalTasks: DailyTask[];
  dailySchedule: DailyScheduleItem[];
  attention: string[];
  related: RelatedLink[];
}

export interface DailySnapshotOutput {
  schemaVersion: 1;
  generatedAt: string;
  source: {
    type: "obsidian";
    relativeFile: string;
    sourceId: string;
    sourceUpdatedAt: string;
  };
  warnings: AdapterWarning[];
  daily: DailySnapshotState;
}

export interface BuildDailyStateOptions {
  vaultPath: string;
  date?: string;
  now?: Date;
}

export interface BuildDailyStateResult {
  requestedDate: string;
  sourceFile: string;
  state: DailySnapshotOutput;
}

export interface BuildAndWriteDailyStateOptions extends BuildDailyStateOptions {
  outputPath: string;
}

export interface BuildAndWriteDailyStateResult extends BuildDailyStateResult {
  outputPath: string;
}

export interface UnscheduledPriority {
  id: string;
  title: string;
  completed: boolean;
  sourceFile: string;
}

export interface CalendarEvent {
  id: string;
  eventId: string;
  title: string;
  start: string;
  end: string;
  date: string;
  day: string;
  category: "work" | "personal" | "health" | "family" | "focus";
  source: "demo" | "manual" | "calendar";
  status: "confirmed" | "tentative" | "cancelled";
  allDay: boolean;
  location?: string;
  notes?: string;
  related: ResolvedVaultLink[];
  sourceFile: string;
}

export interface WeeklySchedule {
  id: string;
  title: string;
  week: string;
  weekStart: string;
  weekEnd: string;
  timezone: string;
  status: string;
  managedBy: string;
  dataStatus?: string;
  updatedAt: string;
  weeklyFocus: string[];
  events: CalendarEvent[];
  unscheduledPriorities: UnscheduledPriority[];
  notes: string;
  related: ResolvedVaultLink[];
}

export interface WeeklyScheduleOutput {
  schemaVersion: 1;
  generatedAt: string;
  source: {
    type: "obsidian";
    relativeFile: string;
    sourceId: string;
    sourceUpdatedAt: string;
  };
  warnings: AdapterWarning[];
  weeklySchedule: WeeklySchedule;
}

export interface BuildWeeklyScheduleOptions {
  vaultPath: string;
  date: string;
  now?: Date;
}

export interface WeeklyScheduleBuildResult {
  requestedDate: string;
  selectedIsoWeek: string;
  sourceFile: string;
  state: WeeklyScheduleOutput;
}

export interface BuildAndWriteWeeklyScheduleOptions
  extends BuildWeeklyScheduleOptions {
  outputPath: string;
}

export interface BuildAndWriteWeeklyScheduleResult
  extends WeeklyScheduleBuildResult {
  outputPath: string;
}

export interface TodaySourceMetadata {
  relativeFile: string;
  sourceId: string;
  sourceUpdatedAt: string;
}

export interface TodayTaskGroup {
  items: DailyTask[];
  total: number;
  completed: number;
  remaining: number;
}

export interface TodayTasks {
  work: TodayTaskGroup;
  personal: TodayTaskGroup;
  total: number;
  completed: number;
  remaining: number;
}

export interface TodayCalendar {
  week?: string;
  weekStart?: string;
  weekEnd?: string;
  events: CalendarEvent[];
  selectedDate: string;
  selectedDateEvents: CalendarEvent[];
  eventCount: number;
}

export interface TodayRelatedLink extends ResolvedVaultLink {
  origins: Array<"daily" | "weekly">;
}

export interface TodayDashboardState {
  date: string;
  title: string;
  timezone: string;
  chiefOfStaffBrief: string;
  focus: string[];
  tasks: TodayTasks;
  calendar: TodayCalendar;
  dailySchedule: DailyScheduleItem[];
  attention: string[];
  related: TodayRelatedLink[];
}

export interface TodayDashboardOutput {
  schemaVersion: 1;
  generatedAt: string;
  source: {
    type: "obsidian";
    daily: TodaySourceMetadata;
    weekly: TodaySourceMetadata | null;
  };
  warnings: AdapterWarning[];
  today: TodayDashboardState;
}

export interface BuildTodayDashboardStateOptions {
  vaultPath: string;
  date?: string;
  now?: Date;
}

export interface TodayDashboardBuildResult {
  requestedDate: string;
  dailySourceFile: string;
  weeklySourceFile: string | null;
  state: TodayDashboardOutput;
}

export interface BuildAndWriteTodayDashboardStateOptions
  extends BuildTodayDashboardStateOptions {
  outputPath: string;
}

export interface BuildAndWriteTodayDashboardStateResult
  extends TodayDashboardBuildResult {
  outputPath: string;
}

export interface AdapterFailureJson {
  success: false;
  exitCode: AdapterExitCode;
  code: string;
  message: string;
  findings?: ValidationFinding[];
}

export type WorkType = "full-time" | "side-hustle";

export interface WorkFocusArea {
  id: string;
  title: string;
  tasks: string[];
  progress: number;
}

export interface WorkProfileState {
  id: string;
  title: string;
  workType: WorkType;
  status: string;
  managedBy: string;
  currentFocus: string;
  nextMilestone: string;
  activePriorities: string[];
  risk: string;
  areasOfFocus: WorkFocusArea[];
  relatedNotes: ResolvedVaultLink[];
  updatedAt: string;
  sourceFile: string;
}

export type RecentWorkFileType = "meeting-note" | "document";

export interface RecentWorkFile {
  id: string;
  fileName: string;
  title: string;
  fileType: RecentWorkFileType;
  updatedAt: string;
  relatedWork: string;
  sourceFile: string;
}

export interface WorkDashboardState {
  profiles: WorkProfileState[];
  fullTime: WorkProfileState;
  sideHustle: WorkProfileState;
  recentFiles: RecentWorkFile[];
}

export interface WorkDashboardOutput {
  schemaVersion: 1;
  generatedAt: string;
  source: {
    type: "obsidian";
    profileFiles: string[];
    recentFileDirectories: string[];
  };
  warnings: AdapterWarning[];
  work: WorkDashboardState;
}

export interface BuildWorkDashboardStateOptions {
  vaultPath: string;
  now?: Date;
}

export interface WorkDashboardBuildResult {
  fullTimeProfileSource: string;
  sideHustleProfileSource: string;
  recentFilesScanned: number;
  state: WorkDashboardOutput;
}

export interface BuildAndWriteWorkDashboardStateOptions
  extends BuildWorkDashboardStateOptions {
  outputPath: string;
}

export interface BuildAndWriteWorkDashboardStateResult
  extends WorkDashboardBuildResult {
  outputPath: string;
}

export interface FitnessSourceMetadata {
  relativeFile: string;
  sourceId: string;
  sourceUpdatedAt: string;
}

export interface WorkoutStep {
  id: string;
  title: string;
  completed: boolean;
  order: number;
  sourceFile: string;
}

export interface WorkoutPlan {
  id: string;
  title: string;
  date: string;
  status: string;
  managedBy: string;
  durationMinutes: number;
  equipment: string[];
  intensity: string;
  steps: WorkoutStep[];
  completedSteps: number;
  totalSteps: number;
  progress: number;
  notes: string;
  modifications: string;
  completionSummary: string;
  updatedAt: string;
  sourceFile: string;
}

export interface NutritionTask {
  id: string;
  title: string;
  completed: boolean;
  order: number;
  sourceFile: string;
}

export interface NutritionMetric {
  id: string;
  label: string;
  current: number;
  goal: number;
  unit: string;
  progress: number;
  displayValue: string;
}

export interface NutritionState {
  id: string;
  title: string;
  date: string;
  status: string;
  managedBy: string;
  tasks: NutritionTask[];
  completedTasks: number;
  totalTasks: number;
  taskProgress: number;
  metrics: NutritionMetric[];
  weightTrend: string;
  updatedAt: string;
  sourceFile: string;
}

export interface FitnessDashboardState {
  workout: WorkoutPlan;
  nutrition: NutritionState;
}

export interface FitnessDashboardOutput {
  schemaVersion: 1;
  generatedAt: string;
  source: {
    type: "obsidian";
    workout: FitnessSourceMetadata;
    nutrition: FitnessSourceMetadata;
  };
  warnings: AdapterWarning[];
  fitness: FitnessDashboardState;
}

export interface BuildFitnessDashboardStateOptions {
  vaultPath: string;
  now?: Date;
}

export interface FitnessDashboardBuildResult {
  workoutSourceFile: string;
  nutritionSourceFile: string;
  state: FitnessDashboardOutput;
}

export interface BuildAndWriteFitnessDashboardStateOptions
  extends BuildFitnessDashboardStateOptions {
  outputPath: string;
}

export interface BuildAndWriteFitnessDashboardStateResult
  extends FitnessDashboardBuildResult {
  outputPath: string;
}

export interface QuarterlyGoal {
  id: string;
  title: string;
  quarter: string;
  status: string;
  progress: number;
  description: string;
  whyItMatters: string;
  currentStatus: string;
  nextMilestone: string;
  relatedProjects: ResolvedVaultLink[];
  agentSuggestions: string;
  updatedAt: string;
  sourceFile: string;
}

export interface LifeGoal {
  id: string;
  title: string;
  category: string;
  status: "active";
  vision: string;
  whyItMatters: string;
  whatThisRepresents: string;
  relatedGoals: ResolvedVaultLink[];
  updatedAt: string;
  sourceFile: string;
}

export interface GoalsDashboardState {
  quarterlyGoals: QuarterlyGoal[];
  featuredQuarterlyGoals: QuarterlyGoal[];
  quarterlyGoalCount: number;
  lifeGoals: LifeGoal[];
  lifeGoalCount: number;
  lifeGoalCategories: string[];
}

export interface GoalsDashboardOutput {
  schemaVersion: 1;
  generatedAt: string;
  source: {
    type: "obsidian";
    quarterlyDirectory: string;
    lifeDirectory: string;
    quarterlyFiles: string[];
    lifeFiles: string[];
  };
  warnings: AdapterWarning[];
  goals: GoalsDashboardState;
}

export interface BuildGoalsDashboardStateOptions {
  vaultPath: string;
  now?: Date;
}

export interface GoalsDashboardBuildResult {
  quarterlyGoalFilesScanned: number;
  activeQuarterlyGoals: number;
  featuredQuarterlyGoals: number;
  lifeGoalFilesScanned: number;
  activeLifeGoals: number;
  lifeGoalCategories: string[];
  state: GoalsDashboardOutput;
}

export interface BuildAndWriteGoalsDashboardStateOptions
  extends BuildGoalsDashboardStateOptions {
  outputPath: string;
}

export interface BuildAndWriteGoalsDashboardStateResult
  extends GoalsDashboardBuildResult {
  outputPath: string;
}

export type NewsCategory = "finance" | "tech" | "politics";

export interface NewsStory {
  id: string;
  headline: string;
  publisher: string;
  relativeTime: string;
  summary: string;
  category: NewsCategory;
  order: number;
  sourceFile: string;
}

export type MarketCategory = "market" | "crypto";

export type MarketDirection = "up" | "down" | "flat";

export interface MarketAsset {
  id: string;
  name: string;
  symbol?: string;
  displayPrice: string;
  numericPrice?: number;
  dailyChangePercent: number;
  direction: MarketDirection;
  category: MarketCategory;
  order: number;
  sourceFile: string;
}

export interface FinanceSourceMetadata {
  relativeFile: string;
  sourceId: string;
  sourceUpdatedAt?: string;
}

export interface FinanceDashboardState {
  date: string;
  capturedAt: string;
  dataStatus: string;
  news: {
    categories: NewsCategory[];
    storiesByCategory: Record<NewsCategory, NewsStory[]>;
    storyCountByCategory: Record<NewsCategory, number>;
    storyLimitPerCategory: number;
  };
  markets: {
    categories: MarketCategory[];
    assetsByCategory: Record<MarketCategory, MarketAsset[]>;
    assetCountByCategory: Record<MarketCategory, number>;
  };
}

export interface FinanceDashboardOutput {
  schemaVersion: 1;
  generatedAt: string;
  source: {
    type: "obsidian";
    news: FinanceSourceMetadata;
    markets: FinanceSourceMetadata;
  };
  warnings: AdapterWarning[];
  finance: FinanceDashboardState;
}

export interface BuildFinanceDashboardStateOptions {
  vaultPath: string;
  now?: Date;
}

export interface FinanceDashboardBuildResult {
  newsSourceFile: string;
  marketsSourceFile: string;
  storyCountByCategory: Record<NewsCategory, number>;
  assetCountByCategory: Record<MarketCategory, number>;
  state: FinanceDashboardOutput;
}

export interface BuildAndWriteFinanceDashboardStateOptions
  extends BuildFinanceDashboardStateOptions {
  outputPath: string;
}

export interface BuildAndWriteFinanceDashboardStateResult
  extends FinanceDashboardBuildResult {
  outputPath: string;
}
