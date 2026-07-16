import { access, stat } from "node:fs/promises";
import path from "node:path";

import {
  getBooleanFrontmatterValue,
  getNumberFrontmatterValue,
  getStringFrontmatterValue,
} from "@/lib/vault-validation/frontmatter";
import { validateFile } from "@/lib/vault-validation/validate-file";
import type {
  ValidationCode,
  ValidationFinding,
  VaultFileInspection,
} from "@/lib/vault-validation/types";

import { VaultAdapterError } from "./errors";
import { getLiveSectionLines, type SectionLine } from "./parse-section";
import { writeGeneratedState } from "./write-generated-state";
import type {
  AdapterWarning,
  BuildAndWriteFinanceDashboardStateOptions,
  BuildAndWriteFinanceDashboardStateResult,
  BuildFinanceDashboardStateOptions,
  FinanceDashboardBuildResult,
  FinanceDashboardOutput,
  MarketAsset,
  MarketCategory,
  MarketDirection,
  NewsCategory,
  NewsStory,
} from "./types";

const newsFile = "05 Finance/News Briefing.md";
const marketsFile = "05 Finance/Markets.md";
const newsCategories = ["finance", "tech", "politics"] as const;
const newsCategoryHeadings = {
  finance: "Finance",
  tech: "Tech",
  politics: "Politics",
} satisfies Record<NewsCategory, string>;
const marketCategories = ["market", "crypto"] as const;
const marketCategoryHeadings = {
  market: "Market Data",
  crypto: "Crypto",
} satisfies Record<MarketCategory, string>;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timestampPattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const personalAccountPattern =
  /\b(account_number|routing_number|bank_balance|credit_card_number)\b/i;

export async function buildFinanceDashboardState(
  options: BuildFinanceDashboardStateOptions,
): Promise<FinanceDashboardBuildResult> {
  const vaultPath = path.resolve(options.vaultPath);

  await assertReadableDirectory(vaultPath);

  const [newsInspection, marketsInspection] = await Promise.all([
    inspectRequiredFinanceFile({
      vaultPath,
      relativePath: newsFile,
      expectedType: "news-briefing",
      errorCode: "NEWS_SOURCE_MISSING",
    }),
    inspectRequiredFinanceFile({
      vaultPath,
      relativePath: marketsFile,
      expectedType: "market-snapshot",
      errorCode: "MARKETS_SOURCE_MISSING",
    }),
  ]);
  const newsBuild = parseNewsBriefing(newsInspection);
  const marketsBuild = parseMarkets(marketsInspection);
  const warnings = sortWarnings([
    ...validationWarnings(newsInspection),
    ...validationWarnings(marketsInspection),
    ...newsBuild.warnings,
    ...marketsBuild.warnings,
  ]);
  const state: FinanceDashboardOutput = {
    schemaVersion: 1,
    generatedAt: (options.now ?? new Date()).toISOString(),
    source: {
      type: "obsidian",
      news: {
        relativeFile: newsInspection.relativePath,
        sourceId: getRequiredString(newsInspection, "id"),
        sourceUpdatedAt: newsInspection.rawFrontmatterValues.updated_at,
      },
      markets: {
        relativeFile: marketsInspection.relativePath,
        sourceId: getRequiredString(marketsInspection, "id"),
        sourceUpdatedAt: marketsInspection.rawFrontmatterValues.updated_at,
      },
    },
    warnings,
    finance: {
      date: getRequiredRawValue(newsInspection, "date"),
      capturedAt: getRequiredRawValue(marketsInspection, "captured_at"),
      dataStatus: getRequiredString(marketsInspection, "data_status"),
      news: {
        categories: [...newsCategories],
        storiesByCategory: newsBuild.storiesByCategory,
        storyCountByCategory: getRecordCounts(newsBuild.storiesByCategory),
        storyLimitPerCategory: newsBuild.storyLimitPerCategory,
      },
      markets: {
        categories: [...marketCategories],
        assetsByCategory: marketsBuild.assetsByCategory,
        assetCountByCategory: getRecordCounts(marketsBuild.assetsByCategory),
      },
    },
  };

  return {
    newsSourceFile: newsInspection.relativePath,
    marketsSourceFile: marketsInspection.relativePath,
    storyCountByCategory: state.finance.news.storyCountByCategory,
    assetCountByCategory: state.finance.markets.assetCountByCategory,
    state,
  };
}

export async function buildAndWriteFinanceDashboardState(
  options: BuildAndWriteFinanceDashboardStateOptions,
): Promise<BuildAndWriteFinanceDashboardStateResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const outputPath = path.resolve(options.outputPath);

  if (isPathInside(outputPath, vaultPath)) {
    throw new VaultAdapterError(
      "OUTPUT_INSIDE_VAULT",
      "Generated dashboard state must not be written inside the Obsidian vault",
      { exitCode: 2 },
    );
  }

  const result = await buildFinanceDashboardState({ ...options, vaultPath });

  await writeGeneratedState(outputPath, result.state);

  return {
    ...result,
    outputPath,
  };
}

async function inspectRequiredFinanceFile(options: {
  vaultPath: string;
  relativePath: string;
  expectedType: "news-briefing" | "market-snapshot";
  errorCode: string;
}) {
  const filePath = path.join(options.vaultPath, options.relativePath);

  try {
    await access(filePath);
  } catch {
    throw new VaultAdapterError(
      options.errorCode,
      `Required Finance source file is missing: ${options.relativePath}`,
      {
        findings: [
          {
            severity: "error",
            code: "MISSING_FIELD",
            message: "Required Finance source file is missing",
            file: options.relativePath,
          },
        ],
      },
    );
  }

  const inspection = await validateFile(options.vaultPath, filePath);
  const errors = [
    ...inspection.findings.filter((finding) => finding.severity === "error"),
    ...validateFinanceFrontmatter(inspection, options.expectedType),
    ...getPersonalAccountFindings(inspection),
  ];

  if (errors.length > 0) {
    throw new VaultAdapterError(
      "FINANCE_SOURCE_VALIDATION_FAILED",
      `Finance source has validation errors: ${options.relativePath}`,
      { findings: sortFindings(errors) },
    );
  }

  return inspection;
}

function validateFinanceFrontmatter(
  inspection: VaultFileInspection,
  expectedType: "news-briefing" | "market-snapshot",
) {
  const findings: ValidationFinding[] = [];

  if (inspection.type !== expectedType) {
    findings.push(createFieldFinding(inspection, "type", {
      code: "INVALID_CONTENT_TYPE",
      message: `Expected ${expectedType} but found ${inspection.type ?? "missing type"}`,
    }));
  }

  if (getStringFrontmatterValue(inspection.frontmatter, "managed_by") !== "integration") {
    findings.push(createFieldFinding(inspection, "managed_by", {
      code: "INVALID_MANAGED_BY",
      message: "Finance source files must use managed_by: integration",
    }));
  }

  requireStringField(inspection, findings, "id");
  requireStringField(inspection, findings, "title");
  validateDemoLabel(inspection, findings);

  if (expectedType === "news-briefing") {
    validateDateField(inspection, findings, "date");
    validateNewsCategories(inspection, findings);
    validatePositiveNumberField(
      inspection,
      findings,
      "story_limit_per_category",
    );
  }

  if (expectedType === "market-snapshot") {
    requireStringField(inspection, findings, "data_status");
    validateTimestampField(inspection, findings, "captured_at");
  }

  return findings;
}

function parseNewsBriefing(inspection: VaultFileInspection) {
  const sourceId = getRequiredString(inspection, "id");
  const storyLimitPerCategory = getRequiredNumber(
    inspection,
    "story_limit_per_category",
  );
  const storiesByCategory = createEmptyRecord<NewsCategory, NewsStory[]>(
    newsCategories,
    () => [],
  );
  const warnings: AdapterWarning[] = [];
  const errors: ValidationFinding[] = [];

  for (const category of newsCategories) {
    const heading = newsCategoryHeadings[category];
    const sectionLines = getLiveSectionLines(inspection.markdown, heading);
    const storyBlocks = getStoryBlocks(sectionLines);
    const validStories = parseStoryBlocks({
      blocks: storyBlocks,
      category,
      sourceId,
      sourceFile: inspection.relativePath,
      warnings,
    });
    const storyIds = createCollisionSafeIds({
      items: validStories,
      baseId: (story) =>
        `${sourceId}-${story.category}-${slugify(story.headline)}`,
      duplicateCode: "DUPLICATE_NEWS_STORY_HEADLINE",
      duplicateLabel: "news headline",
      sourceFile: inspection.relativePath,
      warnings,
      duplicateKey: (story) => `${story.category}:${story.headline.toLowerCase()}`,
    });

    storiesByCategory[category] = validStories
      .map((story, index) => ({
        ...story,
        id: storyIds[index],
      }))
      .slice(0, storyLimitPerCategory);

    if (validStories.length === 0) {
      errors.push({
        severity: "error",
        code: "MISSING_FIELD",
        message: `${heading} must contain at least one valid news story`,
        file: inspection.relativePath,
      });
    }
  }

  if (errors.length > 0) {
    throw new VaultAdapterError(
      "FINANCE_SOURCE_VALIDATION_FAILED",
      "News Briefing source does not contain required story data.",
      { findings: sortFindings(errors) },
    );
  }

  return {
    storiesByCategory,
    storyLimitPerCategory,
    warnings,
  };
}

function parseMarkets(inspection: VaultFileInspection) {
  const sourceId = getRequiredString(inspection, "id");
  const assetsByCategory = createEmptyRecord<MarketCategory, MarketAsset[]>(
    marketCategories,
    () => [],
  );
  const warnings: AdapterWarning[] = [];
  const errors: ValidationFinding[] = [];

  for (const category of marketCategories) {
    const heading = marketCategoryHeadings[category];
    const sectionLines = getLiveSectionLines(inspection.markdown, heading);
    const parsedAssets = parseMarketAssets({
      lines: sectionLines,
      category,
      sourceId,
      sourceFile: inspection.relativePath,
      warnings,
    });
    const assetIds = createCollisionSafeIds({
      items: parsedAssets,
      baseId: (asset) => `${sourceId}-${category}-${slugify(asset.name)}`,
      duplicateCode: "DUPLICATE_MARKET_ASSET_NAME",
      duplicateLabel: "market asset",
      sourceFile: inspection.relativePath,
      warnings,
      duplicateKey: (asset) => `${asset.category}:${asset.name.toLowerCase()}`,
    });

    assetsByCategory[category] = parsedAssets.map((asset, index) => ({
      ...asset,
      id: assetIds[index],
    }));

    if (parsedAssets.length === 0) {
      errors.push({
        severity: "error",
        code: "MISSING_FIELD",
        message: `${heading} must contain at least one valid asset row`,
        file: inspection.relativePath,
      });
    }
  }

  if (errors.length > 0) {
    throw new VaultAdapterError(
      "FINANCE_SOURCE_VALIDATION_FAILED",
      "Markets source does not contain required market data.",
      { findings: sortFindings(errors) },
    );
  }

  return {
    assetsByCategory,
    warnings,
  };
}

function getStoryBlocks(lines: SectionLine[]) {
  const blocks: Array<{ headingLine?: number; lines: SectionLine[] }> = [];
  let current: { headingLine?: number; lines: SectionLine[] } | undefined;

  for (const line of lines) {
    if (/^#{3,6}\s+/.test(line.text.trim())) {
      if (current && current.lines.length > 0) blocks.push(current);
      current = { headingLine: line.line, lines: [] };
      continue;
    }

    if (!current) current = { lines: [] };
    current.lines.push(line);
  }

  if (current && current.lines.length > 0) blocks.push(current);

  return blocks;
}

function parseStoryBlocks(options: {
  blocks: Array<{ headingLine?: number; lines: SectionLine[] }>;
  category: NewsCategory;
  sourceId: string;
  sourceFile: string;
  warnings: AdapterWarning[];
}) {
  const stories: NewsStory[] = [];

  for (const block of options.blocks) {
    const fields = parseLabeledBulletFields(block.lines);
    const headline = fields.get("headline");
    const publisher = fields.get("publisher");
    const relativeTime = fields.get("relative timestamp");
    const summary = fields.get("summary");

    if (!headline || !publisher || !relativeTime || !summary) {
      const hasAnyStoryField =
        headline || publisher || relativeTime || summary || block.headingLine;

      if (hasAnyStoryField) {
        options.warnings.push({
          code: "MALFORMED_NEWS_STORY",
          message:
            "Skipped a news story because it is missing headline, publisher, relative timestamp, or summary",
          file: options.sourceFile,
          line: block.headingLine,
        });
      }

      continue;
    }

    stories.push({
      id: "",
      headline,
      publisher,
      relativeTime,
      summary,
      category: options.category,
      order: stories.length + 1,
      sourceFile: options.sourceFile,
    });
  }

  return stories;
}

function parseMarketAssets(options: {
  lines: SectionLine[];
  category: MarketCategory;
  sourceId: string;
  sourceFile: string;
  warnings: AdapterWarning[];
}) {
  const assets: MarketAsset[] = [];

  for (const line of options.lines) {
    const trimmed = line.text.trim();

    if (!trimmed || !trimmed.startsWith("- ")) continue;

    const row = trimmed.replace(/^[-*]\s+/, "");
    const parts = splitMarketRow(row);

    if (parts.length !== 3) {
      options.warnings.push({
        code: "MALFORMED_MARKET_ROW",
        message: `Skipped malformed market row: ${row}`,
        file: options.sourceFile,
        line: line.line,
      });
      continue;
    }

    const [nameWithSymbol, displayPrice, changeText] = parts.map((part) =>
      part.trim(),
    );
    const dailyChangePercent = parsePercent(changeText);

    if (dailyChangePercent === undefined) {
      options.warnings.push({
        code: "MALFORMED_MARKET_ROW",
        message: `Skipped market row with invalid percentage: ${row}`,
        file: options.sourceFile,
        line: line.line,
      });
      continue;
    }

    const { name, symbol } = parseAssetName(nameWithSymbol);
    const numericPrice = parseNumericPrice(displayPrice);
    const asset: MarketAsset = {
      id: "",
      name,
      ...(symbol ? { symbol } : {}),
      displayPrice,
      ...(numericPrice !== undefined ? { numericPrice } : {}),
      dailyChangePercent,
      direction: getDirection(dailyChangePercent),
      category: options.category,
      order: assets.length + 1,
      sourceFile: options.sourceFile,
    };

    assets.push(asset);
  }

  return assets;
}

function splitMarketRow(row: string) {
  if (row.includes("—")) {
    return row.split(/\s+—\s+/);
  }

  return row.split(/\s+-\s+/);
}

function parseLabeledBulletFields(lines: SectionLine[]) {
  const fields = new Map<string, string>();

  for (const line of lines) {
    const match = /^\s*[-*]\s+([^:]+):\s*(.+?)\s*$/.exec(line.text);

    if (!match) continue;

    fields.set(match[1].trim().toLowerCase(), match[2].trim());
  }

  return fields;
}

function createCollisionSafeIds<T>(options: {
  items: T[];
  baseId: (item: T) => string;
  duplicateKey: (item: T) => string;
  duplicateCode: string;
  duplicateLabel: string;
  sourceFile: string;
  warnings: AdapterWarning[];
}) {
  const idCounts = new Map<string, number>();
  const duplicateCounts = new Map<string, number>();

  for (const item of options.items) {
    const duplicateKey = options.duplicateKey(item);
    duplicateCounts.set(duplicateKey, (duplicateCounts.get(duplicateKey) ?? 0) + 1);
  }

  const warnedDuplicateKeys = new Set<string>();

  return options.items.map((item) => {
    const baseId = options.baseId(item);
    const nextCount = (idCounts.get(baseId) ?? 0) + 1;
    const duplicateKey = options.duplicateKey(item);

    idCounts.set(baseId, nextCount);

    if (
      (duplicateCounts.get(duplicateKey) ?? 0) > 1 &&
      !warnedDuplicateKeys.has(duplicateKey)
    ) {
      warnedDuplicateKeys.add(duplicateKey);
      options.warnings.push({
        code: options.duplicateCode,
        message: `Duplicate ${options.duplicateLabel} preserved with deterministic ID suffixes`,
        file: options.sourceFile,
      });
    }

    return nextCount === 1 ? baseId : `${baseId}-${nextCount}`;
  });
}

function parseAssetName(value: string) {
  const match = /^(.+?)\s+\(([A-Z0-9.^-]{1,12})\)$/.exec(value.trim());

  if (!match) return { name: value.trim() };

  return {
    name: match[1].trim(),
    symbol: match[2].trim(),
  };
}

function parseNumericPrice(value: string) {
  const normalized = value.trim().replace(/^\$/, "").replace(/,/g, "");

  if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) return undefined;

  const parsed = Number(normalized);

  return Number.isFinite(parsed) ? parsed : undefined;
}

function parsePercent(value: string) {
  const match = /^([+-]?\d+(?:\.\d+)?)%$/.exec(value.trim());

  if (!match) return undefined;

  const parsed = Number(match[1]);

  return Number.isFinite(parsed) ? parsed : undefined;
}

function getDirection(value: number): MarketDirection {
  if (value > 0) return "up";
  if (value < 0) return "down";

  return "flat";
}

function validateNewsCategories(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
) {
  const categories = inspection.frontmatter.categories;

  if (
    !Array.isArray(categories) ||
    !categories.every((category) => typeof category === "string")
  ) {
    findings.push(createFieldFinding(inspection, "categories", {
      code: "MISSING_FIELD",
      message: "categories must list finance, tech, and politics",
    }));
    return;
  }

  const values = new Set(categories);
  const hasExpectedCategories = newsCategories.every((category) =>
    values.has(category),
  );
  const hasOnlyExpectedCategories = categories.every((category) =>
    newsCategories.includes(category as NewsCategory),
  );

  if (!hasExpectedCategories || !hasOnlyExpectedCategories) {
    findings.push(createFieldFinding(inspection, "categories", {
      code: "INVALID_FIELD",
      message: "categories must contain only finance, tech, and politics",
    }));
  }
}

function validateDemoLabel(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
) {
  const frontmatterLabel = [
    inspection.rawFrontmatterValues.data_status,
    inspection.rawFrontmatterValues.demo_data,
    getBooleanFrontmatterValue(inspection.frontmatter, "demo_data") === true
      ? "demo"
      : undefined,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const markdownLabel = inspection.markdown.toLowerCase();

  if (
    !frontmatterLabel.includes("demo") &&
    !markdownLabel.includes("demo") &&
    !markdownLabel.includes("fictional")
  ) {
    findings.push({
      severity: "error",
      code: "DEMO_LABEL_MISSING",
      message: "Finance source must clearly identify data as demo or fictional",
      file: inspection.relativePath,
    });
  }
}

function getPersonalAccountFindings(inspection: VaultFileInspection) {
  const findings: ValidationFinding[] = [];

  inspection.markdown.split(/\r?\n/).forEach((line, index) => {
    const match = personalAccountPattern.exec(line);

    if (!match) return;

    findings.push({
      severity: "error",
      code: "FINANCE_PERSONAL_ACCOUNT_FIELD",
      message: `Finance files must not contain personal account field: ${match[1]}`,
      file: inspection.relativePath,
      line: index + 1,
    });
  });

  return findings;
}

async function assertReadableDirectory(vaultPath: string) {
  let stats;

  try {
    stats = await stat(vaultPath);
  } catch {
    throw new VaultAdapterError(
      "VAULT_PATH_UNREADABLE",
      `Vault path does not exist or is not readable: ${vaultPath}`,
      { exitCode: 2 },
    );
  }

  if (!stats.isDirectory()) {
    throw new VaultAdapterError(
      "VAULT_PATH_NOT_DIRECTORY",
      `Vault path must be a directory: ${vaultPath}`,
      { exitCode: 2 },
    );
  }
}

function requireStringField(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
  field: string,
) {
  if (!getStringFrontmatterValue(inspection.frontmatter, field)) {
    findings.push(createFieldFinding(inspection, field, {
      code: "MISSING_FIELD",
      message: `Missing required frontmatter field: ${field}`,
    }));
  }
}

function validateDateField(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
  field: string,
) {
  const value = inspection.rawFrontmatterValues[field];

  if (!value || !datePattern.test(value) || Number.isNaN(Date.parse(value))) {
    findings.push(createFieldFinding(inspection, field, {
      code: "INVALID_DATE",
      message: `${field} must use YYYY-MM-DD`,
    }));
  }
}

function validateTimestampField(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
  field: string,
) {
  const value = inspection.rawFrontmatterValues[field];

  if (!value || !timestampPattern.test(value) || Number.isNaN(Date.parse(value))) {
    findings.push(createFieldFinding(inspection, field, {
      code: "INVALID_TIMESTAMP",
      message: `${field} must be a valid ISO timestamp`,
    }));
  }
}

function validatePositiveNumberField(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
  field: string,
) {
  const value = getNumberFrontmatterValue(inspection.frontmatter, field);

  if (value === undefined || value <= 0) {
    findings.push(createFieldFinding(inspection, field, {
      code: "INVALID_FIELD",
      message: `${field} must be a positive number`,
    }));
  }
}

function validationWarnings(inspection: VaultFileInspection): AdapterWarning[] {
  return inspection.findings
    .filter((finding) => finding.severity === "warning")
    .map((finding) => ({
      code: finding.code,
      message: finding.message,
      file: finding.file,
      line: finding.line,
      field: finding.field,
    }));
}

function getRequiredString(inspection: VaultFileInspection, field: string) {
  const value = getStringFrontmatterValue(inspection.frontmatter, field);

  if (!value) {
    throw new VaultAdapterError(
      "MISSING_FINANCE_FIELD",
      `Missing required frontmatter field ${field} in ${inspection.relativePath}`,
    );
  }

  return value;
}

function getRequiredNumber(inspection: VaultFileInspection, field: string) {
  const value = getNumberFrontmatterValue(inspection.frontmatter, field);

  if (typeof value !== "number") {
    throw new VaultAdapterError(
      "MISSING_FINANCE_FIELD",
      `Missing required numeric frontmatter field ${field} in ${inspection.relativePath}`,
    );
  }

  return value;
}

function getRequiredRawValue(inspection: VaultFileInspection, field: string) {
  const value = inspection.rawFrontmatterValues[field];

  if (!value) {
    throw new VaultAdapterError(
      "MISSING_FINANCE_FIELD",
      `Missing required frontmatter field ${field} in ${inspection.relativePath}`,
    );
  }

  return value;
}

function createFieldFinding(
  inspection: VaultFileInspection,
  field: string,
  options: {
    code: ValidationCode;
    message: string;
  },
): ValidationFinding {
  return {
    severity: "error",
    code: options.code,
    message: options.message,
    file: inspection.relativePath,
    field,
  };
}

function getRecordCounts<Key extends string, Value>(
  record: Record<Key, Value[]>,
) {
  return Object.fromEntries(
    (Object.keys(record) as Key[]).map((key) => [key, record[key].length]),
  ) as Record<Key, number>;
}

function createEmptyRecord<Key extends string, Value>(
  keys: readonly Key[],
  createValue: () => Value,
) {
  return Object.fromEntries(
    keys.map((key) => [key, createValue()]),
  ) as Record<Key, Value>;
}

function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "item"
  );
}

function sortFindings(findings: ValidationFinding[]) {
  return [...findings].sort(
    (a, b) =>
      (a.file ?? "").localeCompare(b.file ?? "") ||
      (a.line ?? 0) - (b.line ?? 0) ||
      a.code.localeCompare(b.code) ||
      a.message.localeCompare(b.message),
  );
}

function sortWarnings(warnings: AdapterWarning[]) {
  return [...warnings].sort(
    (a, b) =>
      (a.file ?? "").localeCompare(b.file ?? "") ||
      (a.line ?? 0) - (b.line ?? 0) ||
      a.code.localeCompare(b.code) ||
      a.message.localeCompare(b.message),
  );
}

function isPathInside(candidate: string, parent: string) {
  const relative = path.relative(parent, candidate);

  return Boolean(relative) && !relative.startsWith("..") && !path.isAbsolute(relative);
}
