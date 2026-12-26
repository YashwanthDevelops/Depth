"use client";

import { useEffect, useRef } from "react";
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  GitBranch,
  List,
  PanelRightClose,
} from "lucide-react";
import { getQuestionRecommendation } from "@/lib/curriculum/roadmap-graph";
import type { TopicDetail } from "@/lib/curriculum/types";
import type { TodayFocusReturnTarget } from "@/lib/shell/context-panel";
import {
  resolveTodayReturnQueueIndex,
  type TodayPracticeQueue,
  type TodayQueueItem,
} from "@/lib/shell/today-queue";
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
import { SkeletonBlock, TodayPanelSkeleton } from "./skeletons";

interface TodayPanelProps {
  sessionControls: React.ReactNode;
  plannerSection?: React.ReactNode;
  queue: TodayPracticeQueue;
  topicById: ReadonlyMap<string, TopicDetail>;
  isLoading?: boolean;
  pendingFocusTarget?: TodayFocusReturnTarget | null;
  isCommandPaletteOpen?: boolean;
  isFocusModeActive?: boolean;
  onFocusTargetRestored?: () => void;
  onOpenQueueItem: (
    item: TodayQueueItem,
    returnFocusTo: TodayFocusReturnTarget,
  ) => void;
  onOpenAllProblems: () => void;
  onOpenRoadmap: () => void;
  onCollapsePanel: () => void;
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
  topicById,
  isLoading = false,
  pendingFocusTarget,
  isCommandPaletteOpen = false,
  isFocusModeActive = false,
  onFocusTargetRestored,
  onOpenQueueItem,
  onOpenAllProblems,
  onOpenRoadmap,
  onCollapsePanel,
}: TodayPanelProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const queueScrollRef = useRef<HTMLDivElement | null>(null);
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
      className="flex h-full flex-col bg-sidebar outline-none"
    >
      <div className="border-b border-border px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink-primary">Today</h2>
          </div>

          <div className="flex items-center gap-2">
            {isLoading ? (
              <SkeletonBlock className="inline-block h-3.5 w-20" />
            ) : (
              <span
                data-testid="today-covered-summary"
                className="font-mono text-xs text-ink-secondary"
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

      {plannerSection && (
        <div className="border-b border-border px-4 py-3">{plannerSection}</div>
      )}
      {sessionControls}
      {isLoading ? (
        <TodayPanelSkeleton />
      ) : queue.next ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-border px-4 py-4">
            <div
              data-testid="today-recommended-card"
              data-question-id={queue.next.question.id}
              data-practice-number={queue.next.question.practiceNumber}
              className="rounded-card border border-accent/60 bg-surface p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] text-ink-secondary">
                  <span className="rounded-[4px] border border-accent/50 bg-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-accent">
                    Next
                  </span>
                  <span className="font-mono text-ink-primary/90">
                    #{queue.next.question.practiceNumber}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">
                    LC {queue.next.question.leetcodeId}
                  </span>
                </div>

                <DifficultyBadge difficulty={queue.next.question.difficulty} />
              </div>

              <h3
                data-testid="today-recommended-title"
                className="mt-2.5 text-base font-semibold leading-snug tracking-tight text-ink-primary"
              >
                {queue.next.question.title}
              </h3>

              <p
                data-testid="today-recommended-topic"
                className="mt-1 truncate text-xs text-ink-secondary"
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
                className="mt-3.5 w-full"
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
          </div>

          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
              Up next
            </h3>
            <span
              data-testid="today-queue-summary"
              className="font-mono text-[11px] text-ink-secondary"
            >
              {queue.remainingCount} remaining
            </span>
          </div>

          <div
            ref={queueScrollRef}
            data-testid="today-queue-scroll"
            className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5"
          >
            {upcomingItems.length > 0 ? (
              <ol
                data-testid="today-queue-list"
                aria-label="Ordered practice queue"
                className="space-y-1"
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
                      onClick={() =>
                        onOpenQueueItem(item, {
                          kind: "today-queue-item",
                          questionId: item.question.id,
                          queueIndex: index,
                          scrollTop: queueScrollRef.current?.scrollTop ?? 0,
                        })
                      }
                      className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-control border border-transparent bg-transparent px-2.5 py-2 text-left transition-[background-color,border-color,transform] duration-[180ms] ease-out hover:border-border hover:bg-surface active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="shrink-0 font-mono text-[11px] text-ink-secondary">
                            #{item.question.practiceNumber}
                          </span>
                          <span className="min-w-0 truncate text-xs font-medium text-ink-primary group-hover:underline">
                            {item.question.title}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-secondary">
                          <span className="truncate">
                            {item.question.topicTitle} ·{" "}
                            {item.question.subtopicTitle}
                          </span>
                          {item.question.priorReview && (
                            <PriorReviewBadge compact />
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <DifficultyBadge
                          difficulty={item.question.difficulty}
                          className="text-[10px]"
                        />
                        <ChevronRight
                          aria-hidden="true"
                          className="h-3.5 w-3.5 text-ink-secondary opacity-60 transition-transform duration-[180ms] motion-reduce:transition-none group-hover:translate-x-0.5 group-hover:text-ink-primary group-hover:opacity-100"
                        />
                      </div>
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p
                data-testid="today-queue-last-item"
                className="px-1.5 py-2 text-xs text-ink-secondary"
              >
                This is the final remaining question in the curated queue.
              </p>
            )}
          </div>

          <div className="border-t border-border px-4 py-3">
            <button
              type="button"
              data-testid="today-all-problems-link"
              onClick={onOpenAllProblems}
              className="flex h-9 w-full cursor-pointer items-center justify-between rounded-control border border-border bg-surface px-3 text-xs font-medium text-ink-secondary transition-[background-color,border-color,color,transform] duration-[180ms] ease-out hover:border-[#364152] hover:bg-surface-elevated hover:text-ink-primary active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
            >
              <span className="inline-flex items-center gap-2">
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <span>All Problems</span>
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                <span>{queue.totalCount}</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </button>
          </div>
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
    </section>
  );
}
