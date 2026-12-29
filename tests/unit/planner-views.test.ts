import { describe, expect, it } from "vitest";
import {
  formatPlannerRangeLabel,
  getPlannerVisibleDays,
  isSameMonth,
  shiftPlannerDate,
} from "@/lib/planner/views";
import {
  createDefaultPreparationPreferences,
  sanitizePreparationPreferences,
} from "@/lib/planner/types";

describe("planner view and date range helpers", () => {
  it("defaults preferences to weekly Agenda", () => {
    const prefs = createDefaultPreparationPreferences("2026-01-05");
    expect(prefs.calendarView).toBe("weekly");
    expect(prefs.plannerPresentation).toBe("agenda");
  });

  it("sanitizes plannerPresentation and plannerSelectedDate safely", () => {
    const valid = sanitizePreparationPreferences(
      {
        calendarView: "monthly",
        plannerPresentation: "workload",
        plannerSelectedDate: "2026-02-28",
      },
      "2026-01-05",
    );
    expect(valid.calendarView).toBe("monthly");
    expect(valid.plannerPresentation).toBe("workload");
    expect(valid.plannerSelectedDate).toBe("2026-02-28");

    const invalid = sanitizePreparationPreferences(
      {
        calendarView: "invalid",
        plannerPresentation: "unknown",
        plannerSelectedDate: "not-a-date",
      },
      "2026-01-05",
    );
    expect(invalid.calendarView).toBe("weekly");
    expect(invalid.plannerPresentation).toBe("agenda");
    expect(invalid.plannerSelectedDate).toBeUndefined();
  });

  it("shifts dates across day, week, month, leap year, and year boundaries", () => {
    expect(shiftPlannerDate("2026-01-31", "daily", 1)).toBe("2026-02-01");
    expect(shiftPlannerDate("2026-01-01", "daily", -1)).toBe("2025-12-31");

    expect(shiftPlannerDate("2026-01-05", "weekly", 1)).toBe("2026-01-12");
    expect(shiftPlannerDate("2026-01-05", "weekly", -1)).toBe("2025-12-29");

    // Month clamping on 31st -> Feb 28 (non-leap) and Feb 29 (leap year)
    expect(shiftPlannerDate("2026-01-31", "monthly", 1)).toBe("2026-02-28");
    expect(shiftPlannerDate("2028-01-31", "monthly", 1)).toBe("2028-02-29");
    expect(shiftPlannerDate("2026-03-31", "monthly", -1)).toBe("2026-02-28");
    expect(shiftPlannerDate("2026-12-15", "monthly", 1)).toBe("2027-01-15");
    expect(shiftPlannerDate("2026-01-15", "monthly", -1)).toBe("2025-12-15");
  });

  it("returns exact visible days for daily, weekly, and 5- or 6-row monthly grids", () => {
    expect(getPlannerVisibleDays("2026-01-05", "daily")).toEqual(["2026-01-05"]);

    const week = getPlannerVisibleDays("2026-01-07", "weekly");
    expect(week).toHaveLength(7);
    expect(week[0]).toBe("2026-01-05"); // Monday
    expect(week[6]).toBe("2026-01-11"); // Sunday

    // March 2026 starts on Sunday (2026-03-01) -> needs 6 rows (42 days) so Mar 31 is included
    const march2026 = getPlannerVisibleDays("2026-03-15", "monthly");
    expect(march2026).toHaveLength(42);
    expect(march2026[0]).toBe("2026-02-23"); // Monday before Mar 1
    expect(march2026).toContain("2026-03-01");
    expect(march2026).toContain("2026-03-31");
    expect(march2026[march2026.length - 1]).toBe("2026-04-05"); // Sunday

    // February 2026 starts on Sunday -> 35 days (5 rows)
    const feb2026 = getPlannerVisibleDays("2026-02-10", "monthly");
    expect(feb2026).toHaveLength(35);
    expect(feb2026).toContain("2026-02-01");
    expect(feb2026).toContain("2026-02-28");
  });

  it("formats range labels and checks same-month membership", () => {
    expect(formatPlannerRangeLabel("2026-01-05", "daily")).toBe("Mon, Jan 5, 2026");
    expect(formatPlannerRangeLabel("2026-01-05", "weekly")).toBe("Jan 5 – Jan 11, 2026");
    expect(formatPlannerRangeLabel("2025-12-31", "weekly")).toBe("Dec 29, 2025 – Jan 4, 2026");
    expect(formatPlannerRangeLabel("2026-01-05", "monthly")).toBe("January 2026");

    expect(isSameMonth("2026-03-01", "2026-03-31")).toBe(true);
    expect(isSameMonth("2026-02-28", "2026-03-01")).toBe(false);
  });
});
