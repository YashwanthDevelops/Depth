import type { MockSession } from "@/lib/mocks/mock-session";
import type { AttemptRecord } from "@/lib/learning/attempts";
import { addStudyDays, diffStudyDays, splitIntervalByStudyDay, studyDayKey, type StudyDayConfig } from "@/lib/learning/study-day";
import type { SessionDurationLike } from "./plan-engine";
import type { PreparationCycle, DailyGoal } from "./types";
import { getEffectiveDayCapacity } from "./day-capacity";
import { getMockSlotsForDay } from "./mock-scheduler";

export function studyMinutes(sessions: readonly SessionDurationLike[], now: number, config: Partial<StudyDayConfig>) {
  const totals = new Map<string, number>();
  const add = (key: string, ms: number) => totals.set(key, (totals.get(key) ?? 0) + ms);
  const credits = new Set<string>();
  let through = -Infinity;
  for (const part of sessions.flatMap(s => s.intervals).sort((a, b) => a.start - b.start)) {
    if (part.kind === "break" || part.start > now) continue;
    if (part.credit !== undefined) {
      const id = [part.start, part.kind, part.credit].join("/");
      if (!credits.has(id)) add(studyDayKey(part.start, config), Math.max(0, part.credit));
      credits.add(id);
      continue;
    }
    const end = Math.min(now, part.end ?? now);
    for (const segment of splitIntervalByStudyDay(Math.max(through, part.start), end, config)) {
      add(segment.dayKey, segment.durationMs);
    }
    through = Math.max(through, end);
  }
  for (const [key, ms] of totals) totals.set(key, Math.floor(ms / 60_000));
  return totals;
}


function goal(cycle: PreparationCycle, key: string): DailyGoal {
  const saved = cycle.pastGoals?.[key];
  if (saved) return saved;
  const tasks = cycle.tasks.filter(t => t.scheduledDate === key && t.status !== "skipped");
  return {
    target: getEffectiveDayCapacity(cycle, key),
    fresh: tasks.filter(t => t.kind === "new").length,
    reviews: tasks.filter(t => t.kind === "revision").length,
    mocks: getMockSlotsForDay(cycle, key).length,
  };
}

export function preserveGoals(previous: PreparationCycle, next: PreparationCycle, today: string) {
  const pastGoals = { ...previous.pastGoals };
  for (let key = previous.startDate; key < today; key = addStudyDays(key, 1)) {
    pastGoals[key] ??= goal(previous, key);
  }
  return { ...next, pastGoals };
}

export const STREAK_MINUTES = 30;

export function weeklyActivity(cycle: PreparationCycle, today: string, activity: Map<string, number>) {
  let streak = 0;
  const days = Array.from({ length: diffStudyDays(cycle.startDate, today) + 1 }, (_, index) => {
    const key = addStudyDays(cycle.startDate, index);
    const plan = goal(cycle, key);
    const minutes = activity.get(key) ?? 0;
    const rest = plan.target === 0;
    const earned = !rest && minutes >= STREAK_MINUTES;
    if (earned) streak++;
    else if (!rest && key < today) streak = 0;
    return { key, plan, minutes, rest, earned, full: !rest && minutes >= plan.target };
  });
  const weeks = [];
  for (let i = 0; i + 7 < days.length; i += 7) {
    const week = days.slice(i, i + 7);
    const sum = (field: keyof DailyGoal) => week.reduce((n, d) => n + d.plan[field], 0);
    weeks.push({
      start: week[0]!.key, end: week[6]!.key,
      minutes: week.reduce((n, d) => n + d.minutes, 0),
      full: week.filter(d => d.full).length, planned: week.filter(d => !d.rest).length,
      target: sum("target"), fresh: sum("fresh"), reviews: sum("reviews"), mocks: sum("mocks"),
    });
  }
  return { days, weeks, streak };
}

export function countPractice(attempts: readonly AttemptRecord[], from: number,
  sessions: readonly { id: string; reviewIds?: string[] }[] = [], cycleType?: PreparationCycle["type"]) {
  const revision = new Map(sessions.map(s => [s.id, s.reviewIds]));
  const seen = new Set<string>();
  let fresh = 0;
  let reviews = 0;
  for (const attempt of attempts) {
    if (Date.parse(attempt.recordedAt) >= from) {
      if (cycleType === "revision_only" || seen.has(attempt.questionId) ||
          (attempt.sessionId && revision.get(attempt.sessionId)?.includes(attempt.questionId)) ||
          (attempt.mode && attempt.mode !== "full_solve")) reviews++;
      else fresh++;
    }
    seen.add(attempt.questionId);
  }
  return { fresh, reviews };
}

export function mockActivity(sessions: readonly MockSession[], cycleId?: string): SessionDurationLike[] {
  return sessions.flatMap(({ submission, cycleId: owner, pauses = [] }) => {
    if (!submission || owner !== cycleId) return [];
    const { startedAtMs, endedAtMs, totalPausedMs, submissionId } = submission;
    // Older saves contain only a pause total. Keep their active duration intact.
    const known = pauses.reduce((sum, p) => sum + p.end - p.start, 0);
    let start = startedAtMs + Math.max(0, totalPausedMs - known);
    const intervals = [];
    for (const pause of pauses) {
      intervals.push({ kind: "mock", start, end: Math.min(pause.start, endedAtMs) });
      start = Math.max(start, pause.end);
    }
    intervals.push({ kind: "mock", start, end: endedAtMs });
    return [{ id: submissionId, started: startedAtMs, intervals }];
  });
}
