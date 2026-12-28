"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Eye,
  EyeOff,
  Play,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import type { Difficulty, PracticeCurriculum, PracticeQuestion } from "@/lib/curriculum/types";
import {
  ATTEMPT_OUTCOMES,
  REVISION_MODES,
  getAttemptOutcomeMeta,
  type AttemptOutcome,
  type AttemptRecord,
  type CurriculumProgress,
  type RevisionMode,
} from "@/lib/learning/attempts";
import {
  MASTERY_LABELS,
  MASTERY_STATES,
  type DerivedLearningState,
  type LearningSettings,
  type MasteryState,
  type QuestionOverride,
} from "@/lib/learning/spaced-repetition";
import {
  derivePriorSolveAssessmentQueue,
  deriveRevisionWorkspace,
  deriveWeakPatterns,
  type RevisionSortId,
  type RevisionViewId,
} from "@/lib/learning/revision-queue";
import {
  deriveMockReviewState,
  type MockReviewItem,
} from "@/lib/mocks/mock-assessment";
import {
  deriveWorkspaceQueueState,
  formatQueueCount,
} from "@/lib/learning/workspace-queue-state";
import { isValidTimeZone } from "@/lib/learning/study-day";
import { RevisionQueueSkeleton } from "@/components/shell/skeletons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const COMMON_TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Asia/Singapore",
  "Asia/Tokyo",
] as const;

const VIEW_TABS: readonly { id: RevisionViewId; label: string }[] = [
  { id: "overdue", label: "Overdue" },
  { id: "due", label: "Due" },
  { id: "upcoming", label: "Upcoming" },
  { id: "weakened", label: "Weakened" },
  { id: "mastered", label: "Mastered" },
  { id: "all", label: "All" },
];

export interface RevisionWorkspaceProps {
  curriculum: PracticeCurriculum;
  progress: CurriculumProgress;
  learning: DerivedLearningState;
  settings: LearningSettings;
  attempts: readonly AttemptRecord[];
  isLoading: boolean;
  loadFailed?: boolean;
  saveFailed?: boolean;
  isOffline?: boolean;
  hasSavedCopy?: boolean;
  lastRefreshedAt?: string | null;
  error: string | null;
  onRetry: () => void;
  onReconnect?: () => void;
  onReturnToToday?: () => void;
  onSaveSettings: (next: LearningSettings) => void;
  onSaveOverride: (override: QuestionOverride) => void;
  onClearOverride: (questionId: string) => void;
  onUpdateAttempt: (attemptId: string, patch: Partial<AttemptRecord>) => void;
  onDeleteAttempt: (attemptId: string) => void;
  onRestoreAttempt: (attemptId: string) => void;
  onStartRevisionSession: (
    questionIds: string[],
    options: { blind: boolean; revisionMode: RevisionMode },
  ) => void;
  onOpenQuestion: (question: PracticeQuestion) => void;
  mockReviewItems?: readonly MockReviewItem[];
  onRecordMockReview?: (reviewItemId: string, outcome: AttemptOutcome, note?: string) => void;
}

export function RevisionWorkspace({
  curriculum,
  progress,
  learning,
  settings,
  attempts,
  isLoading,
  loadFailed = false,
  saveFailed = false,
  isOffline = false,
  hasSavedCopy = !isLoading && !loadFailed,
  lastRefreshedAt = null,
  error,
  onRetry,
  onReconnect,
  onReturnToToday,
  onSaveSettings,
  onSaveOverride,
  onClearOverride,
  onUpdateAttempt,
  onDeleteAttempt,
  onRestoreAttempt,
  onStartRevisionSession,
  onOpenQuestion,
  mockReviewItems = [],
  onRecordMockReview,
}: RevisionWorkspaceProps) {
  const [view, setView] = useState<RevisionViewId>("due");
  const [topicId, setTopicId] = useState<string>("all");
  const [difficulty, setDifficulty] = useState<Difficulty | "all">("all");
  const [masteryFilter, setMasteryFilter] = useState<MasteryState | "all">("all");
  const [sort, setSort] = useState<RevisionSortId>("priority");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [tzInput, setTzInput] = useState(settings.studyDay.timezone);
  const [tzError, setTzError] = useState("");
  const [editingAttemptId, setEditingAttemptId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [undoBanner, setUndoBanner] = useState<{
    attemptId: string;
    previous: AttemptRecord;
    label: string;
  } | null>(null);
  const [expandedMockReviewId, setExpandedMockReviewId] = useState<string | null>(null);
  const [mockReviewNotes, setMockReviewNotes] = useState<Record<string, string>>({});

  const derivedMockReviews = useMemo(
    () =>
      mockReviewItems
        .map((item) => ({
          item,
          derived: deriveMockReviewState(item, settings, learning.todayKey),
        }))
        .sort((a, b) => {
          const ad = a.derived.dueDate ?? "9999-12-31";
          const bd = b.derived.dueDate ?? "9999-12-31";
          return ad.localeCompare(bd) || a.item.pairOrder - b.item.pairOrder;
        }),
    [mockReviewItems, settings, learning.todayKey],
  );

  const visibleMockReviews = useMemo(() => {
    if (view === "overdue") return derivedMockReviews.filter((m) => m.derived.isOverdue);
    if (view === "due") return derivedMockReviews.filter((m) => m.derived.isDue);
    if (view === "upcoming") {
      return derivedMockReviews.filter(
        (m) => m.derived.dueDate !== null && m.derived.dueDate > learning.todayKey,
      );
    }
    return derivedMockReviews;
  }, [derivedMockReviews, view, learning.todayKey]);

  const workspace = useMemo(
    () =>
      deriveRevisionWorkspace(curriculum, learning, settings, {
        view,
        topicId,
        difficulty,
        masteryState: masteryFilter,
        search,
        sort,
      }),
    [curriculum, learning, settings, view, topicId, difficulty, masteryFilter, search, sort],
  );

  const weakPatterns = useMemo(
    () => deriveWeakPatterns(curriculum, learning, settings),
    [curriculum, learning, settings],
  );

  const priorSolveQueue = useMemo(
    () => derivePriorSolveAssessmentQueue(curriculum, learning),
    [curriculum, learning],
  );

  const attemptsByQuestion = useMemo(() => {
    const map = new Map<string, AttemptRecord[]>();
    for (const a of attempts) {
      const list = map.get(a.questionId);
      if (list) list.push(a);
      else map.set(a.questionId, [a]);
    }
    return map;
  }, [attempts]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const activeQueueIds =
    selectedIds.length > 0 ? selectedIds : workspace.items.map((item) => item.question.id);

  const activeAttemptsCount = useMemo(
    () => attempts.filter((a) => !a.deletedAt).length,
    [attempts],
  );

  const hasActiveFilters =
    topicId !== "all" ||
    difficulty !== "all" ||
    masteryFilter !== "all" ||
    search.trim().length > 0;

  const queueState = useMemo(
    () =>
      deriveWorkspaceQueueState({
        isLoading,
        loadFailed,
        saveFailed,
        isOffline,
        hasSavedCopy,
        lastRefreshedAt,
        visibleCount: workspace.items.length,
        totalAttempts: activeAttemptsCount,
        totalScheduled:
          workspace.counts.overdue +
          workspace.counts.due +
          workspace.counts.upcoming,
        hasActiveFilters,
      }),
    [
      isLoading,
      loadFailed,
      saveFailed,
      isOffline,
      hasSavedCopy,
      lastRefreshedAt,
      workspace.items.length,
      activeAttemptsCount,
      workspace.counts.all,
      hasActiveFilters,
    ],
  );

  const nextScheduledDueDate = useMemo(() => {
    let earliest: string | null = null;
    for (const item of learning.byQuestion.values()) {
      if (item.dueDate && item.dueDate > learning.todayKey) {
        if (!earliest || item.dueDate < earliest) {
          earliest = item.dueDate;
        }
      }
    }
    return earliest;
  }, [learning.byQuestion, learning.todayKey]);

  const clearFilters = () => {
    setTopicId("all");
    setDifficulty("all");
    setMasteryFilter("all");
    setSearch("");
  };

  return (
    <section
      data-testid="revision-workspace"
      data-queue-state={queueState.kind}
      data-counts-known={String(queueState.countsKnown)}
      aria-label="Revision workspace"
      className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-canvas"
    >
      {/* Header */}
      <div className="shrink-0 border-b border-border bg-sidebar/60 px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg font-semibold tracking-tight text-ink-primary">Revision</h1>
              <span
                data-testid="revision-study-day"
                className="rounded-control border border-border bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-secondary"
              >
                Study day {learning.todayKey} · {settings.studyDay.timezone}{" "}
                {String(settings.studyDay.boundaryHour).padStart(2, "0")}:
                {String(settings.studyDay.boundaryMinute).padStart(2, "0")}
              </span>
            </div>
            <p
              data-testid="revision-summary-counts"
              className="mt-1 text-xs text-ink-secondary"
            >
              Coverage {formatQueueCount(progress.overall.coveredCount, queueState.kind)}/
              {progress.overall.totalCount} · Independent{" "}
              {formatQueueCount(progress.overall.independentCount, queueState.kind)} · Mastered{" "}
              {formatQueueCount(learning.overall.masteredCount, queueState.kind)} · Weakened{" "}
              {formatQueueCount(learning.overall.weakenedCount, queueState.kind)} · Due{" "}
              {formatQueueCount(learning.overall.dueCount, queueState.kind)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              data-testid="revision-start-blind"
              disabled={!queueState.countsKnown || activeQueueIds.length === 0}
              onClick={() =>
                onStartRevisionSession(activeQueueIds, {
                  blind: true,
                  revisionMode: settings.defaultRevisionMode,
                })
              }
            >
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {!queueState.countsKnown
                  ? "Blind revision"
                  : selectedIds.length > 0
                    ? `Blind custom (${selectedIds.length})`
                    : `Blind revision (${activeQueueIds.length})`}
              </span>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              data-testid="revision-start-guided"
              disabled={!queueState.countsKnown || activeQueueIds.length === 0}
              onClick={() =>
                onStartRevisionSession(activeQueueIds, {
                  blind: false,
                  revisionMode: settings.defaultRevisionMode,
                })
              }
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Guided</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              data-testid="revision-settings-toggle"
              aria-expanded={showSettings}
              onClick={() => setShowSettings((prev) => !prev)}
            >
              <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Learning settings</span>
            </Button>
          </div>
        </div>

        {queueState.showStaleBanner && (
          <div
            data-testid="revision-stale-banner"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-control border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-ink-primary"
          >
            <div>
              <strong className="font-semibold">Viewing a saved copy</strong>
              <span className="ml-2 text-ink-secondary">
                {queueState.lastRefreshedLabel
                  ? `Last updated at ${queueState.lastRefreshedLabel}. `
                  : ""}
                Due counts may have changed while offline.
              </span>
            </div>
            <Button
              size="sm"
              variant="secondary"
              data-testid="revision-reconnect"
              onClick={onReconnect ?? onRetry}
            >
              Reconnect
            </Button>
          </div>
        )}

        {queueState.showSaveFailedBanner && (
          <div
            role="alert"
            data-testid="revision-failed-save"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-control border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-ink-primary"
          >
            <div>
              <strong className="font-semibold">Couldn&apos;t save your latest changes</strong>
              <span className="ml-2 text-ink-secondary">
                {error ?? "Your updates are kept in this session. Retry to persist."}
              </span>
            </div>
            <Button
              size="sm"
              variant="secondary"
              data-testid="revision-retry-save"
              onClick={onRetry}
            >
              Retry save
            </Button>
          </div>
        )}

        {error && !queueState.showSaveFailedBanner && queueState.kind !== "failed-no-cache" && (
          <div
            role="alert"
            className="mt-3 flex items-center justify-between gap-2 rounded-control border border-border bg-surface px-3 py-2 text-xs text-ink-primary"
          >
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={onRetry}>
              Retry
            </Button>
          </div>
        )}

        {undoBanner && (
          <div
            role="status"
            data-testid="revision-undo-banner"
            className="mt-3 flex items-center justify-between gap-2 rounded-control border border-border bg-surface px-3 py-2 text-xs text-ink-primary"
          >
            <span>{undoBanner.label}</span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                data-testid="revision-undo-action"
                onClick={() => {
                  if (undoBanner.previous.deletedAt) {
                    onRestoreAttempt(undoBanner.attemptId);
                  } else {
                    onUpdateAttempt(undoBanner.attemptId, undoBanner.previous);
                  }
                  setUndoBanner(null);
                }}
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Undo</span>
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setUndoBanner(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Learning Settings */}
      {showSettings && (
        <div
          data-testid="learning-settings-panel"
          className="shrink-0 border-b border-border bg-surface px-6 py-4 text-xs"
        >
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <h2 className="font-semibold text-ink-primary">Study timezone & boundary</h2>
              <label className="block space-y-1 text-ink-secondary">
                <span>Timezone (IANA)</span>
                <div className="flex gap-1.5">
                  <input
                    list="common-timezones"
                    aria-label="Study timezone"
                    value={tzInput}
                    onChange={(e) => {
                      setTzInput(e.target.value);
                      setTzError("");
                    }}
                    onBlur={() => {
                      if (isValidTimeZone(tzInput)) {
                        onSaveSettings({
                          ...settings,
                          studyDay: { ...settings.studyDay, timezone: tzInput },
                        });
                      } else {
                        setTzError("Enter a valid IANA timezone (e.g. Asia/Kolkata, UTC).");
                      }
                    }}
                    className="w-full rounded-control border border-border bg-canvas px-2 py-1 text-ink-primary"
                  />
                  <datalist id="common-timezones">
                    {COMMON_TIMEZONES.map((tz) => (
                      <option key={tz} value={tz} />
                    ))}
                  </datalist>
                </div>
                {tzError && <span className="text-[11px] text-ink-primary">{tzError}</span>}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1 text-ink-secondary">
                  <span>Boundary hour</span>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    aria-label="Boundary hour"
                    value={settings.studyDay.boundaryHour}
                    onChange={(e) => {
                      const h = Number(e.target.value);
                      if (Number.isInteger(h) && h >= 0 && h <= 23) {
                        onSaveSettings({
                          ...settings,
                          studyDay: { ...settings.studyDay, boundaryHour: h },
                        });
                      }
                    }}
                    className="w-full rounded-control border border-border bg-canvas px-2 py-1 font-mono text-ink-primary"
                  />
                </label>
                <label className="block space-y-1 text-ink-secondary">
                  <span>Boundary minute</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    aria-label="Boundary minute"
                    value={settings.studyDay.boundaryMinute}
                    onChange={(e) => {
                      const m = Number(e.target.value);
                      if (Number.isInteger(m) && m >= 0 && m <= 59) {
                        onSaveSettings({
                          ...settings,
                          studyDay: { ...settings.studyDay, boundaryMinute: m },
                        });
                      }
                    }}
                    className="w-full rounded-control border border-border bg-canvas px-2 py-1 font-mono text-ink-primary"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="font-semibold text-ink-primary">Reset intervals (days)</h2>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["failureOrFullSolution", "Fail / Sol"],
                    ["approachOrPseudocode", "Approach"],
                    ["revealedPatternOrHelp", "Help"],
                    ["smallHint", "Hint"],
                    ["independentWithDifficulty", "Diff Ind."],
                    ["confidentAndOptimal", "Confident"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="block space-y-1 text-ink-secondary">
                    <span>{label}</span>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={settings.resetIntervals[key]}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isInteger(v) && v >= 1 && v <= 365) {
                          onSaveSettings({
                            ...settings,
                            resetIntervals: { ...settings.resetIntervals, [key]: v },
                          });
                        }
                      }}
                      className="w-full rounded-control border border-border bg-canvas px-2 py-1 font-mono text-ink-primary"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="font-semibold text-ink-primary">Revision defaults</h2>
              <label className="block space-y-1 text-ink-secondary">
                <span>Mixed session order</span>
                <select
                  aria-label="Mixed session order"
                  value={settings.reviewOrder}
                  onChange={(e) =>
                    onSaveSettings({
                      ...settings,
                      reviewOrder: e.target.value as LearningSettings["reviewOrder"],
                    })
                  }
                  className="w-full rounded-control border border-border bg-canvas px-2 py-1 text-ink-primary"
                >
                  <option value="reviews_first">Reviews first (default)</option>
                  <option value="new_first">New work first</option>
                </select>
              </label>
              <label className="block space-y-1 text-ink-secondary">
                <span>Default revision mode</span>
                <select
                  aria-label="Default revision mode"
                  value={settings.defaultRevisionMode}
                  onChange={(e) =>
                    onSaveSettings({
                      ...settings,
                      defaultRevisionMode: e.target.value as RevisionMode,
                    })
                  }
                  className="w-full rounded-control border border-border bg-canvas px-2 py-1 text-ink-primary"
                >
                  {REVISION_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 pt-1 text-ink-primary">
                <input
                  type="checkbox"
                  checked={settings.defaultBlindMode}
                  onChange={(e) =>
                    onSaveSettings({ ...settings, defaultBlindMode: e.target.checked })
                  }
                />
                <span>Default to blind revision</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* View tabs & filters */}
      <div className="shrink-0 space-y-3 border-b border-border px-6 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="tablist" aria-label="Revision views" className="flex flex-wrap gap-1.5">
            {VIEW_TABS.map((tab) => {
              const active = view === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`revision-tab-${tab.id}`}
                  onClick={() => setView(tab.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-control border px-2.5 py-1 text-xs font-medium transition-colors",
                    active
                      ? "border-accent bg-surface-elevated text-ink-primary"
                      : "border-border bg-surface text-ink-secondary hover:text-ink-primary",
                  )}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-[11px] opacity-80">
                    {formatQueueCount(workspace.counts[tab.id], queueState.kind)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 font-mono text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1">
              <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
              Est. {formatQueueCount(workspace.totalEstimatedMinutes, queueState.kind)} min
            </span>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="underline hover:text-ink-primary"
              >
                Clear selection ({selectedIds.length})
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <SlidersHorizontal className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
          <input
            type="search"
            aria-label="Filter revision questions"
            placeholder="Search title, LC id, or topic"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-w-44 rounded-control border border-border bg-surface px-2.5 py-1 text-ink-primary placeholder:text-ink-secondary"
          />
          <select
            aria-label="Filter by topic"
            value={topicId}
            onChange={(e) => setTopicId(e.target.value)}
            className="rounded-control border border-border bg-surface px-2 py-1 text-ink-primary"
          >
            <option value="all">All topics</option>
            {curriculum.topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by difficulty"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as Difficulty | "all")}
            className="rounded-control border border-border bg-surface px-2 py-1 text-ink-primary"
          >
            <option value="all">All difficulties</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
          <select
            aria-label="Filter by mastery"
            value={masteryFilter}
            onChange={(e) => setMasteryFilter(e.target.value as MasteryState | "all")}
            className="rounded-control border border-border bg-surface px-2 py-1 text-ink-primary"
          >
            <option value="all">All states</option>
            {MASTERY_STATES.map((m) => (
              <option key={m} value={m}>
                {MASTERY_LABELS[m]}
              </option>
            ))}
          </select>
          <select
            aria-label="Sort revision queue"
            value={sort}
            onChange={(e) => setSort(e.target.value as RevisionSortId)}
            className="ml-auto rounded-control border border-border bg-surface px-2 py-1 text-ink-primary"
          >
            <option value="priority">Sort: Priority & aging</option>
            <option value="due_date">Sort: Due date</option>
            <option value="difficulty">Sort: Difficulty</option>
            <option value="practice_number">Sort: Curriculum #</option>
            <option value="estimated_minutes">Sort: Est. minutes</option>
          </select>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 space-y-5">
        {derivedMockReviews.length > 0 && (
          <section
            data-testid="revision-mock-reviews"
            aria-label="Released mock review items"
            className="rounded-card border border-border bg-surface p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-ink-primary">
                  Released mock questions ({visibleMockReviews.length} of{" "}
                  {derivedMockReviews.length})
                </h2>
                <p className="text-[11px] text-ink-secondary">
                  Only attempted mock questions are released here. Separate from practice coverage,
                  independent progress and mastery.
                </p>
              </div>
              <span className="font-mono text-[11px] text-ink-secondary">
                Due now: {derivedMockReviews.filter((m) => m.derived.isDue).length} · Upcoming:{" "}
                {
                  derivedMockReviews.filter(
                    (m) => m.derived.dueDate !== null && m.derived.dueDate > learning.todayKey,
                  ).length
                }
              </span>
            </div>

            {visibleMockReviews.length === 0 ? (
              <p className="text-[11px] text-ink-muted">
                No released mock questions in {VIEW_TABS.find((t) => t.id === view)?.label}. Switch
                to All or Upcoming to view scheduled mock reviews.
              </p>
            ) : (
            <div className="space-y-1.5">
              {visibleMockReviews.map(({ item, derived }) => {
                const isExpanded = expandedMockReviewId === item.id;
                const noteDraft = mockReviewNotes[item.id] ?? "";
                return (
                  <div
                    key={item.id}
                    data-testid={`mock-review-item-${item.itemId}`}
                    className="rounded-control border border-border bg-canvas"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-ink-primary">{item.label}</span>
                          <span className="rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] text-ink-secondary">
                            {item.mockLabel}
                          </span>
                          <span className="rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] text-ink-secondary">
                            Mock initial: {getAttemptOutcomeMeta(item.initialOutcome).shortLabel}
                          </span>
                          {derived.followUpCount > 0 && (
                            <span className="rounded border border-accent/40 bg-accent/10 px-1.5 py-0.5 text-[10px] text-accent">
                              {derived.followUpCount} ordinary{" "}
                              {derived.followUpCount === 1 ? "review" : "reviews"}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-secondary font-mono">
                          {derived.dueDate && (
                            <span>
                              Due {derived.dueDate}
                              {derived.overdueDays > 0 && ` (${derived.overdueDays}d overdue)`}
                            </span>
                          )}
                          {derived.intervalDays !== null && (
                            <span>Interval {derived.intervalDays}d</span>
                          )}
                          <span>{derived.isDue ? "Due" : "Upcoming"}</span>
                        </div>
                      </div>
                      {onRecordMockReview && (
                        <Button
                          size="sm"
                          variant="secondary"
                          data-testid={`mock-review-toggle-${item.itemId}`}
                          onClick={() =>
                            setExpandedMockReviewId(isExpanded ? null : item.id)
                          }
                        >
                          {isExpanded ? "Close" : "Record review"}
                        </Button>
                      )}
                    </div>

                    {isExpanded && onRecordMockReview && (
                      <div className="space-y-3 border-t border-border bg-surface/60 px-3 py-3 text-xs">
                        {item.prompt && (
                          <p className="rounded-control border border-border bg-canvas px-3 py-2 text-ink-secondary">
                            {item.prompt.startsWith("https://leetcode.com/problems/") ? (
                              <a href={item.prompt} target="_blank" rel="noopener noreferrer" className="underline break-all">
                                {item.prompt}
                              </a>
                            ) : item.prompt}
                          </p>
                        )}
                        <p className="text-[11px] text-ink-secondary">{derived.explanation}</p>
                        <label className="block space-y-1 text-[11px] text-ink-secondary">
                          <span>Ordinary review note (optional)</span>
                          <input
                            type="text"
                            value={noteDraft}
                            onChange={(e) =>
                              setMockReviewNotes((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            placeholder="Optional takeaway for this follow-up review"
                            className="w-full rounded-control border border-border bg-canvas px-2.5 py-1 text-xs text-ink-primary"
                          />
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {ATTEMPT_OUTCOMES.map((meta) => (
                            <Button
                              key={meta.id}
                              size="sm"
                              variant="secondary"
                              data-testid={`mock-review-record-${item.itemId}-${meta.id}`}
                              onClick={() => {
                                onRecordMockReview(item.id, meta.id, noteDraft);
                                setMockReviewNotes((prev) => ({ ...prev, [item.id]: "" }));
                                setExpandedMockReviewId(null);
                              }}
                            >
                              {meta.shortLabel}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            )}
          </section>
        )}

        {/* Weak-pattern practice & Prior-solve assessment banners */}
        {(weakPatterns.length > 0 || priorSolveQueue.length > 0) && (
          <div className="grid gap-3 md:grid-cols-2">
            {weakPatterns.length > 0 && (
              <div
                data-testid="weak-patterns-card"
                className="rounded-card border border-border bg-surface p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    Weak patterns ({weakPatterns.length})
                  </span>
                  <span className="font-mono text-[11px] text-ink-secondary">
                    ≥{settings.weakPatternMinQuestions} Qs · ≥{settings.weakPatternMinWeakEvents}{" "}
                    weak days
                  </span>
                </div>
                <div className="space-y-1.5">
                  {weakPatterns.slice(0, 3).map((pattern) => (
                    <div
                      key={pattern.subtopicId}
                      className="flex items-center justify-between gap-2 rounded-control border border-border/70 bg-canvas px-2.5 py-1.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-ink-primary">
                          {pattern.subtopicTitle}
                        </div>
                        <div className="text-[11px] text-ink-secondary">
                          {pattern.topicTitle} · {pattern.weakEvents} weak events
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          onStartRevisionSession(pattern.questionIds, {
                            blind: settings.defaultBlindMode,
                            revisionMode: settings.defaultRevisionMode,
                          })
                        }
                      >
                        Practice ({pattern.questionIds.length})
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {priorSolveQueue.length > 0 && (
              <div
                data-testid="prior-solve-assessment-card"
                className="rounded-card border border-border bg-surface p-3.5 flex flex-col justify-between gap-2"
              >
                <div>
                  <h2 className="text-xs font-semibold text-ink-primary">
                    Prior-solve verification ({priorSolveQueue.length} remaining)
                  </h2>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Assess previously solved problems in curriculum order to establish an
                    independent baseline without conflating coverage or mastery.
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-ink-secondary">
                    Next: #{priorSolveQueue[0].practiceNumber} {priorSolveQueue[0].title}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      onStartRevisionSession(
                        priorSolveQueue.slice(0, 5).map((q) => q.id),
                        { blind: settings.defaultBlindMode, revisionMode: "full_solve" },
                      )
                    }
                  >
                    Assess next 5
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Main Revision List */}
        {queueState.kind === "loading" ? (
          <RevisionQueueSkeleton />
        ) : queueState.kind === "failed-no-cache" ? (
          <div
            role="alert"
            data-testid="revision-failed-no-cache"
            className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-red-500/40 bg-red-500/10 p-4 text-xs text-ink-primary"
          >
            <div className="space-y-1">
              <p className="text-sm font-semibold text-ink-primary">
                Couldn&apos;t load your reviews
              </p>
              <p className="text-ink-secondary">
                We can&apos;t confirm what&apos;s due without a saved copy. Your schedule hasn&apos;t changed.
              </p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              data-testid="revision-retry-load"
              onClick={onRetry}
            >
              Retry
            </Button>
          </div>
        ) : workspace.items.length === 0 ? (
          queueState.emptyKind === "filtered-empty" ? (
            <div
              data-testid="revision-empty-filtered"
              className="rounded-card border border-border bg-surface p-6 text-center space-y-2.5"
            >
              <SlidersHorizontal className="mx-auto h-5 w-5 text-ink-secondary" aria-hidden="true" />
              <p className="text-sm font-medium text-ink-primary">
                No reviews match these filters
              </p>
              <p className="text-xs text-ink-secondary">
                Try clearing your search or filter selections to see scheduled reviews.
              </p>
              <div>
                <Button
                  size="sm"
                  variant="secondary"
                  data-testid="revision-clear-filters"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              </div>
            </div>
          ) : queueState.emptyKind === "first-use" ? (
            <div
              data-testid="revision-empty-first-use"
              className="rounded-card border border-border bg-surface p-6 text-center space-y-2.5"
            >
              <CalendarClock className="mx-auto h-5 w-5 text-ink-secondary" aria-hidden="true" />
              <p className="text-sm font-medium text-ink-primary">
                No reviews scheduled yet
              </p>
              <p className="text-xs text-ink-secondary">
                Record your first practice attempt to start building your spaced-repetition queue.
              </p>
              {onReturnToToday && (
                <div>
                  <Button
                    size="sm"
                    data-testid="revision-return-today"
                    onClick={onReturnToToday}
                  >
                    Go to Today
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div
              data-testid="revision-empty-caught-up"
              className="rounded-card border border-border bg-surface p-6 text-center space-y-2.5"
            >
              <Check className="mx-auto h-5 w-5 text-emerald-400" aria-hidden="true" />
              <p className="text-sm font-medium text-ink-primary">All caught up</p>
              <p className="text-xs text-ink-secondary">
                No reviews are due in {VIEW_TABS.find((t) => t.id === view)?.label}.
                {nextScheduledDueDate
                  ? ` Your next review is scheduled for ${nextScheduledDueDate}.`
                  : " Switch to Upcoming or All to inspect your schedule."}
              </p>
              {onReturnToToday && (
                <div>
                  <Button
                    size="sm"
                    data-testid="revision-return-today"
                    onClick={onReturnToToday}
                  >
                    Return to Today
                  </Button>
                </div>
              )}
            </div>
          )
        ) : (
          <div className="space-y-1.5" data-testid="revision-list">
            {workspace.items.map(({ question, state, estimatedMinutes, agingBoost }) => {
              const expanded = expandedQuestionId === question.id;
              const selected = selectedIds.includes(question.id);
              const qAttempts = (attemptsByQuestion.get(question.id) ?? []).filter(
                (a) => !a.deletedAt,
              );

              return (
                <div
                  key={question.id}
                  data-testid={`revision-row-${question.id}`}
                  data-mastery={state.masteryState}
                  data-due-date={state.dueDate ?? ""}
                  className="rounded-control border border-border bg-surface"
                >
                  <div className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-xs">
                    <input
                      type="checkbox"
                      aria-label={`Select ${question.title}`}
                      checked={selected}
                      onChange={() => toggleSelect(question.id)}
                    />
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-label={`Inspect ${question.title}`}
                      onClick={() =>
                        setExpandedQuestionId(expanded ? null : question.id)
                      }
                      className="text-ink-secondary hover:text-ink-primary"
                    >
                      {expanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-ink-secondary">
                          #{question.practiceNumber} · LC {question.leetcodeId}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenQuestion(question)}
                          className="font-medium text-ink-primary hover:underline text-left"
                        >
                          {question.title}
                        </button>
                        <span className="rounded border border-border px-1.5 py-0.5 text-[10px] text-ink-secondary">
                          {question.difficulty}
                        </span>
                        <span
                          data-testid={`mastery-badge-${question.id}`}
                          className={cn(
                            "rounded border px-1.5 py-0.5 text-[10px] font-medium",
                            state.masteryState === "mastered"
                              ? "border-success/50 bg-success/10 text-success"
                              : state.masteryState === "weakened"
                                ? "border-ink-primary/60 bg-canvas text-ink-primary"
                                : "border-border bg-canvas text-ink-secondary",
                          )}
                        >
                          {MASTERY_LABELS[state.masteryState]}
                        </span>
                        {state.everMastered && state.masteryState === "weakened" && (
                          <span className="rounded border border-dashed border-border px-1.5 py-0.5 text-[10px] text-ink-secondary">
                            Past mastery · {state.recoveryStreak}/2 recovery
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-secondary">
                        <span>
                          {question.topicTitle} · {question.subtopicTitle}
                        </span>
                        {state.dueDate && (
                          <span className="font-mono">
                            Due {state.dueDate}
                            {state.originalDueDate &&
                              state.originalDueDate !== state.dueDate &&
                              ` (orig. ${state.originalDueDate})`}
                            {state.overdueDays > 0 && ` (${state.overdueDays}d overdue)`}
                            {agingBoost > 0 && ` · aged +${agingBoost}`}
                          </span>
                        )}
                        {state.intervalDays !== null && (
                          <span className="font-mono">Interval {state.intervalDays}d</span>
                        )}
                        <span className="font-mono">~{estimatedMinutes}m</span>
                      </div>
                    </div>

                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        onStartRevisionSession([question.id], {
                          blind: settings.defaultBlindMode,
                          revisionMode: settings.defaultRevisionMode,
                        })
                      }
                    >
                      <Play className="h-3 w-3" aria-hidden="true" />
                      <span>Revise</span>
                    </Button>
                  </div>

                  {expanded && (
                    <div
                      data-testid={`revision-detail-${question.id}`}
                      className="space-y-4 border-t border-border bg-canvas/70 px-4 py-3 text-xs"
                    >
                      <p className="text-ink-secondary" data-testid={`revision-explanation-${question.id}`}>
                        {state.explanation}
                      </p>

                      {/* Manual schedule & mastery override */}
                      <OverrideEditor
                        questionId={question.id}
                        currentDue={state.manualDueOverride?.date ?? ""}
                        currentDueReason={state.manualDueOverride?.reason ?? ""}
                        currentMastery={state.manualMasteryOverride?.state ?? ""}
                        currentMasteryReason={state.manualMasteryOverride?.reason ?? ""}
                        hasOverride={Boolean(state.manualDueOverride || state.manualMasteryOverride)}
                        onSave={onSaveOverride}
                        onClear={() => onClearOverride(question.id)}
                      />

                      {/* Attempt history with Edit / Undo / Confirmed Delete */}
                      <div className="space-y-2">
                        <h3 className="font-semibold text-ink-primary">
                          Attempt history ({qAttempts.length})
                        </h3>
                        {qAttempts.length === 0 ? (
                          <p className="text-ink-secondary">No recorded attempts yet.</p>
                        ) : (
                          <div className="space-y-1.5">
                            {qAttempts
                              .slice()
                              .reverse()
                              .map((attempt) => {
                                const isEditing = editingAttemptId === attempt.id;
                                const isConfirmingDelete = confirmDeleteId === attempt.id;
                                return (
                                  <div
                                    key={attempt.id}
                                    data-testid={`attempt-history-item-${attempt.id}`}
                                    className="rounded-control border border-border bg-surface px-3 py-2 space-y-2"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-medium text-ink-primary">
                                          {getAttemptOutcomeMeta(attempt.outcome).label}
                                        </span>
                                        <span className="font-mono text-[11px] text-ink-secondary">
                                          {attempt.recordedAt.slice(0, 16).replace("T", " ")}
                                        </span>
                                        {attempt.mode && attempt.mode !== "full_solve" && (
                                          <span className="rounded border border-border px-1.5 py-0.5 text-[10px]">
                                            {attempt.mode}
                                          </span>
                                        )}
                                        {attempt.assistance !== undefined && (
                                          <span className="font-mono text-[11px] text-ink-secondary">
                                            Help {attempt.assistance}
                                          </span>
                                        )}
                                        {attempt.earlyReassessment && (
                                          <span className="rounded border border-border px-1.5 py-0.5 text-[10px]">
                                            Early reassessment
                                          </span>
                                        )}
                                        {attempt.editedAt && (
                                          <span className="text-[10px] text-ink-secondary">
                                            (edited)
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-1.5">
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          data-testid={`edit-attempt-${attempt.id}`}
                                          onClick={() =>
                                            setEditingAttemptId(isEditing ? null : attempt.id)
                                          }
                                        >
                                          {isEditing ? "Cancel" : "Edit"}
                                        </Button>
                                        {isConfirmingDelete ? (
                                          <>
                                            <Button
                                              size="sm"
                                              variant="secondary"
                                              data-testid={`confirm-delete-attempt-${attempt.id}`}
                                              onClick={() => {
                                                setUndoBanner({
                                                  attemptId: attempt.id,
                                                  previous: {
                                                    ...attempt,
                                                    deletedAt: new Date().toISOString(),
                                                  },
                                                  label: `Deleted attempt on ${question.title}. Schedule recalculated.`,
                                                });
                                                onDeleteAttempt(attempt.id);
                                                setConfirmDeleteId(null);
                                              }}
                                            >
                                              Confirm delete
                                            </Button>
                                            <Button
                                              size="sm"
                                              variant="ghost"
                                              onClick={() => setConfirmDeleteId(null)}
                                            >
                                              Keep
                                            </Button>
                                          </>
                                        ) : (
                                          <Button
                                            size="sm"
                                            variant="ghost"
                                            aria-label="Delete attempt"
                                            data-testid={`delete-attempt-${attempt.id}`}
                                            onClick={() => setConfirmDeleteId(attempt.id)}
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </Button>
                                        )}
                                      </div>
                                    </div>

                                    {attempt.note && (
                                      <p className="text-[11px] text-ink-secondary">
                                        Note: {attempt.note}
                                      </p>
                                    )}

                                    {isEditing && (
                                      <AttemptInlineEditor
                                        attempt={attempt}
                                        onSave={(patch) => {
                                          setUndoBanner({
                                            attemptId: attempt.id,
                                            previous: attempt,
                                            label: `Updated attempt on ${question.title}. Schedule recalculated.`,
                                          });
                                          onUpdateAttempt(attempt.id, patch);
                                          setEditingAttemptId(null);
                                        }}
                                      />
                                    )}
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function OverrideEditor({
  questionId,
  currentDue,
  currentDueReason,
  currentMastery,
  currentMasteryReason,
  hasOverride,
  onSave,
  onClear,
}: {
  questionId: string;
  currentDue: string;
  currentDueReason: string;
  currentMastery: MasteryState | "";
  currentMasteryReason: string;
  hasOverride: boolean;
  onSave: (override: QuestionOverride) => void;
  onClear: () => void;
}) {
  const [dueDate, setDueDate] = useState(currentDue);
  const [dueReason, setDueReason] = useState(currentDueReason);
  const [mastery, setMastery] = useState<MasteryState | "">(currentMastery);
  const [masteryReason, setMasteryReason] = useState(currentMasteryReason);

  return (
    <form
      className="rounded-control border border-border bg-surface p-3 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          questionId,
          ...(dueDate ? { manualDueDate: dueDate } : {}),
          ...(dueReason.trim() ? { manualDueReason: dueReason.trim() } : {}),
          ...(mastery ? { manualMastery: mastery } : {}),
          ...(masteryReason.trim() ? { manualMasteryReason: masteryReason.trim() } : {}),
          updatedAt: new Date().toISOString(),
        });
      }}
    >
      <div className="flex items-center justify-between">
        <span className="font-semibold text-ink-primary">Manual reschedule & mastery override</span>
        {hasOverride && (
          <Button type="button" size="sm" variant="ghost" onClick={onClear}>
            Clear override
          </Button>
        )}
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-ink-secondary">
          <span>Due date</span>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full rounded-control border border-border bg-canvas px-2 py-1 font-mono text-ink-primary"
          />
        </label>
        <label className="space-y-1 text-ink-secondary">
          <span>Due reason</span>
          <input
            type="text"
            placeholder="Optional reason"
            value={dueReason}
            onChange={(e) => setDueReason(e.target.value)}
            className="w-full rounded-control border border-border bg-canvas px-2 py-1 text-ink-primary"
          />
        </label>
        <label className="space-y-1 text-ink-secondary">
          <span>Mastery override</span>
          <select
            value={mastery}
            onChange={(e) => setMastery(e.target.value as MasteryState | "")}
            className="w-full rounded-control border border-border bg-canvas px-2 py-1 text-ink-primary"
          >
            <option value="">Automatic</option>
            {MASTERY_STATES.map((m) => (
              <option key={m} value={m}>
                {MASTERY_LABELS[m]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-ink-secondary">
          <span>Mastery reason</span>
          <input
            type="text"
            placeholder="Optional reason"
            value={masteryReason}
            onChange={(e) => setMasteryReason(e.target.value)}
            className="w-full rounded-control border border-border bg-canvas px-2 py-1 text-ink-primary"
          />
        </label>
      </div>
      <Button type="submit" size="sm" variant="secondary">
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Save override</span>
      </Button>
    </form>
  );
}

function AttemptInlineEditor({
  attempt,
  onSave,
}: {
  attempt: AttemptRecord;
  onSave: (patch: Partial<AttemptRecord>) => void;
}) {
  const [outcome, setOutcome] = useState<AttemptOutcome>(attempt.outcome);
  const [assistance, setAssistance] = useState<string>(
    attempt.assistance === undefined ? "" : String(attempt.assistance),
  );
  const [mode, setMode] = useState<RevisionMode>(attempt.mode ?? "full_solve");
  const [note, setNote] = useState(attempt.note ?? "");
  const [earlyReassessment, setEarlyReassessment] = useState(Boolean(attempt.earlyReassessment));

  return (
    <form
      className="grid gap-2 border-t border-border pt-2 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          outcome,
          assistance: assistance === "" ? undefined : Number(assistance),
          mode,
          note: note || undefined,
          earlyReassessment,
          editedAt: new Date().toISOString(),
        });
      }}
    >
      <label className="space-y-1 text-ink-secondary">
        <span>Outcome</span>
        <select
          aria-label="Edit outcome"
          value={outcome}
          onChange={(e) => setOutcome(e.target.value as AttemptOutcome)}
          className="w-full rounded-control border border-border bg-canvas px-2 py-1 text-ink-primary"
        >
          {ATTEMPT_OUTCOMES.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1 text-ink-secondary">
        <span>Assistance</span>
        <select
          aria-label="Edit assistance"
          value={assistance}
          onChange={(e) => setAssistance(e.target.value)}
          className="w-full rounded-control border border-border bg-canvas px-2 py-1 text-ink-primary"
        >
          <option value="">None / Unspecified</option>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <option key={lvl} value={lvl}>
              {lvl}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1 text-ink-secondary">
        <span>Mode</span>
        <select
          aria-label="Edit mode"
          value={mode}
          onChange={(e) => setMode(e.target.value as RevisionMode)}
          className="w-full rounded-control border border-border bg-canvas px-2 py-1 text-ink-primary"
        >
          {REVISION_MODES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1 text-ink-secondary">
        <span>Note</span>
        <input
          type="text"
          aria-label="Edit note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="w-full rounded-control border border-border bg-canvas px-2 py-1 text-ink-primary"
        />
      </label>
      <label className="flex items-center gap-2 text-ink-primary sm:col-span-2">
        <input
          type="checkbox"
          checked={earlyReassessment}
          onChange={(e) => setEarlyReassessment(e.target.checked)}
        />
        <span>Explicit early reassessment</span>
      </label>
      <div className="sm:col-span-2 flex justify-end">
        <Button type="submit" size="sm" data-testid={`save-attempt-edit-${attempt.id}`}>
          Save correction
        </Button>
      </div>
    </form>
  );
}
