import { createHash } from "node:crypto";

import type { AdapterWarning, DailyScheduleItem } from "./types";
import type { SectionLine } from "./parse-section";

export function parseDailySchedule(options: {
  lines: SectionLine[];
  dailyId: string;
  date: string;
  sourceFile: string;
}) {
  const items: DailyScheduleItem[] = [];
  const warnings: AdapterWarning[] = [];

  for (const { line, text } of options.lines) {
    if (text.trim().length === 0) continue;

    const row = /^\s*[-*]\s+(.+?)\s+(?:\u2014|-)\s+(.+?)\s*$/.exec(text);

    if (!row) {
      warnings.push(createInvalidScheduleWarning(options.sourceFile, line, text));
      continue;
    }

    const startTime = normalizeTimeLabel(row[1]);

    if (!startTime) {
      warnings.push(createInvalidScheduleWarning(options.sourceFile, line, text));
      continue;
    }

    const title = row[2].trim();

    items.push({
      id: createDeterministicId(
        "schedule",
        options.dailyId,
        options.date,
        startTime,
        normalizeTitle(title),
      ),
      date: options.date,
      title,
      startTime,
      originalText: text.trim(),
      sourceFile: options.sourceFile,
    });
  }

  return { items, warnings };
}

function normalizeTimeLabel(value: string) {
  const match = /^([0-9]{1,2}):([0-9]{2})\s*([AaPp][Mm])$/.exec(value.trim());

  if (!match) return undefined;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3].toUpperCase();

  if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) {
    return undefined;
  }

  if (meridiem === "AM" && hours === 12) hours = 0;
  if (meridiem === "PM" && hours !== 12) hours += 12;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function createInvalidScheduleWarning(
  sourceFile: string,
  line: number,
  text: string,
) {
  return {
    code: "INVALID_DAILY_SCHEDULE_ROW",
    message: `Could not parse daily schedule row: ${text.trim()}`,
    file: sourceFile,
    line,
  } satisfies AdapterWarning;
}

function normalizeTitle(title: string) {
  return title.trim().replace(/\s+/g, " ").toLowerCase();
}

function createDeterministicId(prefix: string, ...parts: string[]) {
  const hash = createHash("sha256").update(parts.join("|")).digest("hex");

  return `${prefix}-${hash.slice(0, 12)}`;
}
