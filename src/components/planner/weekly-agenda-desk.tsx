"use client";

import type { DragEvent } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Pin,
  PinOff,
  Timer,
} from "lucide-react";
import { addStudyDays } from "@/lib/learning/study-day";
import {
  computeDayWorkloadBar,
  computeWeekScaleMinutes,
  formatExactDuration,
  formatLongDayLabel,
  formatShortDayLabel,
  groupDayTasks,
  type WorkloadSegmentKind,
} from "@/lib/planner/agenda";
import type { DaySummary } from "@/lib/planner/plan-engine";
import type { CalendarViewMode, PlannedTask } from "@/lib/planner/types";

const SEGMENT_COLORS: Record<WorkloadSegmentKind, string> = {
  review: "bg-status-due",
  practice: "bg-status-optimal",
  reflection: "bg-status-assisted",
  mock: "bg-accent",
};

const GROUP_DOT_COLORS: Record<PlannedTask["kind"], string> = {
  revision: "bg-status-due",
  new: "bg-status-optimal",
  reflection: "bg-status-assisted",
};

const PHASE_LABELS: Record<1 | 2 | 3, string> = {
  1: "Foundations",
  2: "Advanced",
  3: "Readiness",
};

interface WeeklyAgendaDeskProps {
  todayKey: string;
  selectedDayKey: string;
  rangeMode?: CalendarViewMode;
  daySummaries: readonly DaySummary[];
  selectedTaskIds: readonly string[];
  dayMoveTarget: Record<string, string>;
  onSelectDay: (dayKey: string) => void;
  onToggleSelectTask: (taskId: string) => void;
  onToggleSelectGroup: (taskIds: readonly string[]) => void;
  onDragStartTask: (e: DragEvent<HTMLDivElement>, taskId: string) => void;
  onDropOnDay: (e: DragEvent<HTMLElement>, dayKey: string) => void;
  onToggleTaskStatus: (taskId: string) => void;
  onTogglePin: (taskId: string) => void;
  onMoveTask: (taskId: string, targetDate: string, options?: { pin?: boolean }) => void;
  onDayMoveTargetChange: (dayKey: string, targetDate: string) => void;
  onMoveDayTasks: (fromDate: string, toDate: string, options?: { pin?: boolean }) => void;
}

export function WeeklyAgendaDesk({
  todayKey,
  selectedDayKey,
  rangeMode = "weekly",
  daySummaries,
  selectedTaskIds,
  dayMoveTarget,
  onSelectDay,
  onToggleSelectTask,
  onToggleSelectGroup,
  onDragStartTask,
  onDropOnDay,
  onToggleTaskStatus,
  onTogglePin,
  onMoveTask,
  onDayMoveTargetChange,
  onMoveDayTasks,
}: WeeklyAgendaDeskProps) {
  if (!daySummaries.length) return null;
  const scaleMinutes = computeWeekScaleMinutes(daySummaries);
  const bars = daySummaries.map((summary) => computeDayWorkloadBar(summary, scaleMinutes));
  const selectedSummary =
    daySummaries.find((s) => s.dayKey === selectedDayKey) ?? daySummaries[0]!;
  const selectedBar =
    bars.find((b) => b.dayKey === selectedSummary.dayKey) ?? bars[0]!;
  const taskGroups = groupDayTasks(selectedSummary.tasks);

  const studyDayCount = bars.filter((b) => !b.isRest && !b.isPaused).length;
  const restDayCount = bars.filter((b) => b.isRest).length;

  return (
    <div
      data-testid="planner-weekly-agenda"
      className="overflow-hidden rounded-card border border-border bg-surface"
    >
      {/* Compact legend strip */}
      <div
        data-testid="planner-workload-legend"
        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border bg-surface-elevated/40 px-4 py-2 text-[11px] text-ink-secondary"
      >
        <div className="flex flex-wrap items-center gap-3.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-[2px] bg-status-due" aria-hidden="true" />
            Review
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-[2px] bg-status-optimal" aria-hidden="true" />
            Practice
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-[2px] bg-status-assisted" aria-hidden="true" />
            Reflection
          </span>
          {bars.some((bar) => bar.mockMinutes > 0) && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-[2px] bg-accent" aria-hidden="true" />
              Mock
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-[1.5px] bg-ink-primary/80" aria-hidden="true" />
            Daily budget
          </span>
        </div>
        <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
          {studyDayCount} study {studyDayCount === 1 ? "day" : "days"}
          {restDayCount > 0 ? ` · ${restDayCount} rest` : ""}
        </span>
      </div>

      {/* Scheduling desk B: compact weekday workload rows left, prominent selected-day tasks right */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(300px,360px)_1fr]">
        {/* Left: Compact weekday workload rows (48px height, within 44-52px spec) */}
        <aside
          aria-label="Weekly workload"
          className="border-b border-border bg-canvas/35 lg:border-r lg:border-b-0"
        >
          <div className="flex items-center justify-between border-b border-border px-3.5 py-2">
            <h2 className="text-xs font-semibold text-ink-primary">
              {rangeMode === "daily"
                ? "Daily workload"
                : rangeMode === "monthly"
                  ? "Monthly workload"
                  : "Weekly workload"}
            </h2>
            <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
              {formatExactDuration(
                bars.reduce((sum, bar) => sum + bar.totalMinutes, 0),
              )}{" "}
              planned
            </span>
          </div>

          <div
            role="list"
            aria-label="Weekday workload rows"
            className={rangeMode === "monthly" ? "max-h-[480px] overflow-y-auto" : ""}
          >
            {daySummaries.map((summary, idx) => {
              const bar = bars[idx]!;
              const isSelected = summary.dayKey === selectedSummary.dayKey;
              const isToday = summary.dayKey === todayKey;

              return (
                <div
                  key={summary.dayKey}
                  role="listitem"
                  data-testid={`planner-day-${summary.dayKey}`}
                  data-selected={isSelected ? "true" : "false"}
                  data-overloaded={bar.overloaded ? "true" : "false"}
                  data-rest={bar.isRest ? "true" : "false"}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => onDropOnDay(e, summary.dayKey)}
                  className={`flex h-12 items-center border-b border-border/80 transition-colors last:border-b-0 ${
                    isSelected
                      ? "bg-surface-elevated/80 shadow-[inset_2px_0_0_var(--color-status-due)]"
                      : "hover:bg-surface-elevated/40"
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectDay(summary.dayKey)}
                    className="flex h-full w-full items-center gap-3 px-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ink-primary"
                  >
                    <div className="w-[68px] shrink-0">
                      <div className="flex items-center gap-1">
                        <span
                          className={`text-xs font-medium tabular-nums ${
                            isSelected ? "text-status-due" : "text-ink-primary"
                          }`}
                        >
                          {formatShortDayLabel(summary.dayKey)}
                        </span>
                        {isToday && (
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-status-due"
                            title="Today"
                            aria-label="Today"
                          />
                        )}
                      </div>
                    </div>

                    {/* Workload bar with budget marker */}
                    <div
                      data-testid={`workload-bar-${summary.dayKey}`}
                      className="relative flex h-2.5 flex-1 items-center rounded-[2px] bg-surface-elevated"
                      role="img"
                      aria-label={
                        bar.isRest
                          ? "Planned rest"
                          : `${formatExactDuration(bar.totalMinutes)} planned of ${formatExactDuration(bar.capacityMinutes)} budget`
                      }
                    >
                      <div className="flex h-full w-full overflow-hidden rounded-[2px]">
                        {bar.segments.map((segment) => (
                          <span
                            key={segment.kind}
                            data-segment={segment.kind}
                            style={{ width: `${segment.widthPercent}%` }}
                            className={`h-full ${SEGMENT_COLORS[segment.kind]} border-r border-canvas/50 last:border-r-0`}
                            title={`${segment.kind}: ${formatExactDuration(segment.minutes)}`}
                          />
                        ))}
                      </div>
                      {bar.budgetMarkerPercent !== null && (
                        <span
                          data-testid={`workload-budget-marker-${summary.dayKey}`}
                          style={{ left: `${bar.budgetMarkerPercent}%` }}
                          className="pointer-events-none absolute -top-1 -bottom-1 w-[1.5px] -translate-x-1/2 bg-ink-primary/85"
                          title={`Daily budget: ${formatExactDuration(bar.capacityMinutes)}`}
                        />
                      )}
                    </div>

                    {/* Exact duration / rest / overload indicator */}
                    <div className="w-[66px] shrink-0 text-right font-mono text-[11px] tabular-nums">
                      {bar.isPaused ? (
                        <span className="text-ink-secondary">Paused</span>
                      ) : bar.isRest ? (
                        <span className="text-ink-secondary">Rest</span>
                      ) : (
                        <span
                          className={
                            bar.overloaded
                              ? "font-semibold text-status-overdue"
                              : "text-ink-primary"
                          }
                        >
                          {formatExactDuration(bar.totalMinutes)}
                        </span>
                      )}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right: Prominent selected-day tasks */}
        <section
          aria-label={`Tasks for ${formatLongDayLabel(selectedSummary.dayKey)}`}
          data-testid="planner-selected-day-panel"
          className="flex min-w-0 flex-col bg-surface"
        >
          {/* Compact selected-day header (no excess heading gap) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-ink-primary">
                  {formatLongDayLabel(selectedSummary.dayKey)}
                </h2>
                {selectedSummary.dayKey === todayKey && (
                  <span className="rounded bg-status-due/15 px-1.5 py-0.5 text-[10px] font-semibold text-status-due">
                    TODAY
                  </span>
                )}
                <span className="rounded border border-border bg-surface-elevated/60 px-1.5 py-0.5 text-[10px] text-ink-secondary">
                  {selectedBar.isPaused
                    ? "Paused"
                    : selectedSummary.override
                      ? selectedSummary.override.kind
                      : `P${selectedSummary.phase} ${PHASE_LABELS[selectedSummary.phase]}`}
                </span>
                {selectedBar.overloaded && (
                  <span
                    data-testid="selected-day-overload-badge"
                    className="inline-flex items-center gap-1 rounded bg-status-overdue/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-status-overdue tabular-nums"
                  >
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    +{formatExactDuration(selectedBar.overflowMinutes)} over
                  </span>
                )}
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-ink-secondary tabular-nums">
                {selectedSummary.tasks.length}{" "}
                {selectedSummary.tasks.length === 1 ? "task" : "tasks"}
                {selectedSummary.mockSlots.length > 0
                  ? ` · ${selectedSummary.mockSlots.length} mock`
                  : ""}
                {" · "}
                {formatExactDuration(selectedBar.totalMinutes)} /{" "}
                {selectedBar.isRest ? "Rest" : formatExactDuration(selectedBar.capacityMinutes)}
                {selectedSummary.completedSessionMinutes > 0 && (
                  <span className="ml-2 text-success">
                    · Completed {formatExactDuration(selectedSummary.completedSessionMinutes)}
                  </span>
                )}
              </p>
            </div>

            {selectedSummary.tasks.length > 0 && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  aria-label={`Move all tasks from ${selectedSummary.dayKey} to date`}
                  value={
                    dayMoveTarget[selectedSummary.dayKey] ??
                    addStudyDays(selectedSummary.dayKey, 1)
                  }
                  onChange={(e) =>
                    onDayMoveTargetChange(selectedSummary.dayKey, e.target.value)
                  }
                  className="h-7 rounded-control border border-border bg-surface-elevated px-2 font-mono text-[11px] text-ink-primary tabular-nums"
                />
                <button
                  type="button"
                  onClick={() =>
                    onMoveDayTasks(
                      selectedSummary.dayKey,
                      dayMoveTarget[selectedSummary.dayKey] ??
                        addStudyDays(selectedSummary.dayKey, 1),
                      { pin: true },
                    )
                  }
                  className="h-7 rounded-control border border-border bg-surface-elevated px-2 text-[11px] font-medium text-ink-primary hover:bg-surface-elevated/80"
                >
                  Move day
                </button>
              </div>
            )}
          </div>

          {/* Selected-day body */}
          <div className="flex-1 divide-y divide-border/70">
            {selectedSummary.mockSlots.length > 0 && (
              <div>
                <div className="flex items-center justify-between bg-surface-elevated/40 px-4 py-1.5 text-[11px]">
                  <span className="font-semibold text-ink-primary">Timed mocks</span>
                  <span className="font-mono text-ink-secondary tabular-nums">
                    {formatExactDuration(selectedSummary.scheduledMockMinutes)}
                  </span>
                </div>
                <div className="divide-y divide-border/50">
                  {selectedSummary.mockSlots.map((slot) => (
                    <div
                      key={slot.id}
                      data-testid={`planner-mock-slot-${String(slot.pairOrder).padStart(2, "0")}`}
                      className="flex items-center justify-between gap-3 px-4 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Timer className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                        <span className="truncate font-medium text-ink-primary">{slot.label}</span>
                        <span className="text-[11px] text-ink-secondary">
                          {slot.pinned ? "Pinned" : slot.status} ·{" "}
                          {selectedSummary.effectiveNewSolvingMinutes}m new left
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-accent tabular-nums">
                        {formatExactDuration(slot.durationMinutes)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedSummary.tasks.length === 0 && selectedSummary.mockSlots.length === 0 ? (
              <div
                data-testid="selected-day-empty"
                className="flex flex-col items-start justify-center gap-1 px-4 py-8 text-xs text-ink-secondary"
              >
                <p className="font-medium text-ink-primary">
                  {selectedBar.isRest
                    ? "Planned rest day"
                    : selectedBar.isPaused
                      ? "Preparation paused"
                      : "No tasks scheduled"}
                </p>
                <p>
                  {selectedSummary.override?.reason
                    ? selectedSummary.override.reason
                    : selectedBar.isRest
                      ? "0m budgeted. Drag or move tasks here only if you want to override rest."
                      : "Select another day or adjust your weekly availability to schedule work here."}
                </p>
              </div>
            ) : (
              taskGroups
                .filter((group) => group.tasks.length > 0)
                .map((group) => {
                  const groupIds = group.tasks.map((t) => t.id);
                  const allSelected =
                    groupIds.length > 0 &&
                    groupIds.every((id) => selectedTaskIds.includes(id));

                  return (
                    <div key={group.kind} data-testid={`planner-group-${group.kind}`}>
                      <div className="flex items-center justify-between bg-surface-elevated/40 px-4 py-1.5 text-[11px]">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 rounded-[2px] ${GROUP_DOT_COLORS[group.kind]}`}
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-ink-primary">{group.label}</span>
                          <span className="font-mono text-ink-secondary tabular-nums">
                            {group.tasks.length} · {formatExactDuration(group.totalMinutes)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onToggleSelectGroup(groupIds)}
                          className="text-[11px] text-ink-secondary hover:text-ink-primary"
                        >
                          {allSelected ? "Deselect all" : "Select all"}
                        </button>
                      </div>

                      <div className="divide-y divide-border/50">
                        {group.tasks.map((task) => {
                          const isSelected = selectedTaskIds.includes(task.id);
                          return (
                            <div
                              key={task.id}
                              draggable
                              onDragStart={(e) => onDragStartTask(e, task.id)}
                              data-testid={`planner-task-${task.id}`}
                              className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-xs transition-colors ${
                                isSelected
                                  ? "bg-status-optimal/10 shadow-[inset_2px_0_0_var(--color-status-optimal)]"
                                  : "hover:bg-surface-elevated/35"
                              } ${task.status === "completed" ? "opacity-65" : ""}`}
                            >
                              <input
                                type="checkbox"
                                aria-label={`Select ${task.title}`}
                                checked={isSelected}
                                onChange={() => onToggleSelectTask(task.id)}
                                className="shrink-0"
                              />
                              <span
                                className={`h-2 w-2 shrink-0 rounded-[2px] ${GROUP_DOT_COLORS[task.kind]}`}
                                aria-hidden="true"
                              />
                              <div className="min-w-[130px] flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="break-words font-medium text-ink-primary">
                                    #{task.practiceNumber} {task.title}
                                  </span>
                                  <span className="text-[11px] text-ink-secondary">
                                    {task.difficulty}
                                  </span>
                                  <span className="hidden text-[11px] text-ink-secondary sm:inline">
                                    {task.region}
                                  </span>
                                  {task.isDelayedReturn && (
                                    <span className="rounded bg-accent/15 px-1 text-[10px] text-accent">
                                      Return #101
                                    </span>
                                  )}
                                  {task.pinned && (
                                    <span className="rounded bg-surface-elevated px-1 text-[10px] text-ink-secondary">
                                      Pinned {task.pinnedDate}
                                    </span>
                                  )}
                                  {task.originalDueDate && (
                                    <span className="rounded bg-surface-elevated px-1 text-[10px] text-ink-secondary">
                                      Orig due {task.originalDueDate}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <span className="shrink-0 font-mono text-[11px] text-ink-primary tabular-nums">
                                {formatExactDuration(task.estimateMinutes)}
                              </span>

                              <div className="flex shrink-0 items-center gap-0.5">
                                <button
                                  type="button"
                                  aria-label={
                                    task.status === "completed"
                                      ? "Mark pending"
                                      : "Mark completed"
                                  }
                                  onClick={() => onToggleTaskStatus(task.id)}
                                  className="rounded p-1 text-ink-secondary hover:text-success"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={task.pinned ? "Unpin task" : "Pin task"}
                                  data-testid={`pin-task-${task.id}`}
                                  onClick={() => onTogglePin(task.id)}
                                  className="rounded p-1 text-ink-secondary hover:text-accent"
                                >
                                  {task.pinned ? (
                                    <PinOff className="h-3.5 w-3.5" />
                                  ) : (
                                    <Pin className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Move ${task.title} to previous day`}
                                  onClick={() =>
                                    onMoveTask(
                                      task.id,
                                      addStudyDays(selectedSummary.dayKey, -1),
                                      { pin: true },
                                    )
                                  }
                                  className="rounded p-1 text-ink-secondary hover:text-ink-primary"
                                >
                                  <ArrowLeft className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Move ${task.title} to next day`}
                                  onClick={() =>
                                    onMoveTask(
                                      task.id,
                                      addStudyDays(selectedSummary.dayKey, 1),
                                      { pin: true },
                                    )
                                  }
                                  className="rounded p-1 text-ink-secondary hover:text-ink-primary"
                                >
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
