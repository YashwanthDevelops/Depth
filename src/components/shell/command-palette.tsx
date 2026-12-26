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
  AlertTriangle,
  BookOpen,
  CalendarCheck,
  Command,
  CornerDownLeft,
  Focus,
  GitBranch,
  List,
  PanelLeft,
  PanelRight,
  Repeat,
  Route,
  Search,
  X,
} from "lucide-react";
import type { PracticeQuestion, TopicDetail } from "@/lib/curriculum/types";
import type { KnowledgeNote } from "@/lib/knowledge/types";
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
  QuestionStatusIcon,
} from "@/components/curriculum/curriculum-badges";
import { Button } from "@/components/ui/button";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { cn } from "@/lib/utils";

interface CommandPaletteProps {
  open: boolean;
  sessionId: number;
  focusActive: boolean;
  mode: CommandPaletteMode;
  onModeChange: (mode: CommandPaletteMode) => void;
  questions: readonly PracticeQuestion[];
  questionProgressById: ReadonlyMap<string, QuestionProgress>;
  topicById: ReadonlyMap<string, TopicDetail>;
  notes?: readonly KnowledgeNote[];
  concealedQuestionIds?: ReadonlySet<string>;
  onSelectTopic: (id: string) => void;
  onSelectQuestion: (question: PracticeQuestion) => void;
  onSelectNote?: (noteId: string) => void;
  onExecuteCommand: (actionId: CommandPaletteActionId) => void;
  onClose: () => void;
}

const FOCUS_COMMANDS = DEFAULT_COMMAND_PALETTE_COMMANDS.map((command) => {
  switch (command.id) {
    case "toggle-focus-mode":
      return { ...command, label: "Exit focus mode", description: "Restore the previous panel layout" };
    case "toggle-left-rail":
      return { ...command, label: "Show navigation rail", description: "Exit focus mode and reveal navigation" };
    case "toggle-right-panel":
      return { ...command, label: "Show right panel", description: "Exit focus mode and reveal Today or the current selection" };
    default:
      return command;
  }
});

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
    case "go-revision":
      return <Repeat className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />;
    case "go-knowledge":
      return <BookOpen className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />;
    case "go-mistakes":
      return <AlertTriangle className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />;
    case "view-study-path":
      return <Route className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />;
    case "toggle-left-rail":
      return <PanelLeft className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />;
    case "toggle-right-panel":
      return <PanelRight className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />;
    case "toggle-focus-mode":
      return <Focus className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />;
  }
}

interface CommandPaletteDialogContentProps extends Omit<CommandPaletteProps, "open" | "sessionId"> {
  recent: string[];
  remember: (query: string) => void;
}

function CommandPaletteDialogContent({
  mode,
  focusActive,
  onModeChange,
  questions,
  questionProgressById,
  topicById,
  notes,
  concealedQuestionIds,
  onSelectTopic,
  onSelectQuestion,
  onSelectNote,
  onExecuteCommand,
  onClose,
  recent,
  remember,
}: CommandPaletteDialogContentProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listboxRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  const searchResult = useMemo(
    () => {
      const result = queryCommandPalette({
        mode,
        query,
        questions,
        commands: focusActive ? FOCUS_COMMANDS : DEFAULT_COMMAND_PALETTE_COMMANDS,
        notes,
        concealedQuestionIds,
      });
      if (!query.trim()) {
        result.items.unshift(...recent.map((title, index) => ({
          kind: "recent" as const, key: `recent:${index}`, title,
        })));
      }
      return result;
    },
    [focusActive, mode, query, questions, notes, concealedQuestionIds, recent],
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
    if (item.kind === "recent") {
      handleQueryChange(item.title);
      inputRef.current?.focus();
      return;
    }
    if (query.trim()) remember(query.trim());
    if (item.kind === "topic") {
      onSelectTopic(item.topicId);
    } else if (item.kind === "question") {
      onSelectQuestion(item.question);
    } else if (item.kind === "note") {
      onSelectNote?.(item.note.id);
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
    : { duration: 0.2, ease: "easeOut" as const };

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
      className="fixed inset-0 z-50 flex items-start justify-center bg-canvas/75 px-4 pt-[12vh] backdrop-blur-[2px]"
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
        className="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-card border border-border bg-surface shadow-[0_20px_50px_rgba(0,0,0,0.65)]"
      >
        <div className="flex items-center justify-between border-b border-border bg-sidebar px-4 py-2">
          <div className="flex items-center gap-2" role="group" aria-label="Palette mode">
            <button
              type="button"
              data-testid="palette-mode-commands"
              aria-pressed={mode === "commands"}
              onClick={() => handleModeSwitch("commands")}
              className={cn(
                "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border px-2.5 text-[11px] font-medium transition-[background-color,border-color,color,transform] duration-[180ms] ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
                mode === "commands"
                  ? "border-accent/60 bg-accent/15 text-ink-primary"
                  : "border-transparent text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary",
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
                "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border px-2.5 text-[11px] font-medium transition-[background-color,border-color,color,transform] duration-[180ms] ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
                mode === "search"
                  ? "border-accent/60 bg-accent/15 text-ink-primary"
                  : "border-transparent text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary",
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
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-control text-ink-secondary transition-[background-color,color,transform] duration-[180ms] ease-out hover:bg-surface-elevated hover:text-ink-primary active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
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
                ? "Search by topic, title or LeetCode ID"
                : "Type a command or search practice questions"
            }
            data-testid="command-palette-input"
            value={query}
            onChange={(event) => handleQueryChange(event.target.value)}
            placeholder={
              mode === "search"
                ? "Search by topic, title or LeetCode ID..."
                : "Type a command or search by topic, title or LeetCode ID..."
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
              className="rounded-control px-2 py-1 font-mono text-[10px] text-ink-secondary transition-colors duration-[180ms] hover:bg-surface-elevated hover:text-ink-primary motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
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
              className="rounded-card border border-dashed border-border bg-sidebar px-4 py-8 text-center"
            >
              <p className="text-sm font-medium text-ink-primary">
                No matching practice questions
              </p>
              <p className="mt-1 text-xs text-ink-secondary">
                Search by topic, title or LeetCode ID.
              </p>
              {query.trim().length > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="command-palette-empty-clear"
                  onClick={() => {
                    handleQueryChange("");
                    inputRef.current?.focus({ preventScroll: true });
                  }}
                  className="mt-4"
                >
                  Clear search
                </Button>
              )}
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
                        {{ recent: "Recent searches", topic: "Topics", command: "Actions", question: "Practice questions", note: "Knowledge Base notes" }[item.kind]}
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
                    ) : item.kind === "note" ? (
                      <div
                        role="option"
                        id={optionId}
                        aria-selected={isActive}
                        data-option-kind="note"
                        data-testid={`palette-note-${item.note.id}`}
                        onMouseMove={() => setActiveIndex(index)}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => activateItem(item)}
                        className={cn(
                          "flex cursor-pointer items-center justify-between gap-2 rounded-control border px-3 py-2 text-sm",
                          isActive ? "border-accent/70 bg-surface-elevated text-ink-primary" : "border-transparent text-ink-secondary",
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <BookOpen size={15} className="shrink-0 text-accent" />
                          <span className="truncate font-medium text-ink-primary">{item.note.title}</span>
                        </span>
                        {item.matchedField && (
                          <span className="rounded bg-sidebar px-1.5 py-0.5 text-[10px] text-ink-secondary">
                            {item.matchedField}
                          </span>
                        )}
                      </div>
                    ) : item.kind !== "question" ? (
                      <div
                        role="option"
                        id={optionId}
                        aria-selected={isActive}
                        data-option-kind={item.kind}
                        onMouseMove={() => setActiveIndex(index)}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => activateItem(item)}
                        className={cn(
                          "flex cursor-pointer items-center gap-2 rounded-control border px-3 py-2 text-sm",
                          isActive ? "border-accent/70 bg-surface-elevated text-ink-primary" : "border-transparent text-ink-secondary",
                        )}
                      >
                        {item.kind === "topic" ? <GitBranch size={15} /> : <Search size={15} />}
                        <span className="truncate">{item.title}</span>
                      </div>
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

        <div className="flex items-center justify-between border-t border-border bg-sidebar px-4 py-2 text-[11px] text-ink-secondary">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded-[4px] border border-border bg-surface px-1 py-0.5 font-mono text-[10px]">
                ↑↓
              </kbd>
              <span>Navigate</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded-[4px] border border-border bg-surface px-1 py-0.5 font-mono text-[10px]">
                ↵
              </kbd>
              <span>Open</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded-[4px] border border-border bg-surface px-1 py-0.5 font-mono text-[10px]">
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
        "flex cursor-pointer items-center justify-between gap-3 rounded-control border px-3 py-2 text-left transition-[background-color,border-color,color] duration-[180ms] ease-out motion-reduce:transition-none",
        isActive
          ? "border-accent/70 bg-surface-elevated text-ink-primary"
          : "border-transparent bg-transparent text-ink-secondary hover:bg-surface-elevated/60 hover:text-ink-primary",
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
          <kbd className="rounded-[4px] border border-border bg-sidebar px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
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
        "cursor-pointer rounded-control border px-3 py-2 text-left transition-[background-color,border-color,color] duration-[180ms] ease-out motion-reduce:transition-none",
        isActive
          ? "border-accent/70 bg-surface-elevated text-ink-primary"
          : "border-transparent bg-transparent text-ink-secondary hover:bg-surface-elevated/60 hover:text-ink-primary",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] text-ink-secondary">
          <QuestionStatusIcon outcome={latestOutcome} className="h-3 w-3" labelled />
          <span className="font-mono text-ink-primary/85">
            #{question.practiceNumber}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">LC {question.leetcodeId}</span>
          {latestOutcome && <AttemptOutcomeBadge outcome={latestOutcome} />}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {question.priorReview && (
            <PriorReviewBadge attempted={Boolean(latestOutcome)} />
          )}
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
  focusActive,
  onModeChange,
  questions,
  questionProgressById,
  topicById,
  notes,
  concealedQuestionIds,
  onSelectTopic,
  onSelectQuestion,
  onSelectNote,
  onExecuteCommand,
  onClose,
}: CommandPaletteProps) {
  const [history, setHistory] = useState<Record<CommandPaletteMode, string[]>>({
    search: [], commands: [],
  });
  return (
    <AnimatePresence>
      {open && (
        <CommandPaletteDialogContent
          key={sessionId}
          mode={mode}
          focusActive={focusActive}
          onModeChange={onModeChange}
          questions={questions}
          questionProgressById={questionProgressById}
          topicById={topicById}
          notes={notes}
          concealedQuestionIds={concealedQuestionIds}
          recent={history[mode]}
          remember={(query) => setHistory((previous) => ({
            ...previous,
            [mode]: [query, ...previous[mode].filter(
              (entry) => entry.toLowerCase() !== query.toLowerCase(),
            )].slice(0, 5),
          }))}
          onSelectTopic={onSelectTopic}
          onSelectQuestion={onSelectQuestion}
          onSelectNote={onSelectNote}
          onExecuteCommand={onExecuteCommand}
          onClose={onClose}
        />
      )}
    </AnimatePresence>
  );
}
