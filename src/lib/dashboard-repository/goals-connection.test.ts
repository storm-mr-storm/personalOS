import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { GeneratedJsonDashboardRepository } from "./generated-json-dashboard-repository";
import { mapGoalsDashboardDataToSectionProps } from "./goals-ui-mapper";
import { MockDashboardRepository } from "./mock-dashboard-repository";
import type { GoalsSectionProps } from "./goals-ui-mapper";
import {
  GeneratedGoalsFileMissingError,
  GeneratedGoalsJsonMalformedError,
  GeneratedGoalsSchemaMismatchError,
} from "./errors";

test("Mock Goals repository output", async () => {
  const goals = await new MockDashboardRepository().getGoals();

  assert.equal(goals.quarterlyGoals.length, 3);
  assert.equal(goals.lifeGoals.length, 5);
  assert.equal(goals.quarterlyGoals[0].title, "Ship the onboarding redesign");
  assert.equal(goals.lifeGoals[0].title, "Porsche 911 Turbo");
});

test("Generated Goals repository output", async () => {
  await withGeneratedGoalsFile(createGeneratedGoalsState(), async (filePath) => {
    const repository = new GeneratedJsonDashboardRepository({
      goalsFilePath: filePath,
    });
    const goals = await repository.getGoals();

    assert.equal(goals.quarterlyGoals.length, 3);
    assert.equal(goals.lifeGoals.length, 6);
    assert.equal(goals.quarterlyGoals[0].title, "Launch Digital Product");
    assert.equal(goals.quarterlyGoals[0].progress, 65);
    assert.equal(goals.quarterlyGoals[1].progress, 45);
    assert.equal(goals.quarterlyGoals[2].progress, 33);
  });
});

test("Missing generated Goals file", async () => {
  const repository = new GeneratedJsonDashboardRepository({
    goalsFilePath: path.join(tmpdir(), "missing-goals-dashboard-state.json"),
  });

  await assert.rejects(() => repository.getGoals(), GeneratedGoalsFileMissingError);
});

test("Malformed Goals JSON", async () => {
  await withGeneratedGoalsFile("{not json", async (filePath) => {
    const repository = new GeneratedJsonDashboardRepository({
      goalsFilePath: filePath,
    });

    await assert.rejects(
      () => repository.getGoals(),
      GeneratedGoalsJsonMalformedError,
    );
  });
});

test("Invalid Goals schema", async () => {
  await withGeneratedGoalsFile(
    JSON.stringify({ schemaVersion: 1, goals: {} }),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        goalsFilePath: filePath,
      });

      await assert.rejects(
        () => repository.getGoals(),
        GeneratedGoalsSchemaMismatchError,
      );
    },
  );
});

test("Three featured quarterly goals rendering", async () => {
  const props = await getGeneratedGoalsSectionProps();

  assert.equal(props.quarterlyGoals.length, 3);
});

test("Quarterly title rendering", async () => {
  const source = await readFile(
    "src/components/dashboard/quarterly-goals-card.tsx",
    "utf8",
  );

  assert.match(source, /goal\.title/);
});

test("Quarterly description rendering", async () => {
  const source = await readFile(
    "src/components/dashboard/quarterly-goals-card.tsx",
    "utf8",
  );

  assert.match(source, /goal\.description/);
});

test("Quarterly progress rendering", async () => {
  const source = await readFile(
    "src/components/dashboard/quarterly-goals-card.tsx",
    "utf8",
  );

  assert.match(source, /goal\.progress/);
  assert.match(source, /aria-label/);
  assert.match(source, /Progress/);
});

test("Quarterly status-label mapping", async () => {
  await withGeneratedGoalsFile(createGeneratedGoalsState(), async (filePath) => {
    const repository = new GeneratedJsonDashboardRepository({
      goalsFilePath: filePath,
    });
    const goals = await repository.getGoals();

    assert.equal(goals.quarterlyGoals[0].status, "on-track");
    assert.equal(goals.quarterlyGoals[0].statusLabel, "On track");
    assert.equal(goals.quarterlyGoals[2].status, "in-progress");
    assert.equal(goals.quarterlyGoals[2].statusLabel, "In progress");
  });
});

test("Quarterly next milestone rendering", async () => {
  const source = await readFile(
    "src/components/dashboard/quarterly-goals-card.tsx",
    "utf8",
  );

  assert.match(source, /goal\.nextMilestone/);
});

test("Six life-goal tiles rendering", async () => {
  const props = await getGeneratedGoalsSectionProps();

  assert.equal(props.lifeGoals.length, 6);
});

test("Life-goal category rendering", async () => {
  const props = await getGeneratedGoalsSectionProps();
  const source = await readFile(
    "src/components/dashboard/life-goals-card.tsx",
    "utf8",
  );

  assert.deepEqual(
    props.lifeGoals.map((goal) => goal.category),
    ["lifestyle", "home", "education", "fitness", "financial", "creative"],
  );
  assert.match(source, /goal\.categoryLabel/);
});

test("No progress appearing on life goals", async () => {
  const source = await readFile(
    "src/components/dashboard/life-goals-card.tsx",
    "utf8",
  );

  assert.doesNotMatch(source, /Progress/);
  assert.doesNotMatch(source, /goal\.progress|%/);
});

test("Unknown life-goal category fallback", async () => {
  const source = await readFile(
    "src/components/dashboard/life-goals-card.tsx",
    "utf8",
  );
  await withGeneratedGoalsFile(
    createGeneratedGoalsState({
      lifeCategoryOverride: "legacy-dream",
    }),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        goalsFilePath: filePath,
      });
      const goals = await repository.getGoals();

      assert.equal(goals.lifeGoals[0].category, "legacy-dream");
      assert.equal(goals.lifeGoals[0].categoryLabel, "Legacy Dream");
    },
  );

  assert.match(source, /\?\? Target/);
});

test("Goals-only error state", async () => {
  const source = await readFile(
    "src/components/dashboard/goals-dashboard-section.tsx",
    "utf8",
  );

  assert.match(source, /Generated Goals data is unavailable/);
  assert.match(source, /pnpm vault:build:goals/);
  assert.match(source, /try/);
  assert.match(source, /catch/);
});

test("Today, Work, and Fitness remain functional when Goals fails", async () => {
  const gridSource = await readFile(
    "src/components/dashboard/dashboard-grid.tsx",
    "utf8",
  );
  const goalsSource = await readFile(
    "src/components/dashboard/goals-dashboard-section.tsx",
    "utf8",
  );

  assert.match(gridSource, /TodayDashboardSection/);
  assert.match(gridSource, /WorkDashboardSection/);
  assert.match(gridSource, /FitnessDashboardSection/);
  assert.match(gridSource, /GoalsDashboardSection/);
  assert.match(goalsSource, /GoalsDashboardErrorState/);
});

test("No absolute filesystem paths in rendered output", async () => {
  await withGeneratedGoalsFile(
    createGeneratedGoalsState({
      sourceFile:
        "/Users/example/Documents/Obsidian Vault/Personal OS/06 Goals/Quarterly/Launch Digital Product.md",
    }),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        goalsFilePath: filePath,
      });
      const goals = await repository.getGoals();
      const sources = await Promise.all([
        readFile("src/components/dashboard/goals-dashboard-section.tsx", "utf8"),
        readFile("src/components/dashboard/quarterly-goals-card.tsx", "utf8"),
        readFile("src/components/dashboard/life-goals-card.tsx", "utf8"),
      ]);
      const serialized = `${JSON.stringify(goals)}\n${sources.join("\n")}`;

      assert.equal(
        /(?:\/Users\/|\/home\/|[A-Za-z]:\\|file:\/\/)/.test(serialized),
        false,
      );
      assert.doesNotMatch(serialized, /sourceFile|resolvedPath|agentSuggestions/);
    },
  );
});

test("Finance is connected through its own repository section", async () => {
  const gridSource = await readFile(
    "src/components/dashboard/dashboard-grid.tsx",
    "utf8",
  );

  assert.match(gridSource, /FinanceDashboardSection/);
  assert.match(gridSource, /GoalsDashboardSection/);
});

test("No editing or write-back controls appearing", async () => {
  const sources = await Promise.all([
    readFile("src/components/dashboard/goals-dashboard-section.tsx", "utf8"),
    readFile("src/components/dashboard/quarterly-goals-card.tsx", "utf8"),
    readFile("src/components/dashboard/life-goals-card.tsx", "utf8"),
  ]);
  const combined = sources.join("\n");

  assert.doesNotMatch(
    combined,
    /onCheckedChange|contentEditable|writeFile|fetch\(|delete|vault:build(?!:goals)/i,
  );
});

async function getGeneratedGoalsSectionProps() {
  let props: GoalsSectionProps | undefined;

  await withGeneratedGoalsFile(createGeneratedGoalsState(), async (filePath) => {
    const repository = new GeneratedJsonDashboardRepository({
      goalsFilePath: filePath,
    });
    const goals = await repository.getGoals();

    props = mapGoalsDashboardDataToSectionProps(goals);
  });

  return props!;
}

async function withGeneratedGoalsFile(
  contents: string,
  callback: (filePath: string) => Promise<void>,
) {
  const directory = await mkdtemp(path.join(tmpdir(), "goals-repository-"));
  const filePath = path.join(directory, "goals-dashboard-state.json");

  try {
    await mkdir(directory, { recursive: true });
    await writeFile(filePath, contents, "utf8");
    await callback(filePath);
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}

function createGeneratedGoalsState(
  options: {
    sourceFile?: string;
    lifeCategoryOverride?: string;
  } = {},
) {
  const quarterlyGoals = [
    createGeneratedQuarterlyGoal({
      id: "launch-digital-product",
      title: "Launch Digital Product",
      status: "on-track",
      progress: 65,
      description:
        "Create and publish a useful command-center template that people can customize with their preferred LLM.",
      nextMilestone: "Complete the responsive dashboard prototype.",
      sourceFile:
        options.sourceFile ??
        "06 Goals/Quarterly/Launch Digital Product.md",
    }),
    createGeneratedQuarterlyGoal({
      id: "professional-development",
      title: "Professional Development",
      status: "on-track",
      progress: 45,
      description:
        "Finish a structured program focused on AI product strategy and agentic systems.",
      nextMilestone: "Complete module four.",
      sourceFile: "06 Goals/Quarterly/Professional Development.md",
    }),
    createGeneratedQuarterlyGoal({
      id: "publish-field-notes",
      title: "Publish Field Notes",
      status: "in-progress",
      progress: 33,
      description:
        "Write practical Field Notes posts about product design, AI workflows, and context systems.",
      nextMilestone: "Publish the Command Center case study.",
      sourceFile: "06 Goals/Quarterly/Publish Field Notes.md",
    }),
  ];
  const lifeGoals = [
    createGeneratedLifeGoal({
      id: "dream-sports-car",
      title: "Own a Dream Sports Car",
      category: options.lifeCategoryOverride ?? "lifestyle",
    }),
    createGeneratedLifeGoal({
      id: "vacation-home",
      title: "Purchase a Vacation Home",
      category: "home",
    }),
    createGeneratedLifeGoal({
      id: "learn-italian",
      title: "Learn Conversational Italian",
      category: "education",
    }),
    createGeneratedLifeGoal({
      id: "run-a-marathon",
      title: "Run a Marathon",
      category: "fitness",
    }),
    createGeneratedLifeGoal({
      id: "financial-independence",
      title: "Reach Financial Independence",
      category: "financial",
    }),
    createGeneratedLifeGoal({
      id: "publish-a-book",
      title: "Publish a Book",
      category: "creative",
    }),
  ];

  return JSON.stringify({
    schemaVersion: 1,
    generatedAt: "2026-07-14T15:00:00.000Z",
    source: {
      type: "obsidian",
      quarterlyDirectory: "06 Goals/Quarterly",
      lifeDirectory: "06 Goals/Life",
      quarterlyFiles: quarterlyGoals.map((goal) => goal.sourceFile),
      lifeFiles: lifeGoals.map((goal) => goal.sourceFile),
    },
    warnings: [],
    goals: {
      quarterlyGoals,
      featuredQuarterlyGoals: quarterlyGoals,
      quarterlyGoalCount: quarterlyGoals.length,
      lifeGoals,
      lifeGoalCount: lifeGoals.length,
      lifeGoalCategories: lifeGoals.map((goal) => goal.category),
    },
  });
}

function createGeneratedQuarterlyGoal(options: {
  id: string;
  title: string;
  status: string;
  progress: number;
  description: string;
  nextMilestone: string;
  sourceFile: string;
}) {
  return {
    id: options.id,
    title: options.title,
    quarter: "2026-Q3",
    status: options.status,
    progress: options.progress,
    description: options.description,
    whyItMatters: "A human-authored reason.",
    currentStatus: "On track.",
    nextMilestone: options.nextMilestone,
    relatedProjects: [],
    agentSuggestions: "Agents may suggest but not rewrite.",
    updatedAt: "2026-07-14T13:45:00-07:00",
    sourceFile: options.sourceFile,
  };
}

function createGeneratedLifeGoal(options: {
  id: string;
  title: string;
  category: string;
}) {
  return {
    id: options.id,
    title: options.title,
    category: options.category,
    status: "active",
    vision: "A concise fictional vision.",
    whyItMatters: "It matters to the human owner.",
    whatThisRepresents: "A long-term aspiration.",
    relatedGoals: [],
    updatedAt: "2026-07-14T13:45:00-07:00",
    sourceFile: `06 Goals/Life/${options.title}.md`,
  };
}
