import {
  getLiveMarkdownLines,
  getSection,
  parseMarkdownHeadings,
} from "./markdown";
import type {
  DailyScheduleRow,
  ValidationFinding,
  WeeklyScheduleEvent,
} from "./types";

const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const kebabCasePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isoWeekPattern = /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;
const isoTimestampPattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const validCategories = new Set(["work", "personal", "health", "family", "focus"]);
const validSources = new Set(["demo", "manual", "calendar"]);
const validStatuses = new Set(["confirmed", "tentative", "cancelled"]);

export function parseAndValidateWeeklySchedule(
  relativePath: string,
  markdown: string,
  rawFrontmatterValues: Record<string, string>,
) {
  const events = parseWeeklyScheduleEvents(relativePath, markdown);
  const findings: ValidationFinding[] = [];

  validateWeekMetadata(relativePath, rawFrontmatterValues, findings);

  const weekStart = parseDateOnly(rawFrontmatterValues.week_start);
  const weekEnd = parseDateOnly(rawFrontmatterValues.week_end);

  for (const event of events) {
    validateWeeklyEvent(event, weekStart, weekEnd, findings);
  }

  return { events, findings };
}

export function parseDailyScheduleRows(
  relativePath: string,
  markdown: string,
  date: string | undefined,
) {
  if (!date) return [];

  const schedule = getSection(markdown, "Schedule");
  if (!schedule) return [];

  const rows: DailyScheduleRow[] = [];
  const rowPattern = /^\s*-\s+([0-9]{1,2}:[0-9]{2}\s+[AP]M)\s+—\s+(.+?)\s*$/;

  for (const { line, text } of schedule.bodyLines) {
    const match = rowPattern.exec(text);
    if (!match) continue;

    rows.push({
      title: match[2].trim(),
      timeLabel: match[1],
      normalizedTime: normalizeTimeLabel(match[1]),
      date,
      file: relativePath,
      line,
    });
  }

  return rows;
}

function parseWeeklyScheduleEvents(relativePath: string, markdown: string) {
  const headings = parseMarkdownHeadings(markdown);
  const lines = markdown.split(/\r?\n/);
  const liveLineNumbers = new Set(
    getLiveMarkdownLines(markdown).map(({ line }) => line),
  );
  const events: WeeklyScheduleEvent[] = [];

  for (const [index, heading] of headings.entries()) {
    if (heading.depth !== 3) continue;

    const parent = findParentHeading(headings, index);
    if (!parent || !isWeekdayHeading(parent.title)) continue;

    const nextHeading = headings.find(
      (candidate, candidateIndex) =>
        candidateIndex > index && candidate.depth <= heading.depth,
    );
    const endLine = nextHeading?.line ?? lines.length + 1;
    const fieldLines: Record<string, number> = {};
    const fields: Record<string, string> = {};

    for (let lineIndex = heading.line; lineIndex < endLine - 1; lineIndex += 1) {
      if (!liveLineNumbers.has(lineIndex + 1)) continue;

      const line = lines[lineIndex];
      const match = /^\s*-\s+([A-Za-z_]+):\s*(.*?)\s*$/.exec(line);

      if (!match) continue;

      const field = match[1].toLowerCase();
      fieldLines[field] = lineIndex + 1;
      fields[field] = match[2].trim();
    }

    events.push({
      title: heading.title.trim(),
      eventId: fields.event_id,
      start: fields.start,
      end: fields.end,
      category: fields.category,
      source: fields.source,
      status: fields.status,
      allDay: fields.all_day,
      location: fields.location,
      notes: fields.notes,
      related: fields.related,
      file: relativePath,
      line: heading.line,
      fieldLines,
    });
  }

  return events;
}

function validateWeekMetadata(
  relativePath: string,
  rawFrontmatterValues: Record<string, string>,
  findings: ValidationFinding[],
) {
  const week = rawFrontmatterValues.week;

  if (week && !isoWeekPattern.test(week)) {
    findings.push({
      severity: "error",
      code: "INVALID_ISO_WEEK",
      message: "week must use YYYY-Www format",
      file: relativePath,
      field: "week",
    });
  }

  const weekStart = parseDateOnly(rawFrontmatterValues.week_start);
  const weekEnd = parseDateOnly(rawFrontmatterValues.week_end);

  if (weekStart && weekEnd && weekStart >= weekEnd) {
    findings.push({
      severity: "error",
      code: "INVALID_WEEK_RANGE",
      message: "week_start must occur before week_end",
      file: relativePath,
      field: "week_start",
    });
  }
}

function validateWeeklyEvent(
  event: WeeklyScheduleEvent,
  weekStart: Date | undefined,
  weekEnd: Date | undefined,
  findings: ValidationFinding[],
) {
  if (event.title.length === 0) {
    findings.push(createEventFinding(event, "MISSING_EVENT_FIELD", "title"));
  }

  for (const field of [
    "event_id",
    "start",
    "end",
    "category",
    "source",
    "status",
    "all_day",
  ]) {
    if (!getEventField(event, field)) {
      findings.push(createEventFinding(event, "MISSING_EVENT_FIELD", field));
    }
  }

  if (event.eventId && !kebabCasePattern.test(event.eventId)) {
    findings.push(createEventFinding(event, "INVALID_EVENT_ID", "event_id"));
  }

  const start = validateEventTimestamp(event, "start", event.start, findings);
  const end = validateEventTimestamp(event, "end", event.end, findings);

  if (start && end && end <= start) {
    findings.push(createEventFinding(event, "EVENT_END_BEFORE_START", "end"));
  }

  if (
    start &&
    weekStart &&
    weekEnd &&
    (stripTime(start) < weekStart || stripTime(start) > weekEnd)
  ) {
    findings.push(createEventFinding(event, "EVENT_OUTSIDE_WEEK", "start"));
  }

  if (event.category && !validCategories.has(event.category)) {
    findings.push(createEventFinding(event, "INVALID_EVENT_CATEGORY", "category"));
  }

  if (event.source && !validSources.has(event.source)) {
    findings.push(createEventFinding(event, "INVALID_EVENT_SOURCE", "source"));
  }

  if (event.status && !validStatuses.has(event.status)) {
    findings.push(createEventFinding(event, "INVALID_EVENT_STATUS", "status"));
  }

  if (event.allDay && !["true", "false"].includes(event.allDay)) {
    findings.push(createEventFinding(event, "INVALID_ALL_DAY_VALUE", "all_day"));
  }
}

function validateEventTimestamp(
  event: WeeklyScheduleEvent,
  field: "start" | "end",
  value: string | undefined,
  findings: ValidationFinding[],
) {
  if (!value) return undefined;

  if (!isoTimestampPattern.test(value) || Number.isNaN(Date.parse(value))) {
    findings.push(createEventFinding(event, "INVALID_EVENT_TIMESTAMP", field));
    return undefined;
  }

  return new Date(value);
}

function createEventFinding(
  event: WeeklyScheduleEvent,
  code: ValidationFinding["code"],
  field: string,
): ValidationFinding {
  return {
    severity: "error",
    code,
    message: `Invalid weekly schedule event "${event.title || "(untitled)"}": ${field}`,
    file: event.file,
    line: event.fieldLines[field] ?? event.line,
    field,
  };
}

function getEventField(event: WeeklyScheduleEvent, field: string) {
  switch (field) {
    case "event_id":
      return event.eventId;
    case "start":
      return event.start;
    case "end":
      return event.end;
    case "category":
      return event.category;
    case "source":
      return event.source;
    case "status":
      return event.status;
    case "all_day":
      return event.allDay;
    default:
      return undefined;
  }
}

function findParentHeading(
  headings: ReturnType<typeof parseMarkdownHeadings>,
  index: number,
) {
  const heading = headings[index];

  for (let candidateIndex = index - 1; candidateIndex >= 0; candidateIndex -= 1) {
    if (headings[candidateIndex].depth < heading.depth) {
      return headings[candidateIndex];
    }
  }

  return undefined;
}

function isWeekdayHeading(title: string) {
  return weekdays.some(
    (weekday) => title === weekday || title.startsWith(`${weekday},`),
  );
}

function normalizeTimeLabel(timeLabel: string) {
  const match = /^([0-9]{1,2}):([0-9]{2})\s+([AP]M)$/.exec(timeLabel);

  if (!match) return timeLabel;

  let hours = Number(match[1]);
  const minutes = match[2];
  const meridiem = match[3];

  if (meridiem === "AM" && hours === 12) hours = 0;
  if (meridiem === "PM" && hours !== 12) hours += 12;

  return `${String(hours).padStart(2, "0")}:${minutes}`;
}

function parseDateOnly(value: string | undefined) {
  if (!value) return undefined;

  const date = new Date(`${value}T00:00:00Z`);

  return Number.isNaN(date.getTime()) ? undefined : date;
}

function stripTime(date: Date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}
