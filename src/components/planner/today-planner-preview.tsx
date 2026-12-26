"use client";

import { AlertTriangle, CalendarRange, PauseCircle, PlusCircle, Timer } from "lucide-react";
import { STREAK_MINUTES } from "@/lib/planner/weekly";
import type { DaySummary } from "@/lib/planner/plan-engine";
import { formatForecastGapLabel, type ForecastReport } from "@/lib/planner/forecast";
import type { PreparationCycle } from "@/lib/planner/types";
import { Button } from "@/components/ui/button";

interface TodayPlannerPreviewProps {
  streak: number;
  cycle: PreparationCycle;
  daySummary: DaySummary;
  forecast?: ForecastReport | null;
  onOpenPlanner: () => void;
  onToggleExtraWork: (dayKey: string) => void;
}

const PHASE_LABELS: Record<1 | 2 | 3, string> = {
  1: "Foundations",
  2: "Advanced practice",
  3: "Readiness",
};

export function TodayPlannerPreview({
  streak,
  cycle,
  daySummary,
  forecast,
  onOpenPlanner,
  onToggleExtraWork,
}: TodayPlannerPreviewProps) {
  const pct =
    daySummary.scheduledTotalMinutes > 0
      ? Math.min(100, Math.round((daySummary.completedSessionMinutes / daySummary.scheduledTotalMinutes) * 100))
      : 0;

  return (
    <div
      data-testid="today-planner-preview"
      className="rounded-card border border-border bg-surface px-3 py-2.5 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <CalendarRange className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          <span className="font-semibold text-ink-primary">
            Phase {daySummary.phase}: {PHASE_LABELS[daySummary.phase]}
          </span>
        </div>
        <button
          type="button"
          data-testid="today-open-planner"
          onClick={onOpenPlanner}
          className="text-[11px] font-medium text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Open planner
        </button>
      </div>

      <p className="mt-1 text-ink-secondary">{streak}-day streak · {daySummary.capacityMinutes === 0
        ? "Rest day" : daySummary.completedSessionMinutes >= daySummary.capacityMinutes
        ? "Full target met" : daySummary.completedSessionMinutes >= STREAK_MINUTES
        ? "Streak earned" : `${STREAK_MINUTES}m for streak`}</p>
      <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-secondary tabular-nums">
        <span>
          {daySummary.completedSessionMinutes}m / {daySummary.scheduledTotalMinutes}m planned
        </span>
        <span>Cap {daySummary.capacityMinutes}m</span>
      </div>

      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-200 motion-reduce:transition-none"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-ink-muted tabular-nums">
        <span>New {daySummary.scheduledSolveMinutes}m</span>
        <span>Rev {daySummary.scheduledRevisionMinutes}m</span>
        <span>Refl {daySummary.scheduledReflectionMinutes}m</span>
        {daySummary.scheduledMockMinutes > 0 && (
          <span className="font-medium text-accent">Mock {daySummary.scheduledMockMinutes}m</span>
        )}
        <span className="ml-auto">Due {cycle.targetEndDate}</span>
      </div>

      {daySummary.mockSlots.length > 0 && (
        <div
          data-testid="today-mock-slots"
          className="mt-2 space-y-1 rounded-control border border-accent/30 bg-accent/5 px-2 py-1.5 text-[11px]"
        >
          {daySummary.mockSlots.map((slot) => (
            <div key={slot.id} className="flex items-center justify-between gap-2 tabular-nums">
              <span className="inline-flex items-center gap-1 font-medium text-ink-primary">
                <Timer className="h-3 w-3 text-accent" aria-hidden="true" />
                {slot.label}
              </span>
              <span className="text-[10px] text-ink-secondary">
                {slot.durationMinutes}m · {slot.status}
              </span>
            </div>
          ))}
          <div className="text-[10px] text-ink-muted tabular-nums">
            Budget left: {daySummary.effectiveReviewMinutes}m rev ·{" "}
            {daySummary.effectiveNewSolvingMinutes}m new ·{" "}
            {daySummary.effectiveReflectionMinutes}m refl
          </div>
        </div>
      )}

      {forecast && (
        <div
          data-testid="today-forecast-summary"
          className="mt-2 flex flex-wrap items-center justify-between gap-1 rounded-control border border-border bg-surface-subtle px-2 py-1 text-[10px] tabular-nums"
        >
          <span className="text-ink-secondary">
            Forecast:{" "}
            <strong className="text-ink-primary">
              {forecast.projectedFinishDate ?? "Infeasible"}
            </strong>
          </span>
          <span
            className={
              forecast.status === "late" || forecast.status === "infeasible"
                ? "font-medium text-warning"
                : "text-success"
            }
          >
            {formatForecastGapLabel(forecast)}
            {forecast.missedTaskCount > 0 ? ` · ${forecast.missedTaskCount} missed` : ""}
          </span>
        </div>
      )}

      {(daySummary.isPaused || cycle.status === "paused") && (
        <div className="mt-2 flex items-center gap-1.5 rounded-control bg-surface-subtle px-2 py-1 text-[11px] text-ink-secondary">
          <PauseCircle className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
          <span>Cycle paused. Reviews continue aging.</span>
        </div>
      )}

      {daySummary.overloaded && !daySummary.isPaused && (
        <div
          data-testid="today-planner-overload"
          className="mt-2 flex items-center gap-1.5 rounded-control border border-warning/40 bg-warning/10 px-2 py-1 text-[11px] text-ink-primary"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
          <span className="tabular-nums">
            Overloaded by {daySummary.overflowMinutes}m
          </span>
        </div>
      )}

      {daySummary.isDayComplete && (
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2">
          <span className="text-[11px] text-ink-secondary">
            {daySummary.extraWorkOptedIn ? "Extra work enabled" : "Day complete"}
          </span>
          <Button
            size="sm"
            variant="secondary"
            data-testid="today-extra-work-toggle"
            onClick={() => onToggleExtraWork(daySummary.dayKey)}
            className="h-6 px-2 text-[10px]"
          >
            <PlusCircle className="mr-1 h-3 w-3" aria-hidden="true" />
            {daySummary.extraWorkOptedIn ? "Done" : "Add extra work"}
          </Button>
        </div>
      )}
    </div>
  );
}
