import { expect, test } from "vitest";
import { deriveAnalyticsSnapshot } from "@/lib/analytics/analytics";
import { buildStudyPath } from "@/lib/curriculum/study-path";
import { changeSession, createSession } from "@/lib/learning/solve-session";
import type { AttemptRecord } from "@/lib/learning/attempts";
import { DEFAULT_LEARNING_SETTINGS as settings, deriveLearningState } from "@/lib/learning/spaced-repetition";
import { addStudyDays } from "@/lib/learning/study-day";
import { startMockSession, submitMockSession, updateMockQuestionWork } from "@/lib/mocks/mock-session";
import { createOrResumeAssessmentDraft, saveMockAssessment, updateAssessmentDraftQuestion } from "@/lib/mocks/mock-assessment";
import { applyRecoveryOption, computeForecast, computeRecoveryOptions, estimateSolvingPace } from "@/lib/planner/forecast";
import { computeDayBudgetAllocation, getMockScheduleReport, markMissedMockSlots, toggleMockSlotComplete } from "@/lib/planner/mock-scheduler";
import { completeCycle, enterMaintenanceMode, extendCycle, startAnotherPass, startCycle, toggleTaskPin, type SessionDurationLike } from "@/lib/planner/plan-engine";
import { createEmptyPlannerState, type PreparationCycle } from "@/lib/planner/types";
import { mockActivity, studyMinutes, weeklyActivity } from "@/lib/planner/weekly";
import { createCompleteBackupBundle, parseBackupFileBytes } from "@/lib/storage/backup";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import { makeSyntheticCurriculum } from "./synthetic-curriculum";

const day = (n: number) => addStudyDays("2026-04-01", n - 1);
const iso = (n: number) => day(n) + "T10:00:00.000Z";
const minute = 60_000;
const curriculum = makeSyntheticCurriculum();
const studyPath = buildStudyPath(curriculum);

function plan(minutes: number) {
  return startCycle({
    id: "fiction", type: "full", startDate: day(1), cycleDays: 90, studyPath,
    budget: createEmptyPlannerState(day(1)).preferences.budget,
    weekdayMinutes: Array(7).fill(minutes), legacyChoice: "include_history", nowIso: iso(1),
    dayOverrides: { [day(2)]: { kind: "rest", dayKey: day(2), minutes: 0 } },
  });
}

test("90 study days reconcile capacity, recovery, readiness and restored cycle choices", async () => {
  const repo = new MemoryDepthRepository();
  const planner = createEmptyPlannerState(day(1));
  const generated = plan(240);
  const pinned = toggleTaskPin(generated, generated.tasks[2]!.id, true, iso(1));
  let cycle = pinned;
  expect(getMockScheduleReport(plan(30))).toMatchObject({
    hasOverflow: true, scheduledCount: 0, unscheduledMinutes: 1620,
  });
  const distribution = [0, 0, 0];
  const sessions: SessionDurationLike[] = [];
  const pace = async () => estimateSolvingPace({ attempts: await repo.getAttempts(), sessions, curriculum });
  const baseline = await pace();
  const attempts = [
    [1, 9001, 10, "confident_and_optimal"],
    [1, 9002, 20, "could_not_solve"],
    [16, 9001, 25, "confident_and_optimal"],
    [46, 9001, 25, "could_not_solve"],
    [80, 9001, 25, "could_not_solve"],
  ] as const;
  for (let n = 1; n <= 90; n++) {
    const todayKey = day(n);
    const now = Date.parse(iso(n));
    cycle = markMissedMockSlots(cycle, todayKey, iso(n));
    const budget = computeDayBudgetAllocation(cycle, todayKey);
    const work = cycle.tasks.filter(t => t.scheduledDate === todayKey);
    const planned = work.reduce((sum, t) => sum + t.estimateMinutes, 0);
    expect(planned + budget.reservedMockMinutes).toBeLessThanOrEqual(n === 2 ? 0 : 240);
    distribution[Math.floor((n - 1) / 30)] += budget.mockSlots.length;
    for (const [date, leetcodeId, duration, outcome] of attempts) {
      if (n !== date) continue;
      const id = date + "-" + leetcodeId;
      const start = now + (leetcodeId === 9002 ? 60 * minute : 0);
      const end = start + duration * minute;
      const session = createSession(id, ["lc-" + leetcodeId], start);
      changeSession(session, { type: "start" }, start);
      const attempt = changeSession(session, { type: "record", outcome }, end);
      const state = await repo.getSessions();
      expect(await repo.commitSession({
        ...state, revision: state.revision + 1, history: [...state.history, session], attempt,
      })).toBe(true);
      sessions.push(session);
    }
    if (n === 7) {
      const learningState = deriveLearningState(curriculum, await repo.getAttempts(), [], settings, now);
      expect(learningState.byQuestion.get("lc-9002")).toMatchObject({ isOverdue: true, dueDate: day(2) });
      const before = structuredClone(cycle);
      const options = computeRecoveryOptions({ cycle, todayKey, pace: baseline, learningState });
      expect(cycle).toEqual(before);
      const rebalance = options.find(option => option.id === "rebalance")!;
      expect(rebalance.available).toBe(true);
      cycle = applyRecoveryOption(cycle, rebalance, iso(n));
      expect(cycle.tasks[2]).toEqual(before.tasks[2]);
      expect(cycle.tasks.map(t => t.originalDueDate)).toEqual(before.tasks.map(t => t.originalDueDate));
      expect(cycle.tasks.some(t => t.scheduledDate >= todayKey)).toBe(true);
    }
    if (n === 46) {
      const personal = await pace();
      expect(personal.byDifficulty.Easy.estimatedSolveMinutes).toBe(25);
      const remaining = (pace: typeof baseline) => computeForecast({ cycle, todayKey, pace }).remainingTotalMinutes;
      expect(remaining(personal) - remaining(baseline)).toBe(10);
    }
    const slot = budget.mockSlots[0];
    if (slot?.pairOrder === 1) {
      const started = startMockSession({ slot, nowMs: now });
      if (!started.ok) throw new Error(started.message);
      const item = started.session.questions[0].itemId;
      const partial = updateMockQuestionWork(started.session, item, "fictional work", now + minute);
      const session = submitMockSession(partial, now + 10 * minute);
      const draft = createOrResumeAssessmentDraft(session, undefined, now + 11 * minute);
      const saved = saveMockAssessment({
        session, settings, existingHistory: [], existingReviewItems: [], nowMs: now + 13 * minute,
        draft: updateAssessmentDraftQuestion(draft, session, item, { outcome: "confident_and_optimal" }, now + 12 * minute),
      });
      if (!saved.ok) throw new Error(saved.message);
      planner.mockSessions = [session];
      sessions.push(...mockActivity([session], cycle.id));
      cycle = toggleMockSlotComplete(cycle, slot.id, iso(n));
      planner.mockHistory = saved.history;
      planner.mockReviewItems = saved.reviewItems;
      expect(saved.reviewItems.map(review => review.itemId)).toEqual([item]);
    }
    const activity = studyMinutes(sessions, now + 120 * minute, { timezone: "UTC", boundaryHour: 4 });
    const report = weeklyActivity(cycle, todayKey, activity);
    expect(report.weeks).toHaveLength(Math.floor((n - 1) / 7));
    expect(report.streak).toBe(n <= 3 ? 1 : 0);
    if (n === 90) {
      // Two sessions on day one, three 25-minute solves and a ten-minute mock.
      expect(report.weeks.reduce((total, week) => total + week.minutes, 0)).toBe(115);
      expect(report.weeks[0]).toMatchObject({ minutes: 30, planned: 6 });
      expect(report.weeks[11]?.end).toBe(day(84));
    }
  }
  expect(distribution).toEqual([0, 10, 17]);
  planner.activeCycle = cycle;
  await repo.savePlannerState(planner);
  const readiness = (attempts: AttemptRecord[]) => deriveAnalyticsSnapshot({
    curriculum, attempts, plannerState: planner, archivedQuestions: [], questionMetadataById: new Map(),
    overrides: [], settings, cycleScopeId: "all_history", topicScopeId: "all", nowMs: Date.parse(iso(90)),
  }).readiness;
  const original = await repo.getAttempts();
  expect(readiness(original).reviews.numerator).toBe(1);
  await repo.saveAttempt({ ...original.find(a => a.sessionId === "80-9001")!, editedAt: iso(90), outcome: "confident_and_optimal" });
  const corrected = await repo.getAttempts();
  expect(corrected).toHaveLength(5);
  const result = readiness(corrected);
  expect(result).toMatchObject({
    coverage: { numerator: 2, denominator: 3 }, first: { numerator: 1, denominator: 2 },
    reviews: { numerator: 2, denominator: 3 }, timed: { numerator: 1, denominator: 5 },
    mocks: { numerator: 1, denominator: 1 }, untouched: 1,
  });
  expect(result.score).toBeCloseTo(60.666667);

  await verifyRestoredChoices(repo, corrected, planner);
});

async function verifyRestoredChoices(
  repo: MemoryDepthRepository,
  corrected: AttemptRecord[],
  planner: ReturnType<typeof createEmptyPlannerState>,
) {
  const bundle = createCompleteBackupBundle(await repo.exportAllData(), iso(90));
  const nowIso = iso(90);
  const original = planner.activeCycle!;
  const choices = [
    { apply: (cycle: PreparationCycle) => extendCycle(cycle, 7, nowIso), end: 97, type: "full" },
    { apply: (cycle: PreparationCycle) => enterMaintenanceMode(cycle, nowIso), end: 120, type: "revision_only" },
    { apply: (previousCycle: PreparationCycle) => startAnotherPass({ previousCycle, id: "second", type: "full",
      startDate: day(91), cycleDays: 90, nowIso, studyPath }), end: 180, type: "full", archive: true },
  ];
  for (const choice of choices) {
    const backup = parseBackupFileBytes(bundle, "fiction.zip");
    if (!backup.valid) throw new Error("Cycle backup rejected");
    const copy = new MemoryDepthRepository();
    await copy.replaceAllData(backup.snapshot);
    const state = (await copy.getPlannerState())!;
    if (choice.archive) state.archivedCycles.push(completeCycle(state.activeCycle!, nowIso, "another_pass"));
    state.activeCycle = choice.apply(state.activeCycle!);
    await copy.savePlannerState(state);
    const reopened = (await copy.getPlannerState())!;
    expect(reopened.activeCycle).toMatchObject({ targetEndDate: day(choice.end), type: choice.type });
    const historical = choice.archive ? reopened.archivedCycles[0]! : reopened.activeCycle!;
    expect(historical.id).toBe(original.id);
    expect(reopened.mockSessions).toEqual(planner.mockSessions);
    expect(reopened.mockHistory).toEqual(planner.mockHistory);
    expect(reopened.mockReviewItems).toEqual(planner.mockReviewItems);
    expect(await copy.getAttempts()).toEqual(corrected);
    const { history } = await copy.getSessions();
    expect(history).toHaveLength(5);
    const restored = [...history, ...mockActivity(reopened.mockSessions!, historical.id)];
    const minutes = studyMinutes(restored, Date.parse(nowIso), { timezone: "UTC", boundaryHour: 4 });
    const { weeks } = weeklyActivity(historical, day(90), minutes);
    expect(weeks).toHaveLength(12);
    expect(weeks.reduce((total, week) => total + week.minutes, 0)).toBe(115);
  }
}
