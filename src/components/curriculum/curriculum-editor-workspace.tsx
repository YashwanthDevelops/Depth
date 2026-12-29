"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import { ROADMAP_REGIONS } from "@/lib/curriculum/roadmap-graph";
import type {
  Difficulty,
  PracticeCurriculum,
  PracticeQuestion,
  PrerequisiteEdge,
  RegionName,
} from "@/lib/curriculum/types";
import {
  applyCurriculumOverlay,
  createDraftHistory,
  moveItemInArray,
  previewIncrementalWorkload,
  pushDraft,
  redoDraft,
  undoDraft,
  validateCurriculumDraft,
  type CurriculumOverlay,
  type PlacementKind,
} from "@/lib/curriculum/overlay-engine";
import {
  applyImportRowsToOverlay,
  normalizeUrlForComparison,
  parseBulkImport,
  reconcileImportRows,
  suggestMetadataFromUrl,
  type ImportFormat,
  type ImportPreviewRow,
} from "@/lib/curriculum/import-parser";
import { Button } from "@/components/ui/button";
import { DifficultyBadge } from "./curriculum-badges";
import { cn } from "@/lib/utils";

type EditorTab = "graph" | "import" | "archived";

interface CurriculumEditorWorkspaceProps {
  baseCurriculum: PracticeCurriculum;
  baseEdges: readonly PrerequisiteEdge[];
  overlay: CurriculumOverlay;
  archivedQuestions: readonly PracticeQuestion[];
  attemptCountByQuestion: ReadonlyMap<string, number>;
  dailyNewSolvingMinutes: number;
  hydrated: boolean;
  loadError: string | null;
  saveError: string | null;
  onRetryLoad: () => void;
  onRetrySave: () => void;
  onSaveOverlay: (next: CurriculumOverlay) => Promise<boolean>;
  onRestoreDefaults: () => void;
  onRestoreQuestion: (questionId: string) => void;
  onOpenQuestionDetail: (questionId: string) => void;
}

export function CurriculumEditorWorkspace({
  baseCurriculum,
  baseEdges,
  overlay,
  archivedQuestions,
  attemptCountByQuestion,
  dailyNewSolvingMinutes,
  hydrated,
  loadError,
  saveError,
  onRetryLoad,
  onRetrySave,
  onSaveOverlay,
  onRestoreDefaults,
  onRestoreQuestion,
  onOpenQuestionDetail,
}: CurriculumEditorWorkspaceProps) {
  const [tab, setTab] = useState<EditorTab>("graph");
  const [history, setHistory] = useState(() => createDraftHistory<CurriculumOverlay>(overlay));
  const [isDirty, setIsDirty] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmRestoreDefaults, setConfirmRestoreDefaults] = useState(false);
  const [orderTopicId, setOrderTopicId] = useState(baseCurriculum.topics[0]?.id ?? "");
  const [orderSubtopicId, setOrderSubtopicId] = useState(
    baseCurriculum.topics[0]?.subtopics[0]?.id ?? "",
  );

  // Add single URL form
  const [singleUrl, setSingleUrl] = useState("");
  const [singleTitle, setSingleTitle] = useState("");
  const [singleDifficulty, setSingleDifficulty] = useState<Difficulty>("Medium");
  const [singleTopicId, setSingleTopicId] = useState(baseCurriculum.topics[0]?.id ?? "");
  const [singleSubtopicId, setSingleSubtopicId] = useState(
    baseCurriculum.topics[0]?.subtopics[0]?.id ?? "",
  );
  const [singlePlacement, setSinglePlacement] = useState<PlacementKind>("end_of_subtopic");
  const [singleAfterId, setSingleAfterId] = useState("");
  const [singleTags, setSingleTags] = useState("");

  // Bulk import form
  const [bulkFormat, setBulkFormat] = useState<ImportFormat>("auto");
  const [bulkText, setBulkText] = useState("");
  const [importRows, setImportRows] = useState<ImportPreviewRow[]>([]);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [bulkTopicId, setBulkTopicId] = useState(baseCurriculum.topics[0]?.id ?? "");
  const [bulkSubtopicId, setBulkSubtopicId] = useState(
    baseCurriculum.topics[0]?.subtopics[0]?.id ?? "",
  );

  // New topic / subtopic / prerequisite edge forms
  const [newTopicTitle, setNewTopicTitle] = useState("");
  const [newTopicRegion, setNewTopicRegion] = useState<RegionName>("Foundations");
  const [newSubtopicTopicId, setNewSubtopicTopicId] = useState(baseCurriculum.topics[0]?.id ?? "");
  const [newSubtopicTitle, setNewSubtopicTitle] = useState("");
  const [edgePrereqId, setEdgePrereqId] = useState(baseCurriculum.topics[0]?.id ?? "");
  const [edgeTopicId, setEdgeTopicId] = useState(baseCurriculum.topics[1]?.id ?? "");

  // Sync draft when external overlay changes and user hasn't started editing
  const activeDraft = isDirty ? history.present : overlay;

  const commitDraft = (next: CurriculumOverlay) => {
    const base = isDirty ? history : createDraftHistory(overlay);
    setHistory(pushDraft(base, next));
    setIsDirty(true);
    setStatusMessage(null);
  };

  const draftEffective = useMemo(
    () => applyCurriculumOverlay(baseCurriculum, baseEdges, activeDraft),
    [baseCurriculum, baseEdges, activeDraft],
  );

  const validation = useMemo(
    () => validateCurriculumDraft(baseCurriculum, baseEdges, activeDraft),
    [baseCurriculum, baseEdges, activeDraft],
  );

  const urlSuggestion = useMemo(
    () => (singleUrl.trim() ? suggestMetadataFromUrl(singleUrl) : null),
    [singleUrl],
  );

  const singleTopicObj = draftEffective.curriculum.topics.find((t) => t.id === singleTopicId) ?? draftEffective.curriculum.topics[0];
  const singleSubtopicObj =
    singleTopicObj?.subtopics.find((s) => s.id === singleSubtopicId) ?? singleTopicObj?.subtopics[0];

  const singleWorkload = useMemo(
    () =>
      previewIncrementalWorkload(
        [{ difficulty: singleDifficulty, excludedFromPlan: singlePlacement === "excluded_from_plan" }],
        dailyNewSolvingMinutes,
      ),
    [singleDifficulty, singlePlacement, dailyNewSolvingMinutes],
  );

  const bulkWorkload = useMemo(
    () =>
      previewIncrementalWorkload(
        importRows
          .filter((r) => r.include && (!skipDuplicates || !r.isDuplicate) && r.validationErrors.length === 0)
          .map((r) => ({
            difficulty: (r.difficulty || "Medium") as Difficulty,
            excludedFromPlan: singlePlacement === "excluded_from_plan",
          })),
        dailyNewSolvingMinutes,
      ),
    [importRows, skipDuplicates, singlePlacement, dailyNewSolvingMinutes],
  );

  if (!hydrated) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-sm text-ink-secondary">
        Loading curriculum editor...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertCircle className="h-6 w-6 text-warning" aria-hidden="true" />
        <p className="text-sm text-ink-primary">{loadError}</p>
        <Button size="sm" variant="secondary" onClick={onRetryLoad}>
          Retry
        </Button>
      </div>
    );
  }

  const saveValidated = async (next: CurriculumOverlay) => {
    if (await onSaveOverlay(next)) return true;
    setStatusMessage("Catalog could not be validated. Check your entries and connection, then try again.");
    return false;
  };

  const handleSaveAtomic = async () => {
    if (!validation.valid) return;
    if (!(await saveValidated(activeDraft))) return;
    setHistory(createDraftHistory(activeDraft));
    setIsDirty(false);
    setStatusMessage("Curriculum changes saved and synced across roadmap, search, and planner.");
  };

  const handleDiscard = () => {
    setHistory(createDraftHistory(overlay));
    setIsDirty(false);
    setStatusMessage("Draft discarded.");
  };

  const handleUndo = () => {
    setHistory((prev) => {
      const next = undoDraft(prev);
      setIsDirty(next.past.length > 0);
      return next;
    });
  };

  const handleRedo = () => {
    setHistory((prev) => redoDraft(prev));
    setIsDirty(true);
  };

  const handleMoveTopic = (idx: number, delta: number) => {
    const ids = draftEffective.curriculum.topics.map((t) => t.id);
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= ids.length) return;
    commitDraft({
      ...activeDraft,
      topicOrder: moveItemInArray(ids, idx, nextIdx),
    });
  };

  const handleAddTopic = () => {
    const title = newTopicTitle.trim();
    if (!title) return;
    const id = `topic-custom-${Date.now()}`;
    const subId = `subtopic-custom-${Date.now()}`;
    commitDraft({
      ...activeDraft,
      customTopics: [...activeDraft.customTopics, { id, title, region: newTopicRegion }],
      customSubtopics: [...activeDraft.customSubtopics, { id: subId, topicId: id, title: "Core Practice", order: 1 }],
    });
    setNewTopicTitle("");
  };

  const handleAddSubtopic = () => {
    const title = newSubtopicTitle.trim();
    if (!title || !newSubtopicTopicId) return;
    const id = `subtopic-custom-${Date.now()}`;
    commitDraft({
      ...activeDraft,
      customSubtopics: [
        ...activeDraft.customSubtopics,
        { id, topicId: newSubtopicTopicId, title, order: 99 },
      ],
    });
    setNewSubtopicTitle("");
  };

  const handleAddEdge = () => {
    if (!edgePrereqId || !edgeTopicId) return;
    const currentEdges = activeDraft.prerequisiteEdgesOverride ?? [...baseEdges];
    const exists = currentEdges.some(
      (e) => e.topicId === edgeTopicId && e.prerequisiteTopicId === edgePrereqId,
    );
    if (exists) return;
    commitDraft({
      ...activeDraft,
      prerequisiteEdgesOverride: [
        ...currentEdges,
        { topicId: edgeTopicId, prerequisiteTopicId: edgePrereqId },
      ],
    });
  };

  const handleRemoveEdge = (edge: PrerequisiteEdge) => {
    const currentEdges = activeDraft.prerequisiteEdgesOverride ?? [...baseEdges];
    commitDraft({
      ...activeDraft,
      prerequisiteEdgesOverride: currentEdges.filter(
        (e) => !(e.topicId === edge.topicId && e.prerequisiteTopicId === edge.prerequisiteTopicId),
      ),
    });
  };

  const handleAddSingleQuestion = async () => {
    if (!urlSuggestion || !urlSuggestion.valid) return;
    const lastTopic = draftEffective.curriculum.topics[draftEffective.curriculum.topics.length - 1];
    const lastSubtopic = lastTopic?.subtopics[lastTopic.subtopics.length - 1];
    const targetTopic = singlePlacement === "end_of_curriculum" ? lastTopic : singleTopicObj;
    const targetSubtopic = singlePlacement === "end_of_curriculum" ? lastSubtopic : singleSubtopicObj;
    const topicId = targetTopic?.id;
    const subtopicId = targetSubtopic?.id;
    if (!topicId || !subtopicId) return;

    const normalizedCandidate = normalizeUrlForComparison(urlSuggestion.url);
    const existingDup = draftEffective.curriculum.orderedQuestions.find(
      (q) => normalizeUrlForComparison(q.url) === normalizedCandidate,
    );
    if (existingDup) {
      setStatusMessage(`Duplicate URL detected (matches "${existingDup.title}").`);
      return;
    }

    const row: ImportPreviewRow = {
      rowId: "single",
      url: urlSuggestion.url,
      title: singleTitle.trim() || urlSuggestion.title,
      platform: urlSuggestion.platform,
      externalId: urlSuggestion.externalId,
      leetcodeId: urlSuggestion.leetcodeId,
      difficulty: singleDifficulty,
      topicId,
      subtopicId,
      tags: singleTags.split(",").map((t) => t.trim()).filter(Boolean),
      isDuplicate: false,
      missingFields: [],
      validationErrors: [],
      include: true,
    };

    const next = applyImportRowsToOverlay(activeDraft, [row], {
      placement: {
        kind: singlePlacement,
        targetSubtopicId: subtopicId,
        afterQuestionId: singleAfterId || undefined,
      },
      bulkTopicId: topicId,
      bulkSubtopicId: subtopicId,
      existingSubtopicQuestionIds: (targetSubtopic?.questions ?? []).map((q) => q.id),
      skipDuplicates: true,
    });

    if (!(await saveValidated(next))) return;
    setHistory(createDraftHistory(next));
    setIsDirty(false);
    setSingleUrl("");
    setSingleTitle("");
    setSingleTags("");
    setStatusMessage(`Added "${row.title}" to ${targetSubtopic.title}.`);
  };

  const handlePreviewBulk = () => {
    const parsed = parseBulkImport(bulkText, bulkFormat);
    const reconciled = reconcileImportRows(parsed, Array.from(draftEffective.allQuestionsById.values()));
    setImportRows(reconciled);
  };

  const handleApplyBulk = async () => {
    const bulkTopicObj =
      draftEffective.curriculum.topics.find((t) => t.id === bulkTopicId) ??
      draftEffective.curriculum.topics[0];
    const bulkSubtopicObj =
      bulkTopicObj?.subtopics.find((s) => s.id === bulkSubtopicId) ??
      bulkTopicObj?.subtopics[0];
    const next = applyImportRowsToOverlay(activeDraft, importRows, {
      placement: { kind: singlePlacement, targetSubtopicId: bulkSubtopicObj?.id },
      bulkTopicId: bulkTopicObj?.id,
      bulkSubtopicId: bulkSubtopicObj?.id,
      existingSubtopicQuestionIds: (bulkSubtopicObj?.questions ?? []).map((q) => q.id),
      skipDuplicates,
    });
    if (!(await saveValidated(next))) return;
    setHistory(createDraftHistory(next));
    setIsDirty(false);
    setImportRows([]);
    setBulkText("");
    setStatusMessage("Bulk import saved to curriculum.");
  };

  const effectiveEdges = activeDraft.prerequisiteEdgesOverride ?? [...baseEdges];

  const orderTopicObj =
    draftEffective.curriculum.topics.find((t) => t.id === orderTopicId) ??
    draftEffective.curriculum.topics[0];
  const orderSubtopicObj =
    orderTopicObj?.subtopics.find((s) => s.id === orderSubtopicId) ??
    orderTopicObj?.subtopics[0];

  const handleMoveProblem = (fromIdx: number, delta: number) => {
    if (!orderSubtopicObj) return;
    const toIdx = fromIdx + delta;
    if (toIdx < 0 || toIdx >= orderSubtopicObj.questions.length) return;
    const ids = orderSubtopicObj.questions.map((q) => q.id);
    const nextIds = moveItemInArray(ids, fromIdx, toIdx);
    commitDraft({
      ...activeDraft,
      questionOrderBySubtopic: {
        ...activeDraft.questionOrderBySubtopic,
        [orderSubtopicObj.id]: nextIds,
      },
    });
  };

  return (
    <div
      data-testid="curriculum-editor-workspace"
      className="flex h-full flex-col overflow-hidden bg-background text-ink-primary"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-sidebar px-5 py-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Curriculum Editor</h2>
          <p className="text-xs text-ink-secondary">
            Overlay personal edits, imports, and prerequisites without mutating the immutable baseline.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={handleUndo}
            disabled={history.past.length === 0}
            aria-label="Undo draft change"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            Undo
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={handleRedo}
            disabled={history.future.length === 0}
            aria-label="Redo draft change"
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
            Redo
          </Button>
          {isDirty && (
            <Button size="sm" variant="ghost" onClick={handleDiscard}>
              Discard
            </Button>
          )}
          <Button
            size="sm"
            onClick={handleSaveAtomic}
            disabled={!isDirty || !validation.valid}
            data-testid="editor-save-button"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save atomically
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setConfirmRestoreDefaults(true)}
            data-testid="editor-restore-defaults-button"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restore defaults
          </Button>
        </div>
      </div>

      {confirmRestoreDefaults && (
        <div
          role="alertdialog"
          aria-label="Confirm restore curriculum defaults"
          data-testid="editor-restore-defaults-confirm-panel"
          className="border-b border-warning/40 bg-warning/10 px-5 py-3 text-xs"
        >
          <p className="font-semibold text-ink-primary">
            Restore baseline curriculum defaults?
          </p>
          <p className="mt-1 text-ink-secondary">
            This removes custom topics, custom subtopics, problem edits, order overrides, and archived
            overrides. Your recorded attempt history and learning progress remain preserved.
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                onRestoreDefaults();
                setIsDirty(false);
                setConfirmRestoreDefaults(false);
                setStatusMessage("Restored baseline curriculum defaults.");
              }}
              data-testid="editor-restore-defaults-confirm"
            >
              Confirm restore defaults
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmRestoreDefaults(false)}
              data-testid="editor-restore-defaults-cancel"
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          data-testid="editor-save-error"
          className="flex items-center justify-between border-b border-warning/40 bg-warning/10 px-5 py-2 text-xs text-warning"
        >
          <span>{saveError}</span>
          <Button size="sm" variant="ghost" onClick={onRetrySave} data-testid="editor-retry-save">
            Retry save
          </Button>
        </div>
      )}

      {!validation.valid && (
        <div
          role="alert"
          data-testid="editor-validation-errors"
          className="border-b border-warning/40 bg-warning/10 px-5 py-2.5 text-xs text-warning"
        >
          <p className="font-semibold">Graph validation errors (save blocked):</p>
          <ul className="mt-1 list-disc pl-4">
            {validation.errors.map((err, i) => (
              <li key={`${err.kind}-${i}`}>{err.message}</li>
            ))}
          </ul>
        </div>
      )}

      {statusMessage && (
        <div className="flex items-center gap-2 border-b border-border bg-surface px-5 py-2 text-xs text-accent">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      <div className="flex items-center gap-1 border-b border-border bg-sidebar px-5 py-1.5">
        {(
          [
            { id: "graph", label: "Graph & Order" },
            { id: "import", label: "Add & Bulk Import" },
            { id: "archived", label: `Archived (${archivedQuestions.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`editor-tab-${item.id}`}
            onClick={() => setTab(item.id)}
            className={cn(
              "cursor-pointer rounded-control px-3 py-1.5 text-xs font-medium transition-colors motion-reduce:transition-none",
              tab === item.id
                ? "bg-accent/15 text-ink-primary"
                : "text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {tab === "graph" ? (
          <div className="mx-auto grid max-w-6xl gap-5 lg:grid-cols-2">
            <section className="rounded-card border border-border bg-surface p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  Topics ({draftEffective.curriculum.topicCount})
                </h3>
                <span className="text-xs text-ink-secondary">
                  {draftEffective.curriculum.questionCount} active questions
                </span>
              </div>

              <div className="mb-4 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newTopicTitle}
                  onChange={(e) => setNewTopicTitle(e.target.value)}
                  placeholder="New topic title..."
                  aria-label="New topic title"
                  className="h-8 min-w-[160px] flex-1 rounded-control border border-border bg-background px-2.5 text-xs text-ink-primary focus:outline-2 focus:outline-accent"
                />
                <select
                  value={newTopicRegion}
                  onChange={(e) => setNewTopicRegion(e.target.value as RegionName)}
                  aria-label="New topic region"
                  className="h-8 rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                >
                  {ROADMAP_REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <Button size="sm" variant="secondary" onClick={handleAddTopic}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add topic
                </Button>
              </div>

              <div className="mb-4 flex flex-wrap gap-2 border-t border-border pt-3">
                <select
                  value={newSubtopicTopicId}
                  onChange={(e) => setNewSubtopicTopicId(e.target.value)}
                  aria-label="Parent topic for subtopic"
                  className="h-8 rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                >
                  {draftEffective.curriculum.topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newSubtopicTitle}
                  onChange={(e) => setNewSubtopicTitle(e.target.value)}
                  placeholder="New subtopic title..."
                  aria-label="New subtopic title"
                  className="h-8 min-w-[140px] flex-1 rounded-control border border-border bg-background px-2.5 text-xs text-ink-primary"
                />
                <Button size="sm" variant="secondary" onClick={handleAddSubtopic}>
                  Add subtopic
                </Button>
              </div>

              <ul className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
                {draftEffective.curriculum.topics.map((topic, idx) => (
                  <li
                    key={topic.id}
                    className="flex items-center justify-between gap-2 rounded-control border border-border bg-background px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink-primary">
                        {topic.number}. {topic.title}
                      </p>
                      <p className="text-[11px] text-ink-secondary">
                        {topic.region} · {topic.subtopics.length} subtopics · {topic.questionCount} questions
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={idx === 0}
                        onClick={() => handleMoveTopic(idx, -1)}
                        aria-label={`Move ${topic.title} up`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={idx === draftEffective.curriculum.topics.length - 1}
                        onClick={() => handleMoveTopic(idx, 1)}
                        aria-label={`Move ${topic.title} down`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-card border border-border bg-surface p-4">
              <h3 className="mb-3 text-sm font-semibold">
                Prerequisite Edges ({effectiveEdges.length})
              </h3>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <select
                  value={edgePrereqId}
                  onChange={(e) => setEdgePrereqId(e.target.value)}
                  aria-label="Prerequisite topic"
                  data-testid="editor-edge-prereq"
                  className="h-8 flex-1 rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                >
                  {draftEffective.curriculum.topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-ink-secondary">→</span>
                <select
                  value={edgeTopicId}
                  onChange={(e) => setEdgeTopicId(e.target.value)}
                  aria-label="Dependent topic"
                  data-testid="editor-edge-topic"
                  className="h-8 flex-1 rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                >
                  {draftEffective.curriculum.topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
                <Button size="sm" variant="secondary" onClick={handleAddEdge} data-testid="editor-add-edge">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add edge
                </Button>
              </div>

              <ul className="max-h-[460px] space-y-1.5 overflow-y-auto pr-1">
                {effectiveEdges.map((edge) => {
                  const from = draftEffective.curriculum.topics.find((t) => t.id === edge.prerequisiteTopicId);
                  const to = draftEffective.curriculum.topics.find((t) => t.id === edge.topicId);
                  return (
                    <li
                      key={`${edge.prerequisiteTopicId}->${edge.topicId}`}
                      className="flex items-center justify-between gap-2 rounded-control border border-border bg-background px-3 py-1.5 text-xs"
                    >
                      <span className="truncate">
                        {from?.title ?? edge.prerequisiteTopicId} → {to?.title ?? edge.topicId}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRemoveEdge(edge)}
                        aria-label={`Remove prerequisite ${edge.prerequisiteTopicId} to ${edge.topicId}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="rounded-card border border-border bg-surface p-4 lg:col-span-2">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Subtopic Problem Order</h3>
                  <p className="text-xs text-ink-secondary">
                    Reorder problems within a subtopic while preserving stable IDs and attempt history.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={orderTopicObj?.id ?? ""}
                    onChange={(e) => {
                      setOrderTopicId(e.target.value);
                      const nextTopic = draftEffective.curriculum.topics.find(
                        (t) => t.id === e.target.value,
                      );
                      setOrderSubtopicId(nextTopic?.subtopics[0]?.id ?? "");
                    }}
                    aria-label="Order topic"
                    data-testid="editor-order-topic"
                    className="h-8 rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                  >
                    {draftEffective.curriculum.topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                  <select
                    value={orderSubtopicObj?.id ?? ""}
                    onChange={(e) => setOrderSubtopicId(e.target.value)}
                    aria-label="Order subtopic"
                    data-testid="editor-order-subtopic"
                    className="h-8 rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                  >
                    {(orderTopicObj?.subtopics ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <ul
                data-testid="editor-problem-order-list"
                className="max-h-[320px] space-y-1.5 overflow-y-auto pr-1"
              >
                {(orderSubtopicObj?.questions ?? []).map((q, idx, list) => (
                  <li
                    key={q.id}
                    data-testid={`editor-order-row-${q.id}`}
                    className="flex items-center justify-between gap-2 rounded-control border border-border bg-background px-3 py-1.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenQuestionDetail(q.id)}
                      className="min-w-0 flex-1 cursor-pointer truncate text-left hover:text-accent"
                    >
                      <span className="mr-2 text-ink-secondary">#{q.practiceNumber}</span>
                      <span className="font-medium">{q.title}</span>
                    </button>
                    <div className="flex items-center gap-1">
                      <DifficultyBadge difficulty={q.difficulty} />
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={idx === 0}
                        onClick={() => handleMoveProblem(idx, -1)}
                        aria-label={`Move ${q.title} up`}
                        data-testid={`editor-move-up-${q.id}`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={idx === list.length - 1}
                        onClick={() => handleMoveProblem(idx, 1)}
                        aria-label={`Move ${q.title} down`}
                        data-testid={`editor-move-down-${q.id}`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        ) : tab === "import" ? (
          <div className="mx-auto max-w-5xl space-y-5">
            <section className="rounded-card border border-border bg-surface p-4">
              <h3 className="mb-1 text-sm font-semibold">Add External or LeetCode Question</h3>
              <p className="mb-3 text-xs text-ink-secondary">
                Paste a URL for automatic title suggestion, choose placement, and preview incremental workload before adding.
              </p>

              <div className="grid gap-3 md:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="text-ink-secondary">Question URL</span>
                  <input
                    type="url"
                    value={singleUrl}
                    onChange={(e) => {
                      setSingleUrl(e.target.value);
                      const s = suggestMetadataFromUrl(e.target.value);
                      if (s.valid && !singleTitle) setSingleTitle(s.title);
                    }}
                    placeholder="https://leetcode.com/problems/..."
                    data-testid="editor-single-url"
                    className="h-8 w-full rounded-control border border-border bg-background px-2.5 text-xs text-ink-primary"
                  />
                  {urlSuggestion && !urlSuggestion.valid && (
                    <span className="block text-[11px] text-warning">{urlSuggestion.error}</span>
                  )}
                </label>

                <label className="space-y-1 text-xs">
                  <span className="text-ink-secondary">Title</span>
                  <input
                    type="text"
                    value={singleTitle}
                    onChange={(e) => setSingleTitle(e.target.value)}
                    placeholder={urlSuggestion?.title || "Suggested from URL"}
                    className="h-8 w-full rounded-control border border-border bg-background px-2.5 text-xs text-ink-primary"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="text-ink-secondary">Difficulty</span>
                  <select
                    value={singleDifficulty}
                    onChange={(e) => setSingleDifficulty(e.target.value as Difficulty)}
                    className="h-8 w-full rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="text-ink-secondary">Tags (comma separated)</span>
                  <input
                    type="text"
                    value={singleTags}
                    onChange={(e) => setSingleTags(e.target.value)}
                    placeholder="extra-drill, greedy"
                    className="h-8 w-full rounded-control border border-border bg-background px-2.5 text-xs text-ink-primary"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="text-ink-secondary">Topic</span>
                  <select
                    value={singleTopicObj?.id ?? ""}
                    onChange={(e) => {
                      setSingleTopicId(e.target.value);
                      const nextTopic = draftEffective.curriculum.topics.find((t) => t.id === e.target.value);
                      setSingleSubtopicId(nextTopic?.subtopics[0]?.id ?? "");
                    }}
                    className="h-8 w-full rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                  >
                    {draftEffective.curriculum.topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="text-ink-secondary">Subtopic</span>
                  <select
                    value={singleSubtopicObj?.id ?? ""}
                    onChange={(e) => setSingleSubtopicId(e.target.value)}
                    className="h-8 w-full rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                  >
                    {(singleTopicObj?.subtopics ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="text-ink-secondary">Placement</span>
                  <select
                    value={singlePlacement}
                    onChange={(e) => setSinglePlacement(e.target.value as PlacementKind)}
                    className="h-8 w-full rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                  >
                    <option value="end_of_subtopic">End of subtopic</option>
                    <option value="after_item">After an item</option>
                    <option value="end_of_curriculum">End of curriculum</option>
                    <option value="excluded_from_plan">Exclude from plan</option>
                  </select>
                </label>

                {singlePlacement === "after_item" && (
                  <label className="space-y-1 text-xs">
                    <span className="text-ink-secondary">Insert after</span>
                    <select
                      value={singleAfterId}
                      onChange={(e) => setSingleAfterId(e.target.value)}
                      className="h-8 w-full rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                    >
                      <option value="">Select question...</option>
                      {(singleSubtopicObj?.questions ?? []).map((q) => (
                        <option key={q.id} value={q.id}>
                          #{q.practiceNumber} {q.title}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-xs">
                <span className="text-ink-secondary">
                  Workload preview: +{singleWorkload.totalMinutes} min ({singleWorkload.solveMinutes}m solve +{" "}
                  {singleWorkload.reflectionMinutes}m reflection
                  {singlePlacement === "excluded_from_plan" ? ", excluded from plan" : `, ~${singleWorkload.extraDaysEstimate}d at current pace`})
                </span>
                <Button
                  size="sm"
                  onClick={handleAddSingleQuestion}
                  disabled={!urlSuggestion?.valid}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add question
                </Button>
              </div>
            </section>

            <section className="rounded-card border border-border bg-surface p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Bulk Import (URLs, CSV, Depth JSON, Markdown)</h3>
                  <p className="text-xs text-ink-secondary">
                    Preview duplicates and missing fields before saving to the curriculum.
                  </p>
                </div>
                <select
                  value={bulkFormat}
                  onChange={(e) => setBulkFormat(e.target.value as ImportFormat)}
                  aria-label="Import format"
                  className="h-8 rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                >
                  <option value="auto">Auto-detect</option>
                  <option value="urls">URLs (one per line)</option>
                  <option value="csv">CSV</option>
                  <option value="json">Depth JSON</option>
                  <option value="markdown">Markdown list</option>
                </select>
              </div>

              <textarea
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                rows={6}
                data-testid="editor-bulk-input"
                placeholder={"https://leetcode.com/problems/example-one/\n- [Example Two](https://cses.fi/problemset/task/1068) (Medium)"}
                className="w-full rounded-control border border-border bg-background p-3 font-mono text-xs text-ink-primary"
              />

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-ink-secondary">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                    />
                    Skip duplicates automatically
                  </label>
                  <select
                    value={bulkTopicId}
                    onChange={(e) => {
                      setBulkTopicId(e.target.value);
                      const nextTopic = draftEffective.curriculum.topics.find((t) => t.id === e.target.value);
                      setBulkSubtopicId(nextTopic?.subtopics[0]?.id ?? "");
                    }}
                    aria-label="Bulk target topic"
                    className="h-7 rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                  >
                    {draftEffective.curriculum.topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                  <select
                    value={bulkSubtopicId}
                    onChange={(e) => setBulkSubtopicId(e.target.value)}
                    aria-label="Bulk target subtopic"
                    className="h-7 rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                  >
                    {(
                      (
                        draftEffective.curriculum.topics.find((t) => t.id === bulkTopicId) ??
                        draftEffective.curriculum.topics[0]
                      )?.subtopics ?? []
                    ).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={handlePreviewBulk}
                    data-testid="editor-preview-import"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Preview import
                  </Button>
                  {importRows.length > 0 && (
                    <Button
                      size="sm"
                      onClick={handleApplyBulk}
                      data-testid="editor-apply-import"
                    >
                      Import {bulkWorkload.includedCount + bulkWorkload.excludedCount} items
                    </Button>
                  )}
                </div>
              </div>

              {importRows.length > 0 && (
                <div className="mt-4 overflow-x-auto rounded-control border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-sidebar text-ink-secondary">
                      <tr>
                        <th className="px-3 py-2">Include</th>
                        <th className="px-3 py-2">Title</th>
                        <th className="px-3 py-2">URL</th>
                        <th className="px-3 py-2">Difficulty</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importRows.map((row) => (
                        <tr key={row.rowId} className="border-b border-border/60 last:border-b-0">
                          <td className="px-3 py-2">
                            <input
                              type="checkbox"
                              checked={row.include}
                              onChange={(e) =>
                                setImportRows((prev) =>
                                  prev.map((r) =>
                                    r.rowId === row.rowId ? { ...r, include: e.target.checked } : r,
                                  ),
                                )
                              }
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={row.title}
                              onChange={(e) =>
                                setImportRows((prev) =>
                                  prev.map((r) =>
                                    r.rowId === row.rowId ? { ...r, title: e.target.value } : r,
                                  ),
                                )
                              }
                              className="h-7 w-full rounded-control border border-border bg-background px-2 text-xs"
                            />
                          </td>
                          <td className="max-w-[220px] truncate px-3 py-2 text-ink-secondary">
                            {row.url}
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={row.difficulty}
                              onChange={(e) =>
                                setImportRows((prev) =>
                                  prev.map((r) => {
                                    if (r.rowId !== row.rowId) return r;
                                    const nextDiff = e.target.value as Difficulty | "";
                                    return {
                                      ...r,
                                      difficulty: nextDiff,
                                      missingFields: r.missingFields.filter((f) =>
                                        f === "difficulty" ? !nextDiff : true,
                                      ),
                                    };
                                  }),
                                )
                              }
                              className="h-7 rounded-control border border-border bg-background px-1.5 text-xs"
                            >
                              <option value="">Select...</option>
                              <option value="Easy">Easy</option>
                              <option value="Medium">Medium</option>
                              <option value="Hard">Hard</option>
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            {row.validationErrors.length > 0 ? (
                              <span className="text-warning">{row.validationErrors[0]}</span>
                            ) : row.isDuplicate ? (
                              <span className="text-warning">Duplicate</span>
                            ) : row.missingFields.length > 0 ? (
                              <span className="text-ink-secondary">
                                Missing: {row.missingFields.join(", ")}
                              </span>
                            ) : (
                              <span className="text-accent">Ready</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="mx-auto max-w-4xl">
            {archivedQuestions.length === 0 ? (
              <div className="rounded-card border border-border bg-surface p-8 text-center">
                <Archive className="mx-auto mb-2 h-6 w-6 text-ink-secondary" aria-hidden="true" />
                <p className="text-sm font-medium">No archived questions</p>
                <p className="mt-1 text-xs text-ink-secondary">
                  Archive questions from any problem detail page to exclude them from active counts while preserving all history.
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {archivedQuestions.map((q) => (
                  <li
                    key={q.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onOpenQuestionDetail(q.id)}
                        className="cursor-pointer truncate text-left text-sm font-medium text-ink-primary hover:text-accent"
                      >
                        #{q.practiceNumber} {q.title}
                      </button>
                      <div className="mt-1 flex items-center gap-2 text-xs text-ink-secondary">
                        <DifficultyBadge difficulty={q.difficulty} />
                        <span>{q.topicTitle}</span>
                        <span>· {attemptCountByQuestion.get(q.id) ?? 0} attempts preserved</span>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onRestoreQuestion(q.id)}
                      data-testid={`restore-archived-${q.id}`}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Restore
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
