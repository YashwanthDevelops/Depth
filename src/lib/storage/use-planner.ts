"use client";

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
  moveMockSlot,
  reconcileMockSchedule,
  regenerateMockSchedule,
  toggleMockSlotComplete,
  toggleMockSlotPin,
  updateMockDuration,
} from "@/lib/planner/mock-scheduler";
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
      const next: PlannerState = {
        ...nextRaw,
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
    [repo],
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
    reconcileMocks: handleReconcileMocks,
    regenerateMocks: handleRegenerateMocks,
    undo: handleUndo,
    canUndo: state.undoStack.length > 0,
  };
}
