"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CalendarRange, CheckCircle2, X } from "lucide-react";
import type { StudyPath } from "@/lib/curriculum/study-path";
import { previewPlanImpact } from "@/lib/planner/plan-engine";
import type {
  CycleBudgetConfig,
  CycleType,
  LandingPageId,
  LegacyHistoryChoice,
  PreparationPreferences,
} from "@/lib/planner/types";
import { Button } from "@/components/ui/button";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

interface OnboardingCardProps {
  todayKey: string;
  preferences: PreparationPreferences;
  studyPath: StudyPath;
  hasLegacyAttempts: boolean;
  onBeginPreparation: (input: {
    type: CycleType;
    startDate: string;
    cycleDays: number;
    budget: CycleBudgetConfig;
    weekdayMinutes: number[];
    legacyChoice: LegacyHistoryChoice;
    preferences?: Partial<PreparationPreferences>;
  }) => void;
  onDismiss: () => void;
}

export function OnboardingCard({
  todayKey,
  preferences,
  studyPath,
  hasLegacyAttempts,
  onBeginPreparation,
  onDismiss,
}: OnboardingCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [cycleType, setCycleType] = useState<CycleType>("full");
  const [startDate, setStartDate] = useState(preferences.defaultStartDate || todayKey);
  const [cycleDays, setCycleDays] = useState(preferences.cycleDays || 90);
  const [budget, setBudget] = useState<CycleBudgetConfig>({ ...preferences.budget });
  const [weekdayMinutes, setWeekdayMinutes] = useState<number[]>([...preferences.weekdayMinutes]);
  const [sessionBudgetMinutes, setSessionBudgetMinutes] = useState(preferences.sessionBudgetMinutes);
  const [preferredLanguage, setPreferredLanguage] = useState(preferences.preferredLanguage);
  const [reviewOrder, setReviewOrder] = useState(preferences.reviewOrder);
  const [remindersEnabled, setRemindersEnabled] = useState(preferences.remindersEnabled);
  const [reminderTime, setReminderTime] = useState(preferences.reminderTime);
  const [defaultLandingPage, setDefaultLandingPage] = useState<LandingPageId>(
    preferences.defaultLandingPage,
  );
  const [legacyChoice, setLegacyChoice] = useState<LegacyHistoryChoice>("archive_clean");

  const impact = useMemo(
    () =>
      previewPlanImpact({
        type: cycleType,
        startDate,
        cycleDays,
        budget,
        weekdayMinutes,
        dayOverrides: {},
        studyPath,
      }),
    [budget, cycleDays, cycleType, startDate, studyPath, weekdayMinutes],
  );

  const handleSubmit = () => {
    onBeginPreparation({
      type: cycleType,
      startDate,
      cycleDays,
      budget,
      weekdayMinutes,
      legacyChoice,
      preferences: {
        sessionBudgetMinutes,
        preferredLanguage,
        reviewOrder,
        remindersEnabled,
        reminderTime,
        defaultLandingPage,
      },
    });
  };

  return (
    <section
      data-testid="onboarding-card"
      aria-label="Preparation onboarding"
      className="rounded-card border border-border bg-surface p-3.5 shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarRange className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <h3 className="text-xs font-semibold text-ink-primary">
            Start a 90-day preparation cycle
          </h3>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          data-testid="onboarding-dismiss"
          aria-label="Dismiss onboarding"
          className="rounded-control p-0.5 text-ink-muted hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-1.5 text-[11px] leading-relaxed text-ink-secondary">
        Explore freely before committing. Prefilled with 240 min/day (60 revision, 150 new, 30 reflection) and a 10% weekly buffer.
      </p>

      <div
        data-testid="onboarding-impact-preview"
        className={`mt-2.5 flex items-center gap-2 rounded-control border px-2.5 py-1.5 text-[11px] ${
          impact.fitsInCycle
            ? "border-border bg-surface-subtle text-ink-secondary"
            : "border-warning/40 bg-warning/10 text-ink-primary"
        }`}
      >
        {impact.fitsInCycle ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
        ) : (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
        )}
        <span className="tabular-nums">
          {impact.fitsInCycle
            ? `Fits in ${impact.daysNeeded} days (${impact.tasks.length} items, ${budget.weeklyBufferPercent}% buffer)`
            : `Overflow: ${impact.overflowMinutes} min (${impact.unscheduledCount} items beyond ${cycleDays}d)`}
        </span>
      </div>

      {expanded && (
        <div className="mt-3 space-y-3 border-t border-border pt-3 text-[11px]">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-ink-secondary">Cycle type</span>
              <select
                data-testid="onboarding-cycle-type"
                value={cycleType}
                onChange={(e) => setCycleType(e.target.value as CycleType)}
                className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 text-ink-primary"
              >
                <option value="full">Full pass</option>
                <option value="second_pass">Second pass</option>
                <option value="revision_only">Revision only</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-ink-secondary">Start date</span>
              <input
                type="date"
                data-testid="onboarding-start-date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 text-ink-primary tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-ink-secondary">Revision (m)</span>
              <input
                type="number"
                min={0}
                max={600}
                value={budget.revisionMinutes}
                onChange={(e) =>
                  setBudget((prev) => ({
                    ...prev,
                    revisionMinutes: Math.max(0, Number(e.target.value) || 0),
                    dailyBudgetMinutes:
                      Math.max(0, Number(e.target.value) || 0) +
                      prev.newSolvingMinutes +
                      prev.reflectionMinutes,
                  }))
                }
                className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 tabular-nums text-ink-primary"
              />
            </label>
            <label className="space-y-1">
              <span className="text-ink-secondary">New (m)</span>
              <input
                type="number"
                min={0}
                max={600}
                value={budget.newSolvingMinutes}
                onChange={(e) =>
                  setBudget((prev) => ({
                    ...prev,
                    newSolvingMinutes: Math.max(0, Number(e.target.value) || 0),
                    dailyBudgetMinutes:
                      prev.revisionMinutes +
                      Math.max(0, Number(e.target.value) || 0) +
                      prev.reflectionMinutes,
                  }))
                }
                className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 tabular-nums text-ink-primary"
              />
            </label>
            <label className="space-y-1">
              <span className="text-ink-secondary">Reflect (m)</span>
              <input
                type="number"
                min={0}
                max={240}
                value={budget.reflectionMinutes}
                onChange={(e) =>
                  setBudget((prev) => ({
                    ...prev,
                    reflectionMinutes: Math.max(0, Number(e.target.value) || 0),
                    dailyBudgetMinutes:
                      prev.revisionMinutes +
                      prev.newSolvingMinutes +
                      Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 tabular-nums text-ink-primary"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-ink-secondary">Days</span>
              <input
                type="number"
                min={14}
                max={365}
                value={cycleDays}
                onChange={(e) => setCycleDays(Math.max(14, Math.min(365, Number(e.target.value) || 90)))}
                className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 tabular-nums text-ink-primary"
              />
            </label>
            <label className="space-y-1">
              <span className="text-ink-secondary">Buffer %</span>
              <input
                type="number"
                min={0}
                max={40}
                value={budget.weeklyBufferPercent}
                onChange={(e) =>
                  setBudget((prev) => ({
                    ...prev,
                    weeklyBufferPercent: Math.max(0, Math.min(40, Number(e.target.value) || 0)),
                  }))
                }
                className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 tabular-nums text-ink-primary"
              />
            </label>
            <label className="space-y-1">
              <span className="text-ink-secondary">Session (m)</span>
              <input
                type="number"
                min={15}
                max={240}
                value={sessionBudgetMinutes}
                onChange={(e) => setSessionBudgetMinutes(Math.max(15, Number(e.target.value) || 60))}
                className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 tabular-nums text-ink-primary"
              />
            </label>
          </div>

          <div>
            <span className="mb-1 block text-ink-secondary">Weekday minutes</span>
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAY_LABELS.map((label, idx) => (
                <label key={label} className="text-center">
                  <span className="block text-[10px] text-ink-muted">{label}</span>
                  <input
                    type="number"
                    min={0}
                    max={720}
                    value={weekdayMinutes[idx] ?? 240}
                    onChange={(e) => {
                      const next = [...weekdayMinutes];
                      next[idx] = Math.max(0, Math.min(720, Number(e.target.value) || 0));
                      setWeekdayMinutes(next);
                    }}
                    className="mt-0.5 w-full rounded-control border border-border bg-surface-elevated px-1 py-0.5 text-center text-[10px] tabular-nums text-ink-primary"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-ink-secondary">Language</span>
              <input
                type="text"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 text-ink-primary"
              />
            </label>
            <label className="space-y-1">
              <span className="text-ink-secondary">Review order</span>
              <select
                value={reviewOrder}
                onChange={(e) => setReviewOrder(e.target.value as "reviews_first" | "new_first")}
                className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 text-ink-primary"
              >
                <option value="reviews_first">Reviews first</option>
                <option value="new_first">New first</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-ink-secondary">Default landing</span>
              <select
                data-testid="onboarding-landing-page"
                value={defaultLandingPage}
                onChange={(e) => setDefaultLandingPage(e.target.value as LandingPageId)}
                className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 text-ink-primary"
              >
                <option value="today">Today</option>
                <option value="planner">Planner</option>
                <option value="roadmap">Roadmap</option>
                <option value="problems">All Problems</option>
                <option value="revision">Revision</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5 pt-4 text-ink-secondary">
              <input
                type="checkbox"
                checked={remindersEnabled}
                onChange={(e) => setRemindersEnabled(e.target.checked)}
              />
              <span>Reminder {remindersEnabled ? "" : "off"}</span>
              {remindersEnabled && (
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="ml-auto rounded-control border border-border bg-surface-elevated px-1 py-0.5 text-[10px] text-ink-primary"
                />
              )}
            </label>
          </div>

          {hasLegacyAttempts && (
            <label className="block space-y-1">
              <span className="text-ink-secondary">Existing attempts</span>
              <select
                data-testid="onboarding-legacy-choice"
                value={legacyChoice}
                onChange={(e) => setLegacyChoice(e.target.value as LegacyHistoryChoice)}
                className="w-full rounded-control border border-border bg-surface-elevated px-2 py-1 text-ink-primary"
              >
                <option value="archive_clean">Archive pre-preparation history (clean stats)</option>
                <option value="include_history">Include existing history in cycle</option>
              </select>
            </label>
          )}
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        <Button
          size="sm"
          data-testid="begin-preparation-button"
          onClick={handleSubmit}
          className="flex-1"
        >
          Begin Preparation
        </Button>
        <Button
          size="sm"
          variant="secondary"
          data-testid="onboarding-customize-toggle"
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? "Hide" : "Customize"}
        </Button>
      </div>
    </section>
  );
}
