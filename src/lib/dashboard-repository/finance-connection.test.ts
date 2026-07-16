import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { GeneratedJsonDashboardRepository } from "./generated-json-dashboard-repository";
import { mapFinanceDashboardDataToSectionProps } from "./finance-ui-mapper";
import { MockDashboardRepository } from "./mock-dashboard-repository";
import {
  GeneratedFinanceFileMissingError,
  GeneratedFinanceJsonMalformedError,
  GeneratedFinanceSchemaMismatchError,
} from "./errors";

test("Mock Finance repository output", async () => {
  const finance = await new MockDashboardRepository().getFinance();

  assert.equal(finance.news.storiesByCategory.finance.length, 3);
  assert.equal(finance.news.categories[0].label, "Finance");
  assert.equal(finance.markets.categories[0].label, "Market Data");
  assert.equal(finance.markets.assetsByCategory.crypto[0].name, "Bitcoin");
});

test("Generated Finance repository output", async () => {
  await withGeneratedFinanceFile(createGeneratedFinanceState(), async (filePath) => {
    const repository = new GeneratedJsonDashboardRepository({
      financeFilePath: filePath,
    });
    const finance = await repository.getFinance();

    assert.equal(
      finance.news.storiesByCategory.finance[0].headline,
      "Regional banks test calmer deposit messaging",
    );
    assert.equal(finance.news.storiesByCategory.tech[0].publisher, "Fictional Tech Ledger");
    assert.equal(finance.markets.assetsByCategory.market[0].name, "S&P 500");
    assert.equal(finance.markets.assetsByCategory.crypto[0].displayPrice, "$108,420");
  });
});

test("Missing generated Finance file", async () => {
  const repository = new GeneratedJsonDashboardRepository({
    financeFilePath: path.join(tmpdir(), "missing-finance-dashboard-state.json"),
  });

  await assert.rejects(
    () => repository.getFinance(),
    GeneratedFinanceFileMissingError,
  );
});

test("Malformed Finance JSON", async () => {
  await withGeneratedFinanceFile("{not json", async (filePath) => {
    const repository = new GeneratedJsonDashboardRepository({
      financeFilePath: filePath,
    });

    await assert.rejects(
      () => repository.getFinance(),
      GeneratedFinanceJsonMalformedError,
    );
  });
});

test("Invalid Finance schema", async () => {
  await withGeneratedFinanceFile(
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
  );
});

test("Finance news tab rendering", async () => {
  const source = await readFile("src/components/dashboard/news-card.tsx", "utf8");

  assert.match(source, /defaultValue="finance"/);
  assert.match(source, /TabsTrigger/);
  assert.match(source, /category\.label/);
});

test("Tech news tab rendering", async () => {
  const props = await getGeneratedFinanceSectionProps();

  assert.equal(props.news.categories[1].id, "tech");
  assert.equal(props.news.storiesByCategory.tech[0].headline, "Local-first AI tools gain attention from productivity teams");
});

test("Politics news tab rendering", async () => {
  const props = await getGeneratedFinanceSectionProps();

  assert.equal(props.news.categories[2].id, "politics");
  assert.equal(props.news.storiesByCategory.politics[0].headline, "City council pilots a public feedback dashboard");
});

test("Finance story order is preserved by order field", async () => {
  await withGeneratedFinanceFile(
    createGeneratedFinanceState({ reverseFinanceStories: true }),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        financeFilePath: filePath,
      });
      const finance = await repository.getFinance();

      assert.deepEqual(
        finance.news.storiesByCategory.finance.map((story) => story.order),
        [1, 2, 3],
      );
    },
  );
});

test("Publisher and timestamp rendering", async () => {
  const source = await readFile("src/components/dashboard/news-card.tsx", "utf8");

  assert.match(source, /story\.publisher/);
  assert.match(source, /story\.timestamp/);
});

test("Demo news label rendering", async () => {
  const source = await readFile("src/components/dashboard/news-card.tsx", "utf8");

  assert.match(source, /news\.demoLabel/);
  assert.match(source, /Demo news/);
});

test("Market Data tab rendering", async () => {
  const source = await readFile(
    "src/components/dashboard/markets-card.tsx",
    "utf8",
  );

  assert.match(source, /defaultValue="market"/);
  assert.match(source, /Market Data/);
});

test("Crypto tab rendering", async () => {
  const props = await getGeneratedFinanceSectionProps();

  assert.equal(props.markets.categories[1].id, "crypto");
  assert.equal(props.markets.assetsByCategory.crypto[0].name, "Bitcoin");
});

test("Asset price rendering", async () => {
  const source = await readFile(
    "src/components/dashboard/markets-card.tsx",
    "utf8",
  );

  assert.match(source, /asset\.displayPrice/);
});

test("Positive market movement formatting", async () => {
  const props = await getGeneratedFinanceSectionProps();

  assert.equal(props.markets.assetsByCategory.market[0].movementLabel, "+0.62%");
  assert.match(
    props.markets.assetsByCategory.market[0].movementAriaLabel,
    /Up/,
  );
});

test("Negative market movement formatting", async () => {
  const props = await getGeneratedFinanceSectionProps();

  assert.equal(props.markets.assetsByCategory.market[1].movementLabel, "-0.17%");
  assert.match(
    props.markets.assetsByCategory.market[1].movementAriaLabel,
    /Down/,
  );
});

test("Flat market movement formatting", async () => {
  const props = await getGeneratedFinanceSectionProps();

  assert.equal(props.markets.assetsByCategory.market[2].movementLabel, "0.00%");
  assert.match(
    props.markets.assetsByCategory.market[2].movementAriaLabel,
    /Flat/,
  );
});

test("Demo market data label rendering", async () => {
  const source = await readFile(
    "src/components/dashboard/markets-card.tsx",
    "utf8",
  );

  assert.match(source, /markets\.demoLabel/);
  assert.match(source, /Demo market data/);
});

test("Finance-only error state", async () => {
  const source = await readFile(
    "src/components/dashboard/finance-dashboard-section.tsx",
    "utf8",
  );

  assert.match(source, /Generated Finance data is unavailable/);
  assert.match(source, /pnpm vault:build:finance/);
  assert.match(source, /try/);
  assert.match(source, /catch/);
});

test("Other sections remain functional when Finance fails", async () => {
  const gridSource = await readFile(
    "src/components/dashboard/dashboard-grid.tsx",
    "utf8",
  );
  const financeSource = await readFile(
    "src/components/dashboard/finance-dashboard-section.tsx",
    "utf8",
  );

  assert.match(gridSource, /TodayDashboardSection/);
  assert.match(gridSource, /WorkDashboardSection/);
  assert.match(gridSource, /FitnessDashboardSection/);
  assert.match(gridSource, /FinanceDashboardSection/);
  assert.match(gridSource, /GoalsDashboardSection/);
  assert.match(financeSource, /FinanceDashboardErrorState/);
});

test("No filesystem paths in rendered Finance output", async () => {
  await withGeneratedFinanceFile(
    createGeneratedFinanceState({
      sourceFile:
        "/Users/example/Documents/Obsidian Vault/Personal OS/05 Finance/Markets.md",
    }),
    async (filePath) => {
      const repository = new GeneratedJsonDashboardRepository({
        financeFilePath: filePath,
      });
      const finance = await repository.getFinance();
      const sources = await Promise.all([
        readFile("src/components/dashboard/finance-dashboard-section.tsx", "utf8"),
        readFile("src/components/dashboard/news-card.tsx", "utf8"),
        readFile("src/components/dashboard/markets-card.tsx", "utf8"),
      ]);
      const serialized = `${JSON.stringify(finance)}\n${sources.join("\n")}`;

      assert.equal(
        /(?:\/Users\/|\/home\/|[A-Za-z]:\\|file:\/\/)/.test(serialized),
        false,
      );
      assert.doesNotMatch(serialized, /sourceFile|relativeFile|resolvedPath/);
    },
  );
});

test("No personal finance fields in UI props", async () => {
  const props = await getGeneratedFinanceSectionProps();
  const serialized = JSON.stringify(props);

  assert.doesNotMatch(
    serialized,
    /account_number|routing_number|bank_balance|credit_card_number|holding|portfolio/i,
  );
});

test("Finance UI has no live data or trading controls", async () => {
  const sources = await Promise.all([
    readFile("src/components/dashboard/finance-dashboard-section.tsx", "utf8"),
    readFile("src/components/dashboard/news-card.tsx", "utf8"),
    readFile("src/components/dashboard/markets-card.tsx", "utf8"),
  ]);
  const combined = sources.join("\n");

  assert.doesNotMatch(
    combined,
    /onCheckedChange|writeFile|fetch\(|\b(buy|sell|trade|trading|brokerage|placeOrder|account_number|routing_number|credit_card_number)\b/i,
  );
});

test("Finance section shows development source indicator", async () => {
  const source = await readFile(
    "src/components/dashboard/finance-dashboard-section.tsx",
    "utf8",
  );

  assert.match(source, /TodaySourceIndicator/);
  assert.match(source, /getSummaryWithSource/);
});

async function getGeneratedFinanceSectionProps() {
  let props:
    | ReturnType<typeof mapFinanceDashboardDataToSectionProps>
    | undefined;

  await withGeneratedFinanceFile(createGeneratedFinanceState(), async (filePath) => {
    const repository = new GeneratedJsonDashboardRepository({
      financeFilePath: filePath,
    });
    const finance = await repository.getFinance();

    props = mapFinanceDashboardDataToSectionProps(finance, {
      source: "obsidian",
    });
  });

  return props!;
}

async function withGeneratedFinanceFile(
  contents: string,
  callback: (filePath: string) => Promise<void>,
) {
  const directory = await mkdtemp(path.join(tmpdir(), "finance-repository-"));
  const filePath = path.join(directory, "finance-dashboard-state.json");

  try {
    await mkdir(directory, { recursive: true });
    await writeFile(filePath, contents, "utf8");
    await callback(filePath);
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}

function createGeneratedFinanceState(
  options: {
    reverseFinanceStories?: boolean;
    sourceFile?: string;
  } = {},
) {
  const sourceFile = options.sourceFile ?? "05 Finance/News Briefing.md";
  const financeStories = [
    createGeneratedFinanceStory({
      headline: "Regional banks test calmer deposit messaging",
      publisher: "Fictional Finance Review",
      category: "finance",
      order: 1,
      sourceFile,
    }),
    createGeneratedFinanceStory({
      headline: "Consumer savings apps highlight automatic transfer habits",
      publisher: "Demo Money Desk",
      category: "finance",
      order: 2,
      sourceFile,
    }),
    createGeneratedFinanceStory({
      headline: "Market strategists debate summer volatility",
      publisher: "Placeholder Markets Weekly",
      category: "finance",
      order: 3,
      sourceFile,
    }),
  ];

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
          finance: options.reverseFinanceStories
            ? [...financeStories].reverse()
            : financeStories,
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
          finance: 3,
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
          ],
        },
        assetCountByCategory: {
          market: 3,
          crypto: 1,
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
