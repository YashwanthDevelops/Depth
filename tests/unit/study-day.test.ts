import { describe, expect, it } from "vitest";
import {
  DEFAULT_STUDY_DAY_CONFIG,
  activeDurationOnStudyDay,
  addStudyDays,
  diffStudyDays,
  isValidTimeZone,
  splitIntervalByStudyDay,
  studyDayBounds,
  studyDayKey,
} from "@/lib/learning/study-day";

describe("study-day timezone and boundary calculations", () => {
  it("defaults to Asia/Kolkata at 04:00 and rolls over exactly at the boundary", () => {
    expect(DEFAULT_STUDY_DAY_CONFIG).toEqual({
      timezone: "Asia/Kolkata",
      boundaryHour: 4,
      boundaryMinute: 0,
    });

    // 2026-03-15 03:59:59 IST = 2026-03-14T22:29:59Z -> still study day 2026-03-14
    const beforeBoundary = Date.parse("2026-03-14T22:29:59.000Z");
    expect(studyDayKey(beforeBoundary)).toBe("2026-03-14");

    // 2026-03-15 04:00:00 IST = 2026-03-14T22:30:00Z -> study day 2026-03-15
    const atBoundary = Date.parse("2026-03-14T22:30:00.000Z");
    expect(studyDayKey(atBoundary)).toBe("2026-03-15");
  });

  it("supports configurable timezones and boundaries including DST transitions", () => {
    const nyConfig = { timezone: "America/New_York", boundaryHour: 5, boundaryMinute: 0 };
    // 2026-03-08 is US spring-forward day (02:00 -> 03:00 EDT).
    // 04:59 EDT = 08:59Z -> still 2026-03-07
    expect(studyDayKey(Date.parse("2026-03-08T08:59:00.000Z"), nyConfig)).toBe("2026-03-07");
    // 05:00 EDT = 09:00Z -> 2026-03-08
    expect(studyDayKey(Date.parse("2026-03-08T09:00:00.000Z"), nyConfig)).toBe("2026-03-08");

    const bounds = studyDayBounds("2026-03-07", nyConfig);
    expect(bounds.startMs).toBe(Date.parse("2026-03-07T10:00:00.000Z")); // 05:00 EST
    expect(bounds.endMs).toBe(Date.parse("2026-03-08T09:00:00.000Z")); // 05:00 EDT (23h day)
  });

  it("adds and diffs study day keys cleanly across month and leap-year boundaries", () => {
    expect(addStudyDays("2026-01-30", 3)).toBe("2026-02-02");
    expect(addStudyDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(diffStudyDays("2026-03-10", "2026-03-17")).toBe(7);
    expect(diffStudyDays("2026-03-17", "2026-03-10")).toBe(-7);
  });

  it("splits active intervals that cross the 04:00 study boundary", () => {
    // 03:30 IST to 04:20 IST on 2026-03-15 -> 30 min on 2026-03-14, 20 min on 2026-03-15
    const startMs = Date.parse("2026-03-14T22:00:00.000Z"); // 03:30 IST
    const endMs = Date.parse("2026-03-14T22:50:00.000Z"); // 04:20 IST

    const segments = splitIntervalByStudyDay(startMs, endMs);
    expect(segments).toEqual([
      {
        dayKey: "2026-03-14",
        startMs,
        endMs: Date.parse("2026-03-14T22:30:00.000Z"),
        durationMs: 30 * 60_000,
      },
      {
        dayKey: "2026-03-15",
        startMs: Date.parse("2026-03-14T22:30:00.000Z"),
        endMs,
        durationMs: 20 * 60_000,
      },
    ]);

    const intervals = [
      { kind: "New work", start: startMs, end: endMs },
      { kind: "break", start: endMs, end: endMs + 10 * 60_000 },
    ];
    expect(activeDurationOnStudyDay(intervals, "2026-03-14", endMs)).toBe(30 * 60_000);
    expect(activeDurationOnStudyDay(intervals, "2026-03-15", endMs)).toBe(20 * 60_000);
  });

  it("validates IANA timezones", () => {
    expect(isValidTimeZone("Asia/Kolkata")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
  });
});
