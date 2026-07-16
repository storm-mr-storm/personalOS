import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  buildAndWriteFinanceDashboardState,
  buildFinanceDashboardState,
} from "./build-finance-dashboard-state";
import { VaultAdapterError } from "./errors";

const testNow = new Date("2026-07-14T15:00:00.000Z");
const newsPath = "05 Finance/News Briefing.md";
const marketsPath = "05 Finance/Markets.md";

test("parses a valid News Briefing", async () => {
  const result = await buildFinanceFixture();

  assert.equal(result.newsSourceFile, newsPath);
  assert.equal(result.state.finance.date, "2026-07-14");
  assert.deepEqual(result.state.finance.news.categories, [
    "finance",
    "tech",
    "politics",
  ]);
});

test("parses valid Markets", async () => {
  const result = await buildFinanceFixture();

  assert.equal(result.marketsSourceFile, marketsPath);
  assert.equal(result.state.finance.capturedAt, "2026-07-14T10:42:00-07:00");
  assert.equal(result.state.finance.dataStatus, "demo");
  assert.deepEqual(result.state.finance.markets.categories, ["market", "crypto"]);
});

test("fails when News Briefing is missing", async () => {
  await withFixtureVault(
    {
      [marketsPath]: createMarketsFile(),
    },
    async (vaultPath) => {
      await assertAdapterError(
        () => buildFinanceDashboardState({ vaultPath, now: testNow }),
        "NEWS_SOURCE_MISSING",
      );
    },
  );
});

test("fails when Markets is missing", async () => {
  await withFixtureVault(
    {
      [newsPath]: createNewsFile(),
    },
    async (vaultPath) => {
      await assertAdapterError(
        () => buildFinanceDashboardState({ vaultPath, now: testNow }),
        "MARKETS_SOURCE_MISSING",
      );
    },
  );
});

test("fails when a required news category is missing", async () => {
  await withFixtureVault(
    createFinanceFiles({
      news: createNewsFile({ includePolitics: false }),
    }),
    async (vaultPath) => {
      await assertAdapterError(
        () => buildFinanceDashboardState({ vaultPath, now: testNow }),
        "FINANCE_SOURCE_VALIDATION_FAILED",
      );
    },
  );
});

test("fails when a required market category is missing", async () => {
  await withFixtureVault(
    createFinanceFiles({
      markets: createMarketsFile({ includeCrypto: false }),
    }),
    async (vaultPath) => {
      await assertAdapterError(
        () => buildFinanceDashboardState({ vaultPath, now: testNow }),
        "FINANCE_SOURCE_VALIDATION_FAILED",
      );
    },
  );
});

test("applies the configured story limit per category", async () => {
  const result = await buildFinanceFixture({
    news: createNewsFile({
      storyLimit: 2,
      financeStories: [
        story("Finance A"),
        story("Finance B"),
        story("Finance C"),
      ],
    }),
  });

  assert.deepEqual(
    result.state.finance.news.storiesByCategory.finance.map(
      (candidate) => candidate.headline,
    ),
    ["Finance A", "Finance B"],
  );
  assert.equal(result.state.finance.news.storyLimitPerCategory, 2);
});

test("preserves story source order", async () => {
  const result = await buildFinanceFixture({
    news: createNewsFile({
      financeStories: [
        story("First finance story"),
        story("Second finance story"),
        story("Third finance story"),
      ],
    }),
  });

  assert.deepEqual(
    result.state.finance.news.storiesByCategory.finance.map((candidate) => ({
      headline: candidate.headline,
      order: candidate.order,
    })),
    [
      { headline: "First finance story", order: 1 },
      { headline: "Second finance story", order: 2 },
      { headline: "Third finance story", order: 3 },
    ],
  );
});

test("preserves duplicate story headlines with deterministic IDs and warnings", async () => {
  const result = await buildFinanceFixture({
    news: createNewsFile({
      financeStories: [
        story("Repeated finance headline"),
        story("Repeated finance headline", { publisher: "Second Publisher" }),
      ],
    }),
  });
  const stories = result.state.finance.news.storiesByCategory.finance;

  assert.equal(stories.length, 2);
  assert.match(stories[1].id, /-2$/);
  assert.equal(
    result.state.warnings.some(
      (warning) => warning.code === "DUPLICATE_NEWS_STORY_HEADLINE",
    ),
    true,
  );
});

test("parses Finance stories", async () => {
  const result = await buildFinanceFixture();
  const [financeStory] = result.state.finance.news.storiesByCategory.finance;

  assert.equal(financeStory.headline, "Regional banks test calmer deposit messaging");
  assert.equal(financeStory.publisher, "Fictional Finance Review");
  assert.equal(financeStory.relativeTime, "2h ago");
  assert.equal(financeStory.category, "finance");
});

test("parses Tech stories", async () => {
  const result = await buildFinanceFixture();
  const [techStory] = result.state.finance.news.storiesByCategory.tech;

  assert.equal(techStory.headline, "Local-first AI tools gain attention");
  assert.equal(techStory.publisher, "Fictional Tech Ledger");
  assert.equal(techStory.category, "tech");
});

test("parses Politics stories", async () => {
  const result = await buildFinanceFixture();
  const [politicsStory] = result.state.finance.news.storiesByCategory.politics;

  assert.equal(politicsStory.headline, "City council pilots feedback dashboard");
  assert.equal(politicsStory.summary, "A fictional city program tests a public feedback dashboard.");
  assert.equal(politicsStory.category, "politics");
});

test("parses Market Data assets", async () => {
  const result = await buildFinanceFixture();
  const [asset] = result.state.finance.markets.assetsByCategory.market;

  assert.equal(asset.name, "S&P 500");
  assert.equal(asset.displayPrice, "6,284.42");
  assert.equal(asset.category, "market");
  assert.equal(asset.order, 1);
});

test("parses Crypto assets", async () => {
  const result = await buildFinanceFixture();
  const [asset] = result.state.finance.markets.assetsByCategory.crypto;

  assert.equal(asset.name, "Bitcoin");
  assert.equal(asset.displayPrice, "$108,420");
  assert.equal(asset.category, "crypto");
});

test("parses positive percentages", async () => {
  const asset = await getAsset("market", "S&P 500");

  assert.equal(asset.dailyChangePercent, 0.62);
  assert.equal(asset.direction, "up");
});

test("parses negative percentages", async () => {
  const asset = await getAsset("market", "Gold");

  assert.equal(asset.dailyChangePercent, -0.17);
  assert.equal(asset.direction, "down");
});

test("parses flat percentages", async () => {
  const result = await buildFinanceFixture({
    markets: createMarketsFile({
      marketRows: ["- Flat Index - 10,000.00 - 0.00%"],
    }),
  });
  const [asset] = result.state.finance.markets.assetsByCategory.market;

  assert.equal(asset.dailyChangePercent, 0);
  assert.equal(asset.direction, "flat");
});

test("parses currency prices", async () => {
  const asset = await getAsset("crypto", "Bitcoin");

  assert.equal(asset.displayPrice, "$108,420");
  assert.equal(asset.numericPrice, 108420);
});

test("parses comma-formatted numeric prices", async () => {
  const asset = await getAsset("market", "S&P 500");

  assert.equal(asset.numericPrice, 6284.42);
});

test("warns and continues after malformed asset rows", async () => {
  const result = await buildFinanceFixture({
    markets: createMarketsFile({
      marketRows: [
        "- S&P 500 — 6,284.42 — +0.62%",
        "- Broken row without enough separators",
      ],
    }),
  });

  assert.equal(result.state.finance.markets.assetsByCategory.market.length, 1);
  assert.equal(
    result.state.warnings.some(
      (warning) => warning.code === "MALFORMED_MARKET_ROW",
    ),
    true,
  );
});

test("preserves duplicate assets with deterministic IDs and warnings", async () => {
  const result = await buildFinanceFixture({
    markets: createMarketsFile({
      cryptoRows: [
        "- Bitcoin — $108,420 — +1.84%",
        "- Bitcoin — $108,421 — +1.85%",
      ],
    }),
  });
  const assets = result.state.finance.markets.assetsByCategory.crypto;

  assert.equal(assets.length, 2);
  assert.match(assets[1].id, /-2$/);
  assert.equal(
    result.state.warnings.some(
      (warning) => warning.code === "DUPLICATE_MARKET_ASSET_NAME",
    ),
    true,
  );
});

test("requires demo or fictional labeling", async () => {
  const unlabeledStory = (headline: string) =>
    story(headline, {
      summary: `Awareness summary for ${headline}.`,
      publisher: "Example Desk",
    });

  await withFixtureVault(
    createFinanceFiles({
      news: createNewsFile({
        demoLabel: false,
        financeStories: [unlabeledStory("Regional banks update messaging")],
        techStories: [unlabeledStory("Local tools gain attention")],
        politicsStories: [unlabeledStory("Council reviews feedback")],
      }),
    }),
    async (vaultPath) => {
      await assertAdapterError(
        () => buildFinanceDashboardState({ vaultPath, now: testNow }),
        "FINANCE_SOURCE_VALIDATION_FAILED",
      );
    },
  );
});

test("rejects personal account fields", async () => {
  await withFixtureVault(
    createFinanceFiles({
      markets: createMarketsFile({
        extraBody: "account_number: 123456789",
      }),
    }),
    async (vaultPath) => {
      await assertAdapterError(
        () => buildFinanceDashboardState({ vaultPath, now: testNow }),
        "FINANCE_SOURCE_VALIDATION_FAILED",
      );
    },
  );
});

test("generated JSON contains no absolute vault path", async () => {
  await withFixtureVault(createFinanceFiles(), async (vaultPath, outputDirectory) => {
    const outputPath = path.join(outputDirectory, "finance-dashboard-state.json");
    await buildAndWriteFinanceDashboardState({
      vaultPath,
      outputPath,
      now: testNow,
    });

    const generated = await readFile(outputPath, "utf8");

    assert.equal(generated.includes(vaultPath), false);
    assert.equal(/(?:\/Users\/|\/home\/|[A-Za-z]:\\|file:\/\/)/.test(generated), false);
  });
});

test("preserves previous output after failure", async () => {
  await withFixtureVault(createFinanceFiles(), async (vaultPath, outputDirectory) => {
    const outputPath = path.join(outputDirectory, "finance-dashboard-state.json");

    await buildAndWriteFinanceDashboardState({
      vaultPath,
      outputPath,
      now: testNow,
    });

    const before = await readFile(outputPath, "utf8");

    await writeFixtureFile(
      vaultPath,
      marketsPath,
      createMarketsFile({ includeCrypto: false }),
    );

    await assertAdapterError(
      () =>
        buildAndWriteFinanceDashboardState({
          vaultPath,
          outputPath,
          now: testNow,
        }),
      "FINANCE_SOURCE_VALIDATION_FAILED",
    );

    const after = await readFile(outputPath, "utf8");

    assert.equal(after, before);
  });
});

async function getAsset(
  category: "market" | "crypto",
  name: string,
) {
  const result = await buildFinanceFixture();
  const asset = result.state.finance.markets.assetsByCategory[category].find(
    (candidate) => candidate.name === name,
  );

  if (!asset) throw new Error(`Missing asset: ${category}/${name}`);

  return asset;
}

async function buildFinanceFixture(
  options: Parameters<typeof createFinanceFiles>[0] = {},
) {
  let result: Awaited<ReturnType<typeof buildFinanceDashboardState>> | undefined;

  await withFixtureVault(createFinanceFiles(options), async (vaultPath) => {
    result = await buildFinanceDashboardState({ vaultPath, now: testNow });
  });

  if (!result) throw new Error("Fixture callback did not build Finance state");

  return result;
}

async function assertAdapterError(
  callback: () => Promise<unknown>,
  code: string,
) {
  await assert.rejects(
    callback,
    (error) => error instanceof VaultAdapterError && error.code === code,
  );
}

async function withFixtureVault(
  files: Record<string, string>,
  callback: (vaultPath: string, outputDirectory: string) => Promise<void>,
) {
  const root = await mkdtemp(path.join(tmpdir(), "vault-finance-adapter-"));
  const vaultPath = path.join(root, "vault");
  const outputDirectory = path.join(root, "generated");

  try {
    await mkdir(vaultPath, { recursive: true });
    await Promise.all(
      Object.entries(files).map(([relativePath, contents]) =>
        writeFixtureFile(vaultPath, relativePath, contents),
      ),
    );
    await callback(vaultPath, outputDirectory);
  } finally {
    await rm(root, { force: true, recursive: true });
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

function createFinanceFiles(
  options: {
    news?: string;
    markets?: string;
  } = {},
) {
  return {
    [newsPath]: options.news ?? createNewsFile(),
    [marketsPath]: options.markets ?? createMarketsFile(),
  };
}

function createNewsFile(
  options: {
    storyLimit?: number;
    demoLabel?: boolean;
    includePolitics?: boolean;
    financeStories?: StoryFixture[];
    techStories?: StoryFixture[];
    politicsStories?: StoryFixture[];
  } = {},
) {
  const demoLabel = options.demoLabel ?? true;

  return [
    "---",
    "schema_version: 1",
    "id: news-briefing",
    "type: news-briefing",
    "title: News Briefing",
    "date: 2026-07-14",
    "status: active",
    "managed_by: integration",
    "categories:",
    "  - finance",
    "  - tech",
    "  - politics",
    `story_limit_per_category: ${options.storyLimit ?? 3}`,
    ...(demoLabel ? ["demo_data: true"] : []),
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T12:00:00-07:00",
    "---",
    "# News Briefing",
    "",
    demoLabel
      ? "All stories below are fictional demo content."
      : "This file contains awareness notes.",
    "",
    "## Finance",
    "",
    ...renderStories(
      options.financeStories ?? [
        story("Regional banks test calmer deposit messaging", {
          publisher: "Fictional Finance Review",
          relativeTime: "2h ago",
          summary: "Fictional analysts describe a quieter communication strategy.",
        }),
        story("Consumer savings apps highlight automatic transfer habits"),
        story("Market strategists debate summer volatility"),
      ],
    ),
    "",
    "## Tech",
    "",
    ...renderStories(
      options.techStories ?? [
        story("Local-first AI tools gain attention", {
          publisher: "Fictional Tech Ledger",
          relativeTime: "1h ago",
          summary: "A fictional product note describes local-first AI workflows.",
        }),
        story("Dashboard builders focus on personal workspaces"),
        story("Design teams revisit onboarding metrics"),
      ],
    ),
    ...(options.includePolitics === false
      ? []
      : [
          "",
          "## Politics",
          "",
          ...renderStories(
            options.politicsStories ?? [
              story("City council pilots feedback dashboard", {
                publisher: "Fictional Civic Wire",
                relativeTime: "2h ago",
                summary:
                  "A fictional city program tests a public feedback dashboard.",
              }),
              story("State budget talks include digital modernization"),
              story("Regional transit board reviews reliability"),
            ],
          ),
        ]),
  ].join("\n");
}

function createMarketsFile(
  options: {
    demoLabel?: boolean;
    includeCrypto?: boolean;
    marketRows?: string[];
    cryptoRows?: string[];
    extraBody?: string;
  } = {},
) {
  const demoLabel = options.demoLabel ?? true;

  return [
    "---",
    "schema_version: 1",
    "id: markets",
    "type: market-snapshot",
    "title: Markets",
    "status: active",
    "managed_by: integration",
    "data_status: demo",
    "captured_at: 2026-07-14T10:42:00-07:00",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T10:42:00-07:00",
    "---",
    "# Markets",
    "",
    demoLabel
      ? "These are fictional placeholders and not live financial data."
      : "This is a market awareness note.",
    "",
    "## Market Data",
    "",
    ...(options.marketRows ?? [
      "- S&P 500 — 6,284.42 — +0.62%",
      "- Nasdaq Composite — 20,601.10 — +0.91%",
      "- Dow Jones — 44,382.55 — +0.28%",
      "- Gold — $3,324.80 — -0.17%",
    ]),
    ...(options.includeCrypto === false
      ? []
      : [
          "",
          "## Crypto",
          "",
          ...(options.cryptoRows ?? [
            "- Bitcoin — $108,420 — +1.84%",
            "- Ethereum — $2,760 — +2.13%",
            "- Solana — $162.40 — -0.72%",
            "- XRP — $2.41 — +0.45%",
          ]),
        ]),
    ...(options.extraBody ? ["", options.extraBody] : []),
  ].join("\n");
}

interface StoryFixture {
  headline: string;
  publisher: string;
  relativeTime: string;
  summary: string;
}

function story(
  headline: string,
  options: Partial<Omit<StoryFixture, "headline">> = {},
): StoryFixture {
  return {
    headline,
    publisher: options.publisher ?? "Demo Publisher",
    relativeTime: options.relativeTime ?? "3h ago",
    summary: options.summary ?? `Fictional summary for ${headline}.`,
  };
}

function renderStories(stories: StoryFixture[]) {
  return stories.flatMap((candidate, index) => [
    `### Story ${index + 1}`,
    "",
    `- Headline: ${candidate.headline}`,
    `- Publisher: ${candidate.publisher}`,
    `- Relative timestamp: ${candidate.relativeTime}`,
    `- Summary: ${candidate.summary}`,
    "",
  ]);
}
