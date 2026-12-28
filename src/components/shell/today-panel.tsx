"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  GitBranch,
  List,
  PanelRightClose,
  Play,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { getQuestionRecommendation } from "@/lib/curriculum/roadmap-graph";
import type { TopicDetail } from "@/lib/curriculum/types";
import type { TodayFocusReturnTarget } from "@/lib/shell/context-panel";
import {
  resolveTodayReturnQueueIndex,
  type TodayPracticeQueue,
  type TodayQueueItem,
} from "@/lib/shell/today-queue";
import type {
  TodayDayStatus,
  TodayWorkspaceModel,
} from "@/lib/shell/today-workspace";
import {
  isEditableTargetElement,
  isNativeInteractiveControl,
  resolvePracticeShortcut,
  stepBoundedIndex,
} from "@/lib/shell/practice-shortcuts";
import {
  DifficultyBadge,
  PriorReviewBadge,
  QuestionDependencyCue,
} from "@/components/curriculum/curriculum-badges";
import { Button } from "@/components/ui/button";
import { DensityToggle } from "./density-toggle";
import { SkeletonBlock, TodayPanelSkeleton } from "./skeletons";

interface TodayPanelProps {
  sessionControls: React.ReactNode;
  plannerSection?: React.ReactNode;
  queue: TodayPracticeQueue;
  workspaceModel?: TodayWorkspaceModel;
  topicById: ReadonlyMap<string, TopicDetail>;
  isLoading?: boolean;
  pendingFocusTarget?: TodayFocusReturnTarget | null;
  isCommandPaletteOpen?: boolean;
  isFocusModeActive?: boolean;
  onFocusTargetRestored?: () => void;
  onStartSession?: () => void;
  onOpenRevision?: () => void;
  onOpenKnowledge?: () => void;
  onOpenPlanner?: () => void;
  onOpenQueueItem: (
    item: TodayQueueItem,
    returnFocusTo: TodayFocusReturnTarget,
  ) => void;
  onOpenAllProblems: () => void;
  onOpenRoadmap: () => void;
  onCollapsePanel: () => void;
}

const DAY_STATUS_LABELS: Record<TodayDayStatus, string> = {
  resumed: "In progress",
  overdue: "Overdue",
  "caught-up": "Caught up",
  "no-start-date": "Flexible",
  active: "On track",
};

const DAY_STATUS_STYLES: Record<TodayDayStatus, string> = {
  resumed: "border-accent/45 bg-accent/10 text-accent",
  overdue: "border-warning/45 bg-warning/10 text-warning",
  "caught-up": "border-success/45 bg-success/10 text-success",
  "no-start-date": "border-border bg-surface-subtle text-ink-secondary",
  active: "border-border bg-surface-subtle text-ink-secondary",
};

function formatOutcomeLabel(outcome: string): string {
  switch (outcome) {
    case "confident_and_optimal":
      return "Optimal";
    case "independent_with_difficulty":
      return "Independent";
    case "solved_with_help":
      return "With help";
    case "could_not_solve":
      return "Retry";
    default:
      return outcome.replace(/_/g, " ");
  }
}

function findPrimaryTodayAction(panel: HTMLElement): HTMLElement | null {
  return (
    panel.querySelector<HTMLButtonElement>(
      '[data-testid="today-open-question"]:not(:disabled)',
    ) ??
    panel.querySelector<HTMLButtonElement>(
      '[data-testid="today-complete-all-problems"]',
    )
  );
}

export function TodayPanel({
  sessionControls,
  plannerSection,
  queue,
  workspaceModel,
  topicById,
  isLoading = false,
  pendingFocusTarget,
  isCommandPaletteOpen = false,
  isFocusModeActive = false,
  onFocusTargetRestored,
  onStartSession,
  onOpenRevision,
  onOpenKnowledge,
  onOpenPlanner,
  onOpenQueueItem,
  onOpenAllProblems,
  onOpenRoadmap,
  onCollapsePanel,
}: TodayPanelProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const queueScrollRef = useRef<HTMLDivElement | null>(null);
  const [journalExpanded, setJournalExpanded] = useState(false);
  const upcomingItems = queue.items.slice(1);

  useEffect(() => {
    if (!pendingFocusTarget || !panelRef.current) {
      return;
    }

    const panel = panelRef.current;
    if (
      typeof pendingFocusTarget.scrollTop === "number" &&
      queueScrollRef.current
    ) {
      queueScrollRef.current.scrollTop = pendingFocusTarget.scrollTop;
    }

    let targetEl: HTMLElement | null = null;

    if (pendingFocusTarget.kind === "today-queue-item") {
      const escapedQuestionId = CSS.escape(pendingFocusTarget.questionId);
      targetEl = panel.querySelector<HTMLElement>(
        `[data-today-queue-item="${escapedQuestionId}"]`,
      );

      if (!targetEl) {
        const queueButtons = Array.from(
          panel.querySelectorAll<HTMLElement>("[data-today-queue-item]"),
        );
        const returnIndex = resolveTodayReturnQueueIndex(
          queueButtons.length,
          pendingFocusTarget.queueIndex ?? 0,
        );
        if (returnIndex !== null) {
          targetEl = queueButtons[returnIndex] ?? null;
        }
      }

      if (!targetEl) {
        targetEl = findPrimaryTodayAction(panel);
      }
    } else if (pendingFocusTarget.kind === "today-open-question") {
      targetEl = findPrimaryTodayAction(panel);
    }

    (targetEl ?? panel).focus({ preventScroll: true });
    onFocusTargetRestored?.();
  }, [pendingFocusTarget, onFocusTargetRestored]);

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (document.querySelector(".session-dialog[open]")) {
        return;
      }
      const action = resolvePracticeShortcut(event, {
        panelKind: "today",
        isCommandPaletteOpen,
        isRightPanelCollapsed: false,
        isFocusModeActive,
        isEditableTarget: isEditableTargetElement(event.target),
        isNativeControlTarget: isNativeInteractiveControl(event.target),
        hasExpandedQuestion: false,
      });

      if (
        !action ||
        (action.kind !== "navigate-next" && action.kind !== "navigate-previous")
      ) {
        return;
      }

      const panel = panelRef.current;
      if (!panel) {
        return;
      }

      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          '[data-testid="today-open-question"]:not(:disabled), [data-today-queue-item]',
        ),
      );
      if (focusables.length === 0) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const activeEl =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      const currentIndex = activeEl ? focusables.indexOf(activeEl) : -1;
      const nextIndex = stepBoundedIndex(
        currentIndex,
        focusables.length,
        action.kind === "navigate-next" ? "next" : "previous",
      );

      const target = focusables[nextIndex];
      if (target) {
        target.scrollIntoView({ block: "nearest", behavior: "auto" });
        target.focus({ preventScroll: true });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isCommandPaletteOpen, isFocusModeActive]);

  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      data-testid="today-panel"
      data-remaining-count={queue.remainingCount}
      data-covered-count={queue.coveredCount}
      aria-label="Today panel"
      className="flex h-full flex-col bg-canvas outline-none"
    >
      <div className="border-b border-border bg-surface px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
            <h2 className="text-[13px] font-medium text-ink-primary">Today</h2>
          </div>

          <div className="flex items-center gap-2">
            {isLoading ? (
              <SkeletonBlock className="inline-block h-3.5 w-20" />
            ) : (
              <span
                data-testid="today-covered-summary"
                className="font-mono text-xs tabular-nums text-ink-secondary"
              >
                {queue.coveredCount}/{queue.totalCount} covered
              </span>
            )}

            <Button
              variant="ghost"
              size="icon-sm"
              data-testid="collapse-right-panel"
              onClick={onCollapsePanel}
              aria-label="Collapse right panel"
              title="Collapse right panel"
              className="shrink-0"
            >
              <PanelRightClose className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {workspaceModel && !isLoading && (
        <div
          data-testid="today-queue-header"
          data-day-status={workspaceModel.dayStatus}
          className="border-b border-border bg-surface px-3.5 py-2 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                data-testid="today-day-status"
                className={`rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium ${DAY_STATUS_STYLES[workspaceModel.dayStatus]}`}
              >
                {DAY_STATUS_LABELS[workspaceModel.dayStatus]}
              </span>
              <span
                data-testid="today-remaining-time"
                className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-ink-secondary"
              >
                <Clock className="h-3 w-3" aria-hidden="true" />
                {workspaceModel.timeSummary.remainingMinutes > 0
                  ? `${workspaceModel.timeSummary.remainingMinutes}m left`
                  : "0m left"}
              </span>
            </div>

            {onStartSession && (
              <Button
                size="sm"
                data-testid="today-start-session"
                onClick={onStartSession}
                className="h-7 px-2.5 text-[11px]"
              >
                <Play className="h-3 w-3" aria-hidden="true" />
                <span>
                  {workspaceModel.hasActiveSession
                    ? "Resume session"
                    : "Start session"}
                </span>
              </Button>
            )}
          </div>

          {!workspaceModel.timeSummary.hasStartDate && (
            <div
              data-testid="today-no-start-date-note"
              className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-ink-secondary"
            >
              <span>No start date set · using estimated durations</span>
              {onOpenPlanner && (
                <button
                  type="button"
                  onClick={onOpenPlanner}
                  className="shrink-0 font-medium text-ink-primary underline hover:opacity-80"
                >
                  Set date
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
      {plannerSection && (
        <div className="border-b border-border px-3.5 py-2.5">{plannerSection}</div>
      )}
      {sessionControls}
      {isLoading ? (
        <TodayPanelSkeleton />
      ) : queue.next ? (
        <div className="flex flex-col gap-1.5 p-2.5">
          {workspaceModel && workspaceModel.dueReviews.length > 0 && (
            <div
              data-testid="today-due-reviews-group"
              className="shrink-0 rounded-[6px] border border-border bg-surface px-3 py-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px]">
                  <RotateCcw
                    className="h-3.5 w-3.5 text-status-due"
                    aria-hidden="true"
                  />
                  <span className="font-[450] text-ink-primary">
                    Due reviews
                  </span>
                  <span className="font-mono tabular-nums text-ink-secondary">
                    {workspaceModel.dueReviews.length} ·{" "}
                    {workspaceModel.timeSummary.reviewMinutes}m
                  </span>
                  {workspaceModel.overdueCount > 0 && (
                    <span className="rounded-[4px] border border-warning/40 bg-warning/10 px-1 py-0.5 text-[10px] font-medium text-warning">
                      {workspaceModel.overdueCount} overdue
                    </span>
                  )}
                </div>
                {onOpenRevision && (
                  <button
                    type="button"
                    data-testid="today-reviews-open-revision"
                    onClick={onOpenRevision}
                    className="text-[11px] font-medium text-ink-primary underline hover:opacity-80"
                  >
                    Review
                  </button>
                )}
              </div>
              <ul className="mt-1.5 space-y-1">
                {workspaceModel.dueReviews.slice(0, 2).map((review) => (
                  <li
                    key={review.question.id}
                    className="flex items-center justify-between gap-2 text-[11px] text-ink-secondary"
                  >
                    <span className="min-w-0 truncate text-ink-primary">
                      {review.question.title}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums">
                      {review.isOverdue
                        ? `${review.overdueDays}d late`
                        : `${review.estimatedMinutes}m`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div
            data-testid="today-recommended-card"
            data-question-id={queue.next.question.id}
            data-practice-number={queue.next.question.practiceNumber}
            className="shrink-0 rounded-[6px] border border-border bg-surface p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] text-ink-secondary">
                <span className="rounded-[4px] border border-status-due/45 bg-status-due/10 px-1.5 py-0.5 text-[10px] font-medium text-status-due">
                  Next
                </span>
                <span className="font-mono tabular-nums text-ink-primary/90">
                  #{queue.next.question.practiceNumber}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  LC {queue.next.question.leetcodeId}
                </span>
              </div>

              <DifficultyBadge difficulty={queue.next.question.difficulty} />
            </div>

            <h3
              data-testid="today-recommended-title"
              className="mt-2 text-[15px] font-medium leading-snug tracking-[-0.01em] text-ink-primary"
            >
              {queue.next.question.title}
            </h3>

            <p
              data-testid="today-recommended-topic"
              className="mt-0.5 truncate text-xs text-ink-secondary"
            >
              {queue.next.question.topicTitle} ·{" "}
              {queue.next.question.subtopicTitle}
            </p>

            {(queue.next.question.priorReview ||
              Boolean(
                getQuestionRecommendation(queue.next.question.leetcodeId),
              )) && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {queue.next.question.priorReview && (
                  <PriorReviewBadge compact />
                )}
                <QuestionDependencyCue
                  leetcodeId={queue.next.question.leetcodeId}
                  topicById={topicById}
                />
              </div>
            )}

            <Button
              className="mt-3 w-full"
              data-testid="today-open-question"
              onClick={() => {
                if (queue.next) {
                  onOpenQueueItem(queue.next, {
                    kind: "today-open-question",
                    scrollTop: queueScrollRef.current?.scrollTop ?? 0,
                  });
                }
              }}
            >
              <span>Open question</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>

          <div
            data-testid="today-queue-group"
            className="flex flex-col overflow-hidden rounded-[6px] border border-border bg-surface"
          >
            <div className="flex min-h-7 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-1">
              <div className="flex items-center gap-2">
                <h3 className="text-[11px] font-[450] tracking-tight text-ink-secondary">
                  Up next
                </h3>
                <span
                  data-testid="today-queue-summary"
                  className="font-mono text-[11px] tabular-nums text-ink-secondary"
                >
                  {queue.remainingCount} remaining
                </span>
              </div>
              <DensityToggle testIdPrefix="today-density" />
            </div>

            <div
              ref={queueScrollRef}
              data-testid="today-queue-scroll"
              className="max-h-[240px] overflow-y-auto"
            >
              {upcomingItems.length > 0 ? (
                <ol
                  data-testid="today-queue-list"
                  aria-label="Ordered practice queue"
                  className="divide-y divide-border"
                >
                  {upcomingItems.map((item, index) => (
                    <li key={item.question.id}>
                      <button
                        type="button"
                        data-testid={`today-queue-item-${item.question.id}`}
                        data-today-queue-item={item.question.id}
                        data-practice-number={item.question.practiceNumber}
                        data-queue-position={item.position}
                        data-queue-index={index}
                        title={`${item.question.title} · ${item.question.topicTitle} · ${item.question.subtopicTitle}`}
                        onClick={() =>
                          onOpenQueueItem(item, {
                            kind: "today-queue-item",
                            questionId: item.question.id,
                            queueIndex: index,
                            scrollTop: queueScrollRef.current?.scrollTop ?? 0,
                          })
                        }
                        className="group flex min-h-[var(--density-row-min-h)] w-full cursor-pointer items-center gap-2 px-3.5 py-[var(--density-row-py)] text-left transition-[background-color] duration-[180ms] ease-out hover:bg-surface-elevated motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink-primary"
                      >
                        <span className="w-7 shrink-0 text-right font-mono text-[length:var(--type-row-meta-size)] tabular-nums text-ink-secondary">
                          #{item.question.practiceNumber}
                        </span>
                        <span className="density-row-title min-w-0 flex-1 text-[length:var(--type-row-title-size)] font-[450] leading-snug tracking-[-0.01em] text-ink-primary group-hover:underline">
                          {item.question.title}
                        </span>
                        <span className="max-w-[72px] shrink-0 truncate text-[length:var(--type-row-meta-size)] text-ink-secondary">
                          {item.question.topicTitle}
                        </span>
                        <DifficultyBadge
                          difficulty={item.question.difficulty}
                          className="text-[10px]"
                        />
                        <ChevronRight
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-ink-secondary opacity-60 transition-transform duration-[180ms] motion-reduce:transition-none group-hover:translate-x-0.5 group-hover:text-ink-primary group-hover:opacity-100"
                        />
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p
                  data-testid="today-queue-last-item"
                  className="px-3.5 py-2.5 text-xs text-ink-secondary"
                >
                  This is the final remaining question in the curated queue.
                </p>
              )}
            </div>
          </div>

          {workspaceModel && (
            <div className="shrink-0 space-y-1.5">
              <div
                data-testid="today-reflection-group"
                className="flex items-center justify-between gap-2 rounded-[6px] border border-border bg-surface px-3 py-2 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Sparkles
                      className="h-3.5 w-3.5 shrink-0 text-ink-secondary"
                      aria-hidden="true"
                    />
                    <span className="font-[450] text-ink-primary">
                      Reflection
                    </span>
                    {workspaceModel.reflection.estimatedMinutes > 0 && (
                      <span className="font-mono text-[10px] tabular-nums text-ink-secondary">
                        {workspaceModel.reflection.estimatedMinutes}m
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-ink-secondary">
                    {workspaceModel.reflection.prompt}
                  </p>
                </div>
                {onOpenKnowledge && (
                  <button
                    type="button"
                    data-testid="today-open-reflection"
                    onClick={onOpenKnowledge}
                    className="shrink-0 text-[11px] font-medium text-ink-primary underline hover:opacity-80"
                  >
                    Reflect
                  </button>
                )}
              </div>

              <div
                data-testid="today-study-journal"
                className="rounded-[6px] border border-border bg-surface"
              >
                <button
                  type="button"
                  data-testid="today-journal-toggle"
                  aria-expanded={journalExpanded}
                  onClick={() => setJournalExpanded((prev) => !prev)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-[11px] transition-[background-color] duration-[120ms] hover:bg-surface-elevated focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink-primary"
                >
                  <span className="inline-flex items-center gap-1.5 font-[450] text-ink-primary">
                    <BookOpen
                      className="h-3.5 w-3.5 text-ink-secondary"
                      aria-hidden="true"
                    />
                    <span>Study journal</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-ink-secondary">
                    <span>
                      {workspaceModel.journalEntries.length}{" "}
                      {workspaceModel.journalEntries.length === 1
                        ? "entry"
                        : "entries"}
                    </span>
                    {journalExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </span>
                </button>

                {journalExpanded && (
                  <div className="border-t border-border px-3 py-2">
                    {workspaceModel.journalEntries.length > 0 ? (
                      <ol
                        data-testid="today-journal-list"
                        aria-label="Today's study journal"
                        className="max-h-40 space-y-2 overflow-y-auto"
                      >
                        {workspaceModel.journalEntries.map((entry) => (
                          <li
                            key={entry.id}
                            className="border-l-2 border-border pl-2 text-[11px]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="min-w-0 truncate font-[450] text-ink-primary">
                                {entry.title}
                              </span>
                              <span className="shrink-0 font-mono text-[10px] tabular-nums text-ink-secondary">
                                {formatOutcomeLabel(entry.outcome)}
                                {entry.durationMinutes
                                  ? ` · ${entry.durationMinutes}m`
                                  : ""}
                              </span>
                            </div>
                            {entry.noteSnippet && (
                              <p className="mt-0.5 truncate text-[10px] text-ink-secondary">
                                {entry.noteSnippet}
                              </p>
                            )}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p
                        data-testid="today-journal-empty"
                        className="text-[11px] text-ink-secondary"
                      >
                        No entries yet today. Completed attempts and notes appear
                        here.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            data-testid="today-all-problems-link"
            onClick={onOpenAllProblems}
            className="flex h-9 shrink-0 w-full cursor-pointer items-center justify-between rounded-[6px] border border-border bg-surface px-3.5 text-xs font-medium text-ink-secondary transition-[background-color,border-color,color,transform] duration-[180ms] ease-out hover:border-[#3A3D47] hover:bg-surface-elevated hover:text-ink-primary active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
          >
            <span className="inline-flex items-center gap-2">
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span>All Problems</span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums">
              <span>{queue.totalCount}</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col justify-between p-4">
          <div
            data-testid="today-queue-complete"
            className="rounded-card border border-success/40 bg-surface p-4"
          >
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-success">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{queue.coveredCount === queue.totalCount ? "Practice complete" : "Queue clear"}</span>
            </div>
            {queue.coveredCount < queue.totalCount ? <p>No more questions scheduled today. Open Today to see unfinished work.</p> : <><h3 className="mt-2.5 text-base font-semibold text-ink-primary">
              All {queue.totalCount} questions covered
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
              Every problem in the curated queue has an attempt recorded. Browse
              All Problems to revisit difficult items or explore the roadmap.
            </p></>}

            <div className="mt-4 space-y-2">
              <Button
                className="w-full"
                data-testid="today-complete-all-problems"
                onClick={onOpenAllProblems}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Browse All Problems</span>
              </Button>
              <Button
                variant="secondary"
                className="w-full"
                data-testid="today-complete-roadmap"
                onClick={onOpenRoadmap}
              >
                <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Explore Roadmap</span>
              </Button>
            </div>
          </div>
        </div>
      )}
      </div>
    </section>
  );
}
