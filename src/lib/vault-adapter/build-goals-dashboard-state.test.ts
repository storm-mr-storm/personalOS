import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  buildAndWriteGoalsDashboardState,
  buildGoalsDashboardState,
} from "./build-goals-dashboard-state";
import { VaultAdapterError } from "./errors";
import type { GoalsDashboardBuildResult } from "./types";

const testNow = new Date("2026-07-14T15:00:00.000Z");
const quarterlyPath = "06 Goals/Quarterly/Launch Digital Product.md";
const lifePath = "06 Goals/Life/Dream Sports Car.md";

test("parses a valid quarterly goal", async () => {
  const result = await buildGoalsFixture();
  const [goal] = result.state.goals.quarterlyGoals;

  assert.equal(goal.id, "launch-digital-product");
  assert.equal(goal.title, "Launch Digital Product");
  assert.equal(goal.progress, 65);
  assert.equal(result.activeQuarterlyGoals, 1);
});

test("parses a valid life goal", async () => {
  const result = await buildGoalsFixture();
  const [goal] = result.state.goals.lifeGoals;

  assert.equal(goal.id, "dream-sports-car");
  assert.equal(goal.title, "Own a Dream Sports Car");
  assert.equal(goal.category, "lifestyle");
  assert.equal(result.activeLifeGoals, 1);
});

test("fails when goal directories are missing", async () => {
  await withFixtureVault(
    {
      "00 System/Dashboard Configuration.md": createDashboardConfig(),
    },
    async (vaultPath) => {
      await assertAdapterError(
        () => buildGoalsDashboardState({ vaultPath, now: testNow }),
        "VAULT_PATH_UNREADABLE",
      );
    },
  );
});

test("fails when no active quarterly goals are available", async () => {
  await withFixtureVault(
    createBaseFiles({
      quarterly: createQuarterlyGoal({ status: "archived" }),
    }),
    async (vaultPath) => {
      await assertAdapterError(
        () => buildGoalsDashboardState({ vaultPath, now: testNow }),
        "GOALS_NO_ACTIVE_QUARTERLY_GOALS",
      );
    },
  );
});

test("fails when no active life goals are available", async () => {
  await withFixtureVault(
    createBaseFiles({
      life: createLifeGoal({ status: "archived" }),
    }),
    async (vaultPath) => {
      await assertAdapterError(
        () => buildGoalsDashboardState({ vaultPath, now: testNow }),
        "GOALS_NO_ACTIVE_LIFE_GOALS",
      );
    },
  );
});

test("fails when a quarterly goal is not human-owned", async () => {
  await withFixtureVault(
    createBaseFiles({
      quarterly: createQuarterlyGoal({ managedBy: "agent" }),
    }),
    async (vaultPath) => {
      const error = await assertAdapterError(
        () => buildGoalsDashboardState({ vaultPath, now: testNow }),
        "GOALS_SOURCE_VALIDATION_FAILED",
      );

      assert.equal(
        error.findings.some((finding) => finding.code === "PROTECTED_GOAL_OWNERSHIP"),
        true,
      );
    },
  );
});

test("fails when a life goal is not human-owned", async () => {
  await withFixtureVault(
    createBaseFiles({
      life: createLifeGoal({ managedBy: "shared" }),
    }),
    async (vaultPath) => {
      const error = await assertAdapterError(
        () => buildGoalsDashboardState({ vaultPath, now: testNow }),
        "GOALS_SOURCE_VALIDATION_FAILED",
      );

      assert.equal(
        error.findings.some((finding) => finding.code === "PROTECTED_GOAL_OWNERSHIP"),
        true,
      );
    },
  );
});

test("fails when quarterly progress is below zero", async () => {
  await withFixtureVault(
    createBaseFiles({
      quarterly: createQuarterlyGoal({ progress: -1 }),
    }),
    async (vaultPath) => {
      const error = await assertAdapterError(
        () => buildGoalsDashboardState({ vaultPath, now: testNow }),
        "GOALS_SOURCE_VALIDATION_FAILED",
      );

      assert.equal(
        error.findings.some((finding) => finding.code === "INVALID_PROGRESS"),
        true,
      );
    },
  );
});

test("fails when quarterly progress is above 100", async () => {
  await withFixtureVault(
    createBaseFiles({
      quarterly: createQuarterlyGoal({ progress: 101 }),
    }),
    async (vaultPath) => {
      const error = await assertAdapterError(
        () => buildGoalsDashboardState({ vaultPath, now: testNow }),
        "GOALS_SOURCE_VALIDATION_FAILED",
      );

      assert.equal(
        error.findings.some((finding) => finding.code === "INVALID_PROGRESS"),
        true,
      );
    },
  );
});

test("fails when a life goal contains progress", async () => {
  await withFixtureVault(
    createBaseFiles({
      life: createLifeGoal({ extraFrontmatter: "progress: 10" }),
    }),
    async (vaultPath) => {
      const error = await assertAdapterError(
        () => buildGoalsDashboardState({ vaultPath, now: testNow }),
        "GOALS_SOURCE_VALIDATION_FAILED",
      );

      assert.equal(
        error.findings.some((finding) => finding.code === "LIFE_GOAL_HAS_PROGRESS"),
        true,
      );
    },
  );
});

test("preserves prose section paragraph breaks", async () => {
  const result = await buildGoalsFixture({
    quarterly: createQuarterlyGoal({
      description: "First paragraph.\n\nSecond paragraph.",
    }),
  });

  assert.equal(
    result.state.goals.quarterlyGoals[0].description,
    "First paragraph.\n\nSecond paragraph.",
  );
});

test("parses related project wiki-links", async () => {
  const result = await buildGoalsFixture();

  assert.deepEqual(result.state.goals.quarterlyGoals[0].relatedProjects, [
    {
      target: "03 Work/Side Hustle",
      resolved: true,
      resolvedPath: "03 Work/Side Hustle.md",
    },
  ]);
});

test("parses related goal wiki-links", async () => {
  const result = await buildGoalsFixture();

  assert.deepEqual(result.state.goals.lifeGoals[0].relatedGoals, [
    {
      target: "06 Goals/Quarterly/Launch Digital Product",
      resolved: true,
      resolvedPath: quarterlyPath,
    },
  ]);
});

test("keeps unresolved related links and reports warnings", async () => {
  const result = await buildGoalsFixture({
    quarterly: createQuarterlyGoal({
      relatedProjects: ["[[Missing Project]]"],
    }),
  });
  const [link] = result.state.goals.quarterlyGoals[0].relatedProjects;

  assert.equal(link.resolved, false);
  assert.equal(link.target, "Missing Project");
  assert.equal(
    result.state.warnings.some((warning) =>
      warning.code.includes("BROKEN_GOAL_RELATED_PROJECT_WIKI_LINK"),
    ),
    true,
  );
});

test("excludes templates from goal records", async () => {
  const result = await buildGoalsFixture({
    extraFiles: {
      "06 Goals/Quarterly/Quarterly Goal Template.md": createGoalTemplate(),
    },
  });

  assert.equal(result.state.goals.quarterlyGoalCount, 1);
  assert.equal(result.quarterlyGoalFilesScanned, 2);
});

test("excludes archived goals from goal records", async () => {
  const result = await buildGoalsFixture({
    extraFiles: {
      "06 Goals/Quarterly/Archived Goal.md": createQuarterlyGoal({
        id: "archived-goal",
        title: "Archived Goal",
        status: "archived",
      }),
    },
  });

  assert.equal(result.state.goals.quarterlyGoalCount, 1);
  assert.equal(result.quarterlyGoalFilesScanned, 2);
});

test("uses quarterly goal limit from dashboard configuration", async () => {
  const result = await buildGoalsFixture({
    config: createDashboardConfig(2),
    extraFiles: {
      "06 Goals/Quarterly/Publish Field Notes.md": createQuarterlyGoal({
        id: "publish-field-notes",
        title: "Publish Field Notes",
        progress: 33,
      }),
      "06 Goals/Quarterly/Professional Development.md": createQuarterlyGoal({
        id: "professional-development",
        title: "Professional Development",
        progress: 45,
      }),
    },
  });

  assert.equal(result.state.goals.quarterlyGoalCount, 3);
  assert.equal(result.state.goals.featuredQuarterlyGoals.length, 2);
});

test("falls back with a warning when quarterly goal limit is invalid", async () => {
  const result = await buildGoalsFixture({
    config: createDashboardConfig("many"),
  });

  assert.equal(result.state.goals.featuredQuarterlyGoals.length, 1);
  assert.equal(result.state.warnings[0].code, "QUARTERLY_GOAL_LIMIT_FALLBACK");
});

test("sorts quarterly goals deterministically by updated date, title, and id", async () => {
  const result = await buildGoalsFixture({
    extraFiles: {
      "06 Goals/Quarterly/A Goal.md": createQuarterlyGoal({
        id: "a-goal",
        title: "A Goal",
        updatedAt: "2026-07-15T09:00:00-07:00",
      }),
      "06 Goals/Quarterly/B Goal.md": createQuarterlyGoal({
        id: "b-goal",
        title: "B Goal",
        updatedAt: "2026-07-15T09:00:00-07:00",
      }),
    },
  });

  assert.deepEqual(
    result.state.goals.quarterlyGoals.map((goal) => goal.id),
    ["a-goal", "b-goal", "launch-digital-product"],
  );
});

test("sorts quarterly goals by dashboard_order first", async () => {
  const result = await buildGoalsFixture({
    extraFiles: {
      "06 Goals/Quarterly/Ordered Goal.md": createQuarterlyGoal({
        id: "ordered-goal",
        title: "Ordered Goal",
        updatedAt: "2026-07-01T09:00:00-07:00",
        extraFrontmatter: "dashboard_order: 1",
      }),
    },
  });

  assert.equal(result.state.goals.quarterlyGoals[0].id, "ordered-goal");
});

test("sorts life goals by category display order", async () => {
  const result = await buildGoalsFixture({
    life: createLifeGoal({
      id: "publish-a-book",
      title: "Publish a Book",
      category: "creative",
    }),
    extraFiles: {
      "06 Goals/Life/Learn Italian.md": createLifeGoal({
        id: "learn-italian",
        title: "Learn Conversational Italian",
        category: "education",
      }),
      "06 Goals/Life/Vacation Home.md": createLifeGoal({
        id: "vacation-home",
        title: "Purchase a Vacation Home",
        category: "home",
      }),
    },
  });

  assert.deepEqual(
    result.state.goals.lifeGoals.map((goal) => goal.category),
    ["home", "education", "creative"],
  );
});

test("dedupes life goal categories in display order", async () => {
  const result = await buildGoalsFixture({
    extraFiles: {
      "06 Goals/Life/Second Lifestyle.md": createLifeGoal({
        id: "second-lifestyle",
        title: "Second Lifestyle Goal",
        category: "lifestyle",
      }),
      "06 Goals/Life/Book.md": createLifeGoal({
        id: "book-goal",
        title: "Publish a Book",
        category: "creative",
      }),
    },
  });

  assert.deepEqual(result.state.goals.lifeGoalCategories, [
    "lifestyle",
    "creative",
  ]);
});

test("supports existing goal_category frontmatter for life goals", async () => {
  const result = await buildGoalsFixture({
    life: createLifeGoal({
      categoryField: "goal_category",
      category: "education",
    }),
  });

  assert.equal(result.state.goals.lifeGoals[0].category, "education");
});

test("generated state does not contain absolute vault paths", async () => {
  const result = await buildGoalsFixture();

  assert.equal(JSON.stringify(result.state).includes(tmpdir()), false);
  assert.equal(JSON.stringify(result.state).includes("/Users/"), false);
});

test("preserves previous output after a failed build", async () => {
  await withFixtureVault(createBaseFiles(), async (vaultPath) => {
    const outputDirectory = path.join(vaultPath, "..", "generated");
    const outputPath = path.join(outputDirectory, "goals-dashboard-state.json");

    await buildAndWriteGoalsDashboardState({
      vaultPath,
      outputPath,
      now: testNow,
    });

    const previousOutput = await readFile(outputPath, "utf8");

    await writeFixtureFile(
      vaultPath,
      quarterlyPath,
      createQuarterlyGoal({ progress: 150 }),
    );

    await assertAdapterError(
      () =>
        buildAndWriteGoalsDashboardState({
          vaultPath,
          outputPath,
          now: testNow,
        }),
      "GOALS_SOURCE_VALIDATION_FAILED",
    );

    assert.equal(await readFile(outputPath, "utf8"), previousOutput);
  });
});

async function buildGoalsFixture(options: FixtureOptions = {}) {
  let result: GoalsDashboardBuildResult | undefined;

  await withFixtureVault(createBaseFiles(options), async (vaultPath) => {
    result = await buildGoalsDashboardState({ vaultPath, now: testNow });
  });

  return result!;
}

async function withFixtureVault(
  files: Record<string, string>,
  callback: (vaultPath: string) => Promise<void>,
) {
  const vaultPath = await mkdtemp(path.join(tmpdir(), "goals-vault-"));

  try {
    for (const [relativePath, contents] of Object.entries(files)) {
      await writeFixtureFile(vaultPath, relativePath, contents);
    }

    await callback(vaultPath);
  } finally {
    await rm(vaultPath, { recursive: true, force: true });
  }
}

async function writeFixtureFile(
  vaultPath: string,
  relativePath: string,
  contents: string,
) {
  const filePath = path.join(vaultPath, relativePath);

  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, contents, "utf8");
}

async function assertAdapterError(
  action: () => Promise<unknown>,
  code: string,
) {
  try {
    await action();
  } catch (error) {
    assert.equal(error instanceof VaultAdapterError, true);
    assert.equal((error as VaultAdapterError).code, code);

    return error as VaultAdapterError;
  }

  assert.fail(`Expected VaultAdapterError ${code}`);
}

interface FixtureOptions {
  config?: string;
  quarterly?: string;
  life?: string;
  extraFiles?: Record<string, string>;
}

function createBaseFiles(options: FixtureOptions = {}) {
  return {
    "00 System/Dashboard Configuration.md":
      options.config ?? createDashboardConfig(),
    [quarterlyPath]: options.quarterly ?? createQuarterlyGoal(),
    [lifePath]: options.life ?? createLifeGoal(),
    "03 Work/Side Hustle.md": "# Side Hustle\n",
    ...options.extraFiles,
  };
}

function createDashboardConfig(limit: number | string = 3) {
  return [
    "---",
    "schema_version: 1",
    "id: dashboard-configuration",
    "type: dashboard-config",
    "title: Dashboard Configuration",
    "status: active",
    "managed_by: human",
    `quarterly_goal_limit: ${limit}`,
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T14:00:00-07:00",
    "---",
    "",
    "# Dashboard Configuration",
  ].join("\n");
}

function createQuarterlyGoal(options: {
  id?: string;
  title?: string;
  status?: string;
  managedBy?: string;
  progress?: number | string;
  quarter?: string;
  updatedAt?: string;
  description?: string;
  relatedProjects?: string[];
  extraFrontmatter?: string;
} = {}) {
  const id = options.id ?? "launch-digital-product";
  const title = options.title ?? "Launch Digital Product";
  const progress = options.progress ?? 65;
  const relatedProjects = options.relatedProjects ?? ["[[03 Work/Side Hustle]]"];

  return [
    "---",
    "schema_version: 1",
    `id: ${id}`,
    "type: quarterly-goal",
    `title: ${title}`,
    `status: ${options.status ?? "on-track"}`,
    `managed_by: ${options.managedBy ?? "human"}`,
    `progress: ${progress}`,
    `quarter: ${options.quarter ?? "2026-Q3"}`,
    "created_at: 2026-07-14",
    `updated_at: ${options.updatedAt ?? "2026-07-14T13:45:00-07:00"}`,
    options.extraFrontmatter,
    "---",
    "",
    `# ${title}`,
    "",
    "## Description",
    "",
    options.description ??
      "Create and publish a useful command-center template.",
    "",
    "## Why It Matters",
    "",
    "It creates a useful fictional product milestone.",
    "",
    "## Current Status",
    "",
    "The work is moving steadily.",
    "",
    "## Next Milestone",
    "",
    "Complete the responsive dashboard prototype.",
    "",
    "## Related Projects",
    "",
    ...relatedProjects.map((link) => `- ${link}`),
    "",
    "## Agent Suggestions",
    "",
    "- Agents may suggest packaging improvements.",
  ]
    .filter((line) => line !== undefined)
    .join("\n");
}

function createLifeGoal(options: {
  id?: string;
  title?: string;
  category?: string;
  categoryField?: "category" | "goal_category";
  status?: string;
  managedBy?: string;
  updatedAt?: string;
  relatedGoals?: string[];
  extraFrontmatter?: string;
} = {}) {
  const id = options.id ?? "dream-sports-car";
  const title = options.title ?? "Own a Dream Sports Car";
  const category = options.category ?? "lifestyle";
  const categoryField = options.categoryField ?? "category";
  const relatedGoals =
    options.relatedGoals ?? ["[[06 Goals/Quarterly/Launch Digital Product]]"];

  return [
    "---",
    "schema_version: 1",
    `id: ${id}`,
    "type: life-goal",
    `title: ${title}`,
    `status: ${options.status ?? "active"}`,
    `managed_by: ${options.managedBy ?? "human"}`,
    `${categoryField}: ${category}`,
    "created_at: 2026-07-14",
    `updated_at: ${options.updatedAt ?? "2026-07-14T13:45:00-07:00"}`,
    options.extraFrontmatter,
    "---",
    "",
    `# ${title}`,
    "",
    "## Vision",
    "",
    "Hold a vivid long-term milestone as a fictional aspiration.",
    "",
    "## Why It Matters",
    "",
    "It gives the system a human-scale dream to protect.",
    "",
    "## What This Represents",
    "",
    "A symbol of freedom, patience, and creative agency.",
    "",
    "## Related Goals",
    "",
    ...relatedGoals.map((link) => `- ${link}`),
  ]
    .filter((line) => line !== undefined)
    .join("\n");
}

function createGoalTemplate() {
  return [
    "---",
    "schema_version: 1",
    "id: quarterly-goal-template",
    "type: template",
    "title: Quarterly Goal Template",
    "status: active",
    "managed_by: human",
    "is_template: true",
    "template_for: quarterly-goal",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T13:45:00-07:00",
    "---",
    "",
    "# {{title}}",
  ].join("\n");
}
