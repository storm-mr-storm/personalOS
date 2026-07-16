import {
  getStringFrontmatterValue,
} from "@/lib/vault-validation/frontmatter";
import type { VaultFileInspection } from "@/lib/vault-validation/types";

import { getLiveSectionLines, getSectionText, parseBulletList } from "./parse-section";
import { parseDailySchedule } from "./parse-daily-schedule";
import { parseTaskList } from "./parse-task-list";
import {
  createVaultWikiLinkResolver,
  parseWikiLinksFromText,
} from "./wiki-link-resolver";
import type {
  AdapterWarning,
  DailySnapshotOutput,
  RelatedLink,
} from "./types";

export async function parseDailySnapshot(options: {
  vaultPath: string;
  inspection: VaultFileInspection;
  requestedDate: string;
  generatedAt: string;
  initialWarnings?: AdapterWarning[];
}) {
  const dailyId = getStringFrontmatterValue(options.inspection.frontmatter, "id");
  const title = getStringFrontmatterValue(options.inspection.frontmatter, "title");
  const date = options.inspection.rawFrontmatterValues.date;
  const sourceUpdatedAt = options.inspection.rawFrontmatterValues.updated_at;

  if (!dailyId || !title || !date || !sourceUpdatedAt) {
    throw new Error("Daily snapshot has already failed frontmatter validation");
  }

  const warnings = [...(options.initialWarnings ?? [])];
  const markdown = options.inspection.markdown;
  const sourceFile = options.inspection.relativePath;
  const chiefOfStaffBrief = getSectionText(markdown, "Chief of Staff Brief");

  if (chiefOfStaffBrief.length === 0) {
    warnings.push({
      code: "EMPTY_CHIEF_OF_STAFF_BRIEF",
      message: "Chief of Staff Brief is empty",
      file: sourceFile,
    });
  }

  const workTaskResult = parseTaskList({
    lines: getLiveSectionLines(markdown, "Work Tasks"),
    dailyId,
    category: "work",
    sourceFile,
  });
  const personalTaskResult = parseTaskList({
    lines: getLiveSectionLines(markdown, "Personal Tasks"),
    dailyId,
    category: "personal",
    sourceFile,
  });
  const scheduleResult = parseDailySchedule({
    lines: getLiveSectionLines(markdown, "Schedule"),
    dailyId,
    date,
    sourceFile,
  });
  const relatedResult = await parseRelatedLinks({
    vaultPath: options.vaultPath,
    sourceFile,
    lines: getLiveSectionLines(markdown, "Related"),
  });

  warnings.push(
    ...workTaskResult.warnings,
    ...personalTaskResult.warnings,
    ...scheduleResult.warnings,
    ...relatedResult.warnings,
  );

  const state: DailySnapshotOutput = {
    schemaVersion: 1,
    generatedAt: options.generatedAt,
    source: {
      type: "obsidian",
      relativeFile: sourceFile,
      sourceId: dailyId,
      sourceUpdatedAt,
    },
    warnings: sortWarnings(warnings),
    daily: {
      date,
      title,
      generatedAt: options.generatedAt,
      chiefOfStaffBrief,
      focus: parseBulletList(markdown, "Focus"),
      workTasks: workTaskResult.tasks,
      personalTasks: personalTaskResult.tasks,
      dailySchedule: scheduleResult.items,
      attention: parseBulletList(markdown, "Attention"),
      related: relatedResult.links,
    },
  };

  return state;
}

async function parseRelatedLinks(options: {
  vaultPath: string;
  sourceFile: string;
  lines: Array<{ line: number; text: string }>;
}) {
  const resolver = await createVaultWikiLinkResolver(options.vaultPath);
  const links: RelatedLink[] = [];
  const warnings: AdapterWarning[] = [];

  for (const { line, text } of options.lines) {
    const result = parseWikiLinksFromText({
      text,
      resolve: resolver,
      sourceFile: options.sourceFile,
      line,
      warningPrefix: "RELATED",
    });

    links.push(...result.links);
    warnings.push(...result.warnings);
  }

  return { links, warnings };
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
