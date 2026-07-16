import type {
  BriefPriority,
  CalendarDay,
  CalendarEvent,
  Task,
  TaskGroup,
} from "@/types";

export interface TodayTaskSummary {
  total: number;
  completed: number;
  remaining: number;
}

export interface TodayBriefData {
  headline: string;
  detail: string;
  priorities: BriefPriority[];
}

export interface TodayCalendarData {
  weekLabel: string;
  weekStart: string;
  selectedDate: string;
  days: CalendarDay[];
  hours: number[];
  events: CalendarEvent[];
  selectedDateEvents: CalendarEvent[];
  eventCount: number;
  hasAdjacentWeekData: boolean;
}

export interface TodayDashboardData {
  date: string;
  title: string;
  timezone: string;
  chiefOfStaffBrief: TodayBriefData;
  focus: string[];
  taskGroups: TaskGroup[];
  todayTasks: Task[];
  taskSummary: {
    work: TodayTaskSummary;
    personal: TodayTaskSummary;
    total: number;
    completed: number;
    remaining: number;
  };
  calendar: TodayCalendarData;
  dailySchedule: Array<{
    id: string;
    title: string;
    startTime: string;
    eventId?: string;
  }>;
  attention: string[];
  relatedLinks: Array<{
    id: string;
    label: string;
  }>;
}

export interface WorkFocusAreaData {
  id: string;
  title: string;
  tasks: string[];
  nextUp?: string;
  progress: number;
}

export interface WorkProfileData {
  id: string;
  label: string;
  title: string;
  heading: string;
  workType: "full-time" | "side-hustle";
  currentFocus: string;
  nextMilestone: string;
  activePriorities: string[];
  risk: string;
  areas: WorkFocusAreaData[];
}

export interface RecentWorkFileData {
  id: string;
  fileName: string;
  title: string;
  fileType: "meeting-note" | "document";
  updatedAt: string;
  updatedLabel: string;
}

export interface WorkDashboardData {
  profiles: WorkProfileData[];
  fullTime: WorkProfileData;
  sideHustle: WorkProfileData;
  recentFiles: RecentWorkFileData[];
}

export interface FitnessWorkoutStepData {
  id: string;
  label: string;
  detail?: string;
  completed: boolean;
}

export interface FitnessWorkoutData {
  id: string;
  title: string;
  date: string;
  durationMinutes: number;
  durationLabel: string;
  equipment: string[];
  equipmentLabel: string;
  intensity: string;
  intensityLabel: string;
  metadataLabel: string;
  actionLabel: string;
  steps: FitnessWorkoutStepData[];
  completedSteps: number;
  totalSteps: number;
  progress: number;
  notes: string;
  modifications: string;
  completionSummary: string;
}

export interface FitnessNutritionTaskData {
  id: string;
  label: string;
  completed: boolean;
}

export interface FitnessNutritionMetricData {
  id: "water" | "protein" | "calories" | "steps";
  label: string;
  current: number;
  goal: number;
  unit: string;
  progress: number;
  displayValue: string;
}

export interface FitnessNutritionData {
  id: string;
  title: string;
  date: string;
  tasks: FitnessNutritionTaskData[];
  completedTasks: number;
  totalTasks: number;
  taskProgress: number;
  metrics: FitnessNutritionMetricData[];
  weightTrend: string;
}

export interface FitnessDashboardData {
  workout: FitnessWorkoutData;
  nutrition: FitnessNutritionData;
}

export interface QuarterlyGoalData {
  id: string;
  title: string;
  description: string;
  progress: number;
  status: string;
  statusLabel: string;
  nextMilestone: string;
}

export type LifeGoalCategory =
  | "lifestyle"
  | "home"
  | "education"
  | "fitness"
  | "financial"
  | "creative"
  | string;

export interface LifeGoalData {
  id: string;
  title: string;
  category: LifeGoalCategory;
  categoryLabel: string;
}

export interface GoalsDashboardData {
  quarterlyGoals: QuarterlyGoalData[];
  lifeGoals: LifeGoalData[];
}

export type FinanceNewsCategory = "finance" | "tech" | "politics";

export interface FinanceNewsCategoryData {
  id: FinanceNewsCategory;
  label: string;
}

export interface FinanceNewsStoryData {
  id: string;
  headline: string;
  publisher: string;
  timestamp: string;
  summary: string;
  category: FinanceNewsCategory;
  order: number;
}

export interface FinanceNewsData {
  categories: FinanceNewsCategoryData[];
  storiesByCategory: Record<FinanceNewsCategory, FinanceNewsStoryData[]>;
  storyCountByCategory: Record<FinanceNewsCategory, number>;
  storyLimitPerCategory: number;
  demoLabel: string;
}

export type FinanceMarketCategory = "market" | "crypto";
export type FinanceMarketDirection = "up" | "down" | "flat";

export interface FinanceMarketCategoryData {
  id: FinanceMarketCategory;
  label: string;
}

export interface FinanceMarketAssetData {
  id: string;
  name: string;
  symbol?: string;
  displayPrice: string;
  dailyChangePercent: number;
  direction: FinanceMarketDirection;
  movementLabel: string;
  movementAriaLabel: string;
  category: FinanceMarketCategory;
  order: number;
}

export interface FinanceMarketsData {
  categories: FinanceMarketCategoryData[];
  assetsByCategory: Record<FinanceMarketCategory, FinanceMarketAssetData[]>;
  assetCountByCategory: Record<FinanceMarketCategory, number>;
  demoLabel: string;
}

export interface FinanceDashboardData {
  dataStatus: string;
  news: FinanceNewsData;
  markets: FinanceMarketsData;
}

export interface DashboardRepository {
  getToday(date?: string): Promise<TodayDashboardData>;
  getWork(): Promise<WorkDashboardData>;
  getFitness(): Promise<FitnessDashboardData>;
  getGoals(): Promise<GoalsDashboardData>;
  getFinance(): Promise<FinanceDashboardData>;
}

export type DashboardDataSource = "mock" | "obsidian";
