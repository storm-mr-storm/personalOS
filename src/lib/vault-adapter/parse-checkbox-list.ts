import { createHash } from "node:crypto";

import type { AdapterWarning } from "./types";
import type { SectionLine } from "./parse-section";

export interface ParsedCheckboxItem {
  id: string;
  title: string;
  completed: boolean;
  sourceFile: string;
}

export function parseCheckboxList(options: {
  lines: SectionLine[];
  sourceId: string;
  sourceFile: string;
  idPrefix: string;
  duplicateWarningCode?: string;
  duplicateWarningLabel?: string;
}) {
  const items: ParsedCheckboxItem[] = [];
  const warnings: AdapterWarning[] = [];
  const titleCounts = new Map<string, number>();

  for (const { text } of options.lines) {
    const match = /^\s*[-*]\s+\[([ xX])\]\s+(.+?)\s*$/.exec(text);

    if (!match) continue;

    const title = match[2].trim();
    const normalizedTitle = normalizeTitle(title);
    const count = (titleCounts.get(normalizedTitle) ?? 0) + 1;
    titleCounts.set(normalizedTitle, count);

    if (count > 1) {
      warnings.push({
        code: options.duplicateWarningCode ?? "DUPLICATE_CHECKBOX_TITLE",
        message: `Duplicate ${options.duplicateWarningLabel ?? "checkbox"} title: ${title}`,
        file: options.sourceFile,
      });
    }

    const baseId = createDeterministicId(
      options.idPrefix,
      options.sourceId,
      normalizedTitle,
    );

    items.push({
      id: count === 1 ? baseId : `${baseId}-${count}`,
      title,
      completed: match[1].toLowerCase() === "x",
      sourceFile: options.sourceFile,
    });
  }

  return { items, warnings };
}

function normalizeTitle(title: string) {
  return title.trim().replace(/\s+/g, " ").toLowerCase();
}

function createDeterministicId(prefix: string, ...parts: string[]) {
  const hash = createHash("sha256").update(parts.join("|")).digest("hex");

  return `${prefix}-${hash.slice(0, 12)}`;
}
