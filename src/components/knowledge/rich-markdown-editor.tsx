"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  Bold,
  Code2,
  Heading2,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Sigma,
  Table2,
  Trash2,
  Undo2,
  Workflow,
  AlertCircle,
  ChevronRight,
} from "lucide-react";
import {
  SLASH_COMMANDS,
  createHistoryStack,
  filterSlashCommands,
  getActiveSlashQuery,
  getActiveWikilinkQuery,
  parseMarkdownBlocks,
  pushHistory,
  redoHistory,
  serializeMarkdownBlocks,
  undoHistory,
  wrapSelection,
  type HistoryStack,
  type MarkdownBlock,
} from "@/lib/knowledge/markdown";
import type { WikilinkCandidate } from "@/lib/knowledge/knowledge-service";
import type { EditorMode } from "@/lib/knowledge/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { JavaCodeEditor } from "./java-code-editor";
import { MermaidDiagram } from "./mermaid-diagram";

export interface RichMarkdownEditorProps {
  value: string;
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  onChange: (nextValue: string) => void;
  fontSize?: number;
  tabSize?: 2 | 4;
  lineNumbers?: boolean;
  getWikilinkCandidates: (query: string) => WikilinkCandidate[];
  onFollowWikilink: (target: string) => void;
}

function renderInlineText(
  text: string,
  onFollowWikilink: (target: string) => void,
) {
  const parts = text.split(/(\[\[[^\]]+\]\]|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\$[^$]+\$)/g);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith("[[") && part.endsWith("]]")) {
      const inner = part.slice(2, -2);
      const [rawTarget, rawLabel] = inner.split("|");
      const target = rawTarget.trim();
      const label = (rawLabel ?? rawTarget).trim();
      return (
        <button
          key={idx}
          type="button"
          onClick={() => onFollowWikilink(target)}
          className="cursor-pointer rounded bg-accent/15 px-1 text-accent underline decoration-accent/50 hover:bg-accent/25"
        >
          {label}
        </button>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={idx} className="font-semibold text-ink-primary">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={idx} className="italic">{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={idx} className="rounded bg-canvas px-1 py-0.5 font-mono text-[0.9em] text-ink-primary">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("$") && part.endsWith("$")) {
      return (
        <span key={idx} className="rounded bg-canvas px-1 font-mono text-[0.9em] text-accent">
          {part.slice(1, -1)}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function RichMarkdownEditor({
  value,
  mode,
  onModeChange,
  onChange,
  fontSize = 14,
  tabSize = 2,
  lineNumbers = true,
  getWikilinkCandidates,
  onFollowWikilink,
}: RichMarkdownEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [history, setHistory] = useState<HistoryStack<string>>(() => createHistoryStack(value));
  const [cursor, setCursor] = useState(0);
  const [slashIndex, setSlashIndex] = useState(0);
  const [wikiIndex, setWikiIndex] = useState(0);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [showSlashPicker, setShowSlashPicker] = useState(false);

  // Sync external note changes into history stack.
  useEffect(() => {
    setHistory((prev) => (prev.present === value ? prev : pushHistory(prev, value)));
  }, [value]);

  const commitChange = useCallback(
    (next: string) => {
      setHistory((prev) => pushHistory(prev, next));
      onChange(next);
    },
    [onChange],
  );

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      const next = undoHistory(prev);
      if (next.present !== prev.present) onChange(next.present);
      return next;
    });
  }, [onChange]);

  const handleRedo = useCallback(() => {
    setHistory((prev) => {
      const next = redoHistory(prev);
      if (next.present !== prev.present) onChange(next.present);
      return next;
    });
  }, [onChange]);

  const slashMatch = mode === "markdown" ? getActiveSlashQuery(value, cursor) : null;
  const wikiMatch = mode === "markdown" ? getActiveWikilinkQuery(value, cursor) : null;

  const slashResults = useMemo(
    () => (slashMatch ? filterSlashCommands(slashMatch.query) : []),
    [slashMatch],
  );
  const wikiResults = useMemo(
    () => (wikiMatch ? getWikilinkCandidates(wikiMatch.query) : []),
    [wikiMatch, getWikilinkCandidates],
  );

  const insertSnippet = useCallback(
    (snippet: string, replaceRange?: { start: number; end: number }) => {
      const el = textareaRef.current;
      if (mode === "markdown" && el) {
        const start = replaceRange?.start ?? el.selectionStart ?? value.length;
        const end = replaceRange?.end ?? el.selectionEnd ?? value.length;
        const prefix = start > 0 && value[start - 1] !== "\n" && !replaceRange ? "\n\n" : "";
        const next = value.slice(0, start) + prefix + snippet + value.slice(end);
        commitChange(next);
        const caret = start + prefix.length + snippet.length;
        setCursor(caret);
        requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(caret, caret);
        });
      } else {
        const next = value.trim() ? `${value.trim()}\n\n${snippet}` : snippet;
        commitChange(next);
      }
      setShowSlashPicker(false);
    },
    [mode, value, commitChange],
  );

  const applyWrap = useCallback(
    (prefix: string, suffix = prefix, placeholder = "text") => {
      const el = textareaRef.current;
      if (mode !== "markdown" || !el) {
        insertSnippet(`${prefix}${placeholder}${suffix}`);
        return;
      }
      const res = wrapSelection(value, el.selectionStart, el.selectionEnd, prefix, suffix, placeholder);
      commitChange(res.text);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(res.start, res.end);
        setCursor(res.end);
      });
    },
    [mode, value, commitChange, insertSnippet],
  );

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        handleUndo();
        return;
      }
      if ((key === "z" && event.shiftKey) || key === "y") {
        event.preventDefault();
        handleRedo();
        return;
      }
      if (key === "b") {
        event.preventDefault();
        applyWrap("**", "**", "bold");
        return;
      }
      if (key === "i") {
        event.preventDefault();
        applyWrap("*", "*", "italic");
        return;
      }
      if (key === "e") {
        event.preventDefault();
        applyWrap("`", "`", "code");
        return;
      }
    }

    if (event.key === "Tab") {
      event.preventDefault();
      const el = event.currentTarget;
      const spaces = " ".repeat(tabSize);
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = value.slice(0, start) + spaces + value.slice(end);
      commitChange(next);
      requestAnimationFrame(() => {
        el.setSelectionRange(start + spaces.length, start + spaces.length);
        setCursor(start + spaces.length);
      });
      return;
    }

    if (slashMatch && slashResults.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSlashIndex((i) => (i + 1) % slashResults.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSlashIndex((i) => (i - 1 + slashResults.length) % slashResults.length);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        const chosen = slashResults[Math.min(slashIndex, slashResults.length - 1)];
        insertSnippet(chosen.snippet, { start: slashMatch.start, end: slashMatch.end });
        return;
      }
    }

    if (wikiMatch && wikiResults.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setWikiIndex((i) => (i + 1) % wikiResults.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setWikiIndex((i) => (i - 1 + wikiResults.length) % wikiResults.length);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        const chosen = wikiResults[Math.min(wikiIndex, wikiResults.length - 1)];
        insertSnippet(chosen.insertText, { start: wikiMatch.start, end: wikiMatch.end });
        return;
      }
    }
  };

  const blocks = useMemo(() => parseMarkdownBlocks(value), [value]);

  const updateBlock = useCallback(
    (blockId: string, updater: (block: MarkdownBlock) => MarkdownBlock) => {
      const nextBlocks = blocks.map((b) => (b.id === blockId ? updater(b) : b));
      commitChange(serializeMarkdownBlocks(nextBlocks));
    },
    [blocks, commitChange],
  );

  const deleteBlock = useCallback(
    (blockId: string) => {
      const nextBlocks = blocks.filter((b) => b.id !== blockId);
      commitChange(serializeMarkdownBlocks(nextBlocks));
    },
    [blocks, commitChange],
  );

  return (
    <div
      data-testid="rich-markdown-editor"
      className="flex flex-col rounded-card border border-border bg-surface"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 border-b border-border px-2 py-1.5">
        <div className="mr-2 flex rounded-control border border-border bg-sidebar p-0.5 text-xs">
          <button
            type="button"
            data-testid="editor-mode-rich"
            onClick={() => onModeChange("rich")}
            className={cn(
              "cursor-pointer rounded px-2 py-1 font-medium transition-colors",
              mode === "rich"
                ? "bg-surface-elevated text-ink-primary"
                : "text-ink-secondary hover:text-ink-primary",
            )}
          >
            Rich
          </button>
          <button
            type="button"
            data-testid="editor-mode-markdown"
            onClick={() => onModeChange("markdown")}
            className={cn(
              "cursor-pointer rounded px-2 py-1 font-medium transition-colors",
              mode === "markdown"
                ? "bg-surface-elevated text-ink-primary"
                : "text-ink-secondary hover:text-ink-primary",
            )}
          >
            Markdown
          </button>
        </div>

        <Button size="sm" variant="ghost" aria-label="Bold" title="Bold (Ctrl+B)" onClick={() => applyWrap("**", "**", "bold")}>
          <Bold className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" aria-label="Italic" title="Italic (Ctrl+I)" onClick={() => applyWrap("*", "*", "italic")}>
          <Italic className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" aria-label="Inline code" title="Inline code (Ctrl+E)" onClick={() => applyWrap("`", "`", "code")}>
          <Code2 className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" aria-label="Insert heading" title="Heading" onClick={() => insertSnippet("## Heading")}>
          <Heading2 className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" aria-label="Insert bullet list" title="Bullet list" onClick={() => insertSnippet("- Item 1\n- Item 2")}>
          <List className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" aria-label="Insert numbered list" title="Numbered list" onClick={() => insertSnippet("1. Step 1\n2. Step 2")}>
          <ListOrdered className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" aria-label="Insert task list" title="Task list" onClick={() => insertSnippet("- [ ] Task")}>
          <ListChecks className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" aria-label="Insert quote" title="Quote" onClick={() => insertSnippet("> Key insight")}>
          <Quote className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" aria-label="Insert callout" title="Callout" onClick={() => insertSnippet("> [!TIP]\n> Remember the invariant.")}>
          <AlertCircle className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" aria-label="Insert table" title="Table" onClick={() => insertSnippet("| Column A | Column B |\n| --- | --- |\n| Value 1 | Value 2 |")}>
          <Table2 className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" aria-label="Insert math block" title="Math block" onClick={() => insertSnippet("$$\nT(n) = O(n)\n$$")}>
          <Sigma className="h-3.5 w-3.5" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label="Insert media"
          title="Upload local image or insert image markdown"
          onClick={() => imageInputRef.current?.click()}
        >
          <ImageIcon className="h-3.5 w-3.5" />
        </Button>
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
              const url = typeof reader.result === "string" ? reader.result : "";
              if (url.startsWith("data:image/")) {
                insertSnippet(`![${file.name.replace(/\]/g, "")}](${url})`);
              }
            };
            reader.readAsDataURL(file);
            e.target.value = "";
          }}
        />
        <Button size="sm" variant="ghost" aria-label="Insert diagram" title="Diagram block" onClick={() => insertSnippet("```mermaid\ngraph LR\n  A[Start] --> B[End]\n```")}>
          <Workflow className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" aria-label="Insert wikilink" title="Insert link [[...]]" onClick={() => insertSnippet("[[")}>
          <Link2 className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" aria-label="Insert divider" title="Divider" onClick={() => insertSnippet("---")}>
          <Minus className="h-3.5 w-3.5" />
        </Button>

        <div className="ml-auto flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            disabled={history.past.length === 0}
            onClick={handleUndo}
          >
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
            disabled={history.future.length === 0}
            onClick={handleRedo}
          >
            <Redo2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Editor Surface */}
      {mode === "markdown" ? (
        <div className="relative p-3">
          <textarea
            ref={textareaRef}
            data-testid="markdown-textarea"
            aria-label="Note markdown content"
            value={value}
            style={{ fontSize }}
            onChange={(e) => {
              commitChange(e.target.value);
              setCursor(e.target.selectionStart);
              setSlashIndex(0);
              setWikiIndex(0);
            }}
            onClick={(e) => setCursor(e.currentTarget.selectionStart)}
            onKeyUp={(e) => setCursor(e.currentTarget.selectionStart)}
            onKeyDown={handleTextareaKeyDown}
            placeholder="Write in Markdown... Type / for commands or [[ to link questions, topics, and notes."
            className="min-h-[260px] w-full resize-y bg-transparent font-mono leading-relaxed text-ink-primary placeholder:text-ink-secondary/60 focus:outline-none"
          />

          {/* Slash command popup */}
          {slashMatch && slashResults.length > 0 && (
            <div
              role="listbox"
              aria-label="Slash commands"
              data-testid="slash-command-menu"
              className="mt-2 max-h-56 overflow-y-auto rounded-control border border-border bg-sidebar p-1 shadow-lg"
            >
              {slashResults.map((cmd, idx) => (
                <button
                  key={cmd.id}
                  type="button"
                  role="option"
                  aria-selected={idx === slashIndex}
                  onClick={() =>
                    insertSnippet(cmd.snippet, { start: slashMatch.start, end: slashMatch.end })
                  }
                  className={cn(
                    "flex w-full cursor-pointer items-center justify-between rounded px-2.5 py-1.5 text-left text-xs",
                    idx === slashIndex
                      ? "bg-surface-elevated text-ink-primary"
                      : "text-ink-secondary hover:bg-surface hover:text-ink-primary",
                  )}
                >
                  <span className="font-medium text-ink-primary">/{cmd.id} · {cmd.label}</span>
                  <span className="text-[11px] text-ink-secondary">{cmd.description}</span>
                </button>
              ))}
            </div>
          )}

          {/* Wikilink autocomplete popup */}
          {wikiMatch && wikiResults.length > 0 && (
            <div
              role="listbox"
              aria-label="Link autocomplete"
              data-testid="wikilink-autocomplete-menu"
              className="mt-2 max-h-56 overflow-y-auto rounded-control border border-border bg-sidebar p-1 shadow-lg"
            >
              {wikiResults.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={idx === wikiIndex}
                  onClick={() =>
                    insertSnippet(item.insertText, { start: wikiMatch.start, end: wikiMatch.end })
                  }
                  className={cn(
                    "flex w-full cursor-pointer items-center justify-between rounded px-2.5 py-1.5 text-left text-xs",
                    idx === wikiIndex
                      ? "bg-surface-elevated text-ink-primary"
                      : "text-ink-secondary hover:bg-surface hover:text-ink-primary",
                  )}
                >
                  <span className="font-medium text-ink-primary">{item.label}</span>
                  <span className="text-[11px] text-ink-secondary">{item.subtitle}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div
          data-testid="rich-editor-preview"
          style={{ fontSize }}
          className="min-h-[260px] space-y-3 p-4 leading-relaxed text-ink-primary"
        >
          {blocks.length === 0 ? (
            <p className="text-sm text-ink-secondary">
              Empty note. Switch to Markdown mode or use the toolbar / &ldquo;Add block&rdquo; below to start writing.
            </p>
          ) : (
            blocks.map((block) => (
              <div key={block.id} className="group relative rounded-control px-1.5 py-0.5 hover:bg-surface-elevated/40">
                {editingBlockId === block.id ? (
                  <div className="space-y-2">
                    <textarea
                      autoFocus
                      value={serializeMarkdownBlocks([block])}
                      onChange={(e) => {
                        const parsed = parseMarkdownBlocks(e.target.value);
                        if (parsed.length > 0) {
                          const nextBlocks = blocks.flatMap((b) =>
                            b.id === block.id ? parsed : [b],
                          );
                          commitChange(serializeMarkdownBlocks(nextBlocks));
                        }
                      }}
                      onBlur={() => setEditingBlockId(null)}
                      className="min-h-[80px] w-full rounded-control border border-border bg-sidebar p-2 font-mono text-xs text-ink-primary focus:outline-none"
                    />
                  </div>
                ) : (
                  <div onDoubleClick={() => setEditingBlockId(block.id)}>
                    {block.type === "heading" && (
                      <div
                        className={cn(
                          "font-semibold tracking-tight text-ink-primary",
                          block.level === 1 && "text-2xl",
                          block.level === 2 && "text-xl",
                          block.level === 3 && "text-lg",
                          block.level === 4 && "text-base",
                        )}
                      >
                        {renderInlineText(block.text, onFollowWikilink)}
                      </div>
                    )}
                    {block.type === "paragraph" && (
                      <p className="whitespace-pre-wrap text-ink-primary/95">
                        {renderInlineText(block.text, onFollowWikilink)}
                      </p>
                    )}
                    {block.type === "bulletList" && (
                      <ul className="list-disc space-y-1 pl-6">
                        {block.items.map((item, i) => (
                          <li key={i}>{renderInlineText(item, onFollowWikilink)}</li>
                        ))}
                      </ul>
                    )}
                    {block.type === "orderedList" && (
                      <ol className="list-decimal space-y-1 pl-6">
                        {block.items.map((item, i) => (
                          <li key={i}>{renderInlineText(item, onFollowWikilink)}</li>
                        ))}
                      </ol>
                    )}
                    {block.type === "taskList" && (
                      <ul className="space-y-1.5">
                        {block.items.map((item, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <input
                              type="checkbox"
                              checked={item.checked}
                              onChange={() =>
                                updateBlock(block.id, (b) => {
                                  if (b.type !== "taskList") return b;
                                  const nextItems = b.items.map((it, idx) =>
                                    idx === i ? { ...it, checked: !it.checked } : it,
                                  );
                                  return { ...b, items: nextItems };
                                })
                              }
                              className="mt-1 accent-accent"
                            />
                            <span className={cn(item.checked && "text-ink-secondary line-through")}>
                              {renderInlineText(item.text, onFollowWikilink)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {block.type === "quote" && (
                      <blockquote className="border-l-2 border-border pl-3 italic text-ink-secondary">
                        {renderInlineText(block.text, onFollowWikilink)}
                      </blockquote>
                    )}
                    {block.type === "callout" && (
                      <div className="rounded-control border border-accent/40 bg-accent/10 px-3 py-2 text-sm">
                        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-accent">
                          {block.kind}
                        </div>
                        <div className="whitespace-pre-wrap text-ink-primary">
                          {renderInlineText(block.text, onFollowWikilink)}
                        </div>
                      </div>
                    )}
                    {block.type === "details" && (
                      <details className="rounded-control border border-border bg-sidebar px-3 py-2">
                        <summary className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-ink-primary">
                          <ChevronRight className="h-3.5 w-3.5 text-ink-secondary" />
                          {block.summary}
                        </summary>
                        <div className="mt-2 whitespace-pre-wrap text-sm text-ink-secondary">
                          {renderInlineText(block.body, onFollowWikilink)}
                        </div>
                      </details>
                    )}
                    {block.type === "table" && (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-border bg-sidebar">
                              {block.headers.map((h, i) => (
                                <th key={i} className="px-3 py-2 font-semibold text-ink-primary">
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {block.rows.map((row, ri) => (
                              <tr key={ri} className="border-b border-border/60">
                                {row.map((cell, ci) => (
                                  <td key={ci} className="px-3 py-1.5 text-ink-secondary">
                                    {renderInlineText(cell, onFollowWikilink)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {block.type === "math" && (
                      <div className="overflow-x-auto rounded-control border border-border bg-canvas px-4 py-3 font-mono text-sm text-accent">
                        {block.content}
                      </div>
                    )}
                    {block.type === "code" && (
                      block.language.toLowerCase() === "java" ? (
                        <JavaCodeEditor
                          value={block.content}
                          readOnly
                          fontSize={fontSize}
                          tabSize={tabSize}
                          showLineNumbers={lineNumbers}
                          minHeight="80px"
                          label="Java"
                          ariaLabel="Java code block preview"
                        />
                      ) : (
                        <div className="overflow-x-auto rounded-control border border-border bg-canvas">
                          <div className="border-b border-border px-3 py-1 font-mono text-[10px] uppercase text-ink-secondary">
                            {block.language}
                          </div>
                          <pre className="p-3 font-mono text-xs leading-relaxed text-ink-primary">
                            {lineNumbers
                              ? block.content.split("\n").map((line, i) => (
                                  <div key={i} className="flex gap-3">
                                    <span className="w-6 select-none text-right text-ink-secondary/50">
                                      {i + 1}
                                    </span>
                                    <span>{line || " "}</span>
                                  </div>
                                ))
                              : block.content}
                          </pre>
                        </div>
                      )
                    )}
                    {block.type === "media" && (
                      <figure className="overflow-hidden rounded-control border border-border bg-canvas p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={block.url}
                          alt={block.alt}
                          className="max-h-72 rounded object-contain"
                        />
                        {block.alt && (
                          <figcaption className="mt-1 text-center text-xs text-ink-secondary">
                            {block.alt}
                          </figcaption>
                        )}
                      </figure>
                    )}
                    {block.type === "diagram" && (
                      <div className="rounded-control border border-border bg-canvas p-3">
                        <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
                          <Workflow className="h-3 w-3" /> Diagram ({block.language})
                        </div>
                        {block.language.toLowerCase() === "mermaid" ? (
                          <MermaidDiagram code={block.content} />
                        ) : (
                          <pre className="overflow-x-auto font-mono text-xs text-ink-primary">
                            {block.content}
                          </pre>
                        )}
                      </div>
                    )}
                    {block.type === "divider" && <hr className="border-border" />}
                  </div>
                )}

                <div className="absolute right-1 top-1 hidden items-center gap-1 rounded bg-sidebar/90 px-1 py-0.5 text-[10px] group-hover:flex">
                  <button
                    type="button"
                    onClick={() => setEditingBlockId(block.id)}
                    className="cursor-pointer px-1 text-ink-secondary hover:text-ink-primary"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    aria-label="Delete block"
                    onClick={() => deleteBlock(block.id)}
                    className="cursor-pointer p-0.5 text-ink-secondary hover:text-ink-primary"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))
          )}

          <div className="pt-2">
            <Button
              size="sm"
              variant="ghost"
              data-testid="rich-add-block-btn"
              onClick={() => setShowSlashPicker((prev) => !prev)}
            >
              + Add block (/)
            </Button>
            {showSlashPicker && (
              <div className="mt-2 grid max-w-lg grid-cols-2 gap-1 rounded-control border border-border bg-sidebar p-2">
                {SLASH_COMMANDS.map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => insertSnippet(cmd.snippet)}
                    className="cursor-pointer rounded px-2 py-1.5 text-left text-xs text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary"
                  >
                    <div className="font-medium text-ink-primary">{cmd.label}</div>
                    <div className="text-[11px]">{cmd.description}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
