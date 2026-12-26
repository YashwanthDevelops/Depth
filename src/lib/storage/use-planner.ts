"use client";

import { preserveGoals } from "@/lib/planner/weekly";
import { useCallback, useEffect, useRef, useState } from "react";
import type { StudyPath } from "@/lib/curriculum/study-path";
import {
  createEmptyPlannerState,
  type CycleBudgetConfig,
  type CycleType,
  type DayOverride,
  type DeadlinePolicy,
  type LegacyHistoryChoice,
  type PlannerState,
  type PreparationCycle,
  type PreparationPreferences,
} from "@/lib/planner/types";
import {
  bulkMoveTasks,
  clearDayOverride,
  completeCycle,
  enterMaintenanceMode,
  extendCycle,
  moveDayTasks,
  moveTask,
  moveUnfinishedWorkForward,
  pauseCycle,
  recordUndoSnapshot,
  restoreGeneratedPlan,
  resumeCycle,
  setDayOverride,
  startAnotherPass,
  startCycle,
  toggleTaskPin,
  undoLastPlannerAction,
} from "@/lib/planner/plan-engine";
import {
  applyRecoveryOption as applyForecastRecoveryOption,
  type RecoveryOptionPreview,
} from "@/lib/planner/forecast";
import {
  moveMockSlot,
  reconcileMockSchedule,
  regenerateMockSchedule,
  toggleMockSlotComplete,
  toggleMockSlotPin,
  updateMockDuration,
} from "@/lib/planner/mock-scheduler";
import {
  getActiveMockSession,
  pauseMockSession,
  reconcileMockSession,
  resumeMockSession,
  setMockQuestionAttempted,
  setMockQuestionMarkedDone,
  startMockSession,
  submitMockSession,
  switchMockQuestion,
  updateMockQuestionWork,
  type MockPauseResult,
  type MockSession,
  type MockStartResult,
} from "@/lib/mocks/mock-session";
import {
  canAssessMockSession,
  createOrResumeAssessmentDraft,
  recordMockFollowUpReview as appendMockFollowUpReview,
  saveMockAssessment as persistMockAssessment,
  updateAssessmentDraftPairNote,
  updateAssessmentDraftQuestion,
  type MockAssessmentDraft,
  type SaveMockAssessmentResult,
} from "@/lib/mocks/mock-assessment";
import type { AttemptOutcome } from "@/lib/learning/attempts";
import type { LearningSettings } from "@/lib/learning/spaced-repetition";
import { getDepthRepository, type DepthRepository } from "./repository";

export interface UsePlannerOptions {
  todayKey: string;
  studyPath: StudyPath;
  repository?: DepthRepository;
}

export function usePlanner({ todayKey, studyPath, repository }: UsePlannerOptions) {
  const repoRef = useRef<DepthRepository | null>(null);
  if (!repoRef.current) {
    repoRef.current = repository ?? getDepthRepository();
  }
  const repo = repoRef.current;

  const [state, setState] = useState<PlannerState>(() => createEmptyPlannerState(todayKey));
  const [hydrated, setHydrated] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [durable, setDurable] = useState<boolean>(repo.durable);

  const stateRef = useRef(state);
  stateRef.current = state;

  const loadPlanner = useCallback(() => {
    setDurable(repo.durable);
    return repo
      .getPlannerState(todayKey)
      .then((saved) => {
        if (saved) {
          const sessions = saved.mockSessions ?? [];
          const active = getActiveMockSession(sessions);
          if (active) {
            const nowMs = Date.now();
            const reconciled = reconcileMockSession(active, nowMs);
            if (reconciled !== active) {
              const nextSessions = sessions.map((s) =>
                s.id === active.id ? reconciled : s,
              );
              let nextCycle = saved.activeCycle;
              if (
                nextCycle &&
                (reconciled.status === "submitted" || reconciled.status === "expired") &&
                reconciled.submission
              ) {
                const completedAt = new Date(reconciled.submission.endedAtMs).toISOString();
                nextCycle = {
                  ...nextCycle,
                  updatedAt: completedAt,
                  mockSlots: nextCycle.mockSlots.map((slot) =>
                    slot.id === reconciled.slotId
                      ? { ...slot, status: "completed", completedAt }
                      : slot,
                  ),
                };
              }
              const nextState: PlannerState = {
                ...saved,
                revision: saved.revision + 1,
                activeCycle: nextCycle,
                mockSessions: nextSessions,
              };
              setState(nextState);
              stateRef.current = nextState;
              void repo.savePlannerState(nextState).catch(() => undefined);
              setLoadError(null);
              return;
            }
          }
          setState(saved);
        } else {
          setState(createEmptyPlannerState(todayKey));
        }
        setLoadError(null);
      })
      .catch((error: unknown) => {
        setLoadError(
          error instanceof Error ? error.message : "Could not load preparation planner.",
        );
      })
      .finally(() => {
        setHydrated(true);
      });
  }, [repo, todayKey]);

  useEffect(() => {
    void loadPlanner();
  }, [loadPlanner]);

  const commit = useCallback(
    (updater: (prev: PlannerState) => PlannerState) => {
      const nextRaw = updater(stateRef.current);
      const previous = stateRef.current.activeCycle;
      const next: PlannerState = {
        ...nextRaw,
        ...(previous && nextRaw.activeCycle?.id === previous.id && previous !== nextRaw.activeCycle
          ? { activeCycle: preserveGoals(previous, nextRaw.activeCycle, todayKey) }
          : {}),
        revision: stateRef.current.revision + 1,
      };
      setState(next);
      stateRef.current = next;
      repo
        .savePlannerState(next)
        .then(() => {
          setSaveError(null);
        })
        .catch((error: unknown) => {
          setSaveError(
            error instanceof Error ? error.message : "Could not save preparation planner.",
          );
        });
    },
    [repo, todayKey],
  );

  const retrySave = useCallback(() => {
    return repo
      .savePlannerState(stateRef.current)
      .then(() => setSaveError(null))
      .catch((error: unknown) => {
        setSaveError(
          error instanceof Error ? error.message : "Could not save preparation planner.",
        );
      });
  }, [repo]);

  const dismissOnboarding = useCallback(() => {
    commit((prev) => ({ ...prev, onboardingDismissed: true }));
  }, [commit]);

  const reopenOnboarding = useCallback(() => {
    commit((prev) => ({ ...prev, onboardingDismissed: false }));
  }, [commit]);

  const updatePreferences = useCallback(
    (patch: Partial<PreparationPreferences>) => {
      commit((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          ...patch,
          budget: patch.budget
            ? { ...prev.preferences.budget, ...patch.budget }
            : prev.preferences.budget,
        },
      }));
    },
    [commit],
  );

  const beginPreparation = useCallback(
    (input: {
      type: CycleType;
      startDate: string;
      cycleDays: number;
      budget: CycleBudgetConfig;
      weekdayMinutes: number[];
      mockDurationMinutes?: number;
      legacyChoice: LegacyHistoryChoice;
      preferences?: Partial<PreparationPreferences>;
    }) => {
      const nowIso = new Date().toISOString();
      const id = `cycle-${Date.now()}`;
      const mockDurationMinutes =
        input.mockDurationMinutes ??
        input.preferences?.mockDurationMinutes ??
        stateRef.current.preferences.mockDurationMinutes;
      const newCycle = startCycle({
        id,
        type: input.type,
        startDate: input.startDate,
        cycleDays: input.cycleDays,
        budget: input.budget,
        weekdayMinutes: input.weekdayMinutes,
        mockDurationMinutes,
        legacyChoice: input.legacyChoice,
        nowIso,
        studyPath,
      });
      commit((prev) => ({
        ...prev,
        onboardingDismissed: true,
        preferences: {
          ...prev.preferences,
          ...input.preferences,
          defaultStartDate: input.startDate,
          cycleDays: input.cycleDays,
          budget: { ...input.budget },
          weekdayMinutes: [...input.weekdayMinutes],
          mockDurationMinutes: newCycle.mockDurationMinutes,
          legacyHistoryChoice: input.legacyChoice,
        },
        archivedCycles: prev.activeCycle
          ? [...prev.archivedCycles, { ...prev.activeCycle, status: "archived", updatedAt: nowIso }]
          : prev.archivedCycles,
        activeCycle: newCycle,
        undoStack: [],
      }));
      return newCycle;
    },
    [commit, studyPath],
  );

  const mutateCycle = useCallback(
    (label: string, fn: (cycle: PreparationCycle) => PreparationCycle) => {
      commit((prev) => {
        if (!prev.activeCycle) return prev;
        const withUndo = recordUndoSnapshot(prev, label);
        return {
          ...withUndo,
          activeCycle: fn(prev.activeCycle),
        };
      });
    },
    [commit],
  );

  const handleMoveTask = useCallback(
    (taskId: string, targetDate: string, options?: { pin?: boolean }) => {
      mutateCycle("Move task", (cycle) => moveTask(cycle, taskId, targetDate, options));
    },
    [mutateCycle],
  );

  const handleBulkMoveTasks = useCallback(
    (taskIds: readonly string[], targetDate: string, options?: { pin?: boolean }) => {
      mutateCycle("Bulk move tasks", (cycle) => bulkMoveTasks(cycle, taskIds, targetDate, options));
    },
    [mutateCycle],
  );

  const handleMoveDayTasks = useCallback(
    (fromDate: string, toDate: string, options?: { pin?: boolean }) => {
      mutateCycle("Move day", (cycle) => moveDayTasks(cycle, fromDate, toDate, options));
    },
    [mutateCycle],
  );

  const handleTogglePin = useCallback(
    (taskId: string, pinned?: boolean) => {
      mutateCycle("Pin task", (cycle) => toggleTaskPin(cycle, taskId, pinned));
    },
    [mutateCycle],
  );

  const handleMoveUnfinishedForward = useCallback(
    (fromDayKey: string) => {
      mutateCycle("Move unfinished work forward", (cycle) =>
        moveUnfinishedWorkForward(cycle, fromDayKey),
      );
    },
    [mutateCycle],
  );

  const handleRestoreGeneratedPlan = useCallback(() => {
    mutateCycle("Restore generated plan", (cycle) => restoreGeneratedPlan(cycle));
  }, [mutateCycle]);

  const handleSetDayOverride = useCallback(
    (override: DayOverride) => {
      mutateCycle("Update day availability", (cycle) =>
        reconcileMockSchedule(setDayOverride(cycle, override), { todayKey }),
      );
    },
    [mutateCycle, todayKey],
  );

  const handleClearDayOverride = useCallback(
    (dayKey: string) => {
      mutateCycle("Clear day override", (cycle) =>
        reconcileMockSchedule(clearDayOverride(cycle, dayKey), { todayKey }),
      );
    },
    [mutateCycle, todayKey],
  );

  const handleUpdateWeekdayMinutes = useCallback(
    (weekdayMinutes: number[]) => {
      mutateCycle("Update weekday hours", (cycle) =>
        reconcileMockSchedule(
          {
            ...cycle,
            weekdayMinutes: [...weekdayMinutes],
            updatedAt: new Date().toISOString(),
          },
          { todayKey },
        ),
      );
    },
    [mutateCycle, todayKey],
  );

  const handleUpdateBudget = useCallback(
    (patch: Partial<CycleBudgetConfig>) => {
      mutateCycle("Update daily budget", (cycle) => ({
        ...cycle,
        budget: { ...cycle.budget, ...patch },
        updatedAt: new Date().toISOString(),
      }));
    },
    [mutateCycle],
  );

  const handlePause = useCallback(
    (startDate: string, policy: DeadlinePolicy, reason?: string) => {
      mutateCycle("Pause preparation", (cycle) => pauseCycle(cycle, startDate, policy, reason));
    },
    [mutateCycle],
  );

  const handleResume = useCallback(
    (resumeDate: string) => {
      mutateCycle("Resume preparation", (cycle) => resumeCycle(cycle, resumeDate));
    },
    [mutateCycle],
  );

  const handleExtendCycle = useCallback(
    (extraDays: number) => {
      mutateCycle("Extend cycle", (cycle) => extendCycle(cycle, extraDays));
    },
    [mutateCycle],
  );

  const handleCompleteCycle = useCallback(
    (choice: "extension" | "another_pass" | "maintenance") => {
      const nowIso = new Date().toISOString();
      if (choice === "maintenance") {
        mutateCycle("Enter maintenance mode", (cycle) => enterMaintenanceMode(cycle, nowIso));
        return;
      }
      if (choice === "extension") {
        mutateCycle("Extend cycle", (cycle) => extendCycle(cycle, 30, nowIso));
        return;
      }
      commit((prev) => {
        if (!prev.activeCycle) return prev;
        const completed = completeCycle(prev.activeCycle, nowIso, "another_pass");
        const nextCycle = startAnotherPass({
          previousCycle: completed,
          id: `cycle-${Date.now()}`,
          type: "second_pass",
          startDate: todayKey,
          cycleDays: prev.preferences.cycleDays,
          nowIso,
          studyPath,
        });
        return {
          ...prev,
          archivedCycles: [...prev.archivedCycles, completed],
          activeCycle: nextCycle,
          undoStack: [],
        };
      });
    },
    [commit, mutateCycle, studyPath, todayKey],
  );

  const handleSetMilestoneDate = useCallback(
    (input: { kind: "region" | "topic" | "custom"; refId?: string; label: string; targetDate: string }) => {
      mutateCycle("Set milestone date", (cycle) => {
        const key = input.refId ? `${input.kind}:${input.refId}` : null;
        const filtered = key
          ? cycle.customMilestones.filter((m) => `${m.kind}:${m.refId}` !== key)
          : cycle.customMilestones;
        if (!input.targetDate) {
          return { ...cycle, customMilestones: filtered, updatedAt: new Date().toISOString() };
        }
        return {
          ...cycle,
          updatedAt: new Date().toISOString(),
          customMilestones: [
            ...filtered,
            {
              id: `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              kind: input.kind,
              label: input.label,
              targetDate: input.targetDate,
              ...(input.refId ? { refId: input.refId } : {}),
            },
          ],
        };
      });
    },
    [mutateCycle],
  );

  const handleToggleExtraWork = useCallback(
    (dayKey: string) => {
      mutateCycle("Toggle extra work", (cycle) => {
        const exists = cycle.extraWorkOptInDays.includes(dayKey);
        return {
          ...cycle,
          updatedAt: new Date().toISOString(),
          extraWorkOptInDays: exists
            ? cycle.extraWorkOptInDays.filter((d) => d !== dayKey)
            : [...cycle.extraWorkOptInDays, dayKey],
        };
      });
    },
    [mutateCycle],
  );

  const handleToggleTaskStatus = useCallback(
    (taskId: string) => {
      mutateCycle("Update task status", (cycle) => ({
        ...cycle,
        updatedAt: new Date().toISOString(),
        tasks: cycle.tasks.map((t) =>
          t.id === taskId
            ? { ...t, status: t.status === "completed" ? "pending" : "completed" }
            : t,
        ),
      }));
    },
    [mutateCycle],
  );

  const handleMoveMockSlot = useCallback(
    (slotId: string, targetDate: string, options?: { pin?: boolean }) => {
      mutateCycle("Move mock slot", (cycle) => moveMockSlot(cycle, slotId, targetDate, options));
    },
    [mutateCycle],
  );

  const handleToggleMockPin = useCallback(
    (slotId: string, pinned?: boolean) => {
      mutateCycle("Pin mock slot", (cycle) => toggleMockSlotPin(cycle, slotId, pinned));
    },
    [mutateCycle],
  );

  const handleToggleMockComplete = useCallback(
    (slotId: string) => {
      mutateCycle("Update mock slot status", (cycle) => toggleMockSlotComplete(cycle, slotId));
    },
    [mutateCycle],
  );

  const handleUpdateMockDuration = useCallback(
    (durationMinutes: number) => {
      mutateCycle("Update mock duration", (cycle) =>
        updateMockDuration(cycle, durationMinutes, todayKey),
      );
      commit((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, mockDurationMinutes: durationMinutes },
      }));
    },
    [commit, mutateCycle, todayKey],
  );

  const handleReconcileMocks = useCallback(() => {
    mutateCycle("Reconcile mock schedule", (cycle) =>
      reconcileMockSchedule(cycle, { todayKey }),
    );
  }, [mutateCycle, todayKey]);

  const handleRegenerateMocks = useCallback(() => {
    mutateCycle("Regenerate mock schedule", (cycle) => regenerateMockSchedule(cycle));
  }, [mutateCycle]);

  const applyMockSessionUpdate = useCallback(
    (updater: (session: MockSession) => MockSession) => {
      commit((prev) => {
        const sessions = prev.mockSessions ?? [];
        const active = getActiveMockSession(sessions);
        if (!active) return prev;
        const nextSession = updater(active);
        if (nextSession === active) return prev;
        const nextSessions = sessions.map((s) =>
          s.id === active.id ? nextSession : s,
        );
        let nextCycle = prev.activeCycle;
        if (
          nextCycle &&
          (nextSession.status === "submitted" || nextSession.status === "expired") &&
          nextSession.submission
        ) {
          const completedAt = new Date(nextSession.submission.endedAtMs).toISOString();
          nextCycle = {
            ...nextCycle,
            updatedAt: completedAt,
            mockSlots: nextCycle.mockSlots.map((slot) =>
              slot.id === nextSession.slotId
                ? { ...slot, status: "completed", completedAt }
                : slot,
            ),
          };
        }
        return {
          ...prev,
          activeCycle: nextCycle,
          mockSessions: nextSessions,
        };
      });
    },
    [commit],
  );

  const handleStartMock = useCallback(
    async (
      slotId: string,
      options?: {
        pauseAllowed?: boolean;
        privateStart?: boolean;
        hasActiveSolveSession?: boolean;
        nowMs?: number;
      },
    ): Promise<MockStartResult> => {
      let sitting: { startedAtMs: number; durationMinutes: number; pairOrder: number; prompts: string[] } | undefined;
      if (options?.privateStart) {
        const unavailable = (message: string): MockStartResult => ({ ok: false, reason: "slot-unavailable", message });
        try {
          if (!navigator.onLine) return unavailable("Go online to start a private mock.");
          const response = await fetch("/api/workspace/mock", {
            method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ slotId }),
          });
          if (response.status === 410) return unavailable("The sitting has expired.");
          if (!response.ok) return unavailable("Start is unavailable. Sync your plan and check the scheduled study day.");
          sitting = await response.json();
          if (!sitting || sitting.prompts.length !== 2) throw Error();
        } catch {
          return unavailable("Go online and retry to resume the same mock.");
        }
      }
      const current = stateRef.current;
      const slot = current.activeCycle?.mockSlots.find((s) => s.id === slotId) ?? null;
      if (sitting && slot?.pairOrder !== sitting.pairOrder)
        return { ok: false, reason: "slot-unavailable", message: "The plan changed. Sync and retry." };
      const res = startMockSession({
        slot: sitting && slot ? { ...slot, durationMinutes: sitting.durationMinutes } : slot,
        nowMs: sitting?.startedAtMs ?? options?.nowMs ?? Date.now(),
        pauseAllowed: options?.pauseAllowed ?? current.preferences.mockPauseAllowed ?? false,
        existingSessions: current.mockSessions ?? [],
        hasActiveSolveSession: options?.hasActiveSolveSession ?? false,
      });
      if (!res.ok) return res;
      if (sitting) {
        for (const [i, q] of res.session.questions.entries()) {
          q.label = "Question " + (i + 1);
          q.prompt = sitting.prompts[i];
        }
      }
      commit((prev) => ({
        ...prev,
        mockSessions: [...(prev.mockSessions ?? []), res.session],
      }));
      return res;
    },
    [commit],
  );

  const handleReconcileActiveMock = useCallback(
    (nowMs?: number) => {
      applyMockSessionUpdate((session) =>
        reconcileMockSession(session, nowMs ?? Date.now()),
      );
    },
    [applyMockSessionUpdate],
  );

  const handleSwitchActiveMockQuestion = useCallback(
    (itemId: string, nowMs?: number) => {
      applyMockSessionUpdate((session) =>
        switchMockQuestion(session, itemId, nowMs ?? Date.now()),
      );
    },
    [applyMockSessionUpdate],
  );

  const handleUpdateActiveMockWork = useCallback(
    (itemId: string, workText: string, nowMs?: number) => {
      applyMockSessionUpdate((session) =>
        updateMockQuestionWork(session, itemId, workText, nowMs ?? Date.now()),
      );
    },
    [applyMockSessionUpdate],
  );

  const handleSetActiveMockAttempted = useCallback(
    (itemId: string, attempted: boolean, nowMs?: number) => {
      applyMockSessionUpdate((session) =>
        setMockQuestionAttempted(session, itemId, attempted, nowMs ?? Date.now()),
      );
    },
    [applyMockSessionUpdate],
  );

  const handleSetActiveMockMarkedDone = useCallback(
    (itemId: string, markedDone: boolean, nowMs?: number) => {
      applyMockSessionUpdate((session) =>
        setMockQuestionMarkedDone(session, itemId, markedDone, nowMs ?? Date.now()),
      );
    },
    [applyMockSessionUpdate],
  );

  const handlePauseActiveMock = useCallback(
    (nowMs?: number): MockPauseResult | null => {
      const active = getActiveMockSession(stateRef.current.mockSessions ?? []);
      if (!active) return null;
      const res = pauseMockSession(active, nowMs ?? Date.now());
      if (res.session !== active) {
        applyMockSessionUpdate(() => res.session);
      }
      return res;
    },
    [applyMockSessionUpdate],
  );

  const handleResumeActiveMock = useCallback(
    (nowMs?: number) => {
      applyMockSessionUpdate((session) =>
        resumeMockSession(session, nowMs ?? Date.now()),
      );
    },
    [applyMockSessionUpdate],
  );

  const handleSubmitActiveMock = useCallback(
    (nowMs?: number) => {
      applyMockSessionUpdate((session) =>
        submitMockSession(session, nowMs ?? Date.now()),
      );
    },
    [applyMockSessionUpdate],
  );

  const handleUpdateMockPausePolicy = useCallback(
    (pauseAllowed: boolean) => {
      commit((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, mockPauseAllowed: pauseAllowed },
      }));
    },
    [commit],
  );

  const upsertAssessmentDraft = useCallback(
    (
      slotId: string,
      ts: number,
      updater: (draft: MockAssessmentDraft, session: MockSession) => MockAssessmentDraft,
    ) => {
      commit((prev) => {
        const session = (prev.mockSessions ?? []).find((s) => s.slotId === slotId);
        if (!session || !canAssessMockSession(session)) return prev;
        const drafts = prev.mockAssessmentDrafts ?? [];
        const existingDraft = drafts.find(
          (d) => d.submissionId === session.submission!.submissionId,
        );
        const baseDraft = createOrResumeAssessmentDraft(session, existingDraft, ts);
        const nextDraft = updater(baseDraft, session);
        if (existingDraft && nextDraft === existingDraft) return prev;
        return {
          ...prev,
          mockAssessmentDrafts: [
            ...drafts.filter((d) => d.submissionId !== nextDraft.submissionId),
            nextDraft,
          ],
        };
      });
    },
    [commit],
  );

  const handleStartOrResumeMockAssessment = useCallback(
    (slotId: string, nowMs?: number) => {
      upsertAssessmentDraft(slotId, nowMs ?? Date.now(), (draft) => draft);
    },
    [upsertAssessmentDraft],
  );

  const handleUpdateMockAssessmentQuestion = useCallback(
    (
      slotId: string,
      itemId: string,
      patch: { outcome?: AttemptOutcome | null; note?: string },
      nowMs?: number,
    ) => {
      const ts = nowMs ?? Date.now();
      upsertAssessmentDraft(slotId, ts, (draft, session) =>
        updateAssessmentDraftQuestion(draft, session, itemId, patch, ts),
      );
    },
    [upsertAssessmentDraft],
  );

  const handleUpdateMockAssessmentPairNote = useCallback(
    (slotId: string, pairNote: string, nowMs?: number) => {
      const ts = nowMs ?? Date.now();
      upsertAssessmentDraft(slotId, ts, (draft) =>
        updateAssessmentDraftPairNote(draft, pairNote, ts),
      );
    },
    [upsertAssessmentDraft],
  );

  const handleSaveMockAssessment = useCallback(
    (
      slotId: string,
      settings: LearningSettings,
      nowMs?: number,
    ): SaveMockAssessmentResult => {
      const ts = nowMs ?? Date.now();
      const current = stateRef.current;
      const session = (current.mockSessions ?? []).find((s) => s.slotId === slotId);
      if (!session || !canAssessMockSession(session)) {
        return {
          ok: false,
          reason: "not-assessable",
          message: "Self-assessment is only available after submission or deadline expiry.",
        };
      }
      const draft = (current.mockAssessmentDrafts ?? []).find(
        (d) => d.submissionId === session.submission!.submissionId,
      );
      const result = persistMockAssessment({
        session,
        draft,
        existingHistory: current.mockHistory ?? [],
        existingReviewItems: current.mockReviewItems ?? [],
        settings,
        nowMs: ts,
      });
      if (!result.ok) return result;
      commit((prev) => {
        const latestSession = (prev.mockSessions ?? []).find((s) => s.slotId === slotId);
        if (!latestSession || !canAssessMockSession(latestSession)) return prev;
        const subId = latestSession.submission!.submissionId;
        const latestDraft = (prev.mockAssessmentDrafts ?? []).find(
          (d) => d.submissionId === subId,
        );
        const latestResult = persistMockAssessment({
          session: latestSession,
          draft: latestDraft,
          existingHistory: prev.mockHistory ?? [],
          existingReviewItems: prev.mockReviewItems ?? [],
          settings,
          nowMs: ts,
        });
        if (!latestResult.ok) return prev;
        return {
          ...prev,
          mockHistory: latestResult.history,
          mockReviewItems: latestResult.reviewItems,
          mockAssessmentDrafts: (prev.mockAssessmentDrafts ?? []).filter(
            (d) => d.submissionId !== subId,
          ),
        };
      });
      return result;
    },
    [commit],
  );

  const handleRecordMockFollowUpReview = useCallback(
    (
      reviewItemId: string,
      outcome: AttemptOutcome,
      note?: string,
      nowMs?: number,
    ) => {
      const ts = nowMs ?? Date.now();
      commit((prev) => ({
        ...prev,
        mockReviewItems: appendMockFollowUpReview({
          reviewItems: prev.mockReviewItems ?? [],
          reviewItemId,
          outcome,
          note,
          nowMs: ts,
        }),
      }));
    },
    [commit],
  );

  const handleApplyRecoveryOption = useCallback(
    (option: RecoveryOptionPreview) => {
      mutateCycle(`Apply recovery: ${option.label}`, (cycle) =>
        applyForecastRecoveryOption(cycle, option),
      );
    },
    [mutateCycle],
  );

  const handleUndo = useCallback(() => {
    commit((prev) => undoLastPlannerAction(prev));
  }, [commit]);

  return {
    state,
    hydrated,
    durable,
    loadError,
    saveError,
    retryLoad: loadPlanner,
    retrySave,
    dismissOnboarding,
    reopenOnboarding,
    updatePreferences,
    beginPreparation,
    moveTask: handleMoveTask,
    bulkMoveTasks: handleBulkMoveTasks,
    moveDayTasks: handleMoveDayTasks,
    togglePin: handleTogglePin,
    moveUnfinishedForward: handleMoveUnfinishedForward,
    restoreGeneratedPlan: handleRestoreGeneratedPlan,
    setDayOverride: handleSetDayOverride,
    clearDayOverride: handleClearDayOverride,
    updateWeekdayMinutes: handleUpdateWeekdayMinutes,
    updateBudget: handleUpdateBudget,
    pauseCycle: handlePause,
    resumeCycle: handleResume,
    extendCycle: handleExtendCycle,
    completeCycle: handleCompleteCycle,
    setMilestoneDate: handleSetMilestoneDate,
    toggleExtraWork: handleToggleExtraWork,
    toggleTaskStatus: handleToggleTaskStatus,
    moveMockSlot: handleMoveMockSlot,
    toggleMockPin: handleToggleMockPin,
    toggleMockComplete: handleToggleMockComplete,
    updateMockDuration: handleUpdateMockDuration,
    updateMockPausePolicy: handleUpdateMockPausePolicy,
    reconcileMocks: handleReconcileMocks,
    regenerateMocks: handleRegenerateMocks,
    startMock: handleStartMock,
    reconcileActiveMock: handleReconcileActiveMock,
    switchActiveMockQuestion: handleSwitchActiveMockQuestion,
    updateActiveMockWork: handleUpdateActiveMockWork,
    setActiveMockAttempted: handleSetActiveMockAttempted,
    setActiveMockMarkedDone: handleSetActiveMockMarkedDone,
    pauseActiveMock: handlePauseActiveMock,
    resumeActiveMock: handleResumeActiveMock,
    submitActiveMock: handleSubmitActiveMock,
    startOrResumeMockAssessment: handleStartOrResumeMockAssessment,
    updateMockAssessmentQuestion: handleUpdateMockAssessmentQuestion,
    updateMockAssessmentPairNote: handleUpdateMockAssessmentPairNote,
    saveMockAssessment: handleSaveMockAssessment,
    recordMockFollowUpReview: handleRecordMockFollowUpReview,
    applyRecoveryOption: handleApplyRecoveryOption,
    undo: handleUndo,
    canUndo: state.undoStack.length > 0,
  };
}
