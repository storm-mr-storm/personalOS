"use client";

import Link from "next/link";
import { Button } from "@appica/ui-react/button";
import { Calendar, ChevronLeft, ChevronRight } from "@appica/icons-react";
import { type CSSProperties, useMemo, useState } from "react";
import {
  calendarDays,
  calendarEvents,
  calendarHours,
  weekLabel as defaultWeekLabel,
} from "@/data/calendar";
import { CardShell } from "@/components/dashboard/card-shell";
import { cn, formatHour } from "@/lib/utils";
import type { TodayCalendarData } from "@/lib/dashboard-repository/types";

const defaultCalendar: TodayCalendarData = {
  weekLabel: defaultWeekLabel,
  weekStart: "2026-07-06",
  selectedDate: "2026-07-10",
  days: calendarDays,
  hours: calendarHours,
  events: calendarEvents,
  selectedDateEvents: calendarEvents.filter((event) => event.dayIndex === 4),
  eventCount: calendarEvents.length,
  hasAdjacentWeekData: true,
};

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(date.getDate() + days);
  return next;
}

function parseDateOnly(date: string) {
  const [year, month, day] = date.split("-").map(Number);

  return new Date(year, month - 1, day);
}

function formatWeekLabel(startDate: Date, offset: number) {
  const start = addDays(startDate, offset * 7);
  const end = addDays(start, 6);
  const month = new Intl.DateTimeFormat("en-US", { month: "short" }).format(
    start,
  );
  const endMonth = new Intl.DateTimeFormat("en-US", { month: "short" }).format(
    end,
  );

  return `${month} ${start.getDate()} - ${
    month === endMonth ? "" : `${endMonth} `
  }${end.getDate()}, ${end.getFullYear()}`;
}

function getWeekLabel(data: TodayCalendarData, startDate: Date, offset: number) {
  if (offset === 0) return data.weekLabel;

  return formatWeekLabel(startDate, offset);
}

function getDayIndex(dayOffset: number) {
  return ((dayOffset % 7) + 7) % 7;
}

function formatDayLabel(startDate: Date, dayOffset: number) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(addDays(startDate, dayOffset));
}

function getEventStyle(category: "work" | "personal"): CSSProperties {
  return category === "work"
    ? {
        backgroundColor: "var(--calendar-work-bg)",
        borderColor: "var(--calendar-work-border)",
        color: "var(--calendar-work-foreground)",
      }
    : {
        backgroundColor: "var(--calendar-personal-bg)",
        borderColor: "var(--calendar-personal-border)",
        color: "var(--calendar-personal-foreground)",
      };
}

export function CalendarCard({
  calendar = defaultCalendar,
}: {
  calendar?: TodayCalendarData;
}) {
  const baseStart = useMemo(
    () => parseDateOnly(calendar.weekStart),
    [calendar.weekStart],
  );
  const currentDayIndex = Math.max(
    calendar.days.findIndex((day) => day.isCurrent),
    0,
  );
  const [weekOffset, setWeekOffset] = useState(0);
  const [mobileDayOffset, setMobileDayOffset] = useState(currentDayIndex);
  const weekLabel = useMemo(
    () => getWeekLabel(calendar, baseStart, weekOffset),
    [calendar, baseStart, weekOffset],
  );
  const mobileWeekOffset = Math.floor(mobileDayOffset / 7);
  const mobileDayIndex = getDayIndex(mobileDayOffset);
  const hasVisibleWeekData =
    calendar.hasAdjacentWeekData || mobileWeekOffset === 0;
  const visibleEvents =
    calendar.hasAdjacentWeekData || weekOffset === 0 ? calendar.events : [];
  const mobileDayLabel = useMemo(
    () => formatDayLabel(baseStart, mobileDayOffset),
    [baseStart, mobileDayOffset],
  );
  const mobileEvents = useMemo(
    () =>
      hasVisibleWeekData
        ? calendar.events.filter((event) => event.dayIndex === mobileDayIndex)
        : [],
    [calendar.events, hasVisibleWeekData, mobileDayIndex],
  );

  return (
    <CardShell
      title="Weekly Calendar"
      icon={Calendar}
      action={
        <span className="text-sm text-foreground-strong">
          <span className="hidden md:inline">Week View</span>
          <span className="md:hidden">Day View</span>
        </span>
      }
      className="h-full min-h-[570px]"
    >
      <div className="mb-4 hidden items-center justify-between gap-3 md:flex">
        <p className="text-sm font-medium text-foreground-intense">
          {weekLabel}
        </p>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-3 text-xs text-foreground-muted">
            <span className="flex items-center gap-1.5">
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: "var(--calendar-work-bg)" }}
              />
              Work
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: "var(--calendar-personal-bg)" }}
              />
              Personal
            </span>
          </div>
          <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Previous week"
            onClick={() => setWeekOffset((offset) => offset - 1)}
          >
            <ChevronLeft size={17} aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Next week"
            onClick={() => setWeekOffset((offset) => offset + 1)}
          >
            <ChevronRight size={17} aria-hidden="true" />
          </Button>
          </div>
        </div>
      </div>

      <div className="mb-4 flex items-center justify-between gap-3 md:hidden">
        <p className="text-sm font-medium text-foreground-intense">
          {mobileDayLabel}
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Previous day"
            onClick={() => setMobileDayOffset((offset) => offset - 1)}
          >
            <ChevronLeft size={17} aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Next day"
            onClick={() => setMobileDayOffset((offset) => offset + 1)}
          >
            <ChevronRight size={17} aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="hidden md:block">
        <div className="grid grid-cols-[44px_repeat(7,minmax(0,1fr))] text-center text-xs font-medium text-foreground-intense">
          <span aria-hidden="true" />
          {calendar.days.map((day, index) => {
            const dayDate = addDays(baseStart, weekOffset * 7 + index);

            return (
              <div key={`${day.label}-${day.date}`} className="space-y-1">
                <span className="block">{day.label}</span>
                <span
                  className={
                    day.isCurrent
                      ? "mx-auto grid size-8 place-items-center rounded-full bg-primary text-primary-foreground"
                      : "block text-foreground-strong"
                  }
                >
                  {dayDate.getDate()}
                </span>
              </div>
            );
          })}
        </div>

        <div className="relative mt-3 h-[420px] overflow-hidden">
          {calendar.hours.map((hour, index) => (
            <div
              key={hour}
              className="absolute left-0 right-0 border-t border-border-muted"
              style={{
                top: `${(index / (calendar.hours.length - 1)) * 100}%`,
              }}
            >
              <span className="-translate-y-1/2 bg-background pr-2 text-xs text-foreground-muted">
                {formatHour(hour)}
              </span>
            </div>
          ))}
          {calendar.days.map((day, index) => (
            <div
              key={`${day.label}-line-${index}`}
              className="absolute bottom-0 top-0 border-l border-border-muted"
              style={{
                left: `calc(44px + ((100% - 44px) / 7) * ${index})`,
              }}
              aria-hidden="true"
            />
          ))}
          <div
            className="absolute bottom-0 top-0 border-l border-border-muted"
            style={{ left: "calc(100% - 1px)" }}
            aria-hidden="true"
          />

          {visibleEvents.map((event) => (
            <div
              key={event.id}
              className="absolute overflow-hidden rounded-md border px-2 py-1 text-xs font-medium leading-4 shadow-sm"
              style={{
                ...getEventStyle(event.category),
                left: `calc(44px + ((100% - 44px) / 7) * ${event.dayIndex} + 4px)`,
                width: "calc((100% - 44px) / 7 - 8px)",
                top: `${((event.startHour - 9) / 8) * 100}%`,
                height: `${(event.durationHours / 8) * 100}%`,
              }}
            >
              <span className="block truncate">{event.title}</span>
            </div>
          ))}
          {visibleEvents.length === 0 ? (
            <div className="absolute inset-x-12 top-1/2 rounded-md border border-border bg-background/95 px-3 py-4 text-center text-sm text-foreground-muted">
              No schedule data for this week
            </div>
          ) : null}
        </div>
      </div>

      <div className="space-y-2 md:hidden">
        <div className="grid grid-cols-7 gap-1">
          {calendar.days.map((day, index) => {
            const dayOffset = mobileWeekOffset * 7 + index;
            const dayDate = addDays(baseStart, dayOffset);
            const isActive = index === mobileDayIndex;

            return (
              <button
                key={`${day.label}-${day.date}-mobile`}
                type="button"
                aria-label={formatDayLabel(baseStart, dayOffset)}
                aria-pressed={isActive}
                onClick={() => setMobileDayOffset(dayOffset)}
                className={cn(
                  "grid h-12 min-w-0 place-items-center rounded-md border text-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background-muted text-foreground-strong hover:bg-background-strong",
                )}
              >
                <span className="text-[11px] leading-none">{day.label}</span>
                <span className="text-sm font-semibold leading-none">
                  {dayDate.getDate()}
                </span>
              </button>
            );
          })}
        </div>

        {mobileEvents.map((event) => (
          <div
            key={event.id}
            className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
            style={getEventStyle(event.category)}
          >
            <span className="min-w-0 truncate font-medium">
              <span className="mr-1.5 text-xs font-semibold uppercase opacity-70">
                {event.category}
              </span>
              {event.title}
            </span>
            <span className="ml-3 shrink-0 text-xs opacity-70">
              {formatHour(Math.floor(event.startHour))}
            </span>
          </div>
        ))}
        {mobileEvents.length === 0 ? (
          <div className="rounded-md border border-border bg-background-muted px-3 py-4 text-sm text-foreground-muted">
            {hasVisibleWeekData
              ? "No events scheduled"
              : "No schedule data for this week"}
          </div>
        ) : null}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mx-auto mt-4 flex w-full sm:w-44"
        nativeButton={false}
        render={<Link href="/calendar" />}
      >
        View full calendar
      </Button>
    </CardShell>
  );
}
