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
      className="flex h-full flex-col bg-surface outline-none"
    >
      <div className="border-b border-neutral-800/80 px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink-primary">Today</h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 font-mono text-xs text-ink-secondary">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>0m budget</span>
            </div>

            <Button
              variant="ghost"
              size="icon"
              data-testid="collapse-right-panel"
              onClick={onCollapsePanel}
              aria-label="Collapse right panel"
              title="Collapse right panel"
              className="h-7 w-7 shrink-0"
            >
              <PanelRightClose className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <div className="border-b border-neutral-800/70 px-5 py-3">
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
          <div className="mt-1 flex items-center justify-between text-[11px] text-ink-secondary">
            <span>Curated order · no adaptive schedule</span>
            <span className="font-mono">
              {queue.coveredCount}/{queue.totalCount} covered
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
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
                        "group w-full cursor-pointer rounded-xl border px-3.5 py-3 text-left transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400",
                        isNext
                          ? "border-neutral-500/80 bg-[#0D0D0D] hover:border-neutral-300"
                          : "border-neutral-800/80 bg-[#0D0D0D] hover:border-neutral-700 hover:bg-neutral-900/40",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-secondary">
                          <span className="font-mono text-ink-primary/85">
                            #{item.question.practiceNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            LC {item.question.leetcodeId}
                          </span>
                          {isNext && (
                            <span className="rounded border border-neutral-600 bg-neutral-900 px-1.5 py-0.5 text-[10px] font-medium text-ink-primary">
                              Recommended next
                            </span>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {item.question.priorReview && <PriorReviewBadge />}
                          <DifficultyBadge difficulty={item.question.difficulty} />
                        </div>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-ink-primary group-hover:underline">
                          {item.question.title}
                        </span>
                        <ChevronRight
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-ink-secondary opacity-70 transition-transform motion-reduce:transition-none group-hover:translate-x-0.5 group-hover:text-ink-primary"
                        />
                      </div>

                      <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5 text-xs text-ink-secondary">
                        <span className="truncate">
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
              className="rounded-xl border border-dashed border-neutral-800 bg-[#0D0D0D] p-4"
            >
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-success">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Practice complete</span>
              </div>
              <p className="mt-1.5 text-sm font-medium text-ink-primary">
                All {queue.totalCount} questions covered
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Select any topic or subtopic on the roadmap to review or retry problems.
              </p>
            </div>
          )}
        </div>

        <div className="border-t border-neutral-800/80 px-5 py-4">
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
