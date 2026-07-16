import { readFile, stat } from "node:fs/promises";
import path from "node:path";

import {
  getStringFrontmatterValue,
  parseMarkdownFrontmatter,
} from "@/lib/vault-validation/frontmatter";

import { buildDailyState } from "./build-daily-state";
import { buildWeeklySchedule } from "./build-weekly-schedule";
import { isVaultAdapterError, VaultAdapterError } from "./errors";
import type {
  AdapterWarning,
  BuildAndWriteTodayDashboardStateOptions,
  BuildAndWriteTodayDashboardStateResult,
  BuildTodayDashboardStateOptions,
  CalendarEvent,
  DailyScheduleItem,
  DailyTask,
  ResolvedVaultLink,
  TodayDashboardBuildResult,
  TodayDashboardOutput,
  TodayRelatedLink,
  TodayTaskGroup,
  WeeklyScheduleBuildResult,
} from "./types";
import { writeGeneratedState } from "./write-generated-state";

export async function buildTodayDashboardState(
  options: BuildTodayDashboardStateOptions,
): Promise<TodayDashboardBuildResult> {
  const vaultPath = path.resolve(options.vaultPath);

  await assertReadableDirectory(vaultPath);

  const dailyResult = await buildDailyState({
    vaultPath,
    date: options.date,
    now: options.now,
  });
  const requestedDate = dailyResult.requestedDate;
  const generatedAt = (options.now ?? new Date()).toISOString();
  const weeklyResult = await tryBuildWeeklySchedule({
    vaultPath,
    date: requestedDate,
    now: options.now,
  });
  const timezoneResult = await resolveTodayTimezone({
    vaultPath,
    weeklyResult: weeklyResult.result,
  });
  const warnings = [
    ...dailyResult.state.warnings,
    ...weeklyResult.warnings,
    ...timezoneResult.warnings,
  ];
  const weeklySchedule = weeklyResult.result?.state.weeklySchedule;
  const calendarEvents = sortCalendarEvents(weeklySchedule?.events ?? []);
  const selectedDateEvents = calendarEvents.filter(
    (event) =>
      event.status !== "cancelled" &&
      formatDateInTimezone(new Date(event.start), timezoneResult.timezone) ===
        requestedDate,
  );
  const scheduleConsistency = reconcileDailySchedule({
    dailySchedule: dailyResult.state.daily.dailySchedule,
    weeklyEvents: calendarEvents,
    requestedDate,
    timezone: timezoneResult.timezone,
  });
  const workTasks = createTaskGroup(dailyResult.state.daily.workTasks);
  const personalTasks = createTaskGroup(dailyResult.state.daily.personalTasks);

  warnings.push(...scheduleConsistency.warnings);

  const state: TodayDashboardOutput = {
    schemaVersion: 1,
    generatedAt,
    source: {
      type: "obsidian",
      daily: {
        relativeFile: dailyResult.state.source.relativeFile,
        sourceId: dailyResult.state.source.sourceId,
        sourceUpdatedAt: dailyResult.state.source.sourceUpdatedAt,
      },
      weekly: weeklyResult.result
        ? {
            relativeFile: weeklyResult.result.state.source.relativeFile,
            sourceId: weeklyResult.result.state.source.sourceId,
            sourceUpdatedAt: weeklyResult.result.state.source.sourceUpdatedAt,
          }
        : null,
    },
    warnings: sortWarnings(dedupeWarnings(warnings)),
    today: {
      date: requestedDate,
      title: dailyResult.state.daily.title,
      timezone: timezoneResult.timezone,
      chiefOfStaffBrief: dailyResult.state.daily.chiefOfStaffBrief,
      focus: dailyResult.state.daily.focus,
      tasks: {
        work: workTasks,
        personal: personalTasks,
        total: workTasks.total + personalTasks.total,
        completed: workTasks.completed + personalTasks.completed,
        remaining: workTasks.remaining + personalTasks.remaining,
      },
      calendar: {
        week: weeklySchedule?.week,
        weekStart: weeklySchedule?.weekStart,
        weekEnd: weeklySchedule?.weekEnd,
        events: calendarEvents,
        selectedDate: requestedDate,
        selectedDateEvents,
        eventCount: calendarEvents.length,
      },
      dailySchedule: scheduleConsistency.dailySchedule,
      attention: dailyResult.state.daily.attention,
      related: mergeRelatedLinks(
        dailyResult.state.daily.related,
        weeklySchedule?.related ?? [],
      ),
    },
  };

  return {
    requestedDate,
    dailySourceFile: dailyResult.sourceFile,
    weeklySourceFile: weeklyResult.result?.sourceFile ?? null,
    state,
  };
}

export async function buildAndWriteTodayDashboardState(
  options: BuildAndWriteTodayDashboardStateOptions,
): Promise<BuildAndWriteTodayDashboardStateResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const outputPath = path.resolve(options.outputPath);

  if (isPathInside(outputPath, vaultPath)) {
    throw new VaultAdapterError(
      "OUTPUT_INSIDE_VAULT",
      "Generated dashboard state must not be written inside the Obsidian vault",
      { exitCode: 2 },
    );
  }

  const result = await buildTodayDashboardState({ ...options, vaultPath });

  await writeGeneratedState(outputPath, result.state);

  return {
    ...result,
    outputPath,
  };
}

async function tryBuildWeeklySchedule(options: {
  vaultPath: string;
  date: string;
  now?: Date;
}): Promise<{
  result: WeeklyScheduleBuildResult | null;
  warnings: AdapterWarning[];
}> {
  try {
    return {
      result: await buildWeeklySchedule(options),
      warnings: [],
    };
  } catch (error) {
    if (isVaultAdapterError(error) && error.code === "WEEKLY_SOURCE_NOT_FOUND") {
      return {
        result: null,
        warnings: [
          {
            code: "WEEKLY_SOURCE_MISSING",
            message:
              "No active weekly schedule found; calendar events are unavailable for this date",
          },
        ],
      };
    }

    throw error;
  }
}

function createTaskGroup(items: DailyTask[]): TodayTaskGroup {
  const completed = items.filter((item) => item.completed).length;

  return {
    items,
    total: items.length,
    completed,
    remaining: items.length - completed,
  };
}

function reconcileDailySchedule(options: {
  dailySchedule: DailyScheduleItem[];
  weeklyEvents: CalendarEvent[];
  requestedDate: string;
  timezone: string;
}) {
  const eventsForDate = options.weeklyEvents.filter(
    (event) =>
      formatDateInTimezone(new Date(event.start), options.timezone) ===
      options.requestedDate,
  );
  const warnings: AdapterWarning[] = [];
  const dailySchedule = options.dailySchedule.map((item) => {
    const titleMatches = eventsForDate.filter(
      (event) => normalizeTitle(event.title) === normalizeTitle(item.title),
    );
    const exactMatch = titleMatches.find(
      (event) => getEventLocalStartTime(event, options.timezone) === item.startTime,
    );

    if (exactMatch) {
      return {
        ...item,
        eventId: exactMatch.eventId,
      };
    }

    if (titleMatches.length > 0) {
      warnings.push({
        code: "DAILY_WEEKLY_TIME_MISMATCH",
        message: `Daily schedule time differs from weekly event: ${item.title}`,
        file: item.sourceFile,
      });
      return item;
    }

    if (eventsForDate.length > 0) {
      warnings.push({
        code: "DAILY_EVENT_MISSING_IN_WEEKLY",
        message: `Daily schedule row has no matching weekly event: ${item.title}`,
        file: item.sourceFile,
      });
    }

    return item;
  });

  return { dailySchedule, warnings };
}

function mergeRelatedLinks(
  dailyLinks: ResolvedVaultLink[],
  weeklyLinks: ResolvedVaultLink[],
) {
  const linksByKey = new Map<string, TodayRelatedLink>();

  for (const link of dailyLinks) {
    mergeRelatedLink(linksByKey, link, "daily");
  }

  for (const link of weeklyLinks) {
    mergeRelatedLink(linksByKey, link, "weekly");
  }

  return [...linksByKey.values()].sort(
    (a, b) =>
      (a.resolvedPath ?? "").localeCompare(b.resolvedPath ?? "") ||
      a.target.localeCompare(b.target),
  );
}

function mergeRelatedLink(
  linksByKey: Map<string, TodayRelatedLink>,
  link: ResolvedVaultLink,
  origin: "daily" | "weekly",
) {
  const key = `${link.resolvedPath ?? ""}|${link.target}`;
  const existing = linksByKey.get(key);

  if (existing) {
    if (!existing.origins.includes(origin)) {
      existing.origins.push(origin);
      existing.origins.sort();
    }
    return;
  }

  linksByKey.set(key, {
    ...link,
    origins: [origin],
  });
}

async function resolveTodayTimezone(options: {
  vaultPath: string;
  weeklyResult: WeeklyScheduleBuildResult | null;
}) {
  const weeklyTimezone = options.weeklyResult?.state.weeklySchedule.timezone;

  if (weeklyTimezone) {
    return {
      timezone: weeklyTimezone,
      warnings: [],
    };
  }

  const configTimezone = await readDashboardTimezone(options.vaultPath);

  return {
    timezone: configTimezone.timezone,
    warnings: configTimezone.warning ? [configTimezone.warning] : [],
  };
}

async function readDashboardTimezone(vaultPath: string) {
  const configPath = path.join(vaultPath, "00 System", "Dashboard Configuration.md");

  try {
    const markdown = await readFile(configPath, "utf8");
    const parsed = parseMarkdownFrontmatter(markdown);
    const timezone = getStringFrontmatterValue(parsed.data, "timezone");

    if (timezone) {
      validateTimezone(timezone);
      return { timezone };
    }
  } catch {
    return {
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      warning: {
        code: "TIMEZONE_FALLBACK",
        message:
          "Could not read timezone from Dashboard Configuration; used the system timezone",
        file: "00 System/Dashboard Configuration.md",
      } satisfies AdapterWarning,
    };
  }

  return {
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    warning: {
      code: "TIMEZONE_FALLBACK",
      message:
        "Dashboard Configuration does not define a timezone; used the system timezone",
      file: "00 System/Dashboard Configuration.md",
      field: "timezone",
    } satisfies AdapterWarning,
  };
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

function sortCalendarEvents(events: CalendarEvent[]) {
  return [...events].sort(
    (a, b) =>
      a.start.localeCompare(b.start) ||
      a.end.localeCompare(b.end) ||
      a.title.localeCompare(b.title) ||
      a.eventId.localeCompare(b.eventId),
  );
}

function formatDateInTimezone(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return `${value.year}-${value.month}-${value.day}`;
}

function getEventLocalStartTime(event: CalendarEvent, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(event.start));
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return `${value.hour}:${value.minute}`;
}

function validateTimezone(timezone: string) {
  new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(new Date());
}

function normalizeTitle(title: string) {
  return title.trim().replace(/\s+/g, " ").toLowerCase();
}

function dedupeWarnings(warnings: AdapterWarning[]) {
  const seen = new Set<string>();
  const deduped: AdapterWarning[] = [];

  for (const warning of warnings) {
    const key = [
      warning.code,
      warning.message,
      warning.file ?? "",
      warning.line ?? "",
      warning.field ?? "",
    ].join("|");

    if (seen.has(key)) continue;

    seen.add(key);
    deduped.push(warning);
  }

  return deduped;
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

function isPathInside(filePath: string, directory: string) {
  const relative = path.relative(directory, filePath);

  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}
