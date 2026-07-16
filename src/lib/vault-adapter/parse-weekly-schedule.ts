import {
  getStringFrontmatterValue,
} from "@/lib/vault-validation/frontmatter";
import type { VaultFileInspection, WeeklyScheduleEvent } from "@/lib/vault-validation/types";

import { parseCheckboxList } from "./parse-checkbox-list";
import { getLiveSectionLines, getSectionText, parseBulletList } from "./parse-section";
import type {
  AdapterWarning,
  CalendarEvent,
  ResolvedVaultLink,
  WeeklyScheduleOutput,
  UnscheduledPriority,
} from "./types";
import {
  createVaultWikiLinkResolver,
  parseWikiLinksFromText,
} from "./wiki-link-resolver";

const dayNames = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export async function parseWeeklySchedule(options: {
  vaultPath: string;
  inspection: VaultFileInspection;
  generatedAt: string;
  initialWarnings?: AdapterWarning[];
}) {
  const sourceId = getStringFrontmatterValue(options.inspection.frontmatter, "id");
  const title = getStringFrontmatterValue(options.inspection.frontmatter, "title");
  const status = getStringFrontmatterValue(
    options.inspection.frontmatter,
    "status",
  );
  const managedBy = getStringFrontmatterValue(
    options.inspection.frontmatter,
    "managed_by",
  );
  const dataStatus = getStringFrontmatterValue(
    options.inspection.frontmatter,
    "data_status",
  );
  const timezone = getStringFrontmatterValue(
    options.inspection.frontmatter,
    "timezone",
  );
  const week = options.inspection.rawFrontmatterValues.week;
  const weekStart = options.inspection.rawFrontmatterValues.week_start;
  const weekEnd = options.inspection.rawFrontmatterValues.week_end;
  const updatedAt = options.inspection.rawFrontmatterValues.updated_at;

  if (
    !sourceId ||
    !title ||
    !week ||
    !weekStart ||
    !weekEnd ||
    !timezone ||
    !status ||
    !managedBy ||
    !updatedAt
  ) {
    throw new Error("Weekly schedule has already failed frontmatter validation");
  }

  const warnings = [...(options.initialWarnings ?? [])];
  const markdown = options.inspection.markdown;
  const sourceFile = options.inspection.relativePath;
  const resolver = await createVaultWikiLinkResolver(options.vaultPath);
  const events: CalendarEvent[] = [];

  for (const event of options.inspection.weeklyEvents) {
    const parsedEvent = parseCalendarEvent({
      event,
      sourceFile,
      resolve: resolver,
    });

    events.push(parsedEvent.event);
    warnings.push(...parsedEvent.warnings);
  }

  const priorities = parseUnscheduledPriorities({
    markdown,
    sourceId,
    sourceFile,
  });
  const related = parseRelatedSection({
    markdown,
    sourceFile,
    resolve: resolver,
  });

  warnings.push(...priorities.warnings, ...related.warnings);

  const state: WeeklyScheduleOutput = {
    schemaVersion: 1,
    generatedAt: options.generatedAt,
    source: {
      type: "obsidian",
      relativeFile: sourceFile,
      sourceId,
      sourceUpdatedAt: updatedAt,
    },
    warnings: sortWarnings(warnings),
    weeklySchedule: {
      id: sourceId,
      title,
      week,
      weekStart,
      weekEnd,
      timezone,
      status,
      managedBy,
      ...(dataStatus ? { dataStatus } : {}),
      updatedAt,
      weeklyFocus: parseBulletList(markdown, "Weekly Focus"),
      events,
      unscheduledPriorities: priorities.items,
      notes: getSectionText(markdown, "Notes"),
      related: related.links,
    },
  };

  return state;
}

function parseCalendarEvent(options: {
  event: WeeklyScheduleEvent;
  sourceFile: string;
  resolve: Awaited<ReturnType<typeof createVaultWikiLinkResolver>>;
}) {
  const { event } = options;
  const required = requireEventFields(event);
  const related = event.related
    ? parseWikiLinksFromText({
        text: event.related,
        resolve: options.resolve,
        sourceFile: options.sourceFile,
        line: event.fieldLines.related,
        warningPrefix: "EVENT_RELATED",
      })
    : { links: [] as ResolvedVaultLink[], warnings: [] as AdapterWarning[] };
  const date = required.start.slice(0, 10);
  const calendarEvent: CalendarEvent = {
    id: required.eventId,
    eventId: required.eventId,
    title: event.title,
    start: required.start,
    end: required.end,
    date,
    day: getDayName(date),
    category: required.category,
    source: required.source,
    status: required.status,
    allDay: required.allDay,
    related: related.links,
    sourceFile: options.sourceFile,
  };

  if (event.location) calendarEvent.location = event.location;
  if (event.notes) calendarEvent.notes = event.notes;

  return {
    event: calendarEvent,
    warnings: related.warnings,
  };
}

function parseUnscheduledPriorities(options: {
  markdown: string;
  sourceId: string;
  sourceFile: string;
}) {
  const result = parseCheckboxList({
    lines: getLiveSectionLines(options.markdown, "Unscheduled Priorities"),
    sourceId: options.sourceId,
    sourceFile: options.sourceFile,
    idPrefix: "priority",
    duplicateWarningCode: "DUPLICATE_PRIORITY_TITLE",
    duplicateWarningLabel: "unscheduled priority",
  });

  return {
    items: result.items as UnscheduledPriority[],
    warnings: result.warnings,
  };
}

function parseRelatedSection(options: {
  markdown: string;
  sourceFile: string;
  resolve: Awaited<ReturnType<typeof createVaultWikiLinkResolver>>;
}) {
  const links: ResolvedVaultLink[] = [];
  const warnings: AdapterWarning[] = [];

  for (const { line, text } of getLiveSectionLines(options.markdown, "Related")) {
    const result = parseWikiLinksFromText({
      text,
      resolve: options.resolve,
      sourceFile: options.sourceFile,
      line,
      warningPrefix: "RELATED",
    });

    links.push(...result.links);
    warnings.push(...result.warnings);
  }

  return { links, warnings };
}

function requireEventFields(event: WeeklyScheduleEvent) {
  if (
    !event.eventId ||
    !event.start ||
    !event.end ||
    !event.category ||
    !event.source ||
    !event.status ||
    !event.allDay
  ) {
    throw new Error("Weekly event has already failed validation");
  }

  return {
    eventId: event.eventId,
    start: event.start,
    end: event.end,
    category: event.category as CalendarEvent["category"],
    source: event.source as CalendarEvent["source"],
    status: event.status as CalendarEvent["status"],
    allDay: event.allDay.toLowerCase() === "true",
  };
}

function getDayName(date: string) {
  const parsed = new Date(`${date}T12:00:00Z`);

  return dayNames[parsed.getUTCDay()];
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
