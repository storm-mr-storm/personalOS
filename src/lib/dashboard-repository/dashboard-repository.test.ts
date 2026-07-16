import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { calendarEvents } from "@/data/calendar";
import { taskGroups, todayTasks } from "@/data/tasks";

import { createDashboardRepository } from "./factory";
import { GeneratedJsonDashboardRepository } from "./generated-json-dashboard-repository";
import { MockDashboardRepository } from "./mock-dashboard-repository";
import {
  GeneratedFitnessFileMissingError,
  GeneratedFitnessJsonMalformedError,
  GeneratedFitnessSchemaMismatchError,
  GeneratedFinanceFileMissingError,
  GeneratedFinanceJsonMalformedError,
  GeneratedFinanceSchemaMismatchError,
  GeneratedTodayFileMissingError,
  GeneratedTodayJsonMalformedError,
  GeneratedTodaySchemaMismatchError,
  GeneratedWorkFileMissingError,
  GeneratedWorkJsonMalformedError,
  GeneratedWorkSchemaMismatchError,
  UnsupportedDashboardDataSourceError,
} from "./errors";

test("mock repository returns current Today data", async () => {
  const repository = new MockDashboardRepository();
  const today = await repository.getToday();

  assert.deepEqual(today.taskGroups, taskGroups);
  assert.deepEqual(today.todayTasks, todayTasks);
  assert.deepEqual(today.calendar.events, calendarEvents);
  assert.equal(today.taskSummary.total, todayTasks.length);
});

test("mock repository returns current Work data", async () => {
  const repository = new MockDashboardRepository();
  const work = await repository.getWork();

  assert.equal(work.fullTime.workType, "full-time");
  assert.equal(work.sideHustle.workType, "side-hustle");
  assert.equal(work.fullTime.heading, "FULL TIME JOB - 3 AREAS OF FOCUS");
  assert.equal(work.profiles.length, 2);
  assert.equal(work.recentFiles.length > 0, true);
});

test("mock repository returns current Fitness data", async () => {
  const repository = new MockDashboardRepository();
  const fitness = await repository.getFitness();

  assert.equal(fitness.workout.title, "Strength A");
  assert.equal(fitness.workout.steps.length, 4);
  assert.equal(fitness.workout.completedSteps, 1);
  assert.equal(fitness.nutrition.metrics.length, 4);
  assert.equal(fitness.nutrition.metrics[0].displayValue, "82 oz / 128 oz");
});

test("mock repository returns current Finance data", async () => {
  const repository = new MockDashboardRepository();
  const finance = await repository.getFinance();

  assert.equal(finance.news.categories[0].label, "Finance");
  assert.equal(finance.news.storiesByCategory.finance.length, 3);
  assert.equal(finance.news.storiesByCategory.finance[0].headline, "AI startups raise record $40B in Q2 as investor interest surges");
  assert.equal(finance.markets.categories[0].label, "Market Data");
  assert.equal(finance.markets.assetsByCategory.market[0].name, "S&P 500");
  assert.equal(finance.markets.assetsByCategory.crypto[0].name, "Bitcoin");
});

test("generated repository reads valid JSON", async () => {
  await withGeneratedFile(createGeneratedTodayState(), async (filePath) => {
    const repository = new GeneratedJsonDashboardRepository({ filePath });
    const today = await repository.getToday("2026-07-14");

    assert.equal(today.date, "2026-07-14");
    assert.equal(today.timezone, "America/Los_Angeles");
    assert.equal(today.todayTasks.length, 2);
    assert.equal(today.taskGroups[0].tasks[0].label, "Review prototype");
    assert.equal(today.calendar.events.length, 2);
    assert.equal(today.calendar.events[0].durationHours, 0.5);
    assert.equal(today.dailySchedule[0].eventId, "team-sync");
  });
});

test("generated repository reads valid Work JSON", async () => {
  await withGeneratedFile(
    createGeneratedWorkState(),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        workFilePath: filePath,
      });
      const work = await repository.getWork();

      assert.equal(work.fullTime.title, "Senior Product Designer at Northstar");
      assert.equal(work.sideHustle.title, "Independent Productivity Application");
      assert.equal(work.profiles[0].workType, "full-time");
      assert.equal(work.profiles[1].workType, "side-hustle");
      assert.equal(work.fullTime.activePriorities[0], "Finalize onboarding prototype");
      assert.equal(work.fullTime.areas[0].progress, 65);
      assert.equal(work.recentFiles[0].fileName, "Command Center Planning.md");
      assert.equal(work.recentFiles[0].fileType, "meeting-note");
      assert.match(work.recentFiles[0].updatedLabel, /Jul/);
    },
    "work-dashboard-state.json",
  );
});

test("generated repository reads valid Fitness JSON", async () => {
  await withGeneratedFile(
    createGeneratedFitnessState(),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        fitnessFilePath: filePath,
      });
      const fitness = await repository.getFitness();

      assert.equal(fitness.workout.title, "Upper-Body Strength");
      assert.equal(fitness.workout.durationMinutes, 45);
      assert.equal(fitness.workout.equipmentLabel, "Dumbbells");
      assert.equal(fitness.workout.steps.length, 6);
      assert.equal(fitness.nutrition.tasks.length, 5);
      assert.equal(fitness.nutrition.metrics[0].displayValue, "64 oz / 128 oz");
      assert.equal(fitness.nutrition.metrics[2].displayValue, "1,450 / 2,200");
      assert.equal(fitness.nutrition.weightTrend, "stable");
    },
    "fitness-dashboard-state.json",
  );
});

test("generated repository reads valid Finance JSON", async () => {
  await withGeneratedFile(
    createGeneratedFinanceState(),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        financeFilePath: filePath,
      });
      const finance = await repository.getFinance();

      assert.equal(finance.news.categories[0].label, "Finance");
      assert.equal(
        finance.news.storiesByCategory.finance[0].headline,
        "Regional banks test calmer deposit messaging",
      );
      assert.equal(finance.news.storiesByCategory.tech[0].publisher, "Fictional Tech Ledger");
      assert.equal(finance.markets.categories[0].label, "Market Data");
      assert.equal(finance.markets.assetsByCategory.market[0].displayPrice, "6,284.42");
      assert.equal(finance.markets.assetsByCategory.market[0].movementLabel, "+0.62%");
      assert.equal(finance.markets.assetsByCategory.crypto[2].movementLabel, "-0.72%");
    },
    "finance-dashboard-state.json",
  );
});

test("generated repository reports missing generated files", async () => {
  const repository = new GeneratedJsonDashboardRepository({
    filePath: path.join(tmpdir(), "missing-today-dashboard-state.json"),
  });

  await assert.rejects(
    () => repository.getToday(),
    GeneratedTodayFileMissingError,
  );
});

test("generated repository reports missing Work generated files", async () => {
  const repository = new GeneratedJsonDashboardRepository({
    workFilePath: path.join(tmpdir(), "missing-work-dashboard-state.json"),
  });

  await assert.rejects(() => repository.getWork(), GeneratedWorkFileMissingError);
});

test("generated repository reports missing Fitness generated files", async () => {
  const repository = new GeneratedJsonDashboardRepository({
    fitnessFilePath: path.join(tmpdir(), "missing-fitness-dashboard-state.json"),
  });

  await assert.rejects(
    () => repository.getFitness(),
    GeneratedFitnessFileMissingError,
  );
});

test("generated repository reports missing Finance generated files", async () => {
  const repository = new GeneratedJsonDashboardRepository({
    financeFilePath: path.join(tmpdir(), "missing-finance-dashboard-state.json"),
  });

  await assert.rejects(
    () => repository.getFinance(),
    GeneratedFinanceFileMissingError,
  );
});

test("generated repository reports malformed JSON", async () => {
  await withGeneratedFile("{not json", async (filePath) => {
    const repository = new GeneratedJsonDashboardRepository({ filePath });

    await assert.rejects(
      () => repository.getToday(),
      GeneratedTodayJsonMalformedError,
    );
  });
});

test("generated repository reports malformed Work JSON", async () => {
  await withGeneratedFile(
    "{not json",
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        workFilePath: filePath,
      });

      await assert.rejects(
        () => repository.getWork(),
        GeneratedWorkJsonMalformedError,
      );
    },
    "work-dashboard-state.json",
  );
});

test("generated repository reports malformed Fitness JSON", async () => {
  await withGeneratedFile(
    "{not json",
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        fitnessFilePath: filePath,
      });

      await assert.rejects(
        () => repository.getFitness(),
        GeneratedFitnessJsonMalformedError,
      );
    },
    "fitness-dashboard-state.json",
  );
});

test("generated repository reports malformed Finance JSON", async () => {
  await withGeneratedFile(
    "{not json",
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        financeFilePath: filePath,
      });

      await assert.rejects(
        () => repository.getFinance(),
        GeneratedFinanceJsonMalformedError,
      );
    },
    "finance-dashboard-state.json",
  );
});

test("generated repository reports invalid generated schema", async () => {
  await withGeneratedFile(
    JSON.stringify({ schemaVersion: 1, today: {} }),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({ filePath });

      await assert.rejects(
        () => repository.getToday(),
        GeneratedTodaySchemaMismatchError,
      );
    },
  );
});

test("generated repository reports invalid Fitness generated schema", async () => {
  await withGeneratedFile(
    JSON.stringify({ schemaVersion: 1, fitness: {} }),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        fitnessFilePath: filePath,
      });

      await assert.rejects(
        () => repository.getFitness(),
        GeneratedFitnessSchemaMismatchError,
      );
    },
    "fitness-dashboard-state.json",
  );
});

test("generated repository reports invalid Work generated schema", async () => {
  await withGeneratedFile(
    JSON.stringify({ schemaVersion: 1, work: {} }),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        workFilePath: filePath,
      });

      await assert.rejects(
        () => repository.getWork(),
        GeneratedWorkSchemaMismatchError,
      );
    },
    "work-dashboard-state.json",
  );
});

test("generated repository reports invalid Finance generated schema", async () => {
  await withGeneratedFile(
    JSON.stringify({ schemaVersion: 1, finance: {} }),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        financeFilePath: filePath,
      });

      await assert.rejects(
        () => repository.getFinance(),
        GeneratedFinanceSchemaMismatchError,
      );
    },
    "finance-dashboard-state.json",
  );
});

test("factory selects mock repository by default", () => {
  const repository = createDashboardRepository({ dataSource: "mock" });

  assert.equal(repository instanceof MockDashboardRepository, true);
});

test("factory selects generated JSON repository for obsidian", () => {
  const repository = createDashboardRepository({
    dataSource: "obsidian",
    generatedFilePath: "/tmp/generated-today.json",
  });

  assert.equal(repository instanceof GeneratedJsonDashboardRepository, true);
});

test("factory rejects unsupported data source values", () => {
  assert.throws(
    () => createDashboardRepository({ dataSource: "spreadsheet" }),
    UnsupportedDashboardDataSourceError,
  );
});

test("generated repository does not expose absolute vault paths", async () => {
  await withGeneratedFile(
    createGeneratedTodayState({
      sourceFile: "/Users/example/Documents/Obsidian Vault/Personal OS/02 Daily/2026-07-14.md",
      resolvedPath: "/Users/example/Documents/Obsidian Vault/Personal OS/03 Work/Full-Time Job.md",
    }),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({ filePath });
      const today = await repository.getToday();
      const serialized = JSON.stringify(today);

      assert.equal(
        /(?:\/Users\/|\/home\/|[A-Za-z]:\\|file:\/\/)/.test(serialized),
        false,
      );
      assert.equal(serialized.includes("sourceFile"), false);
      assert.equal(serialized.includes("resolvedPath"), false);
    },
  );
});

test("generated Work repository does not expose absolute vault paths", async () => {
  await withGeneratedFile(
    createGeneratedWorkState({
      sourceFile:
        "/Users/example/Documents/Obsidian Vault/Personal OS/03 Work/Full-Time Job.md",
      recentSourceFile:
        "/Users/example/Documents/Obsidian Vault/Personal OS/03 Work/Documents/Q3 Product Roadmap.md",
    }),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        workFilePath: filePath,
      });
      const work = await repository.getWork();
      const serialized = JSON.stringify(work);

      assert.equal(
        /(?:\/Users\/|\/home\/|[A-Za-z]:\\|file:\/\/)/.test(serialized),
        false,
      );
      assert.equal(serialized.includes("sourceFile"), false);
      assert.equal(serialized.includes("resolvedPath"), false);
      assert.equal(serialized.includes("source"), false);
    },
    "work-dashboard-state.json",
  );
});

test("generated Fitness repository does not expose absolute vault paths", async () => {
  await withGeneratedFile(
    createGeneratedFitnessState({
      sourceFile:
        "/Users/example/Documents/Obsidian Vault/Personal OS/04 Fitness/Current Workout.md",
    }),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        fitnessFilePath: filePath,
      });
      const fitness = await repository.getFitness();
      const serialized = JSON.stringify(fitness);

      assert.equal(
        /(?:\/Users\/|\/home\/|[A-Za-z]:\\|file:\/\/)/.test(serialized),
        false,
      );
      assert.equal(serialized.includes("sourceFile"), false);
      assert.equal(serialized.includes("relativeFile"), false);
      assert.equal(serialized.includes("source"), false);
    },
    "fitness-dashboard-state.json",
  );
});

test("generated Finance repository does not expose paths or personal finance fields", async () => {
  await withGeneratedFile(
    createGeneratedFinanceState({
      sourceFile:
        "/Users/example/Documents/Obsidian Vault/Personal OS/05 Finance/Markets.md",
    }),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        financeFilePath: filePath,
      });
      const finance = await repository.getFinance();
      const serialized = JSON.stringify(finance);

      assert.equal(
        /(?:\/Users\/|\/home\/|[A-Za-z]:\\|file:\/\/)/.test(serialized),
        false,
      );
      assert.doesNotMatch(
        serialized,
        /sourceFile|relativeFile|source|account_number|routing_number|bank_balance|credit_card_number/,
      );
    },
    "finance-dashboard-state.json",
  );
});

async function withGeneratedFile(
  contents: string,
  callback: (filePath: string) => Promise<void>,
  fileName = "today-dashboard-state.json",
) {
  const directory = await mkdtemp(path.join(tmpdir(), "dashboard-repository-"));
  const filePath = path.join(directory, fileName);

  try {
    await mkdir(directory, { recursive: true });
    await writeFile(filePath, contents, "utf8");
    await callback(filePath);
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}

function createGeneratedWorkState(
  options: {
    sourceFile?: string;
    recentSourceFile?: string;
  } = {},
) {
  const fullTime = createGeneratedWorkProfile({
    id: "full-time-job",
    title: "Senior Product Designer at Northstar",
    workType: "full-time",
    sourceFile: options.sourceFile ?? "03 Work/Full-Time Job.md",
  });
  const sideHustle = createGeneratedWorkProfile({
    id: "side-hustle",
    title: "Independent Productivity Application",
    workType: "side-hustle",
    sourceFile: "03 Work/Side Hustle.md",
  });

  return JSON.stringify({
    schemaVersion: 1,
    generatedAt: "2026-07-14T15:00:00.000Z",
    source: {
      type: "obsidian",
      profileFiles: ["03 Work/Full-Time Job.md", "03 Work/Side Hustle.md"],
      recentFileDirectories: ["03 Work/Meeting Notes", "03 Work/Documents"],
    },
    warnings: [],
    work: {
      profiles: [sideHustle, fullTime],
      fullTime,
      sideHustle,
      recentFiles: [
        {
          id: "command-center-planning",
          fileName: "Command Center Planning.md",
          title: "Command Center Planning",
          fileType: "meeting-note",
          updatedAt: "2026-07-14T11:00:00-07:00",
          relatedWork: "side-hustle",
          sourceFile: "03 Work/Meeting Notes/Command Center Planning.md",
        },
        {
          id: "q3-roadmap",
          fileName: "Q3 Product Roadmap.md",
          title: "Q3 Product Roadmap",
          fileType: "document",
          updatedAt: "2026-07-13T15:00:00-07:00",
          relatedWork: "full-time",
          sourceFile:
            options.recentSourceFile ?? "03 Work/Documents/Q3 Product Roadmap.md",
        },
      ],
    },
  });
}

function createGeneratedFitnessState(
  options: {
    sourceFile?: string;
  } = {},
) {
  const workoutSourceFile =
    options.sourceFile ?? "04 Fitness/Current Workout.md";
  const nutritionSourceFile = "04 Fitness/Nutrition.md";

  return JSON.stringify({
    schemaVersion: 1,
    generatedAt: "2026-07-14T15:00:00.000Z",
    source: {
      type: "obsidian",
      workout: {
        relativeFile: workoutSourceFile,
        sourceId: "current-workout",
        sourceUpdatedAt: "2026-07-14T06:30:00-07:00",
      },
      nutrition: {
        relativeFile: nutritionSourceFile,
        sourceId: "nutrition-2026-07-14",
        sourceUpdatedAt: "2026-07-14T12:00:00-07:00",
      },
    },
    warnings: [],
    fitness: {
      workout: {
        id: "current-workout",
        title: "Upper-Body Strength",
        date: "2026-07-14",
        status: "planned",
        managedBy: "shared",
        durationMinutes: 45,
        equipment: ["dumbbells"],
        intensity: "moderate",
        steps: [
          "Five-minute mobility warmup",
          "Dumbbell bench press — 3 × 10",
          "One-arm dumbbell row — 3 × 10",
          "Shoulder press — 3 × 8",
          "Biceps and triceps superset — 3 rounds",
          "Five-minute cooldown",
        ].map((title, index) => ({
          id: `workout-step-${index + 1}`,
          title,
          completed: false,
          sourceFile: workoutSourceFile,
          order: index + 1,
        })),
        completedSteps: 0,
        totalSteps: 6,
        progress: 0,
        notes: "Keep the session compact and moderate.",
        modifications: "Use lighter dumbbells if shoulders feel tight.",
        completionSummary: "Not completed yet.",
        updatedAt: "2026-07-14T06:30:00-07:00",
        sourceFile: workoutSourceFile,
      },
      nutrition: {
        id: "nutrition-2026-07-14",
        title: "Nutrition",
        date: "2026-07-14",
        status: "active",
        managedBy: "shared",
        tasks: [
          "Take multivitamin",
          "Fill water bottle",
          "Prepare a high-protein lunch",
          "Eat one serving of vegetables",
          "Avoid late-night snacking",
        ].map((title, index) => ({
          id: `nutrition-task-${index + 1}`,
          title,
          completed: false,
          sourceFile: nutritionSourceFile,
          order: index + 1,
        })),
        completedTasks: 0,
        totalTasks: 5,
        taskProgress: 0,
        metrics: [
          {
            id: "water",
            label: "Water",
            current: 64,
            goal: 128,
            unit: "oz",
            progress: 50,
            displayValue: "64 oz / 128 oz",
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
            current: 1450,
            goal: 2200,
            unit: "calories",
            progress: 66,
            displayValue: "1,450 calories / 2,200 calories",
          },
          {
            id: "steps",
            label: "Steps",
            current: 8432,
            goal: 12000,
            unit: "steps",
            progress: 70,
            displayValue: "8,432 steps / 12,000 steps",
          },
        ],
        weightTrend: "stable",
        updatedAt: "2026-07-14T12:00:00-07:00",
        sourceFile: nutritionSourceFile,
      },
    },
  });
}

function createGeneratedFinanceState(
  options: {
    sourceFile?: string;
  } = {},
) {
  const sourceFile = options.sourceFile ?? "05 Finance/News Briefing.md";

  return JSON.stringify({
    schemaVersion: 1,
    generatedAt: "2026-07-14T15:00:00.000Z",
    source: {
      type: "obsidian",
      news: {
        relativeFile: "05 Finance/News Briefing.md",
        sourceId: "news-briefing",
        sourceUpdatedAt: "2026-07-14T12:00:00-07:00",
      },
      markets: {
        relativeFile: "05 Finance/Markets.md",
        sourceId: "markets",
        sourceUpdatedAt: "2026-07-14T10:42:00-07:00",
      },
    },
    warnings: [],
    finance: {
      date: "2026-07-14",
      capturedAt: "2026-07-14T10:42:00-07:00",
      dataStatus: "demo",
      news: {
        categories: ["finance", "tech", "politics"],
        storiesByCategory: {
          finance: [
            createGeneratedFinanceStory({
              headline: "Regional banks test calmer deposit messaging",
              publisher: "Fictional Finance Review",
              category: "finance",
              order: 1,
              sourceFile,
            }),
          ],
          tech: [
            createGeneratedFinanceStory({
              headline:
                "Local-first AI tools gain attention from productivity teams",
              publisher: "Fictional Tech Ledger",
              category: "tech",
              order: 1,
              sourceFile,
            }),
          ],
          politics: [
            createGeneratedFinanceStory({
              headline: "City council pilots a public feedback dashboard",
              publisher: "Fictional Civic Wire",
              category: "politics",
              order: 1,
              sourceFile,
            }),
          ],
        },
        storyCountByCategory: {
          finance: 1,
          tech: 1,
          politics: 1,
        },
        storyLimitPerCategory: 3,
      },
      markets: {
        categories: ["market", "crypto"],
        assetsByCategory: {
          market: [
            createGeneratedFinanceAsset({
              name: "S&P 500",
              displayPrice: "6,284.42",
              dailyChangePercent: 0.62,
              direction: "up",
              category: "market",
              order: 1,
              sourceFile,
            }),
            createGeneratedFinanceAsset({
              name: "Gold",
              displayPrice: "$3,324.80",
              dailyChangePercent: -0.17,
              direction: "down",
              category: "market",
              order: 2,
              sourceFile,
            }),
            createGeneratedFinanceAsset({
              name: "Cash Index",
              displayPrice: "100.00",
              dailyChangePercent: 0,
              direction: "flat",
              category: "market",
              order: 3,
              sourceFile,
            }),
          ],
          crypto: [
            createGeneratedFinanceAsset({
              name: "Bitcoin",
              symbol: "BTC",
              displayPrice: "$108,420",
              dailyChangePercent: 1.84,
              direction: "up",
              category: "crypto",
              order: 1,
              sourceFile,
            }),
            createGeneratedFinanceAsset({
              name: "Ethereum",
              symbol: "ETH",
              displayPrice: "$2,760",
              dailyChangePercent: 2.13,
              direction: "up",
              category: "crypto",
              order: 2,
              sourceFile,
            }),
            createGeneratedFinanceAsset({
              name: "Solana",
              symbol: "SOL",
              displayPrice: "$162.40",
              dailyChangePercent: -0.72,
              direction: "down",
              category: "crypto",
              order: 3,
              sourceFile,
            }),
          ],
        },
        assetCountByCategory: {
          market: 3,
          crypto: 3,
        },
      },
    },
  });
}

function createGeneratedFinanceStory(options: {
  headline: string;
  publisher: string;
  category: "finance" | "tech" | "politics";
  order: number;
  sourceFile: string;
}) {
  return {
    id: `story-${options.category}-${options.order}`,
    headline: options.headline,
    publisher: options.publisher,
    relativeTime: `${options.order}h ago`,
    summary: "Fictional demo content.",
    category: options.category,
    order: options.order,
    sourceFile: options.sourceFile,
  };
}

function createGeneratedFinanceAsset(options: {
  name: string;
  symbol?: string;
  displayPrice: string;
  dailyChangePercent: number;
  direction: "up" | "down" | "flat";
  category: "market" | "crypto";
  order: number;
  sourceFile: string;
}) {
  return {
    id: `asset-${options.category}-${options.order}`,
    name: options.name,
    ...(options.symbol ? { symbol: options.symbol } : {}),
    displayPrice: options.displayPrice,
    numericPrice: Number(options.displayPrice.replace(/[$,]/g, "")) || undefined,
    dailyChangePercent: options.dailyChangePercent,
    direction: options.direction,
    category: options.category,
    order: options.order,
    sourceFile: options.sourceFile,
  };
}

function createGeneratedWorkProfile(options: {
  id: string;
  title: string;
  workType: "full-time" | "side-hustle";
  sourceFile: string;
}) {
  return {
    id: options.id,
    title: options.title,
    workType: options.workType,
    status: "active",
    managedBy: "human",
    currentFocus:
      options.workType === "full-time"
        ? "Improving the onboarding experience for new workspace administrators."
        : "Building the first shareable version of a personal command-center template.",
    nextMilestone:
      options.workType === "full-time"
        ? "Present the validated onboarding direction during Friday's product review."
        : "Complete the interactive dashboard prototype.",
    activePriorities:
      options.workType === "full-time"
        ? [
            "Finalize onboarding prototype",
            "Review usability findings",
            "Align requirements with engineering",
          ]
        : [
            "Refine information architecture",
            "Build responsive dashboard views",
            "Create starter placeholder data",
          ],
    risk:
      options.workType === "full-time"
        ? "Engineering estimates may affect the planned Q3 rollout."
        : "The initial scope may expand before the core template is validated.",
    areasOfFocus: [
      {
        id: `${options.workType}-product-leadership`,
        title:
          options.workType === "full-time"
            ? "Product Leadership"
            : "Product Development",
        tasks: [
          "Define Q3 roadmap",
          "Align with stakeholders",
          "Prioritize initiatives",
        ],
        progress: 65,
      },
    ],
    relatedNotes: [],
    updatedAt: "2026-07-14T07:00:00-07:00",
    sourceFile: options.sourceFile,
  };
}

function createGeneratedTodayState(
  options: {
    sourceFile?: string;
    resolvedPath?: string;
  } = {},
) {
  return JSON.stringify({
    schemaVersion: 1,
    generatedAt: "2026-07-14T15:00:00.000Z",
    source: {
      type: "obsidian",
      daily: {
        relativeFile: "02 Daily/2026-07-14.md",
        sourceId: "daily-2026-07-14",
        sourceUpdatedAt: "2026-07-14T07:00:00-07:00",
      },
      weekly: null,
    },
    warnings: [],
    today: {
      date: "2026-07-14",
      title: "July 14, 2026",
      timezone: "America/Los_Angeles",
      chiefOfStaffBrief: "Brief for the day.",
      focus: ["Morning focus"],
      tasks: {
        work: {
          items: [
            {
              id: "work-task",
              title: "Review prototype",
              completed: false,
              category: "work",
              sourceFile: options.sourceFile ?? "02 Daily/2026-07-14.md",
            },
          ],
          total: 1,
          completed: 0,
          remaining: 1,
        },
        personal: {
          items: [
            {
              id: "personal-task",
              title: "Water plants",
              completed: true,
              category: "personal",
              sourceFile: "02 Daily/2026-07-14.md",
            },
          ],
          total: 1,
          completed: 1,
          remaining: 0,
        },
        total: 2,
        completed: 1,
        remaining: 1,
      },
      calendar: {
        week: "2026-W29",
        weekStart: "2026-07-13",
        weekEnd: "2026-07-19",
        events: [
          {
            id: "team-sync",
            eventId: "team-sync",
            title: "Team Sync",
            start: "2026-07-14T09:00:00-07:00",
            end: "2026-07-14T09:30:00-07:00",
            date: "2026-07-14",
            day: "Tuesday",
            category: "work",
            source: "demo",
            status: "confirmed",
            allDay: false,
            related: [],
            sourceFile: "02 Daily/Weeks/2026-W29.md",
          },
          {
            id: "upper-body-workout",
            eventId: "upper-body-workout",
            title: "Upper-Body Workout",
            start: "2026-07-15T14:00:00-07:00",
            end: "2026-07-15T14:45:00-07:00",
            date: "2026-07-15",
            day: "Wednesday",
            category: "health",
            source: "demo",
            status: "tentative",
            allDay: false,
            related: [],
            sourceFile: "02 Daily/Weeks/2026-W29.md",
          },
        ],
        selectedDate: "2026-07-14",
        selectedDateEvents: [
          {
            id: "team-sync",
            eventId: "team-sync",
            title: "Team Sync",
            start: "2026-07-14T09:00:00-07:00",
            end: "2026-07-14T09:30:00-07:00",
            date: "2026-07-14",
            day: "Tuesday",
            category: "work",
            source: "demo",
            status: "confirmed",
            allDay: false,
            related: [],
            sourceFile: "02 Daily/Weeks/2026-W29.md",
          },
        ],
        eventCount: 2,
      },
      dailySchedule: [
        {
          id: "daily-row",
          title: "Team Sync",
          startTime: "09:00",
          eventId: "team-sync",
          sourceFile: "02 Daily/2026-07-14.md",
        },
      ],
      attention: ["Protect focus time"],
      related: [
        {
          target: "03 Work/Full-Time Job",
          resolvedPath: options.resolvedPath ?? "03 Work/Full-Time Job.md",
          resolved: true,
        },
      ],
    },
  });
}
