"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  CalendarCheck,
  Command,
  CornerDownLeft,
  GitBranch,
  List,
  PanelLeft,
  PanelRight,
  Route,
  Search,
  X,
} from "lucide-react";
import type { PracticeQuestion, TopicDetail } from "@/lib/curriculum/types";
import {
  EMPTY_QUESTION_PROGRESS,
  type QuestionProgress,
} from "@/lib/learning/attempts";
import {
  DEFAULT_COMMAND_PALETTE_COMMANDS,
  moveCommandPaletteIndex,
  queryCommandPalette,
  type CommandPaletteActionId,
  type CommandPaletteCommand,
  type CommandPaletteItem,
  type CommandPaletteMode,
} from "@/lib/shell/command-palette";
import {
  AttemptOutcomeBadge,
  DifficultyBadge,
  PriorReviewBadge,
  QuestionDependencyCue,
} from "@/components/curriculum/curriculum-badges";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { cn } from "@/lib/utils";

interface CommandPaletteProps {
  open: boolean;
  sessionId: number;
  mode: CommandPaletteMode;
  onModeChange: (mode: CommandPaletteMode) => void;
  questions: readonly PracticeQuestion[];
  questionProgressById: ReadonlyMap<string, QuestionProgress>;
  topicById: ReadonlyMap<string, TopicDetail>;
  onSelectQuestion: (question: PracticeQuestion) => void;
  onExecuteCommand: (actionId: CommandPaletteActionId) => void;
  onClose: () => void;
}

const LISTBOX_ID = "command-palette-listbox";

function getOptionId(item: CommandPaletteItem): string {
  return `command-palette-option-${item.key.replace(/[^a-z0-9_-]/gi, "-")}`;
}

function CommandIcon({ actionId }: { actionId: CommandPaletteActionId }) {
  switch (actionId) {
    case "go-roadmap":
    case "view-dependency":
      return <GitBranch className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />;
    case "go-today":
      return <CalendarCheck className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />;
    case "go-problems":
      return <List className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />;
    case "view-study-path":
      return <Route className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />;
    case "toggle-left-rail":
      return <PanelLeft className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />;
    case "toggle-right-panel":
      return <PanelRight className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />;
  }
}

interface CommandPaletteDialogContentProps {
  mode: CommandPaletteMode;
  onModeChange: (mode: CommandPaletteMode) => void;
  questions: readonly PracticeQuestion[];
  questionProgressById: ReadonlyMap<string, QuestionProgress>;
  topicById: ReadonlyMap<string, TopicDetail>;
  onSelectQuestion: (question: PracticeQuestion) => void;
  onExecuteCommand: (actionId: CommandPaletteActionId) => void;
  onClose: () => void;
}

function CommandPaletteDialogContent({
  mode,
  onModeChange,
  questions,
  questionProgressById,
  topicById,
  onSelectQuestion,
  onExecuteCommand,
  onClose,
}: CommandPaletteDialogContentProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listboxRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  const searchResult = useMemo(
    () =>
      queryCommandPalette({
        mode,
        query,
        questions,
        commands: DEFAULT_COMMAND_PALETTE_COMMANDS,
      }),
    [mode, query, questions],
  );

  const clampedActiveIndex =
    searchResult.items.length === 0
      ? -1
      : Math.min(Math.max(activeIndex, 0), searchResult.items.length - 1);

  const activeItem =
    clampedActiveIndex >= 0 ? searchResult.items[clampedActiveIndex] : null;
  const activeOptionId = activeItem ? getOptionId(activeItem) : undefined;

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!activeOptionId || !listboxRef.current) {
      return;
    }
    const optionEl = listboxRef.current.querySelector<HTMLElement>(
      `#${CSS.escape(activeOptionId)}`,
    );
    optionEl?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [activeOptionId]);

  const activateItem = (item: CommandPaletteItem) => {
    if (item.kind === "question") {
      onSelectQuestion(item.question);
    } else {
      onExecuteCommand(item.command.id);
    }
  };

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    setActiveIndex(0);
  };

  const handleModeSwitch = (nextMode: CommandPaletteMode) => {
    if (nextMode !== mode) {
      onModeChange(nextMode);
      setActiveIndex(0);
    }
    inputRef.current?.focus({ preventScroll: true });
  };

  const handleDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) =>
        moveCommandPaletteIndex(prev, searchResult.items.length, "next"),
      );
      if (document.activeElement !== inputRef.current) {
        inputRef.current?.focus({ preventScroll: true });
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) =>
        moveCommandPaletteIndex(prev, searchResult.items.length, "previous"),
      );
      if (document.activeElement !== inputRef.current) {
        inputRef.current?.focus({ preventScroll: true });
      }
      return;
    }

    if (
      event.key === "Enter" &&
      event.target === inputRef.current &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      if (activeItem) {
        activateItem(activeItem);
      }
      return;
    }

    if (event.key === "Tab" && dialogRef.current) {
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusables.length === 0) {
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    }
  };

  const dialogTransition = prefersReducedMotion
    ? { duration: 0 }
    : { duration: 0.14, ease: "easeOut" as const };

  return (
    <motion.div
      data-testid="command-palette-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={dialogTransition}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-[1px]"
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={
          mode === "search" ? "Search practice questions" : "Command palette"
        }
        data-testid="command-palette-dialog"
        data-mode={mode}
        initial={{ opacity: 0, y: prefersReducedMotion ? 0 : -8, scale: prefersReducedMotion ? 1 : 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -6, scale: prefersReducedMotion ? 1 : 0.99 }}
        transition={dialogTransition}
        onKeyDown={handleDialogKeyDown}
        className="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-neutral-800 bg-surface shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-neutral-800/80 bg-[#0D0D0D] px-3.5 py-2">
          <div className="flex items-center gap-1.5" role="group" aria-label="Palette mode">
            <button
              type="button"
              data-testid="palette-mode-commands"
              aria-pressed={mode === "commands"}
              onClick={() => handleModeSwitch("commands")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400",
                mode === "commands"
                  ? "bg-neutral-800 text-ink-primary"
                  : "text-ink-secondary hover:bg-neutral-900 hover:text-ink-primary",
              )}
            >
              <Command className="h-3 w-3" aria-hidden="true" />
              <span>Commands</span>
              <kbd className="font-mono text-[10px] text-ink-secondary">Ctrl+K</kbd>
            </button>
            <button
              type="button"
              data-testid="palette-mode-search"
              aria-pressed={mode === "search"}
              onClick={() => handleModeSwitch("search")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400",
                mode === "search"
                  ? "bg-neutral-800 text-ink-primary"
                  : "text-ink-secondary hover:bg-neutral-900 hover:text-ink-primary",
              )}
            >
              <Search className="h-3 w-3" aria-hidden="true" />
              <span>Practice search</span>
              <kbd className="font-mono text-[10px] text-ink-secondary">/</kbd>
            </button>
          </div>

          <button
            type="button"
            data-testid="close-command-palette"
            aria-label="Close command palette"
            onClick={onClose}
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-ink-secondary transition-colors motion-reduce:transition-none hover:bg-neutral-900 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-2.5 border-b border-neutral-800/80 px-4 py-3">
          {mode === "search" ? (
            <Search className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
          ) : (
            <Command className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
          )}
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={LISTBOX_ID}
            aria-autocomplete="list"
            aria-activedescendant={activeOptionId}
            aria-label={
              mode === "search"
                ? "Search practice questions by title or LeetCode ID"
                : "Type a command or search practice questions"
            }
            data-testid="command-palette-input"
            value={query}
            onChange={(event) => handleQueryChange(event.target.value)}
            placeholder={
              mode === "search"
                ? "Search practice questions by title or LeetCode ID..."
                : "Type a command or search by title or LeetCode ID..."
            }
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-secondary focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                handleQueryChange("");
                inputRef.current?.focus({ preventScroll: true });
              }}
              aria-label="Clear search query"
              className="rounded px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary hover:bg-neutral-900 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400"
            >
              Clear
            </button>
          )}
        </div>

        <div
          ref={listboxRef}
          id={LISTBOX_ID}
          role="listbox"
          aria-label={
            mode === "search"
              ? "Practice question results"
              : "Command palette results"
          }
          data-testid="command-palette-results"
          className="min-h-0 flex-1 overflow-y-auto p-2"
        >
          {searchResult.items.length === 0 ? (
            <div
              data-testid="command-palette-empty"
              className="rounded-lg border border-dashed border-neutral-800 bg-[#0D0D0D] px-4 py-8 text-center"
            >
              <p className="text-sm font-medium text-ink-primary">
                No matching practice questions
              </p>
              <p className="mt-1 text-xs text-ink-secondary">
                Search by title or LeetCode ID across the 288 practice items.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {searchResult.items.map((item, index) => {
                const previousKind =
                  index > 0 ? searchResult.items[index - 1].kind : null;
                const showGroupHeader = item.kind !== previousKind;
                const isActive = index === clampedActiveIndex;
                const optionId = getOptionId(item);

                return (
                  <div key={item.key}>
                    {showGroupHeader && (
                      <div
                        role="presentation"
                        className={cn(
                          "px-2.5 pb-1 text-[10px] font-medium uppercase tracking-wider text-ink-secondary",
                          index === 0 ? "pt-1" : "pt-2.5",
                        )}
                      >
                        {item.kind === "command"
                          ? "Navigation"
                          : "Practice questions"}
                      </div>
                    )}

                    {item.kind === "command" ? (
                      <CommandOptionRow
                        command={item.command}
                        optionId={optionId}
                        index={index}
                        isActive={isActive}
                        onHover={() => setActiveIndex(index)}
                        onSelect={() => activateItem(item)}
                      />
                    ) : (
                      <QuestionOptionRow
                        question={item.question}
                        progress={
                          questionProgressById.get(item.question.id) ??
                          EMPTY_QUESTION_PROGRESS
                        }
                        topicById={topicById}
                        optionId={optionId}
                        index={index}
                        isActive={isActive}
                        onHover={() => setActiveIndex(index)}
                        onSelect={() => activateItem(item)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-neutral-800/80 bg-[#0D0D0D] px-4 py-2 text-[11px] text-ink-secondary">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-neutral-800 bg-canvas px-1 py-0.5 font-mono text-[10px]">
                ↑↓
              </kbd>
              <span>Navigate</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-neutral-800 bg-canvas px-1 py-0.5 font-mono text-[10px]">
                ↵
              </kbd>
              <span>Open</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-neutral-800 bg-canvas px-1 py-0.5 font-mono text-[10px]">
                Esc
              </kbd>
              <span>Close</span>
            </span>
          </div>
          <span
            data-testid="command-palette-count"
            className="font-mono text-[11px] text-ink-secondary"
          >
            {searchResult.totalMatchingQuestions === questions.length && !query.trim()
              ? `${questions.length} practice items`
              : `${searchResult.totalMatchingQuestions} practice ${
                  searchResult.totalMatchingQuestions === 1 ? "match" : "matches"
                }`}
          </span>
        </div>
      </motion.div>
    </motion.div>
  );
}

interface CommandOptionRowProps {
  command: CommandPaletteCommand;
  optionId: string;
  index: number;
  isActive: boolean;
  onHover: () => void;
  onSelect: () => void;
}

function CommandOptionRow({
  command,
  optionId,
  index,
  isActive,
  onHover,
  onSelect,
}: CommandOptionRowProps) {
  return (
    <div
      id={optionId}
      role="option"
      aria-selected={isActive}
      data-testid={`palette-command-${command.id}`}
      data-option-kind="command"
      data-option-index={index}
      data-active={isActive ? "true" : "false"}
      onMouseMove={onHover}
      onMouseDown={(event) => {
        event.preventDefault();
        onSelect();
      }}
      className={cn(
        "flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors motion-reduce:transition-none",
        isActive
          ? "border-neutral-600 bg-neutral-900 text-ink-primary"
          : "border-transparent bg-transparent text-ink-secondary hover:bg-neutral-900/60 hover:text-ink-primary",
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <CommandIcon actionId={command.id} />
        <div className="min-w-0">
          <div className="truncate text-xs font-medium text-ink-primary">
            {command.label}
          </div>
          <div className="truncate text-[11px] text-ink-secondary">
            {command.description}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {command.shortcut && (
          <kbd className="rounded border border-neutral-800 bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
            {command.shortcut}
          </kbd>
        )}
        {isActive && (
          <CornerDownLeft
            className="h-3.5 w-3.5 text-ink-secondary"
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}

interface QuestionOptionRowProps {
  question: PracticeQuestion;
  progress: QuestionProgress;
  topicById: ReadonlyMap<string, TopicDetail>;
  optionId: string;
  index: number;
  isActive: boolean;
  onHover: () => void;
  onSelect: () => void;
}

function QuestionOptionRow({
  question,
  progress,
  topicById,
  optionId,
  index,
  isActive,
  onHover,
  onSelect,
}: QuestionOptionRowProps) {
  const latestOutcome = progress.latestAttempt?.outcome ?? null;

  return (
    <div
      id={optionId}
      role="option"
      aria-selected={isActive}
      data-testid={`palette-question-${question.id}`}
      data-option-kind="question"
      data-option-index={index}
      data-leetcode-id={question.leetcodeId}
      data-practice-number={question.practiceNumber}
      data-active={isActive ? "true" : "false"}
      onMouseMove={onHover}
      onMouseDown={(event) => {
        event.preventDefault();
        onSelect();
      }}
      className={cn(
        "cursor-pointer rounded-lg border px-3 py-2.5 text-left transition-colors motion-reduce:transition-none",
        isActive
          ? "border-neutral-600 bg-neutral-900 text-ink-primary"
          : "border-transparent bg-transparent text-ink-secondary hover:bg-neutral-900/60 hover:text-ink-primary",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] text-ink-secondary">
          <span className="font-mono text-ink-primary/85">
            #{question.practiceNumber}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">LC {question.leetcodeId}</span>
          {latestOutcome && <AttemptOutcomeBadge outcome={latestOutcome} />}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {question.priorReview && <PriorReviewBadge />}
          <DifficultyBadge difficulty={question.difficulty} />
        </div>
      </div>

      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="truncate text-sm font-medium text-ink-primary">
          {question.title}
        </span>
        {isActive && (
          <CornerDownLeft
            className="h-3.5 w-3.5 shrink-0 text-ink-secondary"
            aria-hidden="true"
          />
        )}
      </div>

      <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-ink-secondary">
        <span className="truncate">
          {question.topicTitle} · {question.subtopicTitle}
        </span>
        <QuestionDependencyCue
          leetcodeId={question.leetcodeId}
          topicById={topicById}
        />
      </div>
    </div>
  );
}

export function CommandPalette({
  open,
  sessionId,
  mode,
  onModeChange,
  questions,
  questionProgressById,
  topicById,
  onSelectQuestion,
  onExecuteCommand,
  onClose,
}: CommandPaletteProps) {
  return (
    <AnimatePresence>
      {open && (
        <CommandPaletteDialogContent
          key={sessionId}
          mode={mode}
          onModeChange={onModeChange}
          questions={questions}
          questionProgressById={questionProgressById}
          topicById={topicById}
          onSelectQuestion={onSelectQuestion}
          onExecuteCommand={onExecuteCommand}
          onClose={onClose}
        />
      )}
    </AnimatePresence>
  );
}
