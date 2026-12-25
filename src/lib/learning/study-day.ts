export interface StudyDayConfig {
  timezone: string;
  boundaryHour: number;
  boundaryMinute?: number;
}

export const DEFAULT_STUDY_DAY_CONFIG: Readonly<Required<StudyDayConfig>> = {
  timezone: "Asia/Kolkata",
  boundaryHour: 4,
  boundaryMinute: 0,
};

export interface StudyDaySegment {
  dayKey: string;
  startMs: number;
  endMs: number;
  durationMs: number;
}

interface LocalDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const DAY_MS = 86_400_000;
const DAY_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const formatterCache = new Map<string, Intl.DateTimeFormat>();

export function isValidTimeZone(timezone: string): boolean {
  if (typeof timezone !== "string" || timezone.trim().length === 0) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function normalizeStudyDayConfig(
  config?: Partial<StudyDayConfig> | null,
): Required<StudyDayConfig> {
  const timezone =
    config?.timezone && isValidTimeZone(config.timezone)
      ? config.timezone
      : DEFAULT_STUDY_DAY_CONFIG.timezone;
  const rawHour = config?.boundaryHour;
  const boundaryHour =
    typeof rawHour === "number" && Number.isInteger(rawHour) && rawHour >= 0 && rawHour <= 23
      ? rawHour
      : DEFAULT_STUDY_DAY_CONFIG.boundaryHour;
  const rawMinute = config?.boundaryMinute;
  const boundaryMinute =
    typeof rawMinute === "number" &&
    Number.isInteger(rawMinute) &&
    rawMinute >= 0 &&
    rawMinute <= 59
      ? rawMinute
      : DEFAULT_STUDY_DAY_CONFIG.boundaryMinute;
  return { timezone, boundaryHour, boundaryMinute };
}

function getFormatter(timezone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timezone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formatterCache.set(timezone, formatter);
  }
  return formatter;
}

function getLocalParts(timestampMs: number, timezone: string): LocalDateTimeParts {
  const parts = getFormatter(timezone).formatToParts(new Date(timestampMs));
  let year = 1970;
  let month = 1;
  let day = 1;
  let hour = 0;
  let minute = 0;
  let second = 0;
  for (const part of parts) {
    switch (part.type) {
      case "year":
        year = Number(part.value);
        break;
      case "month":
        month = Number(part.value);
        break;
      case "day":
        day = Number(part.value);
        break;
      case "hour":
        hour = Number(part.value) % 24;
        break;
      case "minute":
        minute = Number(part.value);
        break;
      case "second":
        second = Number(part.value);
        break;
    }
  }
  return { year, month, day, hour, minute, second };
}

function formatDayKey(year: number, month: number, day: number): string {
  return (
    String(year).padStart(4, "0") +
    "-" +
    String(month).padStart(2, "0") +
    "-" +
    String(day).padStart(2, "0")
  );
}

function parseDayKeyToUtcMs(dayKey: string): number {
  const match = DAY_KEY_RE.exec(dayKey);
  if (!match) {
    throw new Error(`Invalid study day key: ${dayKey}`);
  }
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function isStudyDayKey(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = DAY_KEY_RE.exec(value);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function addStudyDays(dayKey: string, deltaDays: number): string {
  const utc = parseDayKeyToUtcMs(dayKey);
  const shifted = new Date(utc + Math.trunc(deltaDays) * DAY_MS);
  return formatDayKey(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
  );
}

export function diffStudyDays(fromDayKey: string, toDayKey: string): number {
  return Math.round((parseDayKeyToUtcMs(toDayKey) - parseDayKeyToUtcMs(fromDayKey)) / DAY_MS);
}

function localWallClockToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timezone: string,
): number {
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let guess = targetAsUtc;
  for (let i = 0; i < 4; i++) {
    const actual = getLocalParts(guess, timezone);
    const actualAsUtc = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
      0,
    );
    const diff = targetAsUtc - actualAsUtc;
    if (diff === 0) {
      break;
    }
    guess += diff;
  }
  return guess;
}

export function studyDayKey(
  timestampMs: number,
  config?: Partial<StudyDayConfig>,
): string {
  const normalized = normalizeStudyDayConfig(config);
  const local = getLocalParts(timestampMs, normalized.timezone);
  const currentKey = formatDayKey(local.year, local.month, local.day);
  const localMinutes = local.hour * 60 + local.minute;
  const boundaryMinutes = normalized.boundaryHour * 60 + normalized.boundaryMinute;
  return localMinutes < boundaryMinutes ? addStudyDays(currentKey, -1) : currentKey;
}

export function studyDayBounds(
  dayKey: string,
  config?: Partial<StudyDayConfig>,
): { startMs: number; endMs: number } {
  const normalized = normalizeStudyDayConfig(config);
  const match = DAY_KEY_RE.exec(dayKey);
  if (!match) {
    throw new Error(`Invalid study day key: ${dayKey}`);
  }
  const nextKey = addStudyDays(dayKey, 1);
  const nextMatch = DAY_KEY_RE.exec(nextKey)!;
  const startMs = localWallClockToUtcMs(
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    normalized.boundaryHour,
    normalized.boundaryMinute,
    normalized.timezone,
  );
  const endMs = localWallClockToUtcMs(
    Number(nextMatch[1]),
    Number(nextMatch[2]),
    Number(nextMatch[3]),
    normalized.boundaryHour,
    normalized.boundaryMinute,
    normalized.timezone,
  );
  return { startMs, endMs };
}

export function splitIntervalByStudyDay(
  startMs: number,
  endMs: number,
  config?: Partial<StudyDayConfig>,
): StudyDaySegment[] {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return [];
  }
  const normalized = normalizeStudyDayConfig(config);
  const segments: StudyDaySegment[] = [];
  let cursor = startMs;
  let guard = 0;

  while (cursor < endMs && guard < 400) {
    guard += 1;
    const key = studyDayKey(cursor, normalized);
    const { endMs: dayEndMs } = studyDayBounds(key, normalized);
    const segmentEnd = Math.min(endMs, Math.max(cursor + 1, dayEndMs));
    segments.push({
      dayKey: key,
      startMs: cursor,
      endMs: segmentEnd,
      durationMs: segmentEnd - cursor,
    });
    cursor = segmentEnd;
  }

  return segments;
}

export function activeDurationOnStudyDay(
  intervals: readonly { start: number; end?: number; kind: string; credit?: number }[],
  dayKey: string,
  nowMs: number,
  config?: Partial<StudyDayConfig>,
): number {
  const normalized = normalizeStudyDayConfig(config);
  const { startMs: dayStart, endMs: dayEnd } = studyDayBounds(dayKey, normalized);
  let total = 0;

  for (const part of intervals) {
    if (part.kind === "break") continue;
    if (part.credit !== undefined) {
      if (part.start >= dayStart && part.start < dayEnd) {
        total += Math.max(0, part.credit);
      }
      continue;
    }
    const intervalEnd = part.end ?? nowMs;
    if (intervalEnd <= part.start) continue;
    const overlapStart = Math.max(part.start, dayStart);
    const overlapEnd = Math.min(intervalEnd, dayEnd);
    if (overlapEnd > overlapStart) {
      total += overlapEnd - overlapStart;
    }
  }

  return total;
}
