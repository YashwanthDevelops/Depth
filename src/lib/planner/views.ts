import { addStudyDays, diffStudyDays } from "@/lib/learning/study-day";
import { getWeekStartKey } from "./plan-engine";
import type { CalendarViewMode } from "./types";

function parseDayKeyParts(dayKey: string): { year: number; month: number; day: number } {
  const [y, m, d] = dayKey.split("-").map(Number);
  return {
    year: Number.isFinite(y) ? y : 1970,
    month: Number.isFinite(m) ? m : 1,
    day: Number.isFinite(d) ? d : 1,
  };
}

function formatDayKeyParts(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function shiftPlannerDate(
  dayKey: string,
  range: CalendarViewMode,
  direction: -1 | 1,
): string {
  if (range === "daily") {
    return addStudyDays(dayKey, direction);
  }
  if (range === "weekly") {
    return addStudyDays(dayKey, direction * 7);
  }
  const { year, month, day } = parseDayKeyParts(dayKey);
  const totalMonths = year * 12 + (month - 1) + direction;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
  const clampedDay = Math.min(day, daysInMonth(targetYear, targetMonth));
  return formatDayKeyParts(targetYear, targetMonth, clampedDay);
}

export function getPlannerVisibleDays(
  anchorDate: string,
  range: CalendarViewMode,
): string[] {
  if (range === "daily") {
    return [anchorDate];
  }
  if (range === "weekly") {
    const start = getWeekStartKey(anchorDate);
    return Array.from({ length: 7 }, (_, i) => addStudyDays(start, i));
  }
  const { year, month } = parseDayKeyParts(anchorDate);
  const firstOfMonth = formatDayKeyParts(year, month, 1);
  const lastOfMonth = formatDayKeyParts(year, month, daysInMonth(year, month));
  const gridStart = getWeekStartKey(firstOfMonth);
  const lastWeekStart = getWeekStartKey(lastOfMonth);
  const gridEnd = addStudyDays(lastWeekStart, 6);
  const totalDays = diffStudyDays(gridStart, gridEnd) + 1;
  return Array.from({ length: totalDays }, (_, i) => addStudyDays(gridStart, i));
}

export function isSameMonth(dayKey: string, anchorDate: string): boolean {
  return dayKey.slice(0, 7) === anchorDate.slice(0, 7);
}

const dailyLabelFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const monthDayFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const monthDayYearFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const monthYearFormatter = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function formatPlannerRangeLabel(
  anchorDate: string,
  range: CalendarViewMode,
): string {
  if (range === "daily") {
    return dailyLabelFormatter.format(new Date(`${anchorDate}T00:00:00Z`));
  }
  if (range === "weekly") {
    const startKey = getWeekStartKey(anchorDate);
    const endKey = addStudyDays(startKey, 6);
    const startDate = new Date(`${startKey}T00:00:00Z`);
    const endDate = new Date(`${endKey}T00:00:00Z`);
    if (startDate.getUTCFullYear() === endDate.getUTCFullYear()) {
      return `${monthDayFormatter.format(startDate)} – ${monthDayYearFormatter.format(endDate)}`;
    }
    return `${monthDayYearFormatter.format(startDate)} – ${monthDayYearFormatter.format(endDate)}`;
  }
  return monthYearFormatter.format(new Date(`${anchorDate}T00:00:00Z`));
}
