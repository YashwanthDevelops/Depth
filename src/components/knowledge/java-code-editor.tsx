"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EditorState, Compartment } from "@codemirror/state";
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers as cmLineNumbers,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import {
  HighlightStyle,
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from "@codemirror/language";
import { java } from "@codemirror/lang-java";
import { searchKeymap } from "@codemirror/search";
import { tags } from "@lezer/highlight";
import { Check, Copy, Maximize2, Minimize2, WrapText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const depthHighlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: "#FAFAFA", fontWeight: "600" },
  { tag: [tags.typeName, tags.className, tags.namespace], color: "#E5E5E5" },
  { tag: [tags.function(tags.variableName), tags.propertyName], color: "#D4D4D4" },
  { tag: tags.string, color: "#4ADE80" },
  { tag: [tags.number, tags.bool, tags.null], color: "#BBF7D0" },
  { tag: tags.comment, color: "#737373", fontStyle: "italic" },
  { tag: [tags.operator, tags.punctuation, tags.separator], color: "#A3A3A3" },
  { tag: tags.annotation, color: "#86EFAC" },
]);

function buildDepthTheme(fontSize: number) {
  return EditorView.theme(
    {
      "&": {
        backgroundColor: "#0A0A0A",
        color: "#FAFAFA",
        fontSize: `${fontSize}px`,
        fontFamily: "var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace",
      },
      ".cm-scroller": {
        overflow: "auto",
        fontFamily: "inherit",
        lineHeight: "1.6",
      },
      ".cm-content": {
        padding: "12px 0",
        caretColor: "#4ADE80",
      },
      ".cm-line": {
        padding: "0 14px",
      },
      ".cm-gutters": {
        backgroundColor: "#0F0F0F",
        color: "#737373",
        borderRight: "1px solid rgba(255,255,255,0.08)",
        fontSize: `${Math.max(11, fontSize - 1)}px`,
      },
      ".cm-activeLine": {
        backgroundColor: "rgba(255,255,255,0.04)",
      },
      ".cm-activeLineGutter": {
        backgroundColor: "rgba(255,255,255,0.06)",
        color: "#FAFAFA",
      },
      ".cm-selectionBackground, ::selection": {
        backgroundColor: "rgba(74, 222, 128, 0.22) !important",
      },
      ".cm-cursor": {
        borderLeftColor: "#4ADE80",
      },
      ".cm-foldGutter .cm-gutterElement": {
        padding: "0 4px",
        cursor: "pointer",
        color: "#737373",
      },
      ".cm-foldPlaceholder": {
        backgroundColor: "#1F1F1F",
        border: "1px solid rgba(255,255,255,0.16)",
        color: "#D4D4D4",
        padding: "0 4px",
        borderRadius: "4px",
      },
    },
    { dark: true },
  );
}

export interface JavaCodeEditorProps {
  value: string;
  onChange?: (next: string) => void;
  readOnly?: boolean;
  fontSize?: number;
  tabSize?: 2 | 4;
  showLineNumbers?: boolean;
  defaultWrap?: boolean;
  minHeight?: string;
  label?: string;
  className?: string;
  ariaLabel?: string;
}

export function JavaCodeEditor({
  value,
  onChange,
  readOnly = false,
  fontSize = 13,
  tabSize = 4,
  showLineNumbers = true,
  defaultWrap = true,
  minHeight = "220px",
  label = "Java",
  className,
  ariaLabel = "Java code editor",
}: JavaCodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const modalHostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const wrapCompRef = useRef(new Compartment());
  const lineNumCompRef = useRef(new Compartment());
  const themeCompRef = useRef(new Compartment());
  const indentCompRef = useRef(new Compartment());
  const readOnlyCompRef = useRef(new Compartment());

  const [wrap, setWrap] = useState(defaultWrap);
  const [lineNums, setLineNums] = useState(showLineNumbers);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    setWrap(defaultWrap);
  }, [defaultWrap]);

  useEffect(() => {
    setLineNums(showLineNumbers);
  }, [showLineNumbers]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API may be blocked in restricted contexts.
    }
  }, [value]);

  useEffect(() => {
    const parent = expanded ? modalHostRef.current : hostRef.current;
    if (!parent) return;

    const extensions = [
      history(),
      indentOnInput(),
      bracketMatching(),
      foldGutter(),
      highlightActiveLine(),
      highlightActiveLineGutter(),
      java(),
      syntaxHighlighting(depthHighlightStyle),
      keymap.of([...defaultKeymap, ...historyKeymap, ...foldKeymap, ...searchKeymap, indentWithTab]),
      wrapCompRef.current.of(wrap ? EditorView.lineWrapping : []),
      lineNumCompRef.current.of(lineNums ? cmLineNumbers() : []),
      themeCompRef.current.of(buildDepthTheme(fontSize)),
      indentCompRef.current.of([
        EditorState.tabSize.of(tabSize),
        indentUnit.of(" ".repeat(tabSize)),
      ]),
      readOnlyCompRef.current.of([
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
      ]),
      EditorView.contentAttributes.of({ "aria-label": ariaLabel }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && !readOnly) {
          onChangeRef.current?.(update.state.doc.toString());
        }
      }),
    ];

    const state = EditorState.create({
      doc: value,
      extensions,
    });
    const view = new EditorView({ state, parent });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Recreate when switching between inline and expanded modal container.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded, readOnly, ariaLabel]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: wrapCompRef.current.reconfigure(wrap ? EditorView.lineWrapping : []),
    });
  }, [wrap]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: lineNumCompRef.current.reconfigure(lineNums ? cmLineNumbers() : []),
    });
  }, [lineNums]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: themeCompRef.current.reconfigure(buildDepthTheme(fontSize)),
    });
  }, [fontSize]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: indentCompRef.current.reconfigure([
        EditorState.tabSize.of(tabSize),
        indentUnit.of(" ".repeat(tabSize)),
      ]),
    });
  }, [tabSize]);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  const toolbar = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-1.5 text-xs">
      <div className="flex items-center gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
          {label}
        </span>
        {readOnly ? (
          <span className="rounded border border-border px-1.5 py-0.5 text-[10px] text-ink-secondary">
            Read-only
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={cn("h-6 px-2 text-[11px]", wrap && "text-ink-primary")}
          onClick={() => setWrap((w) => !w)}
          aria-pressed={wrap}
          title="Toggle line wrapping"
        >
          <WrapText className="mr-1 h-3 w-3" />
          Wrap
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={cn("h-6 px-2 text-[11px]", lineNums && "text-ink-primary")}
          onClick={() => setLineNums((n) => !n)}
          aria-pressed={lineNums}
          title="Toggle line numbers"
        >
          # Lines
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 px-2 text-[11px]"
          onClick={handleCopy}
          title="Copy Java code"
        >
          {copied ? (
            <>
              <Check className="mr-1 h-3 w-3 text-accent" />
              Copied
            </>
          ) : (
            <>
              <Copy className="mr-1 h-3 w-3" />
              Copy
            </>
          )}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 px-2 text-[11px]"
          onClick={() => setExpanded((e) => !e)}
          aria-label={expanded ? "Exit expanded editor" : "Expand editor"}
          title={expanded ? "Exit expanded editor (Esc)" : "Expand editor"}
        >
          {expanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
        </Button>
      </div>
    </div>
  );

  if (expanded) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Expanded ${label} editor`}
        className="fixed inset-0 z-50 flex flex-col bg-canvas/95 p-4 backdrop-blur-sm md:p-8"
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-[#0A0A0A] shadow-2xl">
          {toolbar}
          <div ref={modalHostRef} className="min-h-0 flex-1 overflow-auto" />
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-md border border-border bg-[#0A0A0A]",
        className,
      )}
    >
      {toolbar}
      <div ref={hostRef} style={{ minHeight }} className="max-h-[460px] overflow-auto" />
    </div>
  );
}
