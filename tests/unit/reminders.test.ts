import {
  createDefaultPreparationPreferences,
  sanitizePreparationPreferences,
} from "@/lib/planner/types";

import { expect, it } from "vitest";
import { nextReminder, reminderInstant } from "@/lib/planner/reminders";

const config = {
  timezone: "Asia/Kolkata",
  boundaryHour: 4,
  boundaryMinute: 30,
};

it("places pre-boundary reminders on the following civil date in the study zone", () => {
  expect(reminderInstant("2026-01-05", "04:15", config)).toBe(
    Date.parse("2026-01-05T22:45Z"),
  );
  expect(reminderInstant("2026-01-05", "04:30", config)).toBe(
    Date.parse("2026-01-04T23:00Z"),
  );
});

it("rebuilds the next delivery from outstanding work, including moved mocks and early reviews", () => {
  const day = "2026-01-05";
  const preferences = {
    ...createDefaultPreparationPreferences(day),
    remindersEnabled: true,
  };
  const now = Date.parse("2026-01-05T03:30Z");
  const cycle = {
    status: "active" as const,
    startDate: day,
    targetEndDate: "2026-02-05",
    weekdayMinutes: Array(7).fill(120),
    pauses: [],
    dayOverrides: {},
    tasks: [{ status: "pending" as const, scheduledDate: day }],
    mockSlots: [{ status: "scheduled" as const, scheduledDate: day }],
  };
  const schedule = () => nextReminder(now, config, preferences, cycle, day);
  expect(schedule()).toEqual({
    day,
    at: now,
    views: ["today", "revision", "mocks"],
  });
  expect(
    nextReminder(now, config, preferences, cycle, null, false, [
      "today",
      "mocks",
    ]),
  ).toBeNull();
  cycle.mockSlots[0].scheduledDate = "2026-01-06";
  expect(nextReminder(now, config, preferences, cycle, null)?.views).toEqual([
    "today",
  ]);
  cycle.tasks = [];
  expect(nextReminder(now, config, preferences, cycle, null)?.day).toBe(
    "2026-01-06",
  );
  expect(
    nextReminder(now, config, preferences, { ...cycle, status: "paused" }, day),
  ).toBeNull();
  cycle.dayOverrides = { [day]: { dayKey: day, kind: "rest", minutes: 0 } };
  expect(schedule()?.day).toBe("2026-01-06");
  preferences.remindersEnabled = false;
  expect(schedule()).toBeNull();
});

it("persists activity choices and drops expired deliveries after a timezone change", () => {
  const day = "2026-01-05";
  const preferences = sanitizePreparationPreferences(
    {
      remindersEnabled: true,
      reminderTime: "09:00",
      reminderViews: ["today", "invalid"],
    },
    day,
  );
  expect(preferences.reminderViews).toEqual(["today"]);
  const cycle = {
    status: "active" as const,
    startDate: day,
    targetEndDate: day,
    weekdayMinutes: Array(7).fill(120),
    pauses: [],
    dayOverrides: {},
    tasks: [{ status: "pending" as const, scheduledDate: day }],
    mockSlots: [],
  };
  const now = Date.parse("2026-01-05T03:30Z");
  expect(
    nextReminder(now, { ...config, timezone: "UTC" }, preferences, cycle, day)
      ?.at,
  ).toBe(Date.parse("2026-01-05T09:00Z"));
  expect(nextReminder(now + 60000, config, preferences, cycle, day)).toBeNull();
  expect(nextReminder(now, config, preferences, cycle, day, true)).toBeNull();
});
