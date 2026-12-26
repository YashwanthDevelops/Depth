import { expect, test } from "vitest";
import { studyMinutes } from "@/lib/planner/weekly";
import { weeklyActivity, preserveGoals } from "@/lib/planner/weekly";
import { sanitizePreparationCycle } from "@/lib/planner/types";
import { countPractice } from "@/lib/planner/weekly";

const config = { timezone: "UTC", boundaryHour: 4 };
const start = Date.parse("2026-04-01T03:59Z");
const minute = 60_000;
const session = { id: "s", started: start, intervals: [
  { start, kind: "solve" },
  { start: start + minute, end: start + 3 * minute, kind: "solve" },
  { start: start - minute, end: start, kind: "break" },
] };

test("counts only whole active minutes across the boundary and overlapping sessions", () => {
  const minutes = (elapsed: number) => studyMinutes([session, session], start + elapsed * minute, config);
  expect(minutes(30.9).get("2026-04-01")).toBe(29);
  expect(minutes(31).get("2026-04-01")).toBe(30);
  expect(minutes(31).get("2026-03-31")).toBe(1);
});


test("freezes rest, resets after a miss and replays corrections against original goals", () => {
  const cycle = sanitizePreparationCycle({
    id: "a", startDate: "2026-04-01", targetEndDate: "2026-06-29", originalEndDate: "2026-06-29",
    weekdayMinutes: Array(7).fill(60),
    dayOverrides: { "2026-04-02": { dayKey: "2026-04-02", kind: "rest", minutes: 0 } },
  })!;
  const minutes = new Map([["2026-04-01", 30], ["2026-04-03", 60]]);
  expect(weeklyActivity(cycle, "2026-04-04", minutes).streak).toBe(2);
  const changed = preserveGoals(cycle, { ...cycle, weekdayMinutes: Array(7).fill(90) }, "2026-04-15");
  const restored = sanitizePreparationCycle(JSON.parse(JSON.stringify(changed)))!;
  const replay = () => weeklyActivity(restored, "2026-04-15", minutes);
  expect(replay().streak).toBe(0);
  expect(replay().weeks).toHaveLength(2);
  expect(replay().weeks[0]).toMatchObject({ minutes: 90, target: 360, full: 1 });
  minutes.set("2026-04-01", 60);
  expect(replay().weeks[0]).toMatchObject({ minutes: 120, target: 360, full: 2 });
});


test("a first full solve is new, subsequent attempts and explicit revision are reviews", () => {
  const first = { id: "1", questionId: "a", leetcodeId: 1, mode: "full_solve", outcome: "solved_with_help", recordedAt: "2026-04-01T09:00Z" } as const;
  const repeat = { ...first, id: "2", recordedAt: "2026-04-02T09:00Z" };
  const review = { ...repeat, id: "3", questionId: "b", sessionId: "s" };
  expect(countPractice([first, repeat, review], start, [{ id: "s", reviewIds: ["b"] }]))
    .toEqual({ fresh: 1, reviews: 2 });
  expect(countPractice([first], start, [], "revision_only")).toEqual({ fresh: 0, reviews: 1 });
});
