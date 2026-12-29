"use client";

import { WeeklyAgendaDesk } from "./weekly-agenda-desk";
import { PlannerWorkloadView } from "./planner-workload-view";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  MoveRight,
  PauseCircle,
  Pin,
  PinOff,
  PlayCircle,
  RotateCcw,
  SlidersHorizontal,
  Target,
  Timer,
  Undo2,
} from "lucide-react";
import type { PracticeCurriculum } from "@/lib/curriculum/types";
import type { StudyPath } from "@/lib/curriculum/study-path";
import type { AttemptRecord } from "@/lib/learning/attempts";
import type { DerivedLearningState } from "@/lib/learning/spaced-repetition";
import { addStudyDays, diffStudyDays, type StudyDayConfig } from "@/lib/learning/study-day";
import {
  computeForecast,
  computeRecoveryOptions,
  estimateSolvingPace,
  type ForecastReport,
  type ForecastSessionLike,
  type RecoveryOptionPreview,
} from "@/lib/planner/forecast";
import {
  computeDaySummary,
  computeMilestones,
  getWeeklyBufferSummary,
  type SessionDurationLike,
} from "@/lib/planner/plan-engine";
import {
  formatPlannerRangeLabel,
  getPlannerVisibleDays,
  isSameMonth,
  shiftPlannerDate,
} from "@/lib/planner/views";
import type {
  CalendarViewMode,
  CycleBudgetConfig,
  CycleType,
  DayOverride,
  DayOverrideKind,
  DeadlinePolicy,
  LandingPageId,
  LegacyHistoryChoice,
  PlannedTask,
  PlannerPresentationMode,
  PlannerState,
  PreparationPreferences,
} from "@/lib/planner/types";
import { Button } from "@/components/ui/button";
import { ForecastPanel } from "./forecast-panel";
import { OnboardingCard } from "./onboarding-card";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const PHASE_LABELS: Record<1 | 2 | 3, string> = {
  1: "Foundations",
  2: "Advanced practice",
  3: "Readiness",
};

interface PlannerWorkspaceProps {
  todayKey: string;
  nowMs: number;
  curriculum: PracticeCurriculum;
  studyPath: StudyPath;
  learningState: DerivedLearningState;
  attempts: readonly AttemptRecord[];
  sessions: readonly SessionDurationLike[];
  minutesByDay: ReadonlyMap<string, number>;
  forecast?: ForecastReport | null;
  studyDayConfig: Partial<StudyDayConfig>;
  hasLegacyAttempts: boolean;
  plannerState: PlannerState;
  hydrated: boolean;
  loadError: string | null;
  saveError: string | null;
  canUndo: boolean;
  onRetryLoad: () => void;
  onRetrySave: () => void;
  onBeginPreparation: (input: {
    type: CycleType;
    startDate: string;
    cycleDays: number;
    budget: CycleBudgetConfig;
    weekdayMinutes: number[];
    legacyChoice: LegacyHistoryChoice;
    preferences?: Partial<PreparationPreferences>;
  }) => void;
  onUpdatePreferences: (patch: Partial<PreparationPreferences>) => void;
  onMoveTask: (taskId: string, targetDate: string, options?: { pin?: boolean }) => void;
  onBulkMoveTasks: (taskIds: readonly string[], targetDate: string, options?: { pin?: boolean }) => void;
  onMoveDayTasks: (fromDate: string, toDate: string, options?: { pin?: boolean }) => void;
  onTogglePin: (taskId: string, pinned?: boolean) => void;
  onMoveUnfinishedForward: (fromDayKey: string) => void;
  onRestoreGeneratedPlan: () => void;
  onSetDayOverride: (override: DayOverride) => void;
  onClearDayOverride: (dayKey: string) => void;
  onUpdateWeekdayMinutes: (weekdayMinutes: number[]) => void;
  onUpdateBudget: (patch: Partial<CycleBudgetConfig>) => void;
  onPauseCycle: (startDate: string, policy: DeadlinePolicy, reason?: string) => void;
  onResumeCycle: (resumeDate: string) => void;
  onExtendCycle: (extraDays: number) => void;
  onCompleteCycle: (choice: "extension" | "another_pass" | "maintenance") => void;
  onSetMilestoneDate: (input: {
    kind: "region" | "topic" | "custom";
    refId?: string;
    label: string;
    targetDate: string;
  }) => void;
  onToggleTaskStatus: (taskId: string) => void;
  onToggleExtraWork: (dayKey: string) => void;
  onApplyRecoveryOption?: (option: RecoveryOptionPreview) => void;
  onUndo: () => void;
}

export function PlannerWorkspace({
  todayKey,
  nowMs,
  curriculum,
  studyPath,
  learningState,
  attempts,
  sessions,
  minutesByDay,
  forecast: providedForecast,
  studyDayConfig,
  hasLegacyAttempts,
  plannerState,
  hydrated,
  loadError,
  saveError,
  canUndo,
  onRetryLoad,
  onRetrySave,
  onBeginPreparation,
  onUpdatePreferences,
  onMoveTask,
  onBulkMoveTasks,
  onMoveDayTasks,
  onTogglePin,
  onMoveUnfinishedForward,
  onRestoreGeneratedPlan,
  onSetDayOverride,
  onClearDayOverride,
  onUpdateWeekdayMinutes,
  onUpdateBudget,
  onPauseCycle,
  onResumeCycle,
  onExtendCycle,
  onCompleteCycle,
  onSetMilestoneDate,
  onToggleTaskStatus,
  onToggleExtraWork,
  onApplyRecoveryOption,
  onUndo,
}: PlannerWorkspaceProps) {
  const [viewMode, setViewMode] = useState<CalendarViewMode>(
    plannerState.preferences.calendarView || "weekly",
  );
  const [presentationMode, setPresentationMode] = useState<PlannerPresentationMode>(
    plannerState.preferences.plannerPresentation || "agenda",
  );
  const [anchorDate, setAnchorDate] = useState(
    plannerState.preferences.plannerSelectedDate || todayKey,
  );
  const syncedHydratedRef = useRef(false);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [bulkTargetDate, setBulkTargetDate] = useState(addStudyDays(todayKey, 1));
  const [activeTab, setActiveTab] = useState<"calendar" | "availability" | "milestones">("calendar");
  const [pausePolicy, setPausePolicy] = useState<DeadlinePolicy>("extend_deadline");
  const [overrideDate, setOverrideDate] = useState(todayKey);
  const [overrideKind, setOverrideKind] = useState<DayOverrideKind>("holiday");
  const [overrideMinutes, setOverrideMinutes] = useState(0);
  const [overrideReason, setOverrideReason] = useState("");
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dayMoveTarget, setDayMoveTarget] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!hydrated || syncedHydratedRef.current) return;
    syncedHydratedRef.current = true;
    setViewMode(plannerState.preferences.calendarView || "weekly");
    setPresentationMode(plannerState.preferences.plannerPresentation || "agenda");
    if (plannerState.preferences.plannerSelectedDate) {
      setAnchorDate(plannerState.preferences.plannerSelectedDate);
    }
  }, [
    hydrated,
    plannerState.preferences.calendarView,
    plannerState.preferences.plannerPresentation,
    plannerState.preferences.plannerSelectedDate,
  ]);

  const selectRangeMode = useCallback(
    (mode: CalendarViewMode) => {
      setViewMode(mode);
      onUpdatePreferences({ calendarView: mode });
    },
    [onUpdatePreferences],
  );

  const selectPresentationMode = useCallback(
    (mode: PlannerPresentationMode) => {
      setPresentationMode(mode);
      onUpdatePreferences({ plannerPresentation: mode });
    },
    [onUpdatePreferences],
  );

  const selectAnchorDate = useCallback(
    (nextDate: string) => {
      setAnchorDate(nextDate);
      onUpdatePreferences({ plannerSelectedDate: nextDate });
    },
    [onUpdatePreferences],
  );

  const shiftAnchor = useCallback(
    (direction: -1 | 1) => {
      setAnchorDate((prev) => {
        const next = shiftPlannerDate(prev, viewMode, direction);
        onUpdatePreferences({ plannerSelectedDate: next });
        return next;
      });
    },
    [onUpdatePreferences, viewMode],
  );

  const cycle = plannerState.activeCycle;

  useEffect(() => {
    if (!hydrated || !cycle || activeTab !== "calendar") return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      let handled = true;
      if (key === "1") {
        selectPresentationMode("agenda");
      } else if (key === "2") {
        selectPresentationMode("calendar");
      } else if (key === "3") {
        selectPresentationMode("workload");
      } else if (key === "d") {
        selectRangeMode("daily");
      } else if (key === "w") {
        selectRangeMode("weekly");
      } else if (key === "m" && event.shiftKey) {
        selectRangeMode("monthly");
      } else if (event.key === "[") {
        shiftAnchor(-1);
      } else if (event.key === "]") {
        shiftAnchor(1);
      } else if (key === "t") {
        selectAnchorDate(todayKey);
      } else {
        handled = false;
      }
      if (handled) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [
    activeTab,
    cycle,
    hydrated,
    selectAnchorDate,
    selectPresentationMode,
    selectRangeMode,
    shiftAnchor,
    todayKey,
  ]);

  const visibleDays = useMemo(
    () => getPlannerVisibleDays(anchorDate, viewMode),
    [anchorDate, viewMode],
  );

  const rangeLabel = useMemo(
    () => formatPlannerRangeLabel(anchorDate, viewMode),
    [anchorDate, viewMode],
  );

  const weekSummary = useMemo(
    () => (cycle ? getWeeklyBufferSummary(cycle, anchorDate) : null),
    [anchorDate, cycle],
  );

  const milestones = useMemo(
    () => (cycle ? computeMilestones(cycle, curriculum, learningState) : null),
    [curriculum, cycle, learningState],
  );

  const paceReport = useMemo(
    () =>
      providedForecast
        ? providedForecast.pace
        : estimateSolvingPace({
            attempts,
            sessions: sessions as readonly ForecastSessionLike[],
            curriculum,
          }),
    [attempts, curriculum, providedForecast, sessions],
  );

  const forecastReport = useMemo(
    () =>
      providedForecast ??
      (cycle
        ? computeForecast({
            cycle,
            todayKey,
            pace: paceReport,
            learningState,
          })
        : null),
    [cycle, learningState, paceReport, providedForecast, todayKey],
  );

  const recoveryOptions = useMemo(
    () =>
      cycle
        ? computeRecoveryOptions({
            cycle,
            todayKey,
            pace: paceReport,
            learningState,
          })
        : [],
    [cycle, learningState, paceReport, todayKey],
  );

  if (!hydrated) {
    return (
      <div
        data-testid="planner-loading"
        className="flex h-full items-center justify-center p-8 text-sm text-ink-secondary"
      >
        Loading preparation planner...
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        data-testid="planner-error"
        className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center"
      >
        <AlertTriangle className="h-6 w-6 text-warning" aria-hidden="true" />
        <p className="text-sm font-medium text-ink-primary">{loadError}</p>
        <Button size="sm" variant="secondary" onClick={onRetryLoad}>
          Retry
        </Button>
      </div>
    );
  }

  if (!cycle) {
    return (
      <div
        data-testid="planner-empty"
        className="mx-auto flex h-full max-w-xl flex-col justify-center gap-4 p-6"
      >
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-ink-primary">Preparation Planner</h1>
          <p className="text-sm text-ink-secondary">
            Start a 90-day preparation cycle to generate a realistic calendar, track weekly buffer, and adjust around missed days.
          </p>
        </div>
        <OnboardingCard
          todayKey={todayKey}
          preferences={plannerState.preferences}
          studyPath={studyPath}
          hasLegacyAttempts={hasLegacyAttempts}
          onBeginPreparation={onBeginPreparation}
          onDismiss={() => {}}
        />
      </div>
    );
  }

  const cycleDaysRemaining = diffStudyDays(todayKey, cycle.targetEndDate);
  const isCycleAtEnd = cycleDaysRemaining <= 0 || cycle.status === "completed";

  const toggleSelectTask = (taskId: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId],
    );
  };

  const handleDropOnDay = (e: DragEvent<HTMLElement>, targetDate: string) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData("text/plain") || draggedTaskId;
    if (taskId) {
      onMoveTask(taskId, targetDate, { pin: true });
    }
    setDraggedTaskId(null);
  };

  const handleSaveOverride = () => {
    const mins = overrideKind === "holiday" || overrideKind === "rest" ? 0 : Math.max(0, overrideMinutes);
    onSetDayOverride({
      dayKey: overrideDate,
      kind: overrideKind,
      minutes: mins,
      ...(overrideReason.trim() ? { reason: overrideReason.trim() } : {}),
    });
    setOverrideReason("");
  };

  return (
    <div
      data-testid="planner-workspace"
      className="flex h-full flex-col overflow-hidden bg-background"
    >
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-3">
        <div className="flex items-center gap-2.5">
          <CalendarRange className="h-4 w-4 text-accent" aria-hidden="true" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold text-ink-primary">Preparation Planner</h1>
              <span className="rounded-control border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-ink-secondary">
                {cycle.type.replace("_", " ")}
              </span>
              <span
                data-testid="planner-cycle-status"
                className="rounded-control border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium capitalize text-ink-primary"
              >
                {cycle.status}
              </span>
            </div>
            <p className="text-[11px] text-ink-secondary tabular-nums">
              {cycle.startDate} to {cycle.targetEndDate}
              {cycle.targetEndDate !== cycle.originalEndDate && (
                <span className="ml-1.5 text-ink-muted">(original: {cycle.originalEndDate})</span>
              )}
              {plannerState.archivedCycles.length > 0 && (
                <span className="ml-1.5 text-ink-muted">
                  · {plannerState.archivedCycles.length} archived
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            data-testid="planner-undo-button"
            disabled={!canUndo}
            onClick={onUndo}
          >
            <Undo2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            Undo
          </Button>
          <Button
            size="sm"
            variant="secondary"
            data-testid="planner-move-unfinished"
            onClick={() => onMoveUnfinishedForward(todayKey)}
          >
            <MoveRight className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            Move unfinished
          </Button>
          <Button
            size="sm"
            variant="secondary"
            data-testid="planner-restore-plan"
            onClick={onRestoreGeneratedPlan}
          >
            <RotateCcw className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            Restore plan
          </Button>
          {cycle.status === "paused" ? (
            <Button
              size="sm"
              data-testid="planner-resume-button"
              onClick={() => onResumeCycle(todayKey)}
            >
              <PlayCircle className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Resume
            </Button>
          ) : (
            <div className="flex items-center gap-1">
              <select
                aria-label="Pause deadline policy"
                data-testid="planner-pause-policy"
                value={pausePolicy}
                onChange={(e) => setPausePolicy(e.target.value as DeadlinePolicy)}
                className="h-8 rounded-control border border-border bg-surface-elevated px-2 text-[11px] text-ink-primary"
              >
                <option value="extend_deadline">Extend deadline</option>
                <option value="keep_deadline">Keep deadline</option>
              </select>
              <Button
                size="sm"
                variant="secondary"
                data-testid="planner-pause-button"
                onClick={() => onPauseCycle(todayKey, pausePolicy, "Paused from planner")}
              >
                <PauseCircle className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                Pause
              </Button>
            </div>
          )}
        </div>
      </header>

      {saveError && (
        <div
          role="alert"
          data-testid="planner-save-error"
          className="flex items-center justify-between gap-2 border-b border-warning/40 bg-warning/10 px-5 py-2 text-xs text-ink-primary"
        >
          <span>{saveError}</span>
          <Button size="sm" variant="secondary" onClick={onRetrySave}>
            Retry save
          </Button>
        </div>
      )}

      {isCycleAtEnd && (
        <div
          data-testid="planner-cycle-end-banner"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-5 py-2.5 text-xs"
        >
          <span className="font-medium text-ink-primary">
            Cycle reached its target end date. Choose how to continue:
          </span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => onExtendCycle(30)}>
              Extend 30d
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onCompleteCycle("another_pass")}>
              Start another pass
            </Button>
            <Button size="sm" onClick={() => onCompleteCycle("maintenance")}>
              Maintenance mode
            </Button>
          </div>
        </div>
      )}

      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-5 py-2">
        <div className="flex items-center gap-1" role="tablist" aria-label="Planner sections">
          {(
            [
              { id: "calendar", label: "Calendar", icon: CalendarRange },
              { id: "availability", label: "Availability & Budget", icon: SlidersHorizontal },
              { id: "milestones", label: "Milestones (6 / 25)", icon: Target },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              data-testid={`planner-tab-${id}`}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-control px-2.5 py-1 text-xs font-medium transition-colors motion-reduce:transition-none ${
                activeTab === id
                  ? "bg-surface text-ink-primary shadow-sm ring-1 ring-border"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {activeTab === "calendar" && (
          <div className="flex flex-wrap items-center gap-2">
            {/* Presentation switcher: Agenda / Calendar / Workload */}
            <div
              role="group"
              aria-label="Planner presentation"
              className="flex items-center rounded-control border border-border bg-surface p-0.5"
            >
              {(
                [
                  { id: "agenda", label: "Agenda", shortcut: "1" },
                  { id: "calendar", label: "Calendar", shortcut: "2" },
                  { id: "workload", label: "Workload", shortcut: "3" },
                ] as const
              ).map(({ id, label, shortcut }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={presentationMode === id}
                  title={`${label} (${shortcut})`}
                  data-testid={`planner-presentation-${id}`}
                  onClick={() => selectPresentationMode(id)}
                  className={`rounded-control px-2 py-0.5 text-[11px] font-medium ${
                    presentationMode === id
                      ? "bg-accent text-accent-foreground"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Independent date range switcher: Day / Week / Month */}
            <div
              role="group"
              aria-label="Date range"
              className="flex items-center rounded-control border border-border bg-surface p-0.5"
            >
              {(
                [
                  { id: "daily", label: "Day", shortcut: "D" },
                  { id: "weekly", label: "Week", shortcut: "W" },
                  { id: "monthly", label: "Month", shortcut: "Shift+M" },
                ] as const
              ).map(({ id, label, shortcut }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={viewMode === id}
                  title={`${label} (${shortcut})`}
                  data-testid={`planner-view-${id}`}
                  onClick={() => selectRangeMode(id)}
                  className={`rounded-control px-2 py-0.5 text-[11px] font-medium ${
                    viewMode === id
                      ? "bg-accent text-accent-foreground"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <Button size="sm" variant="secondary" onClick={() => shiftAnchor(-1)} aria-label="Previous period">
                <ArrowLeft className="h-3.5 w-3.5" />
              </Button>
              <Button size="sm" variant="secondary" onClick={() => selectAnchorDate(todayKey)}>
                Today
              </Button>
              <Button size="sm" variant="secondary" onClick={() => shiftAnchor(1)} aria-label="Next period">
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
              <span
                data-testid="planner-range-label"
                className="ml-1 font-mono text-[11px] font-medium text-ink-primary tabular-nums"
              >
                {rangeLabel}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-auto p-2 sm:p-4">
        {activeTab === "calendar" && (
          <div className="space-y-2">
            {forecastReport && (
              <ForecastPanel
                forecast={forecastReport}
                recoveryOptions={recoveryOptions}
                onApplyRecoveryOption={(option) => onApplyRecoveryOption?.(option)}
              />
            )}
            {weekSummary && (
              <div
                data-testid="planner-weekly-buffer"
                className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-card border border-border bg-surface px-4 py-2.5 text-xs tabular-nums"
              >
                <span className="font-medium text-ink-primary">
                  Week {weekSummary.weekStartKey} – {weekSummary.weekEndKey}
                </span>
                <span className="text-ink-secondary">
                  Gross: <strong className="text-ink-primary">{weekSummary.grossMinutes}m</strong>
                </span>
                <span className="text-ink-secondary">
                  Buffer ({weekSummary.bufferPercent}%):{" "}
                  <strong className="text-ink-primary">{weekSummary.bufferMinutes}m</strong>
                </span>
                <span className="text-ink-secondary">
                  Scheduled: <strong className="text-ink-primary">{weekSummary.scheduledMinutes}m</strong> /{" "}
                  {weekSummary.netSchedulableMinutes}m net
                </span>
                {weekSummary.scheduledMockMinutes > 0 && (
                  <span className="text-accent">
                    Mocks: <strong>{weekSummary.scheduledMockMinutes}m</strong>
                  </span>
                )}
                {weekSummary.overloaded && (
                  <span className="inline-flex items-center gap-1 text-warning font-medium">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    Weekly buffer exceeded
                  </span>
                )}
              </div>
            )}

            {selectedTaskIds.length > 0 && (
              <div
                data-testid="planner-bulk-bar"
                className="flex flex-wrap items-center gap-2 rounded-card border border-accent/40 bg-accent/5 px-4 py-2 text-xs"
              >
                <span className="font-medium text-ink-primary">
                  {selectedTaskIds.length} selected
                </span>
                <input
                  type="date"
                  value={bulkTargetDate}
                  onChange={(e) => setBulkTargetDate(e.target.value)}
                  className="rounded-control border border-border bg-surface px-2 py-1 text-xs tabular-nums"
                />
                <Button
                  size="sm"
                  onClick={() => {
                    onBulkMoveTasks(selectedTaskIds, bulkTargetDate, { pin: true });
                    setSelectedTaskIds([]);
                  }}
                >
                  Move selected
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setSelectedTaskIds([])}>
                  Clear
                </Button>
              </div>
            )}

            {presentationMode === "agenda" ? (
              <WeeklyAgendaDesk
                todayKey={todayKey}
                selectedDayKey={anchorDate}
                rangeMode={viewMode}
                daySummaries={(viewMode === "monthly"
                  ? visibleDays.filter((dayKey) => isSameMonth(dayKey, anchorDate))
                  : visibleDays
                ).map((dayKey) =>
                  computeDaySummary({ cycle, dayKey, sessions, minutesByDay, nowMs, studyDayConfig })
                )}
                selectedTaskIds={selectedTaskIds}
                dayMoveTarget={dayMoveTarget}
                onSelectDay={selectAnchorDate}
                onToggleSelectTask={toggleSelectTask}
                onToggleSelectGroup={(ids) => setSelectedTaskIds((prev) =>
                  ids.every((id) => prev.includes(id))
                    ? prev.filter((id) => !ids.includes(id))
                    : [...new Set([...prev, ...ids])]
                )}
                onDragStartTask={(event, id) => {
                  setDraggedTaskId(id);
                  event.dataTransfer.setData("text/plain", id);
                }}
                onDropOnDay={handleDropOnDay}
                onToggleTaskStatus={onToggleTaskStatus}
                onTogglePin={onTogglePin}
                onMoveTask={onMoveTask}
                onDayMoveTargetChange={(day, target) =>
                  setDayMoveTarget((prev) => ({ ...prev, [day]: target }))
                }
                onMoveDayTasks={onMoveDayTasks}
              />
            ) : presentationMode === "workload" ? (
              <PlannerWorkloadView
                todayKey={todayKey}
                selectedDayKey={anchorDate}
                rangeMode={viewMode}
                daySummaries={visibleDays.map((dayKey) =>
                  computeDaySummary({ cycle, dayKey, sessions, minutesByDay, nowMs, studyDayConfig })
                )}
                onSelectDay={selectAnchorDate}
                onDropOnDay={handleDropOnDay}
              />
            ) : (
            <div data-testid="planner-calendar-view" className="space-y-1.5">
              {viewMode !== "daily" && (
                <div className="hidden grid-cols-7 gap-2 px-1 text-[10px] font-semibold uppercase tracking-wide text-ink-muted xl:grid">
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                    <span key={day}>{day}</span>
                  ))}
                </div>
              )}
            <div className={viewMode === "daily"
              ? "grid grid-cols-1 gap-3"
              : "grid grid-cols-2 gap-2 md:grid-cols-5 xl:grid-cols-7"
            }>
              {visibleDays.map((dayKey) => {
                const summary = computeDaySummary({ cycle, dayKey, sessions, minutesByDay, nowMs, studyDayConfig });
                const isToday = dayKey === todayKey;
                const isSelected = dayKey === anchorDate;
                const inCurrentMonth = viewMode !== "monthly" || isSameMonth(dayKey, anchorDate);

                return (
                  <div
                    key={dayKey}
                    data-testid={`planner-day-${dayKey}`}
                    data-selected={isSelected ? "true" : "false"}
                    data-rest={
                      !summary.isPaused &&
                      summary.capacityMinutes === 0 &&
                      summary.scheduledTotalMinutes === 0
                        ? "true"
                        : "false"
                    }
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleDropOnDay(e, dayKey)}
                    className={`flex min-h-[140px] flex-col rounded-card border bg-surface p-2.5 transition-colors ${
                      isSelected
                        ? "border-status-due ring-1 ring-status-due/40"
                        : isToday
                          ? "border-accent ring-1 ring-accent/30"
                          : "border-border"
                    } ${!inCurrentMonth ? "opacity-55" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-1 border-b border-border pb-1.5">
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => selectAnchorDate(dayKey)}
                        className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-ink-primary"
                      >
                        <div className="flex items-center gap-1">
                          <span className={`text-[11px] font-semibold tabular-nums ${
                            isSelected ? "text-status-due" : "text-ink-primary"
                          }`}>
                            {dayKey.slice(5)}
                          </span>
                          {isToday && (
                            <span className="rounded bg-accent/15 px-1 text-[9px] font-semibold text-accent">
                              TODAY
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-ink-muted tabular-nums">
                          {summary.isPaused
                            ? "Paused"
                            : summary.override
                              ? summary.override.kind
                              : `P${summary.phase} ${PHASE_LABELS[summary.phase].split(" ")[0]}`}
                          {" · "}
                          {summary.scheduledTotalMinutes}/{summary.capacityMinutes}m
                        </span>
                      </button>
                      {summary.overloaded && (
                        <AlertTriangle
                          className="h-3.5 w-3.5 shrink-0 text-warning"
                          aria-label={`Overloaded by ${summary.overflowMinutes} minutes`}
                        />
                      )}
                    </div>

                    {summary.completedSessionMinutes > 0 && (
                      <div className="mt-1 text-[10px] text-success tabular-nums">
                        Completed: {summary.completedSessionMinutes}m
                      </div>
                    )}

                    <div className="mt-1.5 flex-1 space-y-1.5">
                      {summary.mockSlots.map((slot) => (
                        <div
                          key={slot.id}
                          data-testid={`planner-mock-slot-${String(slot.pairOrder).padStart(2, "0")}`}
                          className="rounded-control border border-accent/40 bg-accent/10 px-2 py-1 text-[11px]"
                        >
                          <div className="flex items-center justify-between gap-1 font-medium text-ink-primary tabular-nums">
                            <span className="inline-flex items-center gap-1 truncate">
                              <Timer className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
                              {slot.label}
                            </span>
                            <span className="shrink-0 text-[10px] text-accent">
                              {slot.durationMinutes}m
                            </span>
                          </div>
                          <div className="mt-0.5 text-[10px] text-ink-muted tabular-nums">
                            {slot.pinned ? "Pinned" : slot.status} · {summary.effectiveNewSolvingMinutes}m new left
                          </div>
                        </div>
                      ))}
                      {summary.tasks.length === 0 && summary.mockSlots.length === 0 ? (
                        <p className="py-2 text-[10px] text-ink-muted">
                          {summary.capacityMinutes === 0 ? "Rest / unavailable" : "No tasks scheduled"}
                        </p>
                      ) : (
                        summary.tasks.map((task: PlannedTask) => (
                          <div
                            key={task.id}
                            draggable
                            onDragStart={(e) => {
                              setDraggedTaskId(task.id);
                              e.dataTransfer.setData("text/plain", task.id);
                            }}
                            data-testid={`planner-task-${task.id}`}
                            className={`rounded-control border px-2 py-1.5 text-[11px] ${
                              task.status === "completed"
                                ? "border-border bg-surface-subtle opacity-70"
                                : "border-border bg-surface-elevated"
                            }`}
                          >
                            <div className="flex items-start gap-1.5">
                              <input
                                type="checkbox"
                                aria-label={`Select ${task.title}`}
                                checked={selectedTaskIds.includes(task.id)}
                                onChange={() => toggleSelectTask(task.id)}
                                className="mt-0.5"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="truncate font-medium text-ink-primary">
                                  #{task.practiceNumber} {task.title}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-ink-muted tabular-nums">
                                  <span>{task.difficulty}</span>
                                  <span>{task.estimateMinutes}m</span>
                                  {task.isDelayedReturn && (
                                    <span className="rounded bg-accent/15 px-1 text-accent">
                                      Return #101
                                    </span>
                                  )}
                                  {task.pinned && (
                                    <span className="rounded bg-surface-subtle px-1 text-ink-secondary">
                                      Pinned {task.pinnedDate}
                                    </span>
                                  )}
                                  {task.originalDueDate && (
                                    <span className="rounded bg-surface-subtle px-1 text-ink-muted">
                                      Orig due {task.originalDueDate}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="mt-1 flex items-center justify-end gap-1">
                              <button
                                type="button"
                                aria-label={task.status === "completed" ? "Mark pending" : "Mark completed"}
                                onClick={() => onToggleTaskStatus(task.id)}
                                className="rounded p-0.5 text-ink-muted hover:text-success"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                aria-label={task.pinned ? "Unpin task" : "Pin task"}
                                data-testid={`pin-task-${task.id}`}
                                onClick={() => onTogglePin(task.id)}
                                className="rounded p-0.5 text-ink-muted hover:text-accent"
                              >
                                {task.pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
                              </button>
                              <button
                                type="button"
                                aria-label={`Move ${task.title} to previous day`}
                                onClick={() => onMoveTask(task.id, addStudyDays(dayKey, -1), { pin: true })}
                                className="rounded p-0.5 text-ink-muted hover:text-ink-primary"
                              >
                                <ArrowLeft className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Move ${task.title} to next day`}
                                onClick={() => onMoveTask(task.id, addStudyDays(dayKey, 1), { pin: true })}
                                className="rounded p-0.5 text-ink-muted hover:text-ink-primary"
                              >
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {summary.tasks.length > 0 && viewMode !== "monthly" && (
                      <div className="mt-2 flex items-center gap-1 border-t border-border pt-1.5">
                        <input
                          type="date"
                          aria-label={`Move all tasks from ${dayKey} to date`}
                          value={dayMoveTarget[dayKey] ?? addStudyDays(dayKey, 1)}
                          onChange={(e) =>
                            setDayMoveTarget((prev) => ({ ...prev, [dayKey]: e.target.value }))
                          }
                          className="min-w-0 flex-1 rounded-control border border-border bg-surface-elevated px-1 py-0.5 text-[10px] tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onMoveDayTasks(dayKey, dayMoveTarget[dayKey] ?? addStudyDays(dayKey, 1), {
                              pin: true,
                            })
                          }
                          className="rounded-control border border-border px-1.5 py-0.5 text-[10px] text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                        >
                          Move day
                        </button>
                      </div>
                    )}

                    {summary.isDayComplete && viewMode === "daily" && (
                      <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-xs">
                        <span className="text-ink-secondary">Day complete</span>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => onToggleExtraWork(dayKey)}
                        >
                          {summary.extraWorkOptedIn ? "Disable extra work" : "Add optional extra work"}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            </div>
            )}
          </div>
        )}

        {activeTab === "availability" && (
          <div className="mx-auto max-w-3xl space-y-5">
            <section className="rounded-card border border-border bg-surface p-4 space-y-3">
              <h2 className="text-sm font-semibold text-ink-primary">Daily budget & buffer</h2>
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <label className="space-y-1">
                  <span className="text-ink-secondary">Revision (min)</span>
                  <input
                    type="number"
                    min={0}
                    max={600}
                    value={cycle.budget.revisionMinutes}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      onUpdateBudget({
                        revisionMinutes: val,
                        dailyBudgetMinutes: val + cycle.budget.newSolvingMinutes + cycle.budget.reflectionMinutes,
                      });
                    }}
                    className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-ink-secondary">New solving (min)</span>
                  <input
                    type="number"
                    min={0}
                    max={600}
                    value={cycle.budget.newSolvingMinutes}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      onUpdateBudget({
                        newSolvingMinutes: val,
                        dailyBudgetMinutes: cycle.budget.revisionMinutes + val + cycle.budget.reflectionMinutes,
                      });
                    }}
                    className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-ink-secondary">Reflection (min)</span>
                  <input
                    type="number"
                    min={0}
                    max={240}
                    value={cycle.budget.reflectionMinutes}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      onUpdateBudget({
                        reflectionMinutes: val,
                        dailyBudgetMinutes: cycle.budget.revisionMinutes + cycle.budget.newSolvingMinutes + val,
                      });
                    }}
                    className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-ink-secondary">Weekly buffer (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={cycle.budget.weeklyBufferPercent}
                    onChange={(e) =>
                      onUpdateBudget({
                        weeklyBufferPercent: Math.max(0, Math.min(40, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 tabular-nums"
                  />
                </label>
              </div>
              <p className="text-[11px] text-ink-muted">
                Easy/Medium/Hard tasks estimate at 20/40/60 minutes including 5/10/15 minutes of reflection counted once. Protected new solving target: {cycle.budget.protectedNewSolvingMinutes}m.
              </p>
            </section>

            <section className="rounded-card border border-border bg-surface p-4 space-y-3">
              <h2 className="text-sm font-semibold text-ink-primary">Weekday availability (minutes)</h2>
              <div className="grid grid-cols-7 gap-2 text-xs">
                {WEEKDAY_LABELS.map((label, idx) => (
                  <label key={label} className="space-y-1 text-center">
                    <span className="block text-ink-secondary">{label}</span>
                    <input
                      type="number"
                      min={0}
                      max={720}
                      data-testid={`weekday-minutes-${label.toLowerCase()}`}
                      value={cycle.weekdayMinutes[idx] ?? 240}
                      onChange={(e) => {
                        const next = [...cycle.weekdayMinutes];
                        next[idx] = Math.max(0, Math.min(720, Number(e.target.value) || 0));
                        onUpdateWeekdayMinutes(next);
                      }}
                      className="w-full rounded-control border border-border bg-surface-elevated px-1.5 py-1 text-center tabular-nums"
                    />
                  </label>
                ))}
              </div>
            </section>

            <section className="rounded-card border border-border bg-surface p-4 space-y-3">
              <h2 className="text-sm font-semibold text-ink-primary">Date overrides (holidays, rest, extra time)</h2>
              <div className="flex flex-wrap items-end gap-2 text-xs">
                <label className="space-y-1">
                  <span className="block text-ink-secondary">Date</span>
                  <input
                    type="date"
                    value={overrideDate}
                    onChange={(e) => setOverrideDate(e.target.value)}
                    className="rounded-control border border-border bg-surface-elevated px-2 py-1 tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-ink-secondary">Kind</span>
                  <select
                    value={overrideKind}
                    onChange={(e) => setOverrideKind(e.target.value as DayOverrideKind)}
                    className="rounded-control border border-border bg-surface-elevated px-2 py-1"
                  >
                    <option value="holiday">Holiday (0m)</option>
                    <option value="rest">Rest day (0m)</option>
                    <option value="extra_time">Extra time</option>
                    <option value="custom">Custom minutes</option>
                  </select>
                </label>
                {(overrideKind === "extra_time" || overrideKind === "custom") && (
                  <label className="space-y-1">
                    <span className="block text-ink-secondary">Minutes</span>
                    <input
                      type="number"
                      min={0}
                      max={720}
                      value={overrideMinutes}
                      onChange={(e) => setOverrideMinutes(Math.max(0, Number(e.target.value) || 0))}
                      className="w-24 rounded-control border border-border bg-surface-elevated px-2 py-1 tabular-nums"
                    />
                  </label>
                )}
                <label className="flex-1 space-y-1">
                  <span className="block text-ink-secondary">Reason</span>
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Optional note"
                    className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1"
                  />
                </label>
                <Button size="sm" onClick={handleSaveOverride}>
                  Save override
                </Button>
              </div>

              {Object.values(cycle.dayOverrides).length > 0 && (
                <div className="divide-y divide-border rounded-control border border-border text-xs">
                  {Object.values(cycle.dayOverrides).map((ov) => (
                    <div key={ov.dayKey} className="flex items-center justify-between px-3 py-1.5">
                      <span className="tabular-nums text-ink-primary">
                        {ov.dayKey} · <span className="capitalize">{ov.kind.replace("_", " ")}</span> ({ov.minutes}m)
                        {ov.reason ? ` — ${ov.reason}` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => onClearDayOverride(ov.dayKey)}
                        className="text-ink-muted hover:text-ink-primary"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-card border border-border bg-surface p-4 space-y-2 text-xs">
              <h2 className="text-sm font-semibold text-ink-primary">Default landing page</h2>
              <select
                data-testid="planner-landing-page-select"
                value={plannerState.preferences.defaultLandingPage}
                onChange={(e) =>
                  onUpdatePreferences({ defaultLandingPage: e.target.value as LandingPageId })
                }
                className="rounded-control border border-border bg-surface-elevated px-2.5 py-1.5 text-ink-primary"
              >
                <option value="today">Today</option>
                <option value="planner">Planner</option>
                <option value="roadmap">Roadmap</option>
                <option value="problems">All Problems</option>
                <option value="revision">Revision</option>
                <option value="knowledge">Knowledge Base</option>
                <option value="mistakes">Mistake Journal</option>
              </select>
            </section>
          </div>
        )}

        {activeTab === "milestones" && milestones && (
          <div className="mx-auto max-w-4xl space-y-6">
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-ink-primary">
                Regions ({milestones.regions.length})
              </h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {milestones.regions.map((row) => (
                  <div
                    key={row.id}
                    data-testid={`milestone-region-${row.id}`}
                    className="rounded-card border border-border bg-surface p-3 text-xs"
                  >
                    <div className="font-semibold text-ink-primary">{row.label}</div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-ink-secondary tabular-nums">
                      <span>Covered: {row.coveredCount}/{row.totalCount}</span>
                      <span>Mastered: {row.masteredCount}/{row.totalCount}</span>
                    </div>
                    <label className="mt-2 block text-[10px] text-ink-muted">
                      Target date
                      <input
                        type="date"
                        value={row.targetDate ?? ""}
                        onChange={(e) =>
                          onSetMilestoneDate({
                            kind: "region",
                            refId: row.id,
                            label: row.label,
                            targetDate: e.target.value,
                          })
                        }
                        className="mt-0.5 w-full rounded-control border border-border bg-surface-elevated px-1.5 py-0.5 text-[11px] tabular-nums text-ink-primary"
                      />
                    </label>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-ink-primary">
                Topics ({milestones.topics.length})
              </h2>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {milestones.topics.map((row) => (
                  <div
                    key={row.id}
                    className="rounded-card border border-border bg-surface p-2.5 text-xs"
                  >
                    <div className="truncate font-medium text-ink-primary">{row.label}</div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-ink-secondary tabular-nums">
                      <span>Covered: {row.coveredCount}/{row.totalCount}</span>
                      <span>Mastered: {row.masteredCount}/{row.totalCount}</span>
                    </div>
                    <input
                      type="date"
                      aria-label={`Target date for ${row.label}`}
                      value={row.targetDate ?? ""}
                      onChange={(e) =>
                        onSetMilestoneDate({
                          kind: "topic",
                          refId: row.id,
                          label: row.label,
                          targetDate: e.target.value,
                        })
                      }
                      className="mt-1.5 w-full rounded-control border border-border bg-surface-elevated px-1.5 py-0.5 text-[10px] tabular-nums text-ink-primary"
                    />
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
