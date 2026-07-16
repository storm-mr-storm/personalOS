import { briefPriorities, marketQuoteGroups, todaysWorkout } from "@/data/command-center";
import {
  calendarDays,
  calendarEvents,
  calendarHours,
  weekLabel,
} from "@/data/calendar";
import { notesDocumentGroups, quarterlyGoals } from "@/data/command-center";
import { newsStories } from "@/data/news";
import { taskGroups, todayTasks } from "@/data/tasks";
import { workProfiles } from "@/data/work";
import type { MarketQuote } from "@/types";

import type {
  DashboardRepository,
  FitnessDashboardData,
  FitnessNutritionMetricData,
  FinanceDashboardData,
  FinanceMarketAssetData,
  FinanceMarketCategory,
  FinanceNewsCategory,
  GoalsDashboardData,
  TodayDashboardData,
  WorkDashboardData,
  WorkProfileData,
} from "./types";

const mockDate = "2026-07-10";
const mockLifeGoals = [
  { id: "porsche", title: "Porsche 911 Turbo" },
  { id: "vacation-home", title: "Buy Vacation Home" },
  { id: "financial-freedom", title: "Financial Freedom" },
  { id: "learn-italian", title: "Learn Italian" },
  { id: "marathon", title: "Run a Marathon" },
];

export class MockDashboardRepository implements DashboardRepository {
  async getToday(date = mockDate): Promise<TodayDashboardData> {
    const workTasks = taskGroups.find((group) => group.id === "work")?.tasks ?? [];
    const personalTasks =
      taskGroups.find((group) => group.id === "personal")?.tasks ?? [];
    const currentDayIndex = Math.max(
      calendarDays.findIndex((day) => day.isCurrent),
      0,
    );
    const selectedDateEvents = calendarEvents.filter(
      (event) => event.dayIndex === currentDayIndex,
    );

    return {
      date,
      title: "Today",
      timezone: "America/Los_Angeles",
      chiefOfStaffBrief: {
        headline: "Keep the morning focused and leave the evening light.",
        detail:
          "The roadmap decision is today's highest-leverage work. Training and the monthly cash review both fit after the core work block.",
        priorities: clone(briefPriorities),
      },
      focus: briefPriorities.map((priority) => priority.label),
      taskGroups: clone(taskGroups),
      todayTasks: clone(todayTasks),
      taskSummary: {
        work: summarizeTasks(workTasks),
        personal: summarizeTasks(personalTasks),
        total: todayTasks.length,
        completed: todayTasks.filter((task) => task.completed).length,
        remaining: todayTasks.filter((task) => !task.completed).length,
      },
      calendar: {
        weekLabel,
        weekStart: "2026-07-06",
        selectedDate: "2026-07-10",
        days: clone(calendarDays),
        hours: [...calendarHours],
        events: clone(calendarEvents),
        selectedDateEvents: clone(selectedDateEvents),
        eventCount: calendarEvents.length,
        hasAdjacentWeekData: true,
      },
      dailySchedule: [],
      attention: [],
      relatedLinks: [],
    };
  }

  async getWork(): Promise<WorkDashboardData> {
    const profiles = workProfiles.map((profile) => {
      const workType = getMockWorkType(profile.id);

      return {
        id: workType,
        label: profile.label,
        title: profile.label,
        heading: profile.heading,
        workType,
        currentFocus: "",
        nextMilestone: "",
        activePriorities: [],
        risk: "",
        areas: profile.areas.map((area) => ({ ...area })),
      } satisfies WorkProfileData;
    });
    const fullTime = profiles.find((profile) => profile.workType === "full-time");
    const sideHustle = profiles.find(
      (profile) => profile.workType === "side-hustle",
    );

    if (!fullTime || !sideHustle) {
      throw new Error("Mock Work data must include both profiles");
    }

    return {
      profiles,
      fullTime,
      sideHustle,
      recentFiles: notesDocumentGroups.flatMap((group) =>
        group.items.map((item, index) => ({
          id: item.id,
          fileName: item.title,
          title: item.title,
          fileType: group.id === "notes" ? "meeting-note" : "document",
          updatedAt: `2026-07-${String(10 - index).padStart(2, "0")}T09:00:00-07:00`,
          updatedLabel: item.updated,
        })),
      ),
    };
  }

  async getFitness(): Promise<FitnessDashboardData> {
    const completedSteps = todaysWorkout.filter((step) => step.completed).length;
    const totalSteps = todaysWorkout.length;
    const metrics = getMockNutritionMetrics();
    const tasks = getMockNutritionTasks();
    const completedTasks = tasks.filter((task) => task.completed).length;

    return {
      workout: {
        id: "mock-workout",
        title: "Strength A",
        date: mockDate,
        durationMinutes: 45,
        durationLabel: "45 min",
        equipment: ["Gym"],
        equipmentLabel: "Gym",
        intensity: "moderate",
        intensityLabel: "Moderate intensity",
        metadataLabel: "Moderate intensity · Gym",
        actionLabel: "Upper body · 45 min",
        steps: todaysWorkout.map((exercise) => ({
          id: exercise.id,
          label: exercise.name,
          detail: exercise.prescription,
          completed: exercise.completed,
        })),
        completedSteps,
        totalSteps,
        progress: calculateProgress(completedSteps, totalSteps),
        notes: "",
        modifications: "",
        completionSummary: "",
      },
      nutrition: {
        id: "mock-nutrition",
        title: "Nutrition",
        date: mockDate,
        tasks,
        completedTasks,
        totalTasks: tasks.length,
        taskProgress: calculateProgress(completedTasks, tasks.length),
        metrics,
        weightTrend: "Stable",
      },
    };
  }

  async getGoals(): Promise<GoalsDashboardData> {
    return {
      quarterlyGoals: quarterlyGoals.map((goal) => ({
        id: goal.id,
        title: goal.title,
        description: goal.area,
        progress: goal.progress,
        status: "on-track",
        statusLabel: "On track",
        nextMilestone: goal.nextMilestone,
      })),
      lifeGoals: mockLifeGoals.map((goal) => ({
        id: goal.id,
        title: goal.title,
        category: getMockLifeGoalCategory(goal.id),
        categoryLabel: formatCategoryLabel(getMockLifeGoalCategory(goal.id)),
      })),
    };
  }

  async getFinance(): Promise<FinanceDashboardData> {
    return {
      dataStatus: "demo",
      news: {
        categories: getFinanceNewsCategories(),
        storiesByCategory: {
          finance: newsStories.map((story) => ({
            id: story.id,
            headline: story.headline,
            publisher: story.publisher,
            timestamp: story.timestamp,
            summary: "",
            category: "finance",
            order: story.rank,
          })),
          tech: [],
          politics: [],
        },
        storyCountByCategory: {
          finance: newsStories.length,
          tech: 0,
          politics: 0,
        },
        storyLimitPerCategory: newsStories.length,
        demoLabel: "Demo news",
      },
      markets: {
        categories: getFinanceMarketCategories(),
        assetsByCategory: {
          market: getMockMarketAssets("market"),
          crypto: getMockMarketAssets("crypto"),
        },
        assetCountByCategory: {
          market: getMockMarketAssets("market").length,
          crypto: getMockMarketAssets("crypto").length,
        },
        demoLabel: "Demo market data",
      },
    };
  }
}

function getMockWorkType(value: string): WorkProfileData["workType"] {
  if (value === "full-time" || value === "side-hustle") return value;

  throw new Error(`Unsupported mock Work profile id: ${value}`);
}

function summarizeTasks(tasks: typeof todayTasks) {
  const completed = tasks.filter((task) => task.completed).length;

  return {
    total: tasks.length,
    completed,
    remaining: tasks.length - completed,
  };
}

function getMockNutritionMetrics(): FitnessNutritionMetricData[] {
  return [
    {
      id: "water",
      label: "Water",
      current: 82,
      goal: 128,
      unit: "oz",
      progress: 64,
      displayValue: "82 oz / 128 oz",
    },
    {
      id: "protein",
      label: "Protein",
      current: 78,
      goal: 100,
      unit: "g",
      progress: 78,
      displayValue: "78 g / 100 g",
    },
    {
      id: "calories",
      label: "Calories",
      current: 1640,
      goal: 2200,
      unit: "calories",
      progress: 75,
      displayValue: "1,640 / 2,200",
    },
    {
      id: "steps",
      label: "Steps",
      current: 8432,
      goal: 20000,
      unit: "steps",
      progress: 42,
      displayValue: "8,432 / 20,000",
    },
  ];
}

function getMockNutritionTasks() {
  return [
    {
      id: "water",
      label: "Drink 1 gallon of water",
      completed: false,
    },
    {
      id: "multivitamin",
      label: "Take multivitamin",
      completed: false,
    },
    {
      id: "protein",
      label: "Eat 100g of protein",
      completed: false,
    },
    {
      id: "steps",
      label: "Walk 20,000 steps",
      completed: false,
    },
  ];
}

function calculateProgress(completed: number, total: number) {
  if (total === 0) return 0;

  return Math.min(100, Math.round((completed / total) * 100));
}

function getMockLifeGoalCategory(id: string) {
  switch (id) {
    case "porsche":
      return "lifestyle";
    case "vacation-home":
      return "home";
    case "learn-italian":
      return "education";
    case "marathon":
      return "fitness";
    case "financial-freedom":
      return "financial";
    default:
      return "lifestyle";
  }
}

function getFinanceNewsCategories() {
  return [
    { id: "finance", label: "Finance" },
    { id: "tech", label: "Tech" },
    { id: "politics", label: "Politics" },
  ] satisfies Array<{ id: FinanceNewsCategory; label: string }>;
}

function getFinanceMarketCategories() {
  return [
    { id: "market", label: "Market Data" },
    { id: "crypto", label: "Crypto" },
  ] satisfies Array<{ id: FinanceMarketCategory; label: string }>;
}

function getMockMarketAssets(category: FinanceMarketCategory) {
  const groupId = category === "market" ? "markets" : "crypto";
  const group = marketQuoteGroups.find((candidate) => candidate.id === groupId);

  return (
    group?.quotes.map((quote, index) =>
      mapMockMarketQuoteToFinanceAsset(quote, category, index + 1),
    ) ?? []
  );
}

function mapMockMarketQuoteToFinanceAsset(
  quote: MarketQuote,
  category: FinanceMarketCategory,
  order: number,
): FinanceMarketAssetData {
  const dailyChangePercent = Number(quote.change.replace("%", ""));

  return {
    id: quote.id,
    name: quote.name,
    symbol: quote.symbol,
    displayPrice: quote.value,
    dailyChangePercent,
    direction: quote.direction,
    movementLabel: quote.change,
    movementAriaLabel:
      quote.direction === "up" ? `Up ${quote.change}` : `Down ${quote.change}`,
    category,
    order,
  };
}

function formatCategoryLabel(category: string) {
  return category
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
