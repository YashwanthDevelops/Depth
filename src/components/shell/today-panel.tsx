"use client";

import { useEffect, useRef } from "react";
import {
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  Clock,
  PanelRightClose,
  Play,
} from "lucide-react";
import type { TopicDetail } from "@/lib/curriculum/types";
import type { TodayFocusReturnTarget } from "@/lib/shell/context-panel";
import type { TodayPracticeQueue, TodayQueueItem } from "@/lib/shell/today-queue";
import {
  DifficultyBadge,
  PriorReviewBadge,
  QuestionDependencyCue,
} from "@/components/curriculum/curriculum-badges";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface TodayPanelProps {
  queue: TodayPracticeQueue;
  topicById: ReadonlyMap<string, TopicDetail>;
  pendingFocusTarget?: TodayFocusReturnTarget | null;
  onFocusTargetRestored?: () => void;
  onOpenQueueItem: (
    item: TodayQueueItem,
    returnFocusTo: TodayFocusReturnTarget,
  ) => void;
  onCollapsePanel: () => void;
}

export function TodayPanel({
  queue,
  topicById,
  pendingFocusTarget,
  onFocusTargetRestored,
  onOpenQueueItem,
  onCollapsePanel,
}: TodayPanelProps) {
  const panelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!pendingFocusTarget || !panelRef.current) {
      return;
    }

    const panel = panelRef.current;
    let targetEl: HTMLElement | null = null;

    if (pendingFocusTarget.kind === "today-queue-item") {
      const escapedQuestionId = CSS.escape(pendingFocusTarget.questionId);
      targetEl =
        panel.querySelector<HTMLElement>(
          `[data-today-queue-item="${escapedQuestionId}"]`,
        ) ??
        panel.querySelector<HTMLElement>("[data-today-queue-item]") ??
        panel.querySelector<HTMLButtonElement>(
          '[data-testid="today-start-session"]:not(:disabled)',
        );
    } else if (pendingFocusTarget.kind === "today-start-session") {
      targetEl = panel.querySelector<HTMLButtonElement>(
        '[data-testid="today-start-session"]:not(:disabled)',
      );
    }

    (targetEl ?? panel).focus({ preventScroll: true });
    onFocusTargetRestored?.();
  }, [pendingFocusTarget, onFocusTargetRestored]);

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
      <div className="border-b border-border px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink-primary">Today</h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 font-mono text-xs text-ink-secondary">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>0m budget</span>
            </div>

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

      <div className="flex min-h-0 flex-1 flex-col">
        <div className="border-b border-border px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-medium uppercase tracking-wider text-ink-secondary">
              Tasks
            </h3>
            <span
              data-testid="today-queue-summary"
              className="font-mono text-xs text-ink-secondary"
            >
              {queue.remainingCount} remaining
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-ink-secondary">
            <span className="truncate">Curated order · no adaptive schedule</span>
            <span className="shrink-0 font-mono">
              {queue.coveredCount}/{queue.totalCount} covered
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {queue.items.length > 0 ? (
            <ol
              data-testid="today-queue-list"
              aria-label="Curated practice queue"
              className="space-y-2"
            >
              {queue.items.map((item) => {
                const isNext = item.position === 1;
                return (
                  <li key={item.question.id}>
                    <button
                      type="button"
                      data-testid={`today-queue-item-${item.question.id}`}
                      data-today-queue-item={item.question.id}
                      data-practice-number={item.question.practiceNumber}
                      data-queue-position={item.position}
                      data-recommended={isNext ? "true" : "false"}
                      onClick={() =>
                        onOpenQueueItem(item, {
                          kind: "today-queue-item",
                          questionId: item.question.id,
                        })
                      }
                      className={cn(
                        "group w-full cursor-pointer rounded-card border p-3 text-left transition-[background-color,border-color,transform] duration-[180ms] ease-out active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
                        isNext
                          ? "border-accent/70 bg-surface hover:border-accent hover:bg-surface-elevated"
                          : "border-border bg-surface hover:border-[#364152] hover:bg-surface-elevated",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] text-ink-secondary">
                          <span className="font-mono text-ink-primary/90">
                            #{item.question.practiceNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            LC {item.question.leetcodeId}
                          </span>
                          {isNext && (
                            <span className="rounded-[4px] border border-accent/50 bg-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-accent">
                              Next
                            </span>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {item.question.priorReview && <PriorReviewBadge />}
                          <DifficultyBadge difficulty={item.question.difficulty} />
                        </div>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-sm font-medium text-ink-primary group-hover:underline">
                          {item.question.title}
                        </span>
                        <ChevronRight
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-ink-secondary opacity-70 transition-transform duration-[180ms] motion-reduce:transition-none group-hover:translate-x-0.5 group-hover:text-ink-primary"
                        />
                      </div>

                      <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 text-xs text-ink-secondary">
                        <span className="min-w-0 truncate">
                          {item.question.topicTitle} · {item.question.subtopicTitle}
                        </span>
                        <QuestionDependencyCue
                          leetcodeId={item.question.leetcodeId}
                          topicById={topicById}
                        />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div
              data-testid="today-queue-complete"
              className="rounded-card border border-dashed border-border bg-surface p-4"
            >
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-success">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Practice complete</span>
              </div>
              <p className="mt-2 text-sm font-medium text-ink-primary">
                All {queue.totalCount} questions covered
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Select any topic or subtopic on the roadmap to review or retry problems.
              </p>
            </div>
          )}
        </div>

        <div className="border-t border-border px-4 py-4">
          {queue.next && (
            <p className="mb-2 truncate text-[11px] text-ink-secondary">
              Up next ·{" "}
              <span className="font-mono text-ink-primary">
                #{queue.next.question.practiceNumber}
              </span>{" "}
              {queue.next.question.title}
            </p>
          )}
          <Button
            className="w-full"
            data-testid="today-start-session"
            disabled={!queue.next}
            onClick={() => {
              if (queue.next) {
                onOpenQueueItem(queue.next, { kind: "today-start-session" });
              }
            }}
          >
            <Play className="h-3.5 w-3.5" />
            Start Session
          </Button>
        </div>
      </div>
    </section>
  );
}
