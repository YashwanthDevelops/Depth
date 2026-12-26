"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  ExternalLink,
  Layers,
  Loader2,
  PanelRightClose,
  RotateCcw,
  Undo2,
  X,
} from "lucide-react";
import type { PracticeQuestion, TopicDetail } from "@/lib/curriculum/types";
import {
  ATTEMPT_OUTCOMES,
  EMPTY_QUESTION_PROGRESS,
  isIndependentOutcome,
  type AttemptOutcome,
  type ProgressCounts,
  type QuestionProgress,
} from "@/lib/learning/attempts";
import {
  canUndoQuestionFeedback,
  type QuestionAttemptFeedback,
} from "@/lib/learning/attempt-write-state";
import type {
  FocusQuestionSource,
  ResolvedSubtopicDrawerData,
} from "@/lib/shell/context-panel";
import {
  DEFAULT_DRAWER_ACCORDION_SELECTION,
  deriveDrawerFilterCounts,
  DRAWER_QUESTION_FILTERS,
  filterDrawerQuestions,
  resolveActiveAccordionQuestionId,
  toggleAccordionSelection,
  type DrawerAccordionSelection,
  type DrawerQuestionFilter,
} from "@/lib/shell/drawer-questions";
import {
  isEditableTargetElement,
  isNativeInteractiveControl,
  resolvePracticeShortcut,
  stepBoundedIndex,
} from "@/lib/shell/practice-shortcuts";
import type { TodayQueueItem } from "@/lib/shell/today-queue";
import {
  AttemptOutcomeBadge,
  AttemptOutcomeIcon,
  DifficultyBadge,
  formatCount,
  formatTopicNumber,
  PriorReviewBadge,
  QuestionDependencyCue,
  QuestionStatusIcon,
} from "@/components/curriculum/curriculum-badges";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SubtopicQuestionDrawerProps {
  drawerData: ResolvedSubtopicDrawerData;
  topicById: ReadonlyMap<string, TopicDetail>;
  subtopicProgress: ProgressCounts;
  questionProgressById: ReadonlyMap<string, QuestionProgress>;
  feedbackByQuestion: ReadonlyMap<string, QuestionAttemptFeedback>;
  activeQuestionId?: string | null;
  activeQuestionSource?: FocusQuestionSource | null;
  activeQuestionRequestId?: number;
  nextTodayItem?: TodayQueueItem | null;
  isCommandPaletteOpen?: boolean;
  isFocusModeActive?: boolean;
  returnLabel: string;
  onPractice: (questionId: string) => void;
  onOpenDetail?: (questionId: string) => void;
  onRecordAttempt: (
    question: Pick<PracticeQuestion, "id" | "leetcodeId">,
    outcome: AttemptOutcome,
  ) => void;
  onRetryAttempt: (questionId: string) => void;
  onUndoAttempt: (questionId: string) => void;
  onAdvanceToTodayItem?: (item: TodayQueueItem) => void;
  onCollapsePanel: () => void;
  onClose: () => void;
}

export function SubtopicQuestionDrawer({
  drawerData,
  topicById,
  subtopicProgress,
  questionProgressById,
  feedbackByQuestion,
  activeQuestionId = null,
  activeQuestionSource = null,
  activeQuestionRequestId = 0,
  nextTodayItem = null,
  isCommandPaletteOpen = false,
  isFocusModeActive = false,
  returnLabel,
  onPractice,
  onOpenDetail,
  onRecordAttempt,
  onRetryAttempt,
  onUndoAttempt,
  onAdvanceToTodayItem,
  onCollapsePanel,
  onClose,
}: SubtopicQuestionDrawerProps) {
  const {
    topic,
    subtopic,
    subtopicOrder,
    subtopicTotal,
    practiceRangeLabel,
  } = drawerData;
  const drawerRef = useRef<HTMLElement | null>(null);
  const scopeKey = `${subtopic.id}::${activeQuestionId ?? ""}::${activeQuestionRequestId}`;

  const [filterState, setFilterState] = useState<{
    scopeKey: string;
    filter: DrawerQuestionFilter;
  }>({
    scopeKey,
    filter: "all",
  });
  const [selectionState, setSelectionState] = useState<{
    scopeKey: string;
    selection: DrawerAccordionSelection;
  }>({
    scopeKey,
    selection: DEFAULT_DRAWER_ACCORDION_SELECTION,
  });

  const activeFilter: DrawerQuestionFilter =
    filterState.scopeKey === scopeKey ? filterState.filter : "all";
  const accordionSelection: DrawerAccordionSelection =
    selectionState.scopeKey === scopeKey
      ? selectionState.selection
      : DEFAULT_DRAWER_ACCORDION_SELECTION;

  const filterCounts = useMemo(
    () => deriveDrawerFilterCounts(subtopic.questions, questionProgressById),
    [subtopic.questions, questionProgressById],
  );

  const pinnedQuestionId =
    accordionSelection.kind === "selected"
      ? accordionSelection.questionId
      : accordionSelection.kind === "default"
        ? activeQuestionId
        : null;

  const visibleQuestions = useMemo(() => {
    const filtered = filterDrawerQuestions(
      subtopic.questions,
      questionProgressById,
      activeFilter,
    );
    if (
      activeFilter === "all" ||
      !pinnedQuestionId ||
      !feedbackByQuestion.has(pinnedQuestionId) ||
      filtered.some((q) => q.id === pinnedQuestionId)
    ) {
      return filtered;
    }
    return subtopic.questions.filter(
      (q) =>
        q.id === pinnedQuestionId ||
        filtered.some((candidate) => candidate.id === q.id),
    );
  }, [
    subtopic.questions,
    questionProgressById,
    activeFilter,
    pinnedQuestionId,
    feedbackByQuestion,
  ]);

  const expandedQuestionId = useMemo(
    () =>
      resolveActiveAccordionQuestionId({
        visibleQuestions,
        requestedQuestionId: activeQuestionId,
        selection: accordionSelection,
      }),
    [visibleQuestions, activeQuestionId, accordionSelection],
  );

  const expandedQuestion = useMemo(
    () =>
      expandedQuestionId
        ? (visibleQuestions.find((q) => q.id === expandedQuestionId) ?? null)
        : null,
    [expandedQuestionId, visibleQuestions],
  );

  const selectQuestionById = useCallback(
    (questionId: string) => {
      setSelectionState({
        scopeKey,
        selection: { kind: "selected", questionId },
      });
    },
    [scopeKey],
  );

  const stepQuestion = useCallback(
    (direction: "next" | "previous") => {
      if (visibleQuestions.length === 0) {
        return;
      }
      const currentIndex = expandedQuestionId
        ? visibleQuestions.findIndex((q) => q.id === expandedQuestionId)
        : -1;
      const nextIndex = stepBoundedIndex(
        currentIndex,
        visibleQuestions.length,
        direction,
      );
      const nextQuestion = visibleQuestions[nextIndex];
      if (nextQuestion) {
        selectQuestionById(nextQuestion.id);
        drawerRef.current?.focus({ preventScroll: true });
      }
    },
    [expandedQuestionId, selectQuestionById, visibleQuestions],
  );

  const resolveNextTarget = useCallback(
    (currentQuestion: PracticeQuestion) => {
      if (
        activeQuestionSource === "today" &&
        nextTodayItem &&
        nextTodayItem.question.id !== currentQuestion.id
      ) {
        return {
          kind: "today" as const,
          item: nextTodayItem,
          label: `Next: #${nextTodayItem.question.practiceNumber} ${nextTodayItem.question.title}`,
        };
      }

      const currentIndex = visibleQuestions.findIndex(
        (q) => q.id === currentQuestion.id,
      );
      if (currentIndex >= 0 && currentIndex + 1 < visibleQuestions.length) {
        const nextQuestion = visibleQuestions[currentIndex + 1];
        if (nextQuestion) {
          return {
            kind: "subtopic" as const,
            question: nextQuestion,
            label: `Next: #${nextQuestion.practiceNumber} ${nextQuestion.title}`,
          };
        }
      }

      if (nextTodayItem && nextTodayItem.question.id !== currentQuestion.id) {
        return {
          kind: "today" as const,
          item: nextTodayItem,
          label: `Next: #${nextTodayItem.question.practiceNumber} ${nextTodayItem.question.title}`,
        };
      }

      return null;
    },
    [activeQuestionSource, nextTodayItem, visibleQuestions],
  );

  const handleExplicitNext = useCallback(
    (currentQuestion: PracticeQuestion) => {
      const target = resolveNextTarget(currentQuestion);
      if (!target) {
        return;
      }
      if (target.kind === "subtopic") {
        selectQuestionById(target.question.id);
        drawerRef.current?.focus({ preventScroll: true });
        return;
      }
      if (target.item.subtopicId === subtopic.id) {
        setFilterState({ scopeKey, filter: "all" });
        selectQuestionById(target.item.question.id);
        drawerRef.current?.focus({ preventScroll: true });
        return;
      }
      onAdvanceToTodayItem?.(target.item);
    },
    [
      onAdvanceToTodayItem,
      resolveNextTarget,
      scopeKey,
      selectQuestionById,
      subtopic.id,
    ],
  );

  useEffect(() => {
    drawerRef.current?.focus({ preventScroll: true });
  }, [subtopic.id, activeQuestionId, activeQuestionRequestId]);

  useEffect(() => {
    if (!expandedQuestionId || !drawerRef.current) {
      return;
    }
    const escapedQuestionId = CSS.escape(expandedQuestionId);
    const activeRow = drawerRef.current.querySelector<HTMLElement>(
      `[data-testid="question-row-${escapedQuestionId}"]`,
    );
    activeRow?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [expandedQuestionId, subtopic.id, activeQuestionRequestId]);

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (document.querySelector(".session-dialog[open]")) {
        return;
      }
      const action = resolvePracticeShortcut(event, {
        panelKind: "subtopic",
        isCommandPaletteOpen,
        isRightPanelCollapsed: false,
        isFocusModeActive,
        isEditableTarget: isEditableTargetElement(event.target),
        isNativeControlTarget: isNativeInteractiveControl(event.target),
        hasExpandedQuestion: Boolean(expandedQuestion),
      });

      if (!action) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      switch (action.kind) {
        case "open-leetcode": {
          if (!expandedQuestion || !drawerRef.current) {
            return;
          }
          const escapedId = CSS.escape(expandedQuestion.id);
          const link = drawerRef.current.querySelector<HTMLAnchorElement>(
            `[data-testid="open-leetcode-${escapedId}"]`,
          );
          link?.click();
          break;
        }
        case "record-outcome": {
          if (!expandedQuestion) {
            return;
          }
          onRecordAttempt(expandedQuestion, action.outcome);
          break;
        }
        case "navigate-next":
          stepQuestion("next");
          break;
        case "navigate-previous":
          stepQuestion("previous");
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    expandedQuestion,
    isCommandPaletteOpen,
    isFocusModeActive,
    onRecordAttempt,
    stepQuestion,
  ]);

  const formattedTopicNumber = formatTopicNumber(topic.number);

  return (
    <section
      ref={drawerRef}
      tabIndex={-1}
      data-testid="subtopic-question-drawer"
      data-topic-id={topic.id}
      data-subtopic-id={subtopic.id}
      data-active-filter={activeFilter}
      data-expanded-question-id={expandedQuestionId ?? ""}
      aria-label={`${subtopic.title} question drawer`}
      className="flex h-full flex-col bg-sidebar outline-none"
    >
      <div className="border-b border-border px-4 py-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-secondary">
              <span className="font-mono text-ink-primary/85">
                Topic {formattedTopicNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{topic.title}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                Subtopic {subtopicOrder}/{subtopicTotal}
              </span>
              {practiceRangeLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{practiceRangeLabel}</span>
                </>
              )}
            </div>
            <div className="mt-1 flex items-center gap-2">
              <Layers
                className="h-4 w-4 shrink-0 text-accent"
                aria-hidden="true"
              />
              <h2 className="truncate text-base font-semibold tracking-tight text-ink-primary">
                {subtopic.title}
              </h2>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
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

            <Button
              variant="ghost"
              size="icon-sm"
              data-testid="close-subtopic-drawer"
              onClick={onClose}
              aria-label="Close question drawer"
              title={`Close and return to ${returnLabel} (Esc)`}
              className="shrink-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <div
            data-testid="drawer-coverage-summary"
            className="min-w-0 rounded-card border border-border bg-surface px-2.5 py-2"
          >
            <div className="truncate text-[10px] text-ink-secondary">
              Coverage
            </div>
            <div className="mt-0.5 font-mono text-xs font-medium text-ink-primary">
              {subtopicProgress.coveredCount} / {subtopicProgress.totalCount}
            </div>
            <div className="truncate text-[10px] text-ink-secondary">Pass</div>
          </div>

          <div
            data-testid="drawer-independent-summary"
            className="min-w-0 rounded-card border border-border bg-surface px-2.5 py-2"
          >
            <div className="truncate text-[10px] text-ink-secondary">
              Independent
            </div>
            <div
              className={cn(
                "mt-0.5 font-mono text-xs font-medium",
                subtopicProgress.independentCount > 0
                  ? "text-success"
                  : "text-ink-primary",
              )}
            >
              {subtopicProgress.independentCount} /{" "}
              {subtopicProgress.totalCount}
            </div>
            <div className="truncate text-[10px] text-ink-secondary">
              Unaided
            </div>
          </div>

          <div
            data-testid="drawer-prior-summary"
            className="min-w-0 rounded-card border border-dashed border-border bg-surface px-2.5 py-2"
          >
            <div className="truncate text-[10px] text-ink-secondary">
              Prior solves
            </div>
            <div className="mt-0.5 font-mono text-xs font-medium text-ink-primary">
              {subtopicProgress.priorReviewCount}
            </div>
            <div className="truncate text-[10px] text-ink-secondary">
              Separate
            </div>
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter subtopic questions"
          data-testid="drawer-question-filters"
          className="mt-3 flex flex-wrap items-center gap-1.5"
        >
          {DRAWER_QUESTION_FILTERS.map((option) => {
            const isSelected = activeFilter === option.id;
            const count = filterCounts[option.id];
            return (
              <button
                key={option.id}
                type="button"
                data-testid={`drawer-filter-${option.id}`}
                aria-pressed={isSelected}
                onClick={() =>
                  setFilterState({ scopeKey, filter: option.id })
                }
                className={cn(
                  "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-control border px-2 text-[11px] font-medium transition-[background-color,border-color,color] duration-[180ms] ease-out motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
                  isSelected
                    ? "border-accent/70 bg-accent/15 text-ink-primary"
                    : "border-border bg-surface text-ink-secondary hover:border-[#364152] hover:bg-surface-elevated hover:text-ink-primary",
                )}
              >
                <span>{option.label}</span>
                <span className="font-mono text-[10px] opacity-80">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] text-ink-secondary">
          <span className="truncate">
            Returns to <span className="text-ink-primary">{returnLabel}</span>
          </span>
          <span
            data-testid="drawer-shortcut-hints"
            className="inline-flex shrink-0 flex-wrap items-center gap-1.5 text-[10px]"
          >
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded-[4px] border border-border bg-surface px-1 py-0.5 font-mono text-ink-secondary">
                Enter
              </kbd>
              <span>LC</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded-[4px] border border-border bg-surface px-1 py-0.5 font-mono text-ink-secondary">
                1-4
              </kbd>
              <span>Log</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded-[4px] border border-border bg-surface px-1 py-0.5 font-mono text-ink-secondary">
                J/K
              </kbd>
              <span>Move</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded-[4px] border border-border bg-surface px-1 py-0.5 font-mono text-ink-secondary">
                Esc
              </kbd>
              <span>Close</span>
            </span>
          </span>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {visibleQuestions.length > 0 ? (
          <ul
            aria-label={`${subtopic.title} practice questions`}
            className="space-y-1.5"
          >
            {visibleQuestions.map((question) => {
              const questionProgress =
                questionProgressById.get(question.id) ??
                EMPTY_QUESTION_PROGRESS;
              const latestOutcome =
                questionProgress.latestAttempt?.outcome ?? null;
              const isRequestedQuestion = activeQuestionId === question.id;
              const isExpanded = expandedQuestionId === question.id;
              const panelId = `question-panel-${question.id}`;
              const feedback = feedbackByQuestion.get(question.id) ?? null;
              const nextTarget = isExpanded ? resolveNextTarget(question) : null;

              return (
                <li
                  key={question.id}
                  data-testid={`question-row-${question.id}`}
                  data-practice-number={question.practiceNumber}
                  data-leetcode-id={question.leetcodeId}
                  data-difficulty={question.difficulty}
                  data-prior-review={question.priorReview ? "true" : "false"}
                  data-covered={questionProgress.covered ? "true" : "false"}
                  data-independent={
                    questionProgress.independent ? "true" : "false"
                  }
                  data-latest-outcome={latestOutcome ?? "none"}
                  data-attempt-count={questionProgress.attemptCount}
                  data-active-question={isExpanded ? "true" : "false"}
                  data-expanded={isExpanded ? "true" : "false"}
                  className={cn(
                    "rounded-card border transition-[background-color,border-color,box-shadow] duration-[180ms] ease-out motion-reduce:transition-none",
                    isExpanded
                      ? "border-accent bg-surface-elevated ring-1 ring-accent/30"
                      : "border-border bg-surface hover:border-[#364152] hover:bg-surface-elevated/70",
                  )}
                >
                  <button
                    type="button"
                    data-testid={`question-trigger-${question.id}`}
                    aria-expanded={isExpanded}
                    aria-controls={panelId}
                    onClick={() =>
                      setSelectionState({
                        scopeKey,
                        selection: toggleAccordionSelection(
                          expandedQuestionId,
                          question.id,
                        ),
                      })
                    }
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-card px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <QuestionStatusIcon outcome={latestOutcome} labelled />
                      <span className="shrink-0 font-mono text-[11px] text-ink-secondary">
                        #{question.practiceNumber}
                      </span>
                      <span
                        title={question.title}
                        className={cn(
                          "min-w-0 text-xs font-medium text-ink-primary",
                          isExpanded ? "break-words leading-snug" : "truncate",
                        )}
                      >
                        {question.title}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {question.priorReview && (
                        <PriorReviewBadge
                          compact
                          attempted={questionProgress.covered}
                        />
                      )}
                      <DifficultyBadge
                        difficulty={question.difficulty}
                        className="text-[10px]"
                      />
                      <ChevronDown
                        aria-hidden="true"
                        className={cn(
                          "h-3.5 w-3.5 text-ink-secondary transition-transform duration-[180ms] ease-out motion-reduce:transition-none",
                          isExpanded && "rotate-180 text-ink-primary",
                        )}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div
                      id={panelId}
                      data-testid={`question-details-${question.id}`}
                      className="border-t border-border px-3 pb-3 pt-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-ink-secondary">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono">
                            LC {question.leetcodeId}
                          </span>
                          {isRequestedQuestion && (
                            <span
                              data-testid="active-question-source-badge"
                              className="rounded-[4px] border border-accent/50 bg-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-accent"
                            >
                              {activeQuestionSource === "search"
                                ? "From Search"
                                : activeQuestionSource === "problems"
                                  ? "From All Problems"
                                  : "From Today"}
                            </span>
                          )}
                        </div>

                        <QuestionDependencyCue
                          leetcodeId={question.leetcodeId}
                          topicById={topicById}
                        />
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-secondary">
                        <div
                          data-testid={`question-status-${question.id}`}
                          className="flex flex-wrap items-center gap-1.5"
                        >
                          {latestOutcome ? (
                            <>
                              <AttemptOutcomeBadge outcome={latestOutcome} />
                              <span className="font-mono text-[10px] text-ink-secondary">
                                {formatCount(
                                  questionProgress.attemptCount,
                                  "attempt",
                                )}
                              </span>
                              {questionProgress.independent &&
                                !isIndependentOutcome(latestOutcome) && (
                                  <span className="text-[10px] text-success">
                                    · Unaided pass
                                  </span>
                                )}
                            </>
                          ) : (
                            <span>Not attempted this pass</span>
                          )}
                        </div>
                      </div>

                      <div className="mt-1.5 text-[11px] text-ink-secondary">
                        {question.priorReview
                          ? latestOutcome
                            ? "Prior solve · kept separate from this pass"
                            : "Prior solve · awaiting review"
                          : "No prior solve"}
                      </div>

                      <div className="mt-3">
                        <div className="mb-2 flex gap-1.5">
                          <Button size="sm" className="flex-1" onClick={() => onPractice(question.id)}>Practice in session</Button>
                          {onOpenDetail && (
                            <Button
                              size="sm"
                              variant="secondary"
                              data-testid={`open-detail-${question.id}`}
                              onClick={() => onOpenDetail(question.id)}
                            >
                              Full detail
                            </Button>
                          )}
                        </div>
                        <a
                          href={question.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`open-leetcode-${question.id}`}
                          aria-label={`Open ${question.title} on LeetCode`}
                          aria-keyshortcuts="Enter"
                          title="Open on LeetCode in a new tab (Enter)"
                          className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-control border border-accent/60 bg-accent/15 px-3 text-xs font-medium text-ink-primary transition-[background-color,border-color,transform] duration-[180ms] ease-out hover:border-accent hover:bg-accent/25 active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                        >
                          <span className="truncate">Open on LeetCode</span>
                          <ExternalLink
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 text-accent"
                          />
                        </a>
                      </div>

                      <div
                        role="group"
                        aria-label={`Record attempt for ${question.title}`}
                        data-testid={`outcome-grid-${question.id}`}
                        className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3"
                      >
                        {ATTEMPT_OUTCOMES.map((outcome, index) => {
                          const isLatest = latestOutcome === outcome.id;
                          const shortcutKey = String(index + 1);
                          return (
                            <button
                              key={outcome.id}
                              type="button"
                              data-testid={`record-attempt-${question.id}-${outcome.id}`}
                              data-outcome={outcome.id}
                              data-latest={isLatest ? "true" : "false"}
                              data-selected={isLatest ? "true" : "false"}
                              aria-pressed={isLatest}
                              aria-keyshortcuts={shortcutKey}
                              title={outcome.label}
                              onClick={() =>
                                onRecordAttempt(question, outcome.id)
                              }
                              className={cn(
                                "inline-flex min-h-9 min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-control border px-2.5 py-2 text-left text-[11px] font-medium leading-tight transition-[background-color,border-color,color,transform] duration-[180ms] ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
                                isLatest && outcome.independent
                                  ? "border-success/70 bg-success/15 text-success ring-1 ring-success/30"
                                  : isLatest
                                    ? "border-ink-primary/70 bg-surface-elevated text-ink-primary ring-1 ring-ink-primary/25"
                                    : "border-border bg-surface text-ink-secondary hover:border-[#364152] hover:bg-surface-elevated hover:text-ink-primary",
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-1.5">
                                <AttemptOutcomeIcon
                                  outcome={outcome.id}
                                  className={cn(
                                    "h-3 w-3 shrink-0",
                                    isLatest &&
                                      outcome.independent &&
                                      "text-success",
                                  )}
                                />
                                <span className="truncate">{outcome.label}</span>
                              </span>
                              <kbd
                                aria-hidden="true"
                                className={cn(
                                  "shrink-0 rounded-[4px] border px-1 py-0.5 font-mono text-[9px]",
                                  isLatest
                                    ? "border-current/40 bg-transparent text-current"
                                    : "border-border bg-sidebar text-ink-secondary",
                                )}
                              >
                                {shortcutKey}
                              </kbd>
                            </button>
                          );
                        })}
                      </div>

                      {feedback && (
                        <div
                          data-testid={`attempt-feedback-${question.id}`}
                          data-feedback-status={feedback.status}
                          role={feedback.status === "failed" ? "alert" : "status"}
                          aria-live={
                            feedback.status === "failed" ? "assertive" : "polite"
                          }
                          className={cn(
                            "mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-control border px-2.5 py-2 text-[11px]",
                            feedback.status === "failed"
                              ? "border-dashed border-ink-primary/60 bg-surface-elevated text-ink-primary"
                              : feedback.status === "saved"
                                ? "border-border bg-surface text-ink-primary"
                                : "border-border bg-surface text-ink-secondary",
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            {feedback.status === "saving" && (
                              <>
                                <Loader2
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none"
                                />
                                <span>
                                  {feedback.operation === "undo"
                                    ? "Undoing…"
                                    : "Saving…"}
                                </span>
                              </>
                            )}
                            {feedback.status === "saved" && (
                              <>
                                <Check
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 shrink-0 text-success"
                                />
                                <span>
                                  {feedback.durable
                                    ? "Saved"
                                    : "Saved (session only)"}
                                </span>
                              </>
                            )}
                            {feedback.status === "undone" && (
                              <>
                                <Undo2
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 shrink-0 text-ink-secondary"
                                />
                                <span>Undone · history restored</span>
                              </>
                            )}
                            {feedback.status === "failed" && (
                              <>
                                <AlertCircle
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 shrink-0 text-ink-primary"
                                />
                                <span>{feedback.message}</span>
                              </>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {feedback.status === "failed" && (
                              <button
                                type="button"
                                data-testid={`retry-attempt-${question.id}`}
                                onClick={() => onRetryAttempt(question.id)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-control border border-ink-primary/60 bg-surface px-2 text-[11px] font-medium text-ink-primary transition-colors duration-[180ms] hover:bg-sidebar motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                              >
                                <RotateCcw
                                  aria-hidden="true"
                                  className="h-3 w-3"
                                />
                                <span>Retry</span>
                              </button>
                            )}

                            {canUndoQuestionFeedback(feedback) && (
                              <button
                                type="button"
                                data-testid={`undo-attempt-${question.id}`}
                                onClick={() => onUndoAttempt(question.id)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-control border border-border bg-sidebar px-2 text-[11px] font-medium text-ink-secondary transition-colors duration-[180ms] hover:border-[#364152] hover:bg-surface-elevated hover:text-ink-primary motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                              >
                                <Undo2 aria-hidden="true" className="h-3 w-3" />
                                <span>Undo</span>
                              </button>
                            )}

                            {feedback.status === "saved" && nextTarget && (
                              <button
                                type="button"
                                data-testid={`next-question-${question.id}`}
                                onClick={() => handleExplicitNext(question)}
                                title={nextTarget.label}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-control border border-accent/60 bg-accent/15 px-2 text-[11px] font-medium text-ink-primary transition-colors duration-[180ms] hover:border-accent hover:bg-accent/25 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
                              >
                                <span>Next</span>
                                <ArrowRight
                                  aria-hidden="true"
                                  className="h-3 w-3"
                                />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <div
            data-testid="drawer-filter-empty"
            className="rounded-card border border-dashed border-border bg-surface p-4 text-center"
          >
            <p className="text-xs font-medium text-ink-primary">
              No {activeFilter} questions in {subtopic.title}
            </p>
            <p className="mt-1 text-[11px] text-ink-secondary">
              Clear the filter to view all {subtopic.questions.length} questions
              in practice order.
            </p>
            <Button
              variant="secondary"
              size="sm"
              data-testid="drawer-clear-filter"
              onClick={() => setFilterState({ scopeKey, filter: "all" })}
              className="mt-3"
            >
              Show all questions
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
