import { getEffectiveDayCapacity } from "./day-capacity";
import { reminderViews, type ReminderView } from "./types";
import type {
  MockSlot,
  PlannedTask,
  PreparationCycle,
  PreparationPreferences,
} from "./types";

import {
  addStudyDays,
  studyDayKey,
  studyDayBounds,
  type StudyDayConfig,
} from "@/lib/learning/study-day";

export function reminderInstant(
  day: string,
  time: string,
  config: StudyDayConfig,
) {
  const [hour, minute] = time.split(":").map(Number);
  const before =
    hour * 60 + minute <
    config.boundaryHour * 60 + (config.boundaryMinute ?? 0);
  return studyDayBounds(before ? addStudyDays(day, 1) : day, {
    timezone: config.timezone,
    boundaryHour: hour,
    boundaryMinute: minute,
  }).startMs;
}

export const labels = { today: "Study", revision: "Due review", mocks: "Mock" };

type Schedule = Pick<
  PreparationCycle,
  | "status"
  | "startDate"
  | "targetEndDate"
  | "weekdayMinutes"
  | "pauses"
  | "dayOverrides"
> & {
  tasks: Pick<PlannedTask, "scheduledDate" | "status">[];
  mockSlots: Pick<MockSlot, "scheduledDate" | "status">[];
};

export function nextReminder(
  now: number,
  config: StudyDayConfig,
  preferences: PreparationPreferences,
  cycle: Schedule | null,
  earliestReview: string | null,
  todayComplete = false,
  alreadySent: readonly ReminderView[] = [],
) {
  if (!preferences.remindersEnabled || cycle?.status !== "active") return null;
  const enabled = preferences.reminderViews ?? reminderViews;
  const study = new Set(
    cycle.tasks
      .filter((t) => t.status === "pending")
      .map((t) => t.scheduledDate),
  );
  const mocks = new Set(
    cycle.mockSlots
      .filter((m) => m.status === "scheduled")
      .map((m) => m.scheduledDate),
  );
  const today = studyDayKey(now, config);
  if (todayComplete) study.delete(today);
  if (!enabled.length) return null;
  for (
    let day = today < cycle.startDate ? cycle.startDate : today;
    day <= cycle.targetEndDate;
    day = addStudyDays(day, 1)
  ) {
    if (!getEffectiveDayCapacity(cycle, day)) continue;
    const views = reminderViews.filter(
      (view) =>
        enabled.includes(view) &&
        (day !== today || !alreadySent.includes(view)) &&
        (view === "today"
          ? study.has(day)
          : view === "mocks"
            ? mocks.has(day)
            : earliestReview && earliestReview <= day),
    );
    if (!views.length) continue;
    const at = reminderInstant(day, preferences.reminderTime, config);
    if (now < at + 60_000) return { day, at, views };
  }
  return null;
}
