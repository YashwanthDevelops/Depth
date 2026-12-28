"use client";

import { buildTopicMatrixModel, sortTopicMatrixRows, type TopicMatrixSortKey } from "@/lib/analytics/topic-matrix";
import { WeeklyReport, type WeeklyProps } from "./weekly-report";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  Clock,
  HelpCircle,
  RotateCcw,
  ShieldAlert,
  Timer,
  Trash2,
} from "lucide-react";
import type { PracticeCurriculum, PracticeQuestion } from "@/lib/curriculum/types";
import type { QuestionMetadata } from "@/lib/curriculum/overlay-types";
import {
  ATTEMPT_OUTCOMES,
  getAttemptOutcomeMeta,
  isAttemptOutcome,
  isIndependentOutcome,
  type AttemptRecord,
} from "@/lib/learning/attempts";
import {
  MASTERY_LABELS,
  type LearningSettings,
  type QuestionOverride,
} from "@/lib/learning/spaced-repetition";
import type { PlannerState } from "@/lib/planner/types";
import {
  deriveAnalyticsSnapshot,
  type AnalyticsQuestionDrillRow,
  type DifficultySolveTimeStats,
} from "@/lib/analytics/analytics";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";


export interface AnalyticsWorkspaceProps extends WeeklyProps {
  curriculum: PracticeCurriculum;
  archivedQuestions: readonly PracticeQuestion[];
  questionMetadataById: ReadonlyMap<string, QuestionMetadata>;
  sessions: readonly import("@/lib/learning/solve-session").SolveSession[];
  attempts: readonly AttemptRecord[];
  overrides: readonly QuestionOverride[];
  settings: LearningSettings;
  plannerState: PlannerState;
  nowMs: number;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onUpdateAttempt: (attemptId: string, patch: Partial<AttemptRecord>) => void;
  onDeleteAttempt: (attemptId: string) => void;
  onRestoreAttempt: (attemptId: string) => void;
  onOpenQuestion?: (question: PracticeQuestion) => void;
  onOpenMocks?: () => void;
  onOpenRevision?: () => void;
}

function formatPct(value: number | null): string {
  return value === null ? "—" : `${value.toFixed(1).replace(/\.0$/, "")}%`;
}

function formatMinutes(value: number | null): string {
  return value === null ? "—" : `${value.toFixed(1).replace(/\.0$/, "")} min`;
}

function formatAttemptDuration(attempt: AttemptRecord): string {
  if (typeof attempt.durationMs !== "number" || !Number.isFinite(attempt.durationMs)) {
    return "No time";
  }
  if (attempt.durationMs === 0) {
    return "0 min (measured)";
  }
  const mins = attempt.durationMs / 60_000;
  return `${mins.toFixed(1).replace(/\.0$/, "")} min`;
}

function formatDate(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return new Date(ms).toISOString().slice(0, 10);
}

function ProgressMeter({
  label,
  valuePct,
  tone = "neutral",
}: {
  label: string;
  valuePct: number | null;
  tone?: "neutral" | "success";
}) {
  const clamped = valuePct === null ? 0 : Math.max(0, Math.min(100, valuePct));
  return (
    <div
      role="img"
      aria-label={`${label}: ${formatPct(valuePct)}`}
      className="h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated"
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-200 ease-out motion-reduce:transition-none",
          tone === "success" ? "bg-status-success" : "bg-ink-primary",
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

function SolveTimeRow({ stats }: { stats: DifficultySolveTimeStats }) {
  const maxRef = Math.max(
    stats.targetMinutes * 1.5,
    stats.maxMinutes ?? 0,
    stats.medianMinutes ?? 0,
    1,
  );
  const medianWidth =
    stats.medianMinutes === null ? 0 : Math.min(100, (stats.medianMinutes / maxRef) * 100);
  const targetLeft = Math.min(100, (stats.targetMinutes / maxRef) * 100);

  return (
    <div
      data-testid={`analytics-solve-time-${stats.difficulty.toLowerCase()}`}
      className="space-y-1.5 rounded-card border border-border bg-surface p-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-ink-primary">{stats.difficulty}</span>
          <span className="font-mono text-[11px] text-ink-muted">
            target {stats.targetMinutes} min
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-ink-secondary">
          <span>
            Median: <strong className="text-ink-primary">{formatMinutes(stats.medianMinutes)}</strong>
          </span>
          <span>Mean: {formatMinutes(stats.meanMinutes)}</span>
          <span className="text-ink-muted">
            n={stats.sampleSize} timed
          </span>
        </div>
      </div>

      <div
        className="relative h-2 w-full overflow-hidden rounded-full bg-surface-elevated"
        role="img"
        aria-label={`${stats.difficulty} median solve time ${formatMinutes(stats.medianMinutes)} vs target ${stats.targetMinutes} min, ${stats.sampleSize} timed full solves`}
      >
        {stats.sampleSize > 0 ? (
          <div
            className="h-full rounded-full bg-ink-primary transition-[width] duration-200 motion-reduce:transition-none"
            style={{ width: `${medianWidth}%` }}
          />
        ) : null}
        <div
          className="absolute bottom-0 top-0 w-0.5 bg-status-success"
          style={{ left: `${targetLeft}%` }}
          title={`Target ${stats.targetMinutes} min`}
        />
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-ink-muted">
        {stats.sampleSize > 0 ? (
          <span>
            Range: {formatMinutes(stats.minMinutes)} – {formatMinutes(stats.maxMinutes)}
          </span>
        ) : (
          <span>No timed full solves yet</span>
        )}
        <span>Missing time: {stats.missingTimingCount}</span>
        <span>Zero time: {stats.zeroTimingCount}</span>
        {stats.nonFullSolveExcludedCount > 0 ? (
          <span>Recall/other excluded: {stats.nonFullSolveExcludedCount}</span>
        ) : null}
      </div>
    </div>
  );
}

function QuestionDrillCard({
  row,
  onUpdateAttempt,
  onDeleteAttempt,
  onRestoreAttempt,
  onOpenQuestion,
}: {
  row: AnalyticsQuestionDrillRow;
  onUpdateAttempt: (attemptId: string, patch: Partial<AttemptRecord>) => void;
  onDeleteAttempt: (attemptId: string) => void;
  onRestoreAttempt: (attemptId: string) => void;
  onOpenQuestion?: (question: PracticeQuestion) => void;
}) {
  const { question, membership, learningState, effectiveAttempts, deletedAttempts } = row;
  const hasAttempts = effectiveAttempts.length > 0 || deletedAttempts.length > 0;
  const [userExpanded, setUserExpanded] = useState<boolean | null>(null);
  const expanded = userExpanded ?? hasAttempts;

  return (
    <div
      data-testid={`analytics-question-${question.id}`}
      className="rounded-card border border-border bg-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setUserExpanded(!expanded)}
              aria-expanded={expanded}
              className="text-left text-sm font-medium text-ink-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
            >
              #{question.practiceNumber} {question.title}
            </button>
            <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
              {question.difficulty}
            </span>
            {membership === "secondary" ? (
              <span className="rounded border border-dashed border-border px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                Secondary tag
              </span>
            ) : null}
            <span
              className={cn(
                "rounded border px-1.5 py-0.5 font-mono text-[10px]",
                learningState.masteryState === "mastered"
                  ? "border-status-success/60 text-status-success"
                  : "border-border text-ink-secondary",
              )}
            >
              {MASTERY_LABELS[learningState.masteryState]}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-ink-muted">
            <span>{effectiveAttempts.length} effective attempt{effectiveAttempts.length === 1 ? "" : "s"}</span>
            {row.everIndependent ? (
              <span className="text-status-success">Ever independent</span>
            ) : null}
            {learningState.dueDate ? (
              <span>Due {learningState.dueDate}</span>
            ) : null}
            {deletedAttempts.length > 0 ? (
              <span>{deletedAttempts.length} removed</span>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setUserExpanded(!expanded)}
            aria-expanded={expanded}
          >
            {expanded ? "Hide attempts" : "Attempts"}
          </Button>
          {onOpenQuestion ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onOpenQuestion(question)}
            >
              Open
            </Button>
          ) : null}
        </div>
      </div>

      {expanded ? (
        <div className="space-y-2 border-t border-border px-3 py-2.5">
          {effectiveAttempts.length === 0 ? (
            <p className="text-xs text-ink-muted">
              No effective attempts in this cycle scope.
            </p>
          ) : (
            <ul className="space-y-1.5" aria-label={`Effective attempts for ${question.title}`}>
              {effectiveAttempts.map((attempt) => {
                const modeLabel = attempt.mode ? attempt.mode.replaceAll("_", " ") : "full solve";
                return (
                  <li
                    key={attempt.id}
                    data-testid={`analytics-attempt-${attempt.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-border/80 bg-canvas px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-secondary">
                        <span>{formatDate(attempt.recordedAt)}</span>
                        <span>{modeLabel}</span>
                        <span>{formatAttemptDuration(attempt)}</span>
                        {attempt.assistance !== undefined ? (
                          <span>Help L{attempt.assistance}</span>
                        ) : null}
                        {attempt.editedAt ? (
                          <span className="text-ink-muted">(edited)</span>
                        ) : null}
                      </div>
                      {attempt.tags && attempt.tags.length > 0 ? (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {attempt.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-ink-muted"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="sr-only" htmlFor={`outcome-${attempt.id}`}>
                        Outcome for attempt on {formatDate(attempt.recordedAt)}
                      </label>
                      <select
                        id={`outcome-${attempt.id}`}
                        aria-label={`Outcome for ${question.title} on ${formatDate(attempt.recordedAt)}`}
                        value={attempt.outcome}
                        onChange={(e) => {
                          const next = e.target.value;
                          if (!isAttemptOutcome(next)) return;
                          const patch: Partial<AttemptRecord> = isIndependentOutcome(next)
                            ? { outcome: next, assistance: 0, gaveUp: false }
                            : next === "could_not_solve"
                              ? { outcome: next }
                              : { outcome: next, gaveUp: false };
                          onUpdateAttempt(attempt.id, patch);
                        }}
                        className="rounded-control border border-border bg-surface px-2 py-1 font-mono text-[11px] text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary"
                      >
                        {ATTEMPT_OUTCOMES.map((meta) => (
                          <option key={meta.id} value={meta.id}>
                            {meta.label}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove attempt on ${formatDate(attempt.recordedAt)}`}
                        onClick={() => onDeleteAttempt(attempt.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="sr-only">Remove</span>
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {deletedAttempts.length > 0 ? (
            <div className="space-y-1.5 border-t border-dashed border-border pt-2">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Removed attempts (excluded from counts)
              </p>
              {deletedAttempts.map((attempt) => (
                <div
                  key={attempt.id}
                  data-testid={`analytics-deleted-attempt-${attempt.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-dashed border-border px-2.5 py-1.5 text-xs text-ink-muted"
                >
                  <span className="font-mono text-[11px]">
                    {formatDate(attempt.recordedAt)} · {getAttemptOutcomeMeta(attempt.outcome).shortLabel}
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => onRestoreAttempt(attempt.id)}
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Undo remove
                  </Button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function AnalyticsWorkspace({
  activity, finish, onForecast, onPractice,
  curriculum,
  archivedQuestions,
  questionMetadataById,
  sessions,
  attempts,
  overrides,
  settings,
  plannerState,
  nowMs,
  isLoading,
  error,
  onRetry,
  onUpdateAttempt,
  onDeleteAttempt,
  onRestoreAttempt,
  onOpenQuestion,
  onOpenMocks,
  onOpenRevision,
}: AnalyticsWorkspaceProps) {
  const defaultCycleId = plannerState.activeCycle ? "active" : "all_history";
  const [cycleScopeId, setCycleScopeId] = useState<string>(defaultCycleId);
  const [topicScopeId, setTopicScopeId] = useState<string>("all");

  const snapshot = useMemo(
    () =>
      deriveAnalyticsSnapshot({
        curriculum,
        archivedQuestions,
        questionMetadataById,
        sessions,
        attempts,
        overrides,
        settings,
        plannerState,
        cycleScopeId,
        topicScopeId,
        nowMs,
      }),
    [
      curriculum,
      archivedQuestions,
      questionMetadataById,
      sessions,
      attempts,
      overrides,
      settings,
      plannerState,
      cycleScopeId,
      topicScopeId,
      nowMs,
    ],
  );

  const [sort, setSort] = useState<TopicMatrixSortKey>("curriculum");
  const matrix = useMemo(() => buildTopicMatrixModel(snapshot), [snapshot]);
  const rows = sortTopicMatrixRows(matrix.rows, sort);
  if (isLoading) {
    return (
      <div
        data-testid="analytics-loading"
        className="flex h-full items-center justify-center bg-canvas p-6 text-sm text-ink-secondary"
      >
        Loading analytics…
      </div>
    );
  }

  if (error) {
    return (
      <div
        data-testid="analytics-error"
        className="flex h-full flex-col items-center justify-center gap-3 bg-canvas p-6 text-center"
      >
        <AlertCircle className="h-5 w-5 text-ink-secondary" aria-hidden="true" />
        <p className="text-sm text-ink-primary">{error}</p>
        {onRetry ? (
          <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
            Retry
          </Button>
        ) : null}
      </div>
    );
  }

  const r = snapshot.readiness;
  const rates = [
    ["Practice coverage", r.coverage, "Active questions attempted in any mode, counted once."],
    ["Independent first attempts", r.first, "First full solve per question in this cycle. Retries cannot replace it."],
    ["Independent scheduled reviews", r.reviews, "Full solves on or after the due date. The weakest result counts once per review day per question."],
    ["Independent timed solves", r.timed, `Full solves within the session target. Excluded ${r.missingTime} missing time. Default targets (Easy 15, Medium 30, Hard 45 min) used for ${r.fallbackTargets} without saved targets.`],
    ["Independent mock questions", r.mocks, `Attempted questions finished by the shared deadline across all topics in this cycle. Excluded ${r.untouched} untouched slots.`],
  ] as const;
  const maxTagCount = snapshot.mistakeTags.items[0]?.attemptCount ?? 1;

  return (
    <div
      data-testid="analytics-workspace"
      className="h-full overflow-y-auto bg-canvas px-5 py-5 text-ink-primary"
    >
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header & scope controls */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
              <h1 className="text-lg font-semibold tracking-tight text-ink-primary">
                Analytics
              </h1>
            </div>
            <p className="text-xs text-ink-secondary">
              Practice progress, solving speed, help usage, mistake tags and review retention.
              Mock results are tracked separately.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-[11px] font-medium text-ink-secondary">
              <span>Cycle scope</span>
              <select
                data-testid="analytics-cycle-select"
                value={snapshot.selectedCycle.id}
                onChange={(e) => setCycleScopeId(e.target.value)}
                className="rounded-control border border-border bg-surface px-2.5 py-1.5 text-xs text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary"
              >
                {snapshot.cycleOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-[11px] font-medium text-ink-secondary">
              <span>Topic scope</span>
              <select
                data-testid="analytics-topic-select"
                value={snapshot.topicScopeId}
                onChange={(e) => setTopicScopeId(e.target.value)}
                className="rounded-control border border-border bg-surface px-2.5 py-1.5 text-xs text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary"
              >
                <option value="all">All topics ({curriculum.questionCount} active)</option>
                {snapshot.byTopic.map((topic) => (
                  <option key={topic.topicId} value={topic.topicId}>
                    {topic.topicNumber}. {topic.title} ({topic.activeCount} active)
                  </option>
                ))}
              </select>
            </label>
          </div>
        </header>

        {/* Active scope banner */}
        <div
          data-testid="analytics-scope-summary"
          className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-border bg-surface px-3.5 py-2 font-mono text-[11px] text-ink-secondary"
        >
          <span>
            Scope: <strong className="text-ink-primary">{snapshot.selectedCycle.label}</strong>
            {" · "}
            <strong className="text-ink-primary">{snapshot.drillDown.topicTitle}</strong>
          </span>
          <span>
            {snapshot.overall.activeCount} active · {snapshot.overall.archivedCount} archived
            excluded · {snapshot.overall.effectiveAttemptCount} effective attempts
            {snapshot.overall.deletedAttemptCount > 0
              ? ` · ${snapshot.overall.deletedAttemptCount} removed`
              : ""}
          </span>
        </div>

        {/* Summary KPI Cards */}
        <WeeklyReport
          activity={activity} finish={finish} onForecast={onForecast} onPractice={onPractice}
          onRevision={onOpenRevision} onMocks={onOpenMocks}
          input={{ curriculum, archivedQuestions, questionMetadataById, sessions, attempts, overrides,
            settings, plannerState, cycleScopeId: "active", topicScopeId: "all", nowMs }}
        />
        <section
          aria-label="Progress summary"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          {matrix.overview.map((metric) => (
            <button
              key={metric.id}
              type="button"
              data-testid={`analytics-kpi-${metric.id}`}
              aria-pressed={sort === metric.id}
              onClick={() => setSort(sort === metric.id ? "curriculum" : metric.id)}
              className="flex flex-col gap-2 rounded-card border border-border bg-surface p-3.5 text-left hover:bg-surface-elevated aria-pressed:border-ink-primary"
            >
              <span className="flex w-full justify-between text-xs text-ink-secondary">
                {metric.label}
                <span>{sort === metric.id ? "Ranked ↓" : "Rank topics"}</span>
              </span>
              <span className="flex flex-wrap items-baseline gap-2 font-mono">
                <strong className="text-2xl text-ink-primary">{formatPct(metric.percent)}</strong>
                <span className="text-xs text-ink-secondary">{metric.numerator}/{metric.denominator} active questions</span>
              </span>
              <span className="text-xs text-ink-muted">{metric.description}</span>
              {metric.id === "mastery" && (
                <span className="text-xs text-ink-muted">{snapshot.overall.dueCount} due · {snapshot.overall.weakenedCount} weakened</span>
              )}
            </button>
          ))}
          <div
            data-testid="analytics-kpi-retention"
            className="space-y-2 rounded-card border border-border bg-surface p-3.5"
          >
            <div className="flex items-center justify-between text-xs text-ink-secondary">
              <span>Scheduled retention</span>
              <Clock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            </div>
            <div className="flex items-baseline gap-2 font-mono">
              <span className="text-2xl font-semibold text-ink-primary">
                {formatPct(snapshot.retention.retentionPct)}
              </span>
              <span className="text-xs text-ink-muted">
                {snapshot.retention.retainedCount}/{snapshot.retention.eligibleReviews}
              </span>
            </div>
            <ProgressMeter
              label="Scheduled review retention"
              valuePct={snapshot.retention.retentionPct}
              tone={snapshot.retention.retentionPct !== null && snapshot.retention.retentionPct >= 75 ? "success" : "neutral"}
            />
            <p className="font-mono text-[11px] text-ink-muted">
              {snapshot.retention.eligibleReviews === 0
                ? "No eligible scheduled reviews yet"
                : `${snapshot.retention.lapsedCount} lapsed · ${snapshot.retention.nonFullSolveCount} recall/other excluded`}
            </p>
          </div>
        </section>

        {/* Topic Progress Table */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink-primary">Topic progress</h2>
            <span className="text-[11px] text-ink-muted">
              {snapshot.drillDown.topicTitle} scope · {snapshot.overall.activeCount} active
              questions. Matrix shows {matrix.topicCount} topics ({matrix.totalActiveQuestions}{" "}
              active total). Select a topic to filter.
            </span>
          </div>
          <div
            tabIndex={0}
            role="region"
            aria-label="Compare topics"
            className="max-h-[58vh] overflow-auto rounded-card border border-border bg-surface"
          >
            <table
              aria-label="Topic progress"
              className="w-full min-w-[760px] table-fixed border-collapse text-left text-xs"
            >
              <thead>
                <tr className="border-b border-border font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                  <th
                    scope="col"
                    aria-sort={sort === "curriculum" ? "ascending" : undefined}
                    className="sticky left-0 top-0 z-20 w-36 bg-surface-elevated px-3 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => setSort("curriculum")}
                      className="font-medium text-ink-secondary hover:text-ink-primary"
                    >
                      Topic{" "}
                      {sort === "curriculum" ? (
                        <span aria-hidden="true">↑</span>
                      ) : null}
                    </button>
                  </th>
                  {matrix.overview.map(({ id, shortLabel }) => (
                    <th
                      key={id}
                      scope="col"
                      aria-sort={sort === id ? "descending" : undefined}
                      className="sticky top-0 z-10 bg-surface-elevated px-3 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => setSort(sort === id ? "curriculum" : id)}
                        className="font-medium text-ink-secondary hover:text-ink-primary"
                      >
                        {shortLabel}{" "}
                        {sort === id ? (
                          <span aria-hidden="true">&darr;</span>
                        ) : null}
                      </button>
                      <span className="mt-0.5 block text-[10px] font-normal normal-case tracking-normal text-ink-muted">
                        count/active · %
                      </span>
                    </th>
                  ))}
                  <th
                    scope="col"
                    aria-sort={sort === "due" ? "descending" : undefined}
                    className="sticky top-0 z-10 w-16 bg-surface-elevated px-3 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => setSort(sort === "due" ? "curriculum" : "due")}
                      className="font-medium text-ink-secondary hover:text-ink-primary"
                    >
                      Due{" "}
                      {sort === "due" ? (
                        <span aria-hidden="true">&darr;</span>
                      ) : null}
                    </button>
                  </th>
                  <th
                    scope="col"
                    className="sticky top-0 z-10 w-24 bg-surface-elevated px-3 py-2.5 font-medium text-ink-secondary"
                  >
                    Weak events
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((topic) => {
                  const selected = snapshot.topicScopeId === topic.topicId;
                  return (
                    <tr
                      key={topic.topicId}
                      data-testid={`analytics-topic-row-${topic.topicId}`}
                      className={cn(
                        "border-b border-border/60 last:border-b-0",
                        selected ? "bg-surface-elevated" : "hover:bg-surface-elevated/60",
                      )}
                    >
                      <th
                        scope="row"
                        className={cn(
                          "sticky left-0 z-[1] px-3 py-2 font-normal",
                          selected ? "bg-surface-elevated" : "bg-surface",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setTopicScopeId((prev) =>
                              prev === topic.topicId ? "all" : topic.topicId,
                            )
                          }
                          aria-pressed={selected}
                          className="text-left font-medium text-ink-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                        >
                          {topic.topicNumber}. {topic.title}
                        </button>
                        {topic.secondaryTaggedCount > 0 || topic.archivedCount > 0 ? (
                          <div className="mt-0.5 font-mono text-[10px] text-ink-muted">
                            {topic.archivedCount > 0
                              ? `${topic.archivedCount} archived excluded`
                              : ""}
                            {topic.archivedCount > 0 && topic.secondaryTaggedCount > 0
                              ? " · "
                              : ""}
                            {topic.secondaryTaggedCount > 0
                              ? `${topic.secondaryTaggedCount} secondary tag${topic.secondaryTaggedCount === 1 ? "" : "s"}`
                              : ""}
                          </div>
                        ) : null}
                      </th>
                      {matrix.overview.map(({ id }) => {
                        const cell = topic.metrics[id];
                        return (
                          <td key={id} className={cn("px-3 py-2", sort === id && "bg-surface-elevated")}>
                            <div className="flex justify-between font-mono tabular-nums">
                              <span>{cell.numerator}/{cell.denominator}<span className="sr-only"> active questions</span></span>
                              <span className="text-ink-secondary">{formatPct(cell.percent)}</span>
                            </div>
                            <div
                              data-testid={`analytics-segments-${topic.topicId}-${id}`}
                              aria-hidden="true"
                              className="mt-1.5 flex h-1.5 gap-0.5"
                            >
                              {Array.from({ length: cell.segmentCount }, (_, index) => (
                                <span key={index} className={cn("flex-1 rounded-sm", index < cell.filledSegments ? "bg-status-success" : "bg-border")} />
                              ))}
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 font-mono text-ink-secondary">
                        {topic.dueCount}
                      </td>
                      <td className="px-3 py-2 font-mono text-ink-secondary">
                        {topic.weakEventCount}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p
            data-testid="analytics-matrix-units"
            className="font-mono text-[11px] text-ink-muted"
          >
            Units: count / active questions and % of active questions. Archived excluded from
            denominators.{" "}
            {matrix.denominatorsReconciled
              ? "All denominators reconciled with active questions."
              : "Scope denominators need reconciliation."}
          </p>
        </section>

        <section aria-label="Readiness baseline" className="space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-sm font-semibold text-ink-primary">Readiness baseline</h2>
            <span role="status" className="font-mono text-sm text-ink-primary">
              {r.score === null ? "Waiting for evidence" : formatPct(r.score)}
            </span>
          </div>
          <p className="text-xs text-ink-secondary">
            This describes recorded performance. Once all five rates have samples, each contributes
            20% using its unrounded value. Failures, assisted solves and late finishes stay in the counts.
          </p>
          <div className="overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="text-ink-muted">
                <tr>
                  <th className="p-3">Measure</th>
                  <th className="p-3 text-right">Count</th>
                  <th className="p-3 text-right">Rate</th>
                  <th className="p-3">What counts</th>
                </tr>
              </thead>
              <tbody>
                {rates.map(([label, rate, rule]) => (
                  <tr key={label} className="border-t border-border">
                    <th scope="row" className="p-3 font-medium text-ink-primary">{label}</th>
                    <td className="p-3 text-right font-mono">{rate.numerator}/{rate.denominator}</td>
                    <td className="whitespace-nowrap p-3 text-right font-mono">
                      {rate.percent === null ? "No sample" : formatPct(rate.percent)}
                    </td>
                    <td className="p-3 text-ink-secondary">{rule}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Solve times & Help usage */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-ink-primary">
                Solve times by difficulty
              </h2>
              <span className="font-mono text-[11px] text-ink-muted">
                Full solves only · minutes (min)
              </span>
            </div>
            <div className="space-y-2">
              <SolveTimeRow stats={snapshot.solveTimesByDifficulty.Easy} />
              <SolveTimeRow stats={snapshot.solveTimesByDifficulty.Medium} />
              <SolveTimeRow stats={snapshot.solveTimesByDifficulty.Hard} />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-ink-primary">Help usage</h2>
              <span className="font-mono text-[11px] text-ink-muted">
                n={snapshot.helpUsage.totalAttempts} effective attempts
              </span>
            </div>
            <div
              data-testid="analytics-help-usage"
              className="space-y-2.5 rounded-card border border-border bg-surface p-3.5"
            >
              {snapshot.helpUsage.totalAttempts === 0 ? (
                <div className="flex items-center gap-2 py-6 text-xs text-ink-muted">
                  <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>No effective attempts recorded in this scope yet.</span>
                </div>
              ) : (
                snapshot.helpUsage.buckets.map((bucket) => (
                  <div key={bucket.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-ink-secondary">{bucket.label}</span>
                      <span className="font-mono text-[11px] text-ink-primary">
                        {bucket.count} ({formatPct(bucket.pct)})
                      </span>
                    </div>
                    <ProgressMeter
                      label={bucket.label}
                      valuePct={bucket.pct}
                      tone={bucket.id === "independent" ? "success" : "neutral"}
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Mistake tags & Mock summary (separate) */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-ink-primary">
                Recurring mistake tags
              </h2>
              <span className="font-mono text-[11px] text-ink-muted">
                {snapshot.mistakeTags.taggedAttemptCount}/{snapshot.mistakeTags.totalAttemptCount} tagged
              </span>
            </div>
            <div
              data-testid="analytics-mistake-tags"
              className="rounded-card border border-border bg-surface p-3.5"
            >
              {snapshot.mistakeTags.items.length === 0 ? (
                <div className="flex items-center gap-2 py-6 text-xs text-ink-muted">
                  <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>No mistake tags recorded in this scope yet.</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {snapshot.mistakeTags.items.slice(0, 12).map((item) => (
                    <div key={item.tag} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-ink-primary">{item.tag}</span>
                        <span className="font-mono text-[11px] text-ink-secondary">
                          {item.attemptCount} attempt{item.attemptCount === 1 ? "" : "s"} ·{" "}
                          {item.questionCount} question{item.questionCount === 1 ? "" : "s"}
                        </span>
                      </div>
                      <ProgressMeter
                        label={`Mistake tag ${item.tag}`}
                        valuePct={(item.attemptCount / maxTagCount) * 100}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
                <Timer className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
                Timed mocks (separate)
              </h2>
              {onOpenMocks ? (
                <Button type="button" variant="ghost" size="sm" onClick={onOpenMocks}>
                  Open Mocks
                </Button>
              ) : null}
            </div>
            <div
              data-testid="analytics-mock-summary"
              className="space-y-3 rounded-card border border-dashed border-border bg-surface p-3.5"
            >
              <p className="text-[11px] text-ink-muted">
                Mock results are kept separate and never added to practice coverage, mastery,
                solve-time or retention denominators.
              </p>
              {snapshot.mockSummary.savedMockCount === 0 ? (
                <p className="py-3 text-xs text-ink-muted">No saved mock assessments yet.</p>
              ) : (
                <dl className="grid grid-cols-2 gap-3 font-mono text-xs sm:grid-cols-3">
                  <div>
                    <dt className="text-[10px] uppercase text-ink-muted">Saved mocks</dt>
                    <dd className="text-base font-semibold text-ink-primary">
                      {snapshot.mockSummary.savedMockCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase text-ink-muted">Attempted Qs</dt>
                    <dd className="text-base font-semibold text-ink-primary">
                      {snapshot.mockSummary.attemptedQuestions}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase text-ink-muted">Independent</dt>
                    <dd className="text-base font-semibold text-status-success">
                      {snapshot.mockSummary.independentCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase text-ink-muted">Assisted / failed</dt>
                    <dd className="text-base font-semibold text-ink-primary">
                      {snapshot.mockSummary.assistedOrFailedCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase text-ink-muted">Active time</dt>
                    <dd className="text-base font-semibold text-ink-primary">
                      {formatMinutes(snapshot.mockSummary.totalActiveMinutes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase text-ink-muted">Released reviews</dt>
                    <dd className="text-base font-semibold text-ink-primary">
                      {snapshot.mockSummary.reviewItemsCount}
                    </dd>
                  </div>
                </dl>
              )}
            </div>
          </div>
        </section>

        {/* Retention eligibility breakdown */}
        <section
          aria-label="Review retention eligibility"
          className="rounded-card border border-border bg-surface px-4 py-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
              Retention &amp; mode eligibility
            </h2>
            {onOpenRevision ? (
              <Button type="button" variant="ghost" size="sm" onClick={onOpenRevision}>
                Open Revision
              </Button>
            ) : null}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] text-ink-muted">
            <span>Eligible scheduled reviews: {snapshot.retention.eligibleReviews}</span>
            <span>Retained: {snapshot.retention.retainedCount}</span>
            <span>Lapsed: {snapshot.retention.lapsedCount}</span>
            <span>Early practice (excluded): {snapshot.retention.earlyPracticeCount}</span>
            <span>Full solves: {snapshot.retention.byMode.full_solve}</span>
            <span>Recall: {snapshot.retention.byMode.recall}</span>
            <span>Dry run: {snapshot.retention.byMode.dry_run}</span>
            <span>Reconstruction: {snapshot.retention.byMode.reconstruction}</span>
            <span>Notes review: {snapshot.retention.byMode.notes_review}</span>
          </div>
        </section>

        {/* Topic Drill-Down */}
        <section
          data-testid="analytics-drilldown"
          className="space-y-3 border-t border-border pt-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink-primary">
                Supporting questions: {snapshot.drillDown.topicTitle}
              </h2>
              <p className="text-xs text-ink-muted">
                Correct an outcome or undo a removal to reconcile Analytics, Roadmap and
                Revision immediately.
              </p>
            </div>
            {snapshot.topicScopeId !== "all" ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setTopicScopeId("all")}
              >
                Show all topics
              </Button>
            ) : null}
          </div>

          {snapshot.drillDown.questions.length === 0 ? (
            <div className="rounded-card border border-border bg-surface p-6 text-center text-xs text-ink-muted">
              No active questions in this scope.
            </div>
          ) : (
            <div className="space-y-2">
              {snapshot.drillDown.questions
                .slice(0, snapshot.topicScopeId === "all" ? 30 : 200)
                .map((row) => (
                  <QuestionDrillCard
                    key={`${row.membership}-${row.question.id}`}
                    row={row}
                    onUpdateAttempt={onUpdateAttempt}
                    onDeleteAttempt={onDeleteAttempt}
                    onRestoreAttempt={onRestoreAttempt}
                    onOpenQuestion={onOpenQuestion}
                  />
                ))}
              {snapshot.topicScopeId === "all" &&
              snapshot.drillDown.questions.length > 30 ? (
                <p className="text-center font-mono text-[11px] text-ink-muted">
                  Showing first 30 of {snapshot.drillDown.questions.length} active questions.
                  Filter to a topic above to inspect every question in that topic.
                </p>
              ) : null}
            </div>
          )}

          {snapshot.drillDown.archivedInScope.length > 0 ? (
            <div className="rounded-card border border-dashed border-border bg-surface p-3 text-xs text-ink-muted">
              <p className="font-medium text-ink-secondary">
                Archived questions excluded from active counts ({snapshot.drillDown.archivedInScope.length})
              </p>
              <p className="mt-1 font-mono text-[11px]">
                {snapshot.drillDown.archivedInScope
                  .map((q) => `#${q.practiceNumber} ${q.title}`)
                  .join(", ")}
              </p>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
