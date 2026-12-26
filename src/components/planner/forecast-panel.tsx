"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import {
  formatForecastGapLabel,
  type ForecastReport,
  type RecoveryOptionPreview,
} from "@/lib/planner/forecast";
import { Button } from "@/components/ui/button";

interface ForecastPanelProps {
  forecast: ForecastReport;
  recoveryOptions: readonly RecoveryOptionPreview[];
  onApplyRecoveryOption: (option: RecoveryOptionPreview) => void;
}

const STATUS_CONFIG: Record<
  ForecastReport["status"],
  { label: string; className: string }
> = {
  on_track: {
    label: "On track",
    className: "border-success/40 bg-success/10 text-success",
  },
  late: {
    label: "Behind target",
    className: "border-warning/40 bg-warning/10 text-warning",
  },
  infeasible: {
    label: "No feasible finish",
    className: "border-warning/50 bg-warning/15 text-warning",
  },
  complete: {
    label: "Complete",
    className: "border-success/40 bg-success/10 text-success",
  },
};

export function ForecastPanel({
  forecast,
  recoveryOptions,
  onApplyRecoveryOption,
}: ForecastPanelProps) {
  const [showPaceDetails, setShowPaceDetails] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [selectedOptionId, setSelectedOptionId] = useState<RecoveryOptionPreview["id"] | null>(
    null,
  );
  const previewButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!previewOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setPreviewOpen(false);
        setSelectedOptionId(null);
        previewButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewOpen]);

  const statusMeta = STATUS_CONFIG[forecast.status];
  const selectedOption =
    recoveryOptions.find((o) => o.id === selectedOptionId && o.available) ?? null;

  const hasActionableOption = recoveryOptions.some((o) => o.available);
  const gapLabel = forecast.targetGapDays === null ? "—" : formatForecastGapLabel(forecast);

  const handleOpenPreview = () => {
    const firstAvailable = recoveryOptions.find((o) => o.available);
    setSelectedOptionId(firstAvailable?.id ?? null);
    setPreviewOpen(true);
  };

  const handleCancelPreview = () => {
    setPreviewOpen(false);
    setSelectedOptionId(null);
    previewButtonRef.current?.focus();
  };

  const handleConfirmApply = () => {
    if (!selectedOption) return;
    onApplyRecoveryOption(selectedOption);
    setPreviewOpen(false);
    setSelectedOptionId(null);
  };

  return (
    <section
      data-testid="planner-forecast-panel"
      aria-label="Completion forecast"
      className="rounded-card border border-border bg-surface p-3.5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <TrendingUp className="h-4 w-4 text-accent" aria-hidden="true" />
          <span className="font-semibold text-ink-primary">Forecast</span>
          <span
            data-testid="forecast-status-badge"
            className={`rounded-control border px-1.5 py-0.5 text-[10px] font-medium ${statusMeta.className}`}
          >
            {statusMeta.label}
          </span>
          <span className="text-ink-secondary tabular-nums" data-testid="forecast-projected-finish">
            Projected:{" "}
            <strong className="text-ink-primary">
              {forecast.projectedFinishDate ?? "Infeasible"}
            </strong>
          </span>
          <span className="text-ink-secondary tabular-nums">
            Target: <strong className="text-ink-primary">{forecast.targetEndDate}</strong>
          </span>
          <span className="text-ink-secondary tabular-nums" data-testid="forecast-target-gap">
            Gap: <strong className="text-ink-primary">{gapLabel}</strong>
          </span>
          <span className="text-ink-secondary tabular-nums" data-testid="forecast-overflow">
            Overflow:{" "}
            <strong className="text-ink-primary">
              {forecast.overflowMinutes}m
              {forecast.overflowTaskCount > 0 ? ` (${forecast.overflowTaskCount} tasks)` : ""}
            </strong>
          </span>
          {forecast.missedTaskCount > 0 && (
            <span
              data-testid="forecast-missed-badge"
              className="rounded-control border border-warning/40 bg-warning/10 px-1.5 py-0.5 text-[10px] font-medium text-warning tabular-nums"
            >
              {forecast.missedTaskCount} missed across {forecast.missedDaysCount}d
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="forecast-pace-toggle"
            aria-expanded={showPaceDetails}
            onClick={() => setShowPaceDetails((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-control border border-border bg-surface-subtle px-2 py-1 text-[11px] text-ink-secondary hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Clock className="h-3 w-3" aria-hidden="true" />
            {forecast.pace.hasAnyPersonalPace ? "Personal pace" : "Baseline pace"}
            {showPaceDetails ? (
              <ChevronUp className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            )}
          </button>

          {hasActionableOption && !previewOpen && (
            <Button
              ref={previewButtonRef}
              size="sm"
              variant={forecast.status === "late" || forecast.missedTaskCount > 0 ? "default" : "secondary"}
              data-testid="forecast-preview-recovery-button"
              onClick={handleOpenPreview}
            >
              <RefreshCw className="mr-1 h-3 w-3" aria-hidden="true" />
              Preview recovery
            </Button>
          )}
        </div>
      </div>

      {forecast.infeasibilityReason && (
        <div
          role="alert"
          data-testid="forecast-infeasible-reason"
          className="mt-2.5 flex items-start gap-2 rounded-control border border-warning/40 bg-warning/10 px-3 py-2 text-[11px] text-ink-primary"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
          <span>{forecast.infeasibilityReason}</span>
        </div>
      )}

      {showPaceDetails && (
        <div
          data-testid="forecast-pace-details"
          className="mt-2.5 rounded-control border border-border bg-surface-subtle p-3 space-y-2"
        >
          <p className="text-[11px] text-ink-secondary">{forecast.pace.summaryExplanation}</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(["Easy", "Medium", "Hard"] as const).map((diff) => {
              const est = forecast.pace.byDifficulty[diff];
              return (
                <div
                  key={diff}
                  data-testid={`forecast-pace-${diff.toLowerCase()}`}
                  className="rounded-control border border-border bg-surface px-2.5 py-2"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-ink-primary">{diff}</span>
                    <span className="text-[10px] text-ink-muted tabular-nums">
                      n={est.sampleCount}/{est.minSampleCount} ·{" "}
                      {est.usedPersonalPace ? "Median" : "Fallback"}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-ink-primary tabular-nums">
                    {est.estimatedTotalMinutes}m ({est.estimatedSolveMinutes}m solve +{" "}
                    {est.reflectionMinutes}m refl)
                  </div>
                  <p className="mt-0.5 text-[10px] text-ink-muted">{est.explanation}</p>
                </div>
              );
            })}
          </div>
          <div className="text-[10px] text-ink-muted tabular-nums">
            Excluded: {forecast.pace.excludedMissingDurationCount} missing/zero durations ·{" "}
            {forecast.pace.excludedBreakIntervalsCount} break intervals.
            {" "}Remaining work: {forecast.remainingTaskCount} tasks ({forecast.remainingTotalMinutes}m).
          </div>
        </div>
      )}

      {previewOpen && (
        <div
          role="region"
          aria-label="Recovery option preview"
          data-testid="forecast-recovery-preview"
          className="mt-3 rounded-control border border-accent/40 bg-accent/5 p-3 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-ink-primary">
                Preview recovery options
              </h3>
              <p className="text-[11px] text-ink-secondary">
                Select one option to inspect its impact. Nothing changes until you confirm. All outstanding work stays visible.
              </p>
            </div>
            <span className="text-[10px] text-ink-muted">Esc to cancel</span>
          </div>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            {recoveryOptions.map((option) => {
              const isSelected = selectedOption?.id === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={!option.available}
                  aria-pressed={isSelected}
                  data-testid={`recovery-option-${option.id}`}
                  onClick={() => setSelectedOptionId(option.id)}
                  className={`flex flex-col items-start rounded-control border p-2.5 text-left transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    !option.available
                      ? "cursor-not-allowed border-border bg-surface-subtle opacity-60"
                      : isSelected
                        ? "border-accent bg-surface ring-1 ring-accent"
                        : "border-border bg-surface hover:border-accent/50"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="font-semibold text-ink-primary">{option.label}</span>
                    {isSelected && (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                    )}
                  </div>
                  <p className="mt-1 text-[10px] text-ink-secondary">{option.description}</p>
                  <p className="mt-1.5 text-[11px] font-medium text-ink-primary tabular-nums">
                    {option.available ? option.impactSummary : option.unavailableReason}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-2.5">
            <Button
              ref={previewButtonRef}
              size="sm"
              variant="secondary"
              data-testid="recovery-cancel-button"
              onClick={handleCancelPreview}
            >
              Cancel
            </Button>
            <Button
              ref={previewButtonRef}
              size="sm"
              disabled={!selectedOption}
              data-testid="recovery-confirm-button"
              onClick={handleConfirmApply}
            >
              Apply selected option
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
