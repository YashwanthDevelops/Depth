"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  Archive,
  Check,
  Clock,
  Download,
  FilePlus2,
  FolderPlus,
  GitCompare,
  History,
  Link2,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import type { PracticeCurriculum, PracticeQuestion } from "@/lib/curriculum/types";
import {
  APPROACH_STATUS_META,
  NOTE_SECTIONS,
  type ApproachStatus,
  type EditorMode,
  type EditorPreferences,
  type KnowledgeNote,
  type NoteApproach,
  type NoteDraftRecord,
  type NoteSectionKey,
  type NoteVersion,
} from "@/lib/knowledge/types";
import {
  buildWikilinkCandidates,
  compareApproaches,
  computeBacklinks,
  createBlankNote,
  restoreNoteFromVersion,
  searchKnowledgeBase,
} from "@/lib/knowledge/knowledge-service";
import {
  exportJavaSnippet,
  exportKnowledgeZip,
  exportNoteAsMarkdown,
  importJavaFile,
  importMarkdownFile,
  triggerDownload,
} from "@/lib/knowledge/io";
import type { UseKnowledgeReturn } from "@/lib/storage/use-knowledge";
import { useStudyLibrary } from "@/lib/storage/use-study-library";
import type { AttemptRecord } from "@/lib/learning/attempts";
import { findPatternsForTarget } from "@/lib/knowledge/patterns";
import { Button } from "@/components/ui/button";
import { FormField, FormStatus, Input } from "@/components/ui/form-controls";
import {
  createInitialSubmissionState,
  submissionReducer,
  validateQuickCapture,
} from "@/lib/forms/submission";
import { cn } from "@/lib/utils";
import { RichMarkdownEditor } from "./rich-markdown-editor";
import { TemplatesWorkspace } from "./templates-workspace";
import { TheoryResourcesWorkspace } from "./theory-resources-workspace";
import { PatternsWorkspace } from "./patterns-workspace";
import { FlashcardsWorkspace } from "./flashcards-workspace";
import { JavaCodeEditor } from "./java-code-editor";

function makeLocalId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`;
}

export type KnowledgeTabId = "notes" | "templates" | "theory" | "patterns" | "flashcards";

export interface KnowledgeWorkspaceProps {
  curriculum: PracticeCurriculum;
  knowledge: UseKnowledgeReturn;
  selectedNoteId: string | null;
  onSelectNoteId: (noteId: string | null) => void;
  concealedQuestionIds: ReadonlySet<string>;
  onOpenQuestion: (question: PracticeQuestion) => void;
  attempts?: readonly AttemptRecord[];
  onPracticePattern?: (questionIds: string[], patternName: string) => void;
  initialTab?: KnowledgeTabId;
  initialTopicId?: string | null;
}

type NavFilter = "all" | "favorites" | "recent" | "unfiled" | `folder:${string}`;

export function KnowledgeWorkspace({
  curriculum,
  knowledge,
  selectedNoteId,
  onSelectNoteId,
  concealedQuestionIds,
  onOpenQuestion,
  attempts = [],
  onPracticePattern,
  initialTab = "notes",
  initialTopicId = null,
}: KnowledgeWorkspaceProps) {
  const library = useStudyLibrary();
  const [activeTab, setActiveTab] = useState<KnowledgeTabId>(initialTab);
  const [focusedTemplateId, setFocusedTemplateId] = useState<string | null>(null);
  const [focusedTopicId, setFocusedTopicId] = useState<string | null>(initialTopicId);

  useEffect(() => {
    if (initialTopicId) {
      setFocusedTopicId(initialTopicId);
    }
  }, [initialTopicId]);
  const {
    hydrated,
    error,
    notes,
    folders,
    versions,
    drafts,
    editorPreferences,
    conflict,
    retry,
    saveNote,
    deleteNote,
    saveFolder,
    deleteFolder,
    createNamedVersion,
    saveDraft,
    clearDraft,
    resolveConflictKeepRemote,
    resolveConflictKeepLocal,
    saveEditorPreferences,
  } = knowledge;

  const [navFilter, setNavFilter] = useState<NavFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [quickCapture, setQuickCapture] = useState("");
  const [quickCaptureState, dispatchQuickCapture] = useReducer(
    submissionReducer,
    undefined,
    createInitialSubmissionState,
  );
  const quickCapturePendingRef = useRef(false);
  const quickCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [showPrefs, setShowPrefs] = useState(false);
  const [distractionFree, setDistractionFree] = useState(editorPreferences.distractionFree);
  const [editorMode, setEditorMode] = useState<EditorMode>(editorPreferences.defaultMode);
  const [inspectorTab, setInspectorTab] = useState<"backlinks" | "versions">("backlinks");
  const [snapshotLabel, setSnapshotLabel] = useState("");
  const [previewVersion, setPreviewVersion] = useState<NoteVersion | null>(null);
  const [compareLeftId, setCompareLeftId] = useState<string>("");
  const [compareRightId, setCompareRightId] = useState<string>("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [tagInput, setTagInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const questionsById = useMemo(
    () => new Map(curriculum.orderedQuestions.map((q) => [q.id, q])),
    [curriculum.orderedQuestions],
  );
  const visibleNotes = useMemo(
    () => notes.filter((n) => !n.questionId || !concealedQuestionIds.has(n.questionId)),
    [notes, concealedQuestionIds],
  );

  const activeNote = useMemo(
    () => visibleNotes.find((n) => n.id === selectedNoteId) ?? visibleNotes[0] ?? null,
    [visibleNotes, selectedNoteId],
  );

  // Editable local copy of the active note so typing is instant and autosaves smoothly.
  const [draftNote, setDraftNote] = useState<KnowledgeNote | null>(null);
  const lastLoadedIdRef = useRef<string | null>(null);
  const lastLoadedRevRef = useRef<number>(0);

  useEffect(() => {
    if (!activeNote) {
      setDraftNote(null);
      lastLoadedIdRef.current = null;
      lastLoadedRevRef.current = 0;
      return;
    }
    if (
      activeNote.id !== lastLoadedIdRef.current ||
      (activeNote.revision > lastLoadedRevRef.current &&
        (!draftNote || draftNote.id !== activeNote.id || draftNote.revision <= lastLoadedRevRef.current))
    ) {
      setDraftNote(activeNote);
      lastLoadedIdRef.current = activeNote.id;
      lastLoadedRevRef.current = activeNote.revision;
      setPreviewVersion(null);
      setCompareLeftId(activeNote.approaches[0]?.id ?? "");
      setCompareRightId(activeNote.approaches[1]?.id ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNote]);

  const flushSave = useCallback(
    async (noteToSave: KnowledgeNote, label?: string) => {
      const result = await saveNote(noteToSave, {
        expectedRevision: noteToSave.revision,
        createSnapshotLabel: label,
      });
      if (result.saved) {
        const nextNote = { ...result.note };
        setDraftNote((curr) => (curr?.id === nextNote.id ? nextNote : curr));
        lastLoadedRevRef.current = nextNote.revision;
        setStatusMessage(label ? `Snapshot "${label}" saved` : "Saved");
        setTimeout(() => setStatusMessage(null), 2000);
      }
    },
    [saveNote],
  );

  const updateLocalNote = useCallback(
    (updater: (prev: KnowledgeNote) => KnowledgeNote) => {
      setDraftNote((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
        draftTimerRef.current = setTimeout(() => {
          const rec: NoteDraftRecord = {
            noteId: next.id,
            baseRevision: next.revision,
            title: next.title,
            markdown: next.markdown,
            sections: next.sections,
            approaches: next.approaches,
            tags: next.tags,
            savedAt: new Date().toISOString(),
          };
          void saveDraft(rec);
        }, 250);

        if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = setTimeout(() => {
          void flushSave({ ...next, revision: next.revision + 1 });
        }, editorPreferences.autosaveDelayMs);
        return next;
      });
    },
    [editorPreferences.autosaveDelayMs, flushSave, saveDraft],
  );

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, []);

  const searchResult = useMemo(
    () => searchKnowledgeBase(visibleNotes, searchQuery, concealedQuestionIds),
    [visibleNotes, searchQuery, concealedQuestionIds],
  );

  const filteredNotes = useMemo(() => {
    const base = searchResult.notes;
    if (navFilter === "favorites") return base.filter((n) => n.favorite);
    if (navFilter === "recent") return [...base].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, 12);
    if (navFilter === "unfiled") return base.filter((n) => !n.folderId);
    if (navFilter.startsWith("folder:")) {
      const folderId = navFilter.slice("folder:".length);
      return base.filter((n) => n.folderId === folderId);
    }
    return base;
  }, [searchResult.notes, navFilter]);

  const matchingQuestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return curriculum.orderedQuestions
      .filter(
        (item) =>
          !concealedQuestionIds.has(item.id) &&
          (item.title.toLowerCase().includes(q) || String(item.leetcodeId) === q),
      )
      .slice(0, 5);
  }, [searchQuery, curriculum.orderedQuestions, concealedQuestionIds]);

  const backlinks = useMemo(
    () => (draftNote ? computeBacklinks(visibleNotes, draftNote, concealedQuestionIds) : []),
    [visibleNotes, draftNote, concealedQuestionIds],
  );

  const noteVersions = useMemo(
    () => (draftNote ? versions.filter((v) => v.noteId === draftNote.id) : []),
    [versions, draftNote],
  );

  const pendingDraft = useMemo(() => {
    if (!draftNote) return null;
    const saved = drafts.get(draftNote.id);
    if (!saved) return null;
    if (saved.markdown === draftNote.markdown && saved.title === draftNote.title) return null;
    return saved;
  }, [draftNote, drafts]);

  const approachComparison = useMemo(() => {
    if (!draftNote || !compareLeftId || !compareRightId || compareLeftId === compareRightId) {
      return null;
    }
    const left = draftNote.approaches.find((a) => a.id === compareLeftId);
    const right = draftNote.approaches.find((a) => a.id === compareRightId);
    if (!left || !right) return null;
    return compareApproaches(left, right);
  }, [draftNote, compareLeftId, compareRightId]);

  const getWikilinkCandidates = useCallback(
    (q: string) =>
      buildWikilinkCandidates(
        q,
        visibleNotes,
        curriculum.orderedQuestions,
        curriculum.topics,
        concealedQuestionIds,
      ),
    [visibleNotes, curriculum.orderedQuestions, curriculum.topics, concealedQuestionIds],
  );

  const handleFollowWikilink = useCallback(
    (target: string) => {
      const lower = target.toLowerCase();
      const targetNote = visibleNotes.find(
        (n) =>
          n.id.toLowerCase() === lower ||
          n.title.toLowerCase() === lower ||
          n.questionId?.toLowerCase() === lower ||
          (n.scope === "topic" && n.topicId?.toLowerCase() === lower),
      );
      if (targetNote) {
        onSelectNoteId(targetNote.id);
        return;
      }
      const q = curriculum.orderedQuestions.find(
        (item) => item.id.toLowerCase() === lower || item.title.toLowerCase() === lower,
      );
      if (q && !concealedQuestionIds.has(q.id)) {
        onOpenQuestion(q);
      }
    },
    [visibleNotes, curriculum.orderedQuestions, concealedQuestionIds, onSelectNoteId, onOpenQuestion],
  );

  const handleCreateNote = async (title?: string, markdown?: string) => {
    const folderId = navFilter.startsWith("folder:") ? navFilter.slice("folder:".length) : null;
    const note = createBlankNote({
      id: makeLocalId("note"),
      title: title || "Untitled note",
      markdown: markdown || "",
      folderId,
      enabledSections: editorPreferences.defaultSections,
    });
    const res = await saveNote(note);
    if (res.saved) {
      onSelectNoteId(res.note.id);
      setDraftNote(res.note);
      lastLoadedIdRef.current = res.note.id;
      lastLoadedRevRef.current = res.note.revision;
    }
    return res;
  };

  const submitQuickCapture = async () => {
    if (quickCapturePendingRef.current) return;
    const validationError = validateQuickCapture(quickCapture);
    if (validationError) {
      dispatchQuickCapture({ type: "validation_error", error: validationError });
      quickCaptureInputRef.current?.focus();
      return;
    }
    quickCapturePendingRef.current = true;
    dispatchQuickCapture({ type: "submit_start" });
    try {
      const text = quickCapture.trim();
      const res = await handleCreateNote(text.slice(0, 60), text);
      if (res.saved) {
        setQuickCapture("");
        dispatchQuickCapture({
          type: "submit_success",
          message: "Note saved to your library.",
        });
      } else {
        dispatchQuickCapture({
          type: "submit_error",
          error: "Could not save note. Your text is preserved—retry when ready.",
        });
      }
    } catch {
      dispatchQuickCapture({
        type: "submit_error",
        error: "Could not save note. Your text is preserved—retry when ready.",
      });
    } finally {
      quickCapturePendingRef.current = false;
    }
  };

  const handleQuickCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitQuickCapture();
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!name) return;
    const now = new Date().toISOString();
    await saveFolder({
      id: makeLocalId("folder"),
      name,
      parentId: null,
      createdAt: now,
      updatedAt: now,
    });
    setNewFolderName("");
  };

  const handleImportFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const folderId = navFilter.startsWith("folder:") ? navFilter.slice("folder:".length) : null;
    let lastId: string | null = null;
    for (const file of Array.from(files)) {
      const content = await file.text();
      const note = file.name.toLowerCase().endsWith(".java")
        ? importJavaFile(file.name, content, makeLocalId("note"), undefined, folderId)
        : importMarkdownFile(file.name, content, makeLocalId("note"), undefined, folderId);
      const res = await saveNote(note);
      if (res.saved) lastId = res.note.id;
    }
    if (lastId) onSelectNoteId(lastId);
    setStatusMessage(`Imported ${files.length} file${files.length === 1 ? "" : "s"}`);
    setTimeout(() => setStatusMessage(null), 2500);
  };

  const handleExportZip = () => {
    const zipBytes = exportKnowledgeZip(visibleNotes, folders);
    triggerDownload("depth-knowledge-base.zip", zipBytes, "application/zip");
    setStatusMessage("Exported knowledge ZIP");
    setTimeout(() => setStatusMessage(null), 2500);
  };

  const handleAddApproach = () => {
    const now = new Date().toISOString();
    const nextApproach: NoteApproach = {
      id: makeLocalId("app"),
      title: `Approach ${(draftNote?.approaches.length ?? 0) + 1}`,
      status: "working",
      explanation: "",
      code: "",
      timeComplexity: "",
      spaceComplexity: "",
      notes: "",
      createdAt: now,
      updatedAt: now,
    };
    updateLocalNote((prev) => ({
      ...prev,
      approaches: [...prev.approaches, nextApproach],
    }));
  };

  const handleUpdateApproach = (approachId: string, patch: Partial<NoteApproach>) => {
    updateLocalNote((prev) => ({
      ...prev,
      approaches: prev.approaches.map((a) =>
        a.id === approachId ? { ...a, ...patch, updatedAt: new Date().toISOString() } : a,
      ),
    }));
  };

  const handleToggleSection = (key: NoteSectionKey) => {
    updateLocalNote((prev) => {
      const enabled = prev.enabledSections.includes(key)
        ? prev.enabledSections.filter((k) => k !== key)
        : [...prev.enabledSections, key];
      return { ...prev, enabledSections: enabled };
    });
  };

  if (!hydrated) {
    return (
      <div data-testid="knowledge-loading" className="p-6 text-sm text-ink-secondary">
        Loading Knowledge Base…
      </div>
    );
  }

  return (
    <div
      data-testid="knowledge-workspace"
      className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-canvas text-ink-primary"
    >
      {/* Top segmented navigation for Knowledge Base & Study Library */}
      {!distractionFree && (
        <nav
          aria-label="Knowledge Base sections"
          className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border bg-sidebar px-3 py-1.5"
        >
          {(
            [
              ["notes", "Notes"],
              ["templates", "Templates"],
              ["theory", "Theory & Resources"],
              ["patterns", "Patterns"],
              ["flashcards", "Flashcards"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              data-testid={`knowledge-tab-${id}`}
              onClick={() => setActiveTab(id)}
              className={cn(
                "shrink-0 cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                activeTab === id
                  ? "bg-surface-elevated text-ink-primary"
                  : "text-ink-secondary hover:bg-surface hover:text-ink-primary",
              )}
            >
              {label}
            </button>
          ))}
        </nav>
      )}

      {activeTab === "templates" ? (
        <div className="flex min-h-0 flex-1 overflow-hidden p-4">
          <TemplatesWorkspace
            library={library}
            editorPreferences={editorPreferences}
            initialTemplateId={focusedTemplateId}
          />
        </div>
      ) : activeTab === "theory" ? (
        <div className="flex min-h-0 flex-1 overflow-hidden p-4">
          <TheoryResourcesWorkspace
            curriculum={curriculum}
            library={library}
            concealedQuestionIds={concealedQuestionIds}
            initialTopicId={focusedTopicId}
          />
        </div>
      ) : activeTab === "patterns" ? (
        <div className="flex min-h-0 flex-1 overflow-hidden p-4">
          <PatternsWorkspace
            curriculum={curriculum}
            library={library}
            attempts={attempts}
            concealedQuestionIds={concealedQuestionIds}
            onOpenQuestion={onOpenQuestion}
            onPracticePattern={onPracticePattern}
            onOpenTemplate={(templateId) => {
              setFocusedTemplateId(templateId);
              setActiveTab("templates");
            }}
          />
        </div>
      ) : activeTab === "flashcards" ? (
        <div className="flex min-h-0 flex-1 overflow-hidden p-4">
          <FlashcardsWorkspace
            notes={notes}
            library={library}
            concealedQuestionIds={concealedQuestionIds}
          />
        </div>
      ) : (
      <div className="flex min-h-0 flex-1 overflow-hidden">
      {/* Left Sidebar (Folders, Filters, Search, Notes list) */}
      {!distractionFree && (
        <aside className="flex w-72 shrink-0 flex-col border-r border-border bg-sidebar">
          <div className="space-y-2 border-b border-border p-3">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-sm font-semibold text-ink-primary">Knowledge Base</h1>
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Editor preferences"
                  data-testid="open-editor-prefs"
                  onClick={() => setShowPrefs((v) => !v)}
                >
                  <Settings2 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  data-testid="new-note-button"
                  onClick={() => void handleCreateNote()}
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  New
                </Button>
              </div>
            </div>

            {/* Quick capture */}
            <form
              onSubmit={(e) => void handleQuickCapture(e)}
              noValidate
              data-testid="quick-capture-form"
              className="space-y-1.5"
            >
              <FormField
                id="knowledge-quick-capture"
                label="Quick capture note"
                error={quickCaptureState.canRetry ? null : quickCaptureState.error}
              >
                {(fieldProps) => (
                  <div className="flex gap-1.5">
                    <Input
                      {...fieldProps}
                      ref={quickCaptureInputRef}
                      data-testid="quick-capture-input"
                      variant="outlined"
                      controlSize="sm"
                      value={quickCapture}
                      disabled={quickCaptureState.status === "pending"}
                      onChange={(e) => {
                        setQuickCapture(e.target.value);
                        dispatchQuickCapture({ type: "input_change" });
                      }}
                      placeholder="Quick capture…"
                      className="flex-1"
                    />
                    <Button
                      size="sm"
                      variant="default"
                      type="submit"
                      data-testid="quick-capture-submit"
                      disabled={quickCaptureState.status === "pending"}
                      aria-busy={quickCaptureState.status === "pending"}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      {quickCaptureState.status === "pending" ? "Saving…" : "Save"}
                    </Button>
                  </div>
                )}
              </FormField>
              <FormStatus
                state={quickCaptureState}
                pendingLabel="Saving note…"
                onRetry={() => void submitQuickCapture()}
                testIdPrefix="quick-capture"
              />
            </form>

            {/* Search */}
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-secondary"
                aria-hidden="true"
              />
              <Input
                type="search"
                variant="filled"
                controlSize="sm"
                aria-label="Search knowledge base"
                data-testid="knowledge-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search titles, prose, tags, code…"
                className="pl-8"
              />
            </div>

            {/* Import / Export */}
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".md,.markdown,.txt,.java"
                multiple
                hidden
                onChange={(e) => void handleImportFiles(e.target.files)}
              />
              <Button
                size="sm"
                variant="ghost"
                className="flex-1 text-[11px]"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3 w-3" /> Import
              </Button>
              <Button
                size="sm"
                variant="ghost"
                data-testid="export-zip-button"
                className="flex-1 text-[11px]"
                disabled={visibleNotes.length === 0}
                onClick={handleExportZip}
              >
                <Archive className="h-3 w-3" /> Export ZIP
              </Button>
            </div>
          </div>

          {/* Filters & Folders */}
          <div className="space-y-1 border-b border-border p-2 text-xs">
            {(
              [
                ["all", "All notes", visibleNotes.length],
                ["favorites", "Favorites", visibleNotes.filter((n) => n.favorite).length],
                ["recent", "Recent edits", Math.min(12, visibleNotes.length)],
                ["unfiled", "Unfiled", visibleNotes.filter((n) => !n.folderId).length],
              ] as const
            ).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                onClick={() => setNavFilter(id)}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between rounded px-2 py-1 text-left transition-colors",
                  navFilter === id
                    ? "bg-surface-elevated font-medium text-ink-primary"
                    : "text-ink-secondary hover:bg-surface hover:text-ink-primary",
                )}
              >
                <span>{label}</span>
                <span className="font-mono text-[10px]">{count}</span>
              </button>
            ))}

            <div className="pt-2">
              <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
                Folders
              </div>
              {folders.map((folder) => (
                <div key={folder.id} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setNavFilter(`folder:${folder.id}`)}
                    className={cn(
                      "flex min-w-0 flex-1 cursor-pointer items-center justify-between rounded px-2 py-1 text-left",
                      navFilter === `folder:${folder.id}`
                        ? "bg-surface-elevated font-medium text-ink-primary"
                        : "text-ink-secondary hover:bg-surface hover:text-ink-primary",
                    )}
                  >
                    <span className="truncate">{folder.name}</span>
                    <span className="font-mono text-[10px]">
                      {visibleNotes.filter((n) => n.folderId === folder.id).length}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete folder ${folder.name}`}
                    onClick={() => void deleteFolder(folder.id)}
                    className="hidden cursor-pointer p-1 text-ink-secondary hover:text-ink-primary group-hover:block"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
              <form onSubmit={(e) => void handleCreateFolder(e)} className="mt-1 flex gap-1 px-1">
                <input
                  aria-label="New folder name"
                  data-testid="new-folder-input"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="New folder…"
                  className="h-6 min-w-0 flex-1 rounded border border-border bg-surface px-1.5 text-[11px] text-ink-primary focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Create folder"
                  className="cursor-pointer rounded border border-border bg-surface px-1.5 text-ink-secondary hover:text-ink-primary"
                >
                  <FolderPlus className="h-3 w-3" />
                </button>
              </form>
            </div>
          </div>

          {/* Note list + grouped question matches */}
          <div className="flex-1 overflow-y-auto p-2">
            {filteredNotes.length === 0 ? (
              <p className="p-3 text-center text-xs text-ink-secondary">
                No notes yet. Create one or capture a note from a Solve Session.
              </p>
            ) : (
              <div className="space-y-1">
                {filteredNotes.map((note) => {
                  const matchedField = searchResult.matchedFieldByNoteId.get(note.id);
                  const isActive = draftNote?.id === note.id;
                  return (
                    <button
                      key={note.id}
                      type="button"
                      data-testid="knowledge-note-item"
                      onClick={() => onSelectNoteId(note.id)}
                      className={cn(
                        "flex w-full cursor-pointer flex-col gap-0.5 rounded-control border px-2.5 py-2 text-left transition-colors",
                        isActive
                          ? "border-accent/60 bg-accent/10 text-ink-primary"
                          : "border-transparent text-ink-secondary hover:bg-surface hover:text-ink-primary",
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate text-xs font-medium text-ink-primary">
                          {note.title}
                        </span>
                        {note.favorite && (
                          <Star className="h-3 w-3 shrink-0 fill-accent text-accent" />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-ink-secondary">
                        <span>{note.questionId ? note.questionId.toUpperCase() : note.scope}</span>
                        <span>· v{note.revision}</span>
                        {matchedField && (
                          <span className="rounded bg-surface-elevated px-1 text-accent">
                            {matchedField}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {matchingQuestions.length > 0 && (
              <div className="mt-3 border-t border-border pt-2">
                <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
                  Matching questions
                </div>
                {matchingQuestions.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onOpenQuestion(q)}
                    className="flex w-full cursor-pointer items-center justify-between rounded px-2 py-1 text-left text-xs text-ink-secondary hover:bg-surface hover:text-ink-primary"
                  >
                    <span className="truncate">{q.title}</span>
                    <span className="font-mono text-[10px]">LC {q.leetcodeId}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Main Editor Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {error && (
          <div role="alert" className="flex items-center justify-between border-b border-border bg-surface px-4 py-2 text-xs">
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={retry}>
              Retry
            </Button>
          </div>
        )}

        {/* Editor Preferences Panel */}
        {showPrefs && (
          <div
            data-testid="editor-preferences-panel"
            className="flex flex-wrap items-center gap-4 border-b border-border bg-sidebar px-5 py-3 text-xs"
          >
            <label className="flex items-center gap-2">
              Default mode
              <select
                value={editorPreferences.defaultMode}
                onChange={(e) => {
                  const defaultMode = e.target.value as EditorMode;
                  setEditorMode(defaultMode);
                  void saveEditorPreferences({ ...editorPreferences, defaultMode });
                }}
                className="rounded border border-border bg-surface px-2 py-1 text-ink-primary"
              >
                <option value="rich">Rich</option>
                <option value="markdown">Markdown</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              Font size
              <input
                type="number"
                min={12}
                max={22}
                value={editorPreferences.fontSize}
                onChange={(e) =>
                  void saveEditorPreferences({
                    ...editorPreferences,
                    fontSize: Number(e.target.value) || 14,
                  })
                }
                className="w-16 rounded border border-border bg-surface px-2 py-1 text-ink-primary"
              />
            </label>
            <label className="flex items-center gap-2">
              Tab size
              <select
                value={editorPreferences.tabSize}
                onChange={(e) =>
                  void saveEditorPreferences({
                    ...editorPreferences,
                    tabSize: Number(e.target.value) === 4 ? 4 : 2,
                  })
                }
                className="rounded border border-border bg-surface px-2 py-1 text-ink-primary"
              >
                <option value={2}>2 spaces</option>
                <option value={4}>4 spaces</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={editorPreferences.lineNumbers}
                onChange={(e) =>
                  void saveEditorPreferences({
                    ...editorPreferences,
                    lineNumbers: e.target.checked,
                  })
                }
                className="accent-accent"
              />
              Line numbers
            </label>
            <Button size="sm" variant="ghost" onClick={() => setShowPrefs(false)}>
              Close
            </Button>
          </div>
        )}

        {/* Cross-tab conflict banner */}
        {conflict && draftNote && conflict.noteId === draftNote.id && (
          <div
            role="alert"
            data-testid="note-conflict-banner"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-accent bg-surface px-5 py-2.5 text-xs"
          >
            <span>
              Another tab saved revision v{conflict.remote.revision} of this note while you were editing.
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => resolveConflictKeepRemote(conflict.noteId)}>
                Load latest
              </Button>
              <Button size="sm" onClick={() => void resolveConflictKeepLocal(conflict.noteId)}>
                Keep my edits
              </Button>
            </div>
          </div>
        )}

        {/* Interrupted draft recovery banner */}
        {pendingDraft && draftNote && (
          <div
            role="status"
            data-testid="draft-recovery-banner"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-5 py-2 text-xs"
          >
            <span>Unsaved draft recovered from {new Date(pendingDraft.savedAt).toLocaleTimeString()}.</span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  updateLocalNote((prev) => ({
                    ...prev,
                    title: pendingDraft.title,
                    markdown: pendingDraft.markdown,
                    sections: pendingDraft.sections,
                    approaches: pendingDraft.approaches,
                    tags: pendingDraft.tags,
                  }));
                  void clearDraft(draftNote.id);
                }}
              >
                Restore draft
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void clearDraft(draftNote.id)}>
                Discard
              </Button>
            </div>
          </div>
        )}

        {!draftNote ? (
          <div
            data-testid="knowledge-empty"
            className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center"
          >
            <p className="text-sm font-medium text-ink-primary">No note selected</p>
            <p className="max-w-sm text-xs text-ink-secondary">
              Create a note, capture an idea above, or expand a quick note from a Solve Session.
            </p>
            <Button size="sm" onClick={() => void handleCreateNote()}>
              <FilePlus2 className="h-3.5 w-3.5" /> Create first note
            </Button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
            {/* Note header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                aria-label="Note title"
                data-testid="note-title-input"
                value={draftNote.title}
                onChange={(e) => updateLocalNote((prev) => ({ ...prev, title: e.target.value }))}
                className="min-w-52 flex-1 bg-transparent text-2xl font-semibold tracking-tight text-ink-primary focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {statusMessage && (
                  <span className="flex items-center gap-1 text-xs text-success">
                    <Check className="h-3 w-3" /> {statusMessage}
                  </span>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Toggle favorite"
                  onClick={() => updateLocalNote((prev) => ({ ...prev, favorite: !prev.favorite }))}
                >
                  <Star className={cn("h-4 w-4", draftNote.favorite && "fill-accent text-accent")} />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Toggle distraction-free mode"
                  onClick={() => setDistractionFree((v) => !v)}
                >
                  {distractionFree ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void flushSave({ ...draftNote, revision: draftNote.revision + 1 })}
                >
                  <Save className="h-3.5 w-3.5" /> Save
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const out = exportNoteAsMarkdown(draftNote);
                    triggerDownload(out.filename, out.content, "text/markdown");
                  }}
                >
                  <Download className="h-3.5 w-3.5" /> .md
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const out = exportJavaSnippet(draftNote);
                    triggerDownload(out.filename, out.content || "// Empty Java snippet\n", "text/plain");
                  }}
                >
                  <Download className="h-3.5 w-3.5" /> .java
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Delete note"
                  onClick={() => void deleteNote(draftNote.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {/* Metadata row */}
            <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
              <label className="flex items-center gap-1.5">
                Folder
                <select
                  value={draftNote.folderId ?? ""}
                  onChange={(e) =>
                    updateLocalNote((prev) => ({
                      ...prev,
                      folderId: e.target.value || null,
                    }))
                  }
                  className="rounded border border-border bg-sidebar px-2 py-1 text-ink-primary"
                >
                  <option value="">Unfiled</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>

              {draftNote.questionId && questionsById.get(draftNote.questionId) && (
                <button
                  type="button"
                  onClick={() => onOpenQuestion(questionsById.get(draftNote.questionId!)!)}
                  className="cursor-pointer rounded border border-border bg-sidebar px-2 py-1 font-mono text-accent hover:bg-surface-elevated"
                >
                  {draftNote.questionId.toUpperCase()}
                </button>
              )}

              {draftNote.attemptContext && (
                <span
                  data-testid="note-attempt-context"
                  className="rounded border border-accent/40 bg-accent/10 px-2 py-1 text-accent"
                >
                  From attempt {draftNote.attemptContext.attemptId ?? draftNote.attemptContext.sessionId}
                  {draftNote.attemptContext.outcome ? ` · ${draftNote.attemptContext.outcome}` : ""}
                </span>
              )}

              <form
                className="flex items-center gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  const tag = tagInput.trim();
                  if (tag && !draftNote.tags.includes(tag)) {
                    updateLocalNote((prev) => ({ ...prev, tags: [...prev.tags, tag] }));
                  }
                  setTagInput("");
                }}
              >
                {draftNote.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      updateLocalNote((prev) => ({
                        ...prev,
                        tags: prev.tags.filter((t) => t !== tag),
                      }))
                    }
                    className="cursor-pointer rounded bg-surface-elevated px-2 py-0.5 text-ink-primary hover:opacity-80"
                    title="Click to remove tag"
                  >
                    #{tag}
                  </button>
                ))}
                <input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  placeholder="+ tag"
                  className="w-20 rounded border border-border bg-sidebar px-1.5 py-0.5 text-xs text-ink-primary focus:outline-none"
                />
              </form>
            </div>

            {/* Rich / Raw Markdown Editor */}
            <RichMarkdownEditor
              value={draftNote.markdown}
              mode={editorMode}
              onModeChange={setEditorMode}
              onChange={(nextMarkdown) =>
                updateLocalNote((prev) => ({ ...prev, markdown: nextMarkdown }))
              }
              fontSize={editorPreferences.fontSize}
              tabSize={editorPreferences.tabSize}
              lineNumbers={editorPreferences.lineNumbers}
              getWikilinkCandidates={getWikilinkCandidates}
              onFollowWikilink={handleFollowWikilink}
            />

            {/* Customizable Optional Sections */}
            <section className="space-y-3 rounded-card border border-border bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink-primary">Structured sections</h2>
                <div className="flex flex-wrap gap-1.5">
                  {NOTE_SECTIONS.map((meta) => {
                    const enabled = draftNote.enabledSections.includes(meta.key);
                    return (
                      <button
                        key={meta.key}
                        type="button"
                        onClick={() => handleToggleSection(meta.key)}
                        className={cn(
                          "cursor-pointer rounded border px-2 py-0.5 text-[11px] transition-colors",
                          enabled
                            ? "border-accent/60 bg-accent/15 text-ink-primary"
                            : "border-border bg-sidebar text-ink-secondary hover:text-ink-primary",
                        )}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {NOTE_SECTIONS.filter((meta) => draftNote.enabledSections.includes(meta.key)).map(
                  (meta) =>
                    meta.isCode ? (
                      <div key={meta.key} className="space-y-1 text-xs text-ink-secondary md:col-span-2">
                        <span className="font-medium text-ink-primary">{meta.label}</span>
                        <JavaCodeEditor
                          value={draftNote.sections[meta.key] ?? ""}
                          onChange={(next) =>
                            updateLocalNote((prev) => ({
                              ...prev,
                              sections: { ...prev.sections, [meta.key]: next },
                            }))
                          }
                          fontSize={editorPreferences.fontSize}
                          tabSize={editorPreferences.tabSize}
                          showLineNumbers={editorPreferences.lineNumbers}
                          defaultWrap={editorPreferences.lineWrap ?? true}
                          minHeight="160px"
                          label="Java"
                          ariaLabel="Note Java code editor"
                        />
                      </div>
                    ) : (
                      <label key={meta.key} className="space-y-1 text-xs text-ink-secondary">
                        <span className="font-medium text-ink-primary">{meta.label}</span>
                        <textarea
                          value={draftNote.sections[meta.key] ?? ""}
                          placeholder={meta.placeholder}
                          onChange={(e) =>
                            updateLocalNote((prev) => ({
                              ...prev,
                              sections: { ...prev.sections, [meta.key]: e.target.value },
                            }))
                          }
                          className="min-h-[84px] w-full rounded-control border border-border bg-sidebar p-2.5 text-xs text-ink-primary focus:outline-none"
                        />
                      </label>
                    ),
                )}
              </div>
            </section>

            {/* Multiple Approaches & Side-by-Side Comparison */}
            <section className="space-y-3 rounded-card border border-border bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink-primary">
                  Approaches ({draftNote.approaches.length})
                </h2>
                <Button size="sm" variant="secondary" data-testid="add-approach-button" onClick={handleAddApproach}>
                  <Plus className="h-3.5 w-3.5" /> Add approach
                </Button>
              </div>

              {draftNote.approaches.map((app) => {
                const isPreferred = app.preferred || draftNote.preferredApproachId === app.id;
                return (
                  <div
                    key={app.id}
                    data-testid="approach-card"
                    className={cn(
                      "space-y-2 rounded-control border bg-sidebar p-3 text-xs",
                      isPreferred ? "border-success/60" : "border-border",
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        aria-label="Approach title"
                        value={app.title}
                        onChange={(e) => handleUpdateApproach(app.id, { title: e.target.value })}
                        className="min-w-40 flex-1 rounded border border-border bg-surface px-2 py-1 font-medium text-ink-primary"
                      />
                      <select
                        aria-label="Approach status"
                        value={app.status}
                        onChange={(e) =>
                          handleUpdateApproach(app.id, { status: e.target.value as ApproachStatus })
                        }
                        className="rounded border border-border bg-surface px-2 py-1 text-ink-primary"
                      >
                        {APPROACH_STATUS_META.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                      <Button
                        size="sm"
                        variant={isPreferred ? "secondary" : "ghost"}
                        onClick={() =>
                          updateLocalNote((prev) => ({
                            ...prev,
                            preferredApproachId: app.id,
                            approaches: prev.approaches.map((item) => ({
                              ...item,
                              preferred: item.id === app.id,
                            })),
                          }))
                        }
                      >
                        <Star className={cn("h-3 w-3", isPreferred && "fill-success text-success")} />
                        {isPreferred ? "Preferred" : "Mark preferred"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Remove approach"
                        onClick={() =>
                          updateLocalNote((prev) => ({
                            ...prev,
                            approaches: prev.approaches.filter((a) => a.id !== app.id),
                            preferredApproachId:
                              prev.preferredApproachId === app.id
                                ? undefined
                                : prev.preferredApproachId,
                          }))
                        }
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        placeholder="Time complexity (e.g. O(n))"
                        value={app.timeComplexity}
                        onChange={(e) => handleUpdateApproach(app.id, { timeComplexity: e.target.value })}
                        className="rounded border border-border bg-surface px-2 py-1 font-mono text-ink-primary"
                      />
                      <input
                        placeholder="Space complexity (e.g. O(n))"
                        value={app.spaceComplexity}
                        onChange={(e) => handleUpdateApproach(app.id, { spaceComplexity: e.target.value })}
                        className="rounded border border-border bg-surface px-2 py-1 font-mono text-ink-primary"
                      />
                    </div>
                    <textarea
                      placeholder="Independent explanation for this approach…"
                      value={app.explanation}
                      onChange={(e) => handleUpdateApproach(app.id, { explanation: e.target.value })}
                      className="min-h-[60px] w-full rounded border border-border bg-surface p-2 text-ink-primary"
                    />
                    <textarea
                      placeholder="Java implementation…"
                      value={app.code}
                      onChange={(e) => handleUpdateApproach(app.id, { code: e.target.value })}
                      className="min-h-[80px] w-full rounded border border-border bg-canvas p-2 font-mono text-ink-primary"
                    />
                  </div>
                );
              })}

              {draftNote.approaches.length >= 2 && (
                <div className="space-y-2 border-t border-border pt-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <GitCompare className="h-3.5 w-3.5 text-accent" />
                    <span className="font-medium text-ink-primary">Compare two solutions:</span>
                    <select
                      aria-label="Left approach to compare"
                      value={compareLeftId}
                      onChange={(e) => setCompareLeftId(e.target.value)}
                      className="rounded border border-border bg-sidebar px-2 py-1 text-ink-primary"
                    >
                      <option value="">Select left…</option>
                      {draftNote.approaches.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title} ({a.status})
                        </option>
                      ))}
                    </select>
                    <span>vs</span>
                    <select
                      aria-label="Right approach to compare"
                      value={compareRightId}
                      onChange={(e) => setCompareRightId(e.target.value)}
                      className="rounded border border-border bg-sidebar px-2 py-1 text-ink-primary"
                    >
                      <option value="">Select right…</option>
                      {draftNote.approaches.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title} ({a.status})
                        </option>
                      ))}
                    </select>
                  </div>

                  {approachComparison && (
                    <div
                      data-testid="approach-comparison-view"
                      className="grid gap-3 rounded-control border border-border bg-canvas p-3 text-xs md:grid-cols-2"
                    >
                      {[approachComparison.left, approachComparison.right].map((side) => (
                        <div key={side.id} className="space-y-1.5">
                          <div className="font-semibold text-ink-primary">
                            {side.title}{" "}
                            <span className="font-normal text-ink-secondary">({side.status})</span>
                          </div>
                          <div className="font-mono text-[11px] text-accent">
                            Time: {side.timeComplexity || "—"} · Space: {side.spaceComplexity || "—"}
                          </div>
                          <p className="text-ink-secondary">{side.explanation || "No explanation."}</p>
                          <pre className="overflow-x-auto rounded border border-border bg-sidebar p-2 font-mono text-[11px] text-ink-primary">
                            {side.code || "// No code"}
                          </pre>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Right Inspector (Backlinks & Version History) */}
      {!distractionFree && draftNote && (
        <aside className="flex w-72 shrink-0 flex-col border-l border-border bg-sidebar">
          <div className="flex border-b border-border text-xs">
            <button
              type="button"
              onClick={() => setInspectorTab("backlinks")}
              className={cn(
                "flex flex-1 cursor-pointer items-center justify-center gap-1.5 py-2.5 font-medium",
                inspectorTab === "backlinks"
                  ? "border-b-2 border-accent text-ink-primary"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              <Link2 className="h-3.5 w-3.5" /> Backlinks ({backlinks.length})
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab("versions")}
              className={cn(
                "flex flex-1 cursor-pointer items-center justify-center gap-1.5 py-2.5 font-medium",
                inspectorTab === "versions"
                  ? "border-b-2 border-accent text-ink-primary"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              <History className="h-3.5 w-3.5" /> Versions ({noteVersions.length})
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 text-xs">
            {inspectorTab === "backlinks" ? (
              backlinks.length === 0 ? (
                <p className="text-ink-secondary">
                  No backlinks yet. Link to this note using{" "}
                  <code className="rounded bg-surface px-1 font-mono">[[{draftNote.id}]]</code> or{" "}
                  <code className="rounded bg-surface px-1 font-mono">[[{draftNote.title}]]</code>.
                </p>
              ) : (
                <div className="space-y-2">
                  {backlinks.map((link) => (
                    <button
                      key={`${link.sourceNoteId}-${link.target}`}
                      type="button"
                      data-testid="backlink-item"
                      onClick={() => onSelectNoteId(link.sourceNoteId)}
                      className="w-full cursor-pointer rounded-control border border-border bg-surface p-2.5 text-left hover:border-accent/50"
                    >
                      <div className="font-medium text-ink-primary">{link.sourceNoteTitle}</div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-ink-secondary">
                        {link.excerpt}
                      </p>
                    </button>
                  ))}
                  {(() => {
                    const linkedPatterns = findPatternsForTarget(library.patterns, {
                      questionId: draftNote.questionId,
                      topicId: draftNote.topicId,
                      concealedQuestionIds,
                    });
                    if (linkedPatterns.length === 0) return null;
                    return (
                      <div className="mt-3 space-y-1.5 border-t border-border pt-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
                          Linked patterns
                        </div>
                        {linkedPatterns.map((pat) => (
                          <button
                            key={pat.id}
                            type="button"
                            onClick={() => setActiveTab("patterns")}
                            className="w-full cursor-pointer rounded-control border border-border bg-surface px-2.5 py-1.5 text-left text-[11px] text-ink-primary hover:border-accent/50"
                          >
                            {pat.name}
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )
            ) : (
              <div className="space-y-3">
                <form
                  className="flex gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void createNamedVersion(draftNote, snapshotLabel || `Snapshot v${draftNote.revision}`);
                    setSnapshotLabel("");
                  }}
                >
                  <input
                    aria-label="Snapshot label"
                    data-testid="snapshot-label-input"
                    value={snapshotLabel}
                    onChange={(e) => setSnapshotLabel(e.target.value)}
                    placeholder="Named version label…"
                    className="h-7 min-w-0 flex-1 rounded border border-border bg-surface px-2 text-xs text-ink-primary"
                  />
                  <Button size="sm" variant="secondary" type="submit">
                    Save
                  </Button>
                </form>

                {previewVersion && (
                  <div
                    data-testid="version-preview-pane"
                    className="space-y-2 rounded-control border border-accent/40 bg-canvas p-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-ink-primary">
                        Preview: {previewVersion.label || `v${previewVersion.revision}`}
                      </span>
                      <Button size="sm" variant="ghost" onClick={() => setPreviewVersion(null)}>
                        Close
                      </Button>
                    </div>
                    <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] text-ink-secondary">
                      {previewVersion.markdown || "(empty body)"}
                    </pre>
                    <Button
                      size="sm"
                      className="w-full"
                      data-testid="restore-version-button"
                      onClick={() => {
                        const restored = restoreNoteFromVersion(draftNote, previewVersion);
                        setDraftNote(restored);
                        void flushSave(restored, `Restored v${previewVersion.revision}`);
                        setPreviewVersion(null);
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Restore this version
                    </Button>
                  </div>
                )}

                {noteVersions.length === 0 ? (
                  <p className="text-ink-secondary">No snapshots recorded yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {noteVersions.map((ver) => (
                      <button
                        key={ver.id}
                        type="button"
                        data-testid="version-item"
                        onClick={() => setPreviewVersion(ver)}
                        className="w-full cursor-pointer rounded-control border border-border bg-surface px-2.5 py-2 text-left hover:border-accent/50"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-medium text-ink-primary">
                            {ver.label || (ver.automatic ? "Auto snapshot" : "Snapshot")}
                          </span>
                          <span className="font-mono text-[10px] text-ink-secondary">
                            v{ver.revision}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 text-[10px] text-ink-secondary">
                          <Clock className="h-2.5 w-2.5" />
                          {new Date(ver.createdAt).toLocaleString()}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      )}
      </div>
      )}
    </div>
  );
}
