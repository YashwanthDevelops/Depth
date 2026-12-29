"use client";

import type { DragEvent } from "react";
import { AlertTriangle } from "lucide-react";
import {
  computeDayWorkloadBar,
  computeWeekScaleMinutes,
  formatExactDuration,
  formatLongDayLabel,
  formatShortDayLabel,
  type WorkloadSegmentKind,
} from "@/lib/planner/agenda";
import type { DaySummary } from "@/lib/planner/plan-engine";
import type { CalendarViewMode } from "@/lib/planner/types";
import { isSameMonth } from "@/lib/planner/views";

const SEGMENT_COLORS: Record<WorkloadSegmentKind, string> = {
  review: "bg-status-due",
  practice: "bg-status-optimal",
  reflection: "bg-status-assisted",
  mock: "bg-accent",
};

interface PlannerWorkloadViewProps {
  todayKey: string;
  selectedDayKey: string;
  rangeMode: CalendarViewMode;
  daySummaries: readonly DaySummary[];
  onSelectDay: (dayKey: string) => void;
  onDropOnDay: (e: DragEvent<HTMLElement>, dayKey: string) => void;
}

export function PlannerWorkloadView({
  todayKey,
  selectedDayKey,
  rangeMode,
  daySummaries,
  onSelectDay,
  onDropOnDay,
}: PlannerWorkloadViewProps) {
  if (!daySummaries.length) return null;

  const visibleSummaries =
    rangeMode === "monthly"
      ? daySummaries.filter((summary) => isSameMonth(summary.dayKey, selectedDayKey))
      : daySummaries;
  const activeSummaries = visibleSummaries.length > 0 ? visibleSummaries : daySummaries;

  const scaleMinutes = computeWeekScaleMinutes(activeSummaries);
  const bars = activeSummaries.map((summary) => computeDayWorkloadBar(summary, scaleMinutes));

  const totalPlanned = bars.reduce((sum, b) => sum + b.totalMinutes, 0);
  const totalBudget = bars.reduce((sum, b) => sum + b.capacityMinutes, 0);
  const studyDayCount = bars.filter((b) => !b.isRest && !b.isPaused).length;
  const restDayCount = bars.filter((b) => b.isRest).length;
  const overloadedCount = bars.filter((b) => b.overloaded).length;

  const selectedSummary =
    activeSummaries.find((s) => s.dayKey === selectedDayKey) ?? activeSummaries[0]!;
  const selectedBar =
    bars.find((b) => b.dayKey === selectedSummary.dayKey) ?? bars[0]!;

  return (
    <div
      data-testid="planner-workload-view"
      className="overflow-hidden rounded-card border border-border bg-surface"
    >
      {/* Legend + range summary */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-border bg-surface-elevated/40 px-4 py-2 text-[11px] text-ink-secondary">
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
          {bars.some((b) => b.mockMinutes > 0) && (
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
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
          <span>
            <strong className="text-ink-primary">{formatExactDuration(totalPlanned)}</strong> /{" "}
            {formatExactDuration(totalBudget)}
          </span>
          <span>
            {studyDayCount} study{restDayCount > 0 ? ` · ${restDayCount} rest` : ""}
          </span>
          {overloadedCount > 0 && (
            <span className="inline-flex items-center gap-1 font-semibold text-status-overdue">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              {overloadedCount} overloaded
            </span>
          )}
        </div>
      </div>

      {/* Selected day quick breakdown */}
      <div
        data-testid="planner-workload-selected-summary"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-canvas/30 px-4 py-2 text-xs"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-ink-primary">
            {formatLongDayLabel(selectedSummary.dayKey)}
          </span>
          {selectedSummary.dayKey === todayKey && (
            <span className="rounded bg-status-due/15 px-1.5 py-0.5 text-[10px] font-semibold text-status-due">
              TODAY
            </span>
          )}
          {selectedBar.isRest && (
            <span className="rounded border border-border bg-surface-elevated px-1.5 py-0.5 text-[10px] text-ink-secondary">
              Planned rest
            </span>
          )}
          {selectedBar.overloaded && (
            <span className="rounded bg-status-overdue/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-status-overdue tabular-nums">
              +{formatExactDuration(selectedBar.overflowMinutes)} over
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-ink-secondary tabular-nums">
          <span>Review {formatExactDuration(selectedBar.reviewMinutes)}</span>
          <span>Practice {formatExactDuration(selectedBar.practiceMinutes)}</span>
          <span>Reflection {formatExactDuration(selectedBar.reflectionMinutes)}</span>
          {selectedBar.mockMinutes > 0 && (
            <span className="text-accent">Mock {formatExactDuration(selectedBar.mockMinutes)}</span>
          )}
        </div>
      </div>

      {/* Workload bars list */}
      <div
        role="list"
        aria-label="Workload breakdown rows"
        className={rangeMode === "monthly" ? "max-h-[540px] overflow-y-auto" : ""}
      >
        {activeSummaries.map((summary, idx) => {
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
                className="flex h-full w-full items-center gap-4 px-4 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ink-primary"
              >
                <div className="w-[80px] shrink-0">
                  <div className="flex items-center gap-1.5">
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

                <div
                  data-testid={`workload-bar-${summary.dayKey}`}
                  className="relative flex h-3 flex-1 items-center rounded-[2px] bg-surface-elevated"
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

                <div className="w-[116px] shrink-0 text-right font-mono text-[11px] tabular-nums">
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
                      {formatExactDuration(bar.totalMinutes)} /{" "}
                      {formatExactDuration(bar.capacityMinutes)}
                    </span>
                  )}
                </div>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
