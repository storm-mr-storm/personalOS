import { z } from "zod";

const generatedTaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  completed: z.boolean(),
  category: z.enum(["work", "personal"]),
});

const generatedTaskGroupSchema = z.object({
  items: z.array(generatedTaskSchema),
  total: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative(),
});

const generatedCalendarEventSchema = z.object({
  id: z.string().min(1),
  eventId: z.string().min(1),
  title: z.string().min(1),
  start: z.string().datetime({ offset: true }),
  end: z.string().datetime({ offset: true }),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  category: z.enum(["work", "personal", "health", "family", "focus"]),
  status: z.enum(["confirmed", "tentative", "cancelled"]),
});

const generatedDailyScheduleItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  eventId: z.string().min(1).optional(),
});

const generatedRelatedLinkSchema = z.object({
  target: z.string().min(1),
  alias: z.string().min(1).optional(),
  resolvedPath: z.string().min(1).optional(),
});

export const generatedTodayDashboardStateSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.string().datetime({ offset: true }),
  today: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    title: z.string().min(1),
    timezone: z.string().min(1),
    chiefOfStaffBrief: z.string().min(1),
    focus: z.array(z.string()),
    tasks: z.object({
      work: generatedTaskGroupSchema,
      personal: generatedTaskGroupSchema,
      total: z.number().int().nonnegative(),
      completed: z.number().int().nonnegative(),
      remaining: z.number().int().nonnegative(),
    }),
    calendar: z.object({
      week: z.string().optional(),
      weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      weekEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      events: z.array(generatedCalendarEventSchema),
      selectedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      selectedDateEvents: z.array(generatedCalendarEventSchema),
      eventCount: z.number().int().nonnegative(),
    }),
    dailySchedule: z.array(generatedDailyScheduleItemSchema),
    attention: z.array(z.string()),
    related: z.array(generatedRelatedLinkSchema),
  }),
});

export type GeneratedTodayDashboardState = z.infer<
  typeof generatedTodayDashboardStateSchema
>;

const generatedWorkRelatedLinkSchema = z.object({
  target: z.string().min(1),
  alias: z.string().min(1).optional(),
  resolvedPath: z.string().min(1).optional(),
  resolved: z.boolean(),
});

const generatedWorkFocusAreaSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  tasks: z.array(z.string().min(1)),
  progress: z.number().min(0).max(100),
});

const generatedWorkProfileSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  workType: z.enum(["full-time", "side-hustle"]),
  status: z.string().min(1),
  managedBy: z.string().min(1),
  currentFocus: z.string(),
  nextMilestone: z.string(),
  activePriorities: z.array(z.string().min(1)),
  risk: z.string(),
  areasOfFocus: z.array(generatedWorkFocusAreaSchema),
  relatedNotes: z.array(generatedWorkRelatedLinkSchema),
  updatedAt: z.string().datetime({ offset: true }),
  sourceFile: z.string().min(1),
});

const generatedRecentWorkFileSchema = z.object({
  id: z.string().min(1),
  fileName: z.string().min(1),
  title: z.string().min(1),
  fileType: z.enum(["meeting-note", "document"]),
  updatedAt: z.string().datetime({ offset: true }),
  relatedWork: z.string(),
  sourceFile: z.string().min(1),
});

export const generatedWorkDashboardStateSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.string().datetime({ offset: true }),
  source: z.object({
    type: z.literal("obsidian"),
    profileFiles: z.array(z.string().min(1)),
    recentFileDirectories: z.array(z.string().min(1)),
  }),
  warnings: z.array(
    z.object({
      code: z.string().min(1),
      message: z.string().min(1),
      file: z.string().optional(),
      line: z.number().int().positive().optional(),
      field: z.string().optional(),
    }),
  ),
  work: z.object({
    profiles: z.array(generatedWorkProfileSchema).length(2),
    fullTime: generatedWorkProfileSchema,
    sideHustle: generatedWorkProfileSchema,
    recentFiles: z.array(generatedRecentWorkFileSchema),
  }),
});

export type GeneratedWorkDashboardState = z.infer<
  typeof generatedWorkDashboardStateSchema
>;

const generatedFitnessSourceMetadataSchema = z.object({
  relativeFile: z.string().min(1),
  sourceId: z.string().min(1),
  sourceUpdatedAt: z.string().datetime({ offset: true }),
});

const generatedFitnessWorkoutStepSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  completed: z.boolean(),
  sourceFile: z.string().min(1),
  order: z.number().int().positive(),
});

const generatedFitnessWorkoutSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.string().min(1),
  managedBy: z.string().min(1),
  durationMinutes: z.number().positive(),
  equipment: z.array(z.string().min(1)),
  intensity: z.string().min(1),
  steps: z.array(generatedFitnessWorkoutStepSchema),
  completedSteps: z.number().int().nonnegative(),
  totalSteps: z.number().int().nonnegative(),
  progress: z.number().min(0).max(100),
  notes: z.string(),
  modifications: z.string(),
  completionSummary: z.string(),
  updatedAt: z.string().datetime({ offset: true }),
  sourceFile: z.string().min(1),
});

const generatedFitnessNutritionTaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  completed: z.boolean(),
  sourceFile: z.string().min(1),
  order: z.number().int().positive(),
});

const generatedFitnessNutritionMetricSchema = z.object({
  id: z.enum(["water", "protein", "calories", "steps"]),
  label: z.string().min(1),
  current: z.number().nonnegative(),
  goal: z.number().positive(),
  unit: z.string(),
  progress: z.number().min(0).max(100),
  displayValue: z.string().min(1),
});

const generatedFitnessNutritionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.string().min(1),
  managedBy: z.string().min(1),
  tasks: z.array(generatedFitnessNutritionTaskSchema),
  completedTasks: z.number().int().nonnegative(),
  totalTasks: z.number().int().nonnegative(),
  taskProgress: z.number().min(0).max(100),
  metrics: z.array(generatedFitnessNutritionMetricSchema),
  weightTrend: z.string().min(1),
  updatedAt: z.string().datetime({ offset: true }),
  sourceFile: z.string().min(1),
});

export const generatedFitnessDashboardStateSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.string().datetime({ offset: true }),
  source: z.object({
    type: z.literal("obsidian"),
    workout: generatedFitnessSourceMetadataSchema,
    nutrition: generatedFitnessSourceMetadataSchema,
  }),
  warnings: z.array(
    z.object({
      code: z.string().min(1),
      message: z.string().min(1),
      file: z.string().optional(),
      line: z.number().int().positive().optional(),
      field: z.string().optional(),
    }),
  ),
  fitness: z.object({
    workout: generatedFitnessWorkoutSchema,
    nutrition: generatedFitnessNutritionSchema,
  }),
});

export type GeneratedFitnessDashboardState = z.infer<
  typeof generatedFitnessDashboardStateSchema
>;

const generatedGoalsWarningSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  file: z.string().optional(),
  line: z.number().int().positive().optional(),
  field: z.string().optional(),
});

const generatedGoalLinkSchema = z.object({
  target: z.string().min(1),
  alias: z.string().min(1).optional(),
  resolvedPath: z.string().min(1).optional(),
  resolved: z.boolean(),
});

const generatedQuarterlyGoalSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  quarter: z.string().regex(/^\d{4}-Q[1-4]$/),
  status: z.string().min(1),
  progress: z.number().min(0).max(100),
  description: z.string(),
  whyItMatters: z.string(),
  currentStatus: z.string(),
  nextMilestone: z.string(),
  relatedProjects: z.array(generatedGoalLinkSchema),
  agentSuggestions: z.string(),
  updatedAt: z.string().datetime({ offset: true }),
  sourceFile: z.string().min(1),
});

const generatedLifeGoalSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  category: z.string().min(1),
  status: z.literal("active"),
  vision: z.string(),
  whyItMatters: z.string(),
  whatThisRepresents: z.string(),
  relatedGoals: z.array(generatedGoalLinkSchema),
  updatedAt: z.string().datetime({ offset: true }),
  sourceFile: z.string().min(1),
});

export const generatedGoalsDashboardStateSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.string().datetime({ offset: true }),
  source: z.object({
    type: z.literal("obsidian"),
    quarterlyDirectory: z.string().min(1),
    lifeDirectory: z.string().min(1),
    quarterlyFiles: z.array(z.string().min(1)),
    lifeFiles: z.array(z.string().min(1)),
  }),
  warnings: z.array(generatedGoalsWarningSchema),
  goals: z.object({
    quarterlyGoals: z.array(generatedQuarterlyGoalSchema),
    featuredQuarterlyGoals: z.array(generatedQuarterlyGoalSchema),
    quarterlyGoalCount: z.number().int().nonnegative(),
    lifeGoals: z.array(generatedLifeGoalSchema),
    lifeGoalCount: z.number().int().nonnegative(),
    lifeGoalCategories: z.array(z.string().min(1)),
  }),
});

export type GeneratedGoalsDashboardState = z.infer<
  typeof generatedGoalsDashboardStateSchema
>;

const generatedFinanceSourceMetadataSchema = z.object({
  relativeFile: z.string().min(1),
  sourceId: z.string().min(1),
  sourceUpdatedAt: z.string().datetime({ offset: true }).optional(),
});

const generatedFinanceNewsCategorySchema = z.enum([
  "finance",
  "tech",
  "politics",
]);

const generatedFinanceMarketCategorySchema = z.enum(["market", "crypto"]);

const generatedFinanceMarketDirectionSchema = z.enum(["up", "down", "flat"]);

const generatedFinanceStorySchema = z.object({
  id: z.string().min(1),
  headline: z.string().min(1),
  publisher: z.string().min(1),
  relativeTime: z.string().min(1),
  summary: z.string(),
  category: generatedFinanceNewsCategorySchema,
  order: z.number().int().positive(),
  sourceFile: z.string().min(1),
});

const generatedFinanceAssetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  symbol: z.string().min(1).optional(),
  displayPrice: z.string().min(1),
  numericPrice: z.number().optional(),
  dailyChangePercent: z.number(),
  direction: generatedFinanceMarketDirectionSchema,
  category: generatedFinanceMarketCategorySchema,
  order: z.number().int().positive(),
  sourceFile: z.string().min(1),
});

export const generatedFinanceDashboardStateSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.string().datetime({ offset: true }),
  source: z.object({
    type: z.literal("obsidian"),
    news: generatedFinanceSourceMetadataSchema,
    markets: generatedFinanceSourceMetadataSchema,
  }),
  warnings: z.array(generatedGoalsWarningSchema),
  finance: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    capturedAt: z.string().datetime({ offset: true }),
    dataStatus: z.string().min(1),
    news: z.object({
      categories: z.array(generatedFinanceNewsCategorySchema),
      storiesByCategory: z.object({
        finance: z.array(generatedFinanceStorySchema),
        tech: z.array(generatedFinanceStorySchema),
        politics: z.array(generatedFinanceStorySchema),
      }),
      storyCountByCategory: z.object({
        finance: z.number().int().nonnegative(),
        tech: z.number().int().nonnegative(),
        politics: z.number().int().nonnegative(),
      }),
      storyLimitPerCategory: z.number().int().positive(),
    }),
    markets: z.object({
      categories: z.array(generatedFinanceMarketCategorySchema),
      assetsByCategory: z.object({
        market: z.array(generatedFinanceAssetSchema),
        crypto: z.array(generatedFinanceAssetSchema),
      }),
      assetCountByCategory: z.object({
        market: z.number().int().nonnegative(),
        crypto: z.number().int().nonnegative(),
      }),
    }),
  }),
});

export type GeneratedFinanceDashboardState = z.infer<
  typeof generatedFinanceDashboardStateSchema
>;
