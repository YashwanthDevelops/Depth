"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Download,
  FolderPlus,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  ALL_SMART_CONDITIONS,
  computeCollectionProgress,
  evaluateSmartCollection,
  exportCollectionJson,
  importCollectionJson,
  SMART_CONDITION_LABELS,
  type ProblemCollection,
  type SmartConditionKind,
} from "@/lib/collections/collections";
import type { Difficulty, PracticeCurriculum, PracticeQuestion } from "@/lib/curriculum/types";
import type { AttemptRecord } from "@/lib/learning/attempts";
import type { DerivedLearningState, LearningSettings } from "@/lib/learning/spaced-repetition";
import { Button } from "@/components/ui/button";
import { DifficultyBadge } from "@/components/curriculum/curriculum-badges";
import { cn } from "@/lib/utils";

interface CollectionsWorkspaceProps {
  curriculum: PracticeCurriculum;
  collections: readonly ProblemCollection[];
  learningState: DerivedLearningState;
  attempts: readonly AttemptRecord[];
  settings: LearningSettings;
  hydrated: boolean;
  loadError: string | null;
  onRetryLoad: () => void;
  onCreateCollection: (input: {
    name: string;
    description: string;
    kind: "manual" | "smart";
    questionIds?: string[];
    smartRule?: ProblemCollection["smartRule"];
  }) => ProblemCollection;
  onUpdateCollection: (id: string, patch: Partial<Omit<ProblemCollection, "id" | "createdAt">>) => void;
  onDeleteCollection: (id: string) => void;
  onAddQuestion: (collectionId: string, questionId: string) => void;
  onRemoveQuestion: (collectionId: string, questionId: string) => void;
  onReorderQuestion: (collectionId: string, fromIndex: number, toIndex: number) => void;
  onImportCollection: (collection: ProblemCollection) => void;
  onStartSession: (questionIds: string[], blind: boolean) => void;
  onOpenQuestionDetail: (questionId: string) => void;
}

export function CollectionsWorkspace({
  curriculum,
  collections,
  learningState,
  attempts,
  settings,
  hydrated,
  loadError,
  onRetryLoad,
  onCreateCollection,
  onUpdateCollection,
  onDeleteCollection,
  onAddQuestion,
  onRemoveQuestion,
  onReorderQuestion,
  onImportCollection,
  onStartSession,
  onOpenQuestionDetail,
}: CollectionsWorkspaceProps) {
  const [selectedId, setSelectedId] = useState<string | null>(collections[0]?.id ?? null);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newKind, setNewKind] = useState<"manual" | "smart">("manual");
  const [addSearch, setAddSearch] = useState("");
  const [importText, setImportText] = useState("");
  const [showImport, setShowImport] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const questionsById = useMemo(() => {
    const map = new Map<string, PracticeQuestion>();
    for (const q of curriculum.orderedQuestions) map.set(q.id, q);
    return map;
  }, [curriculum.orderedQuestions]);

  const activeCollection =
    collections.find((c) => c.id === selectedId) ?? collections[0] ?? null;

  const resolvedQuestionIds = useMemo(() => {
    if (!activeCollection) return [];
    if (activeCollection.kind === "smart" && activeCollection.smartRule) {
      return evaluateSmartCollection(
        activeCollection.smartRule,
        curriculum.orderedQuestions,
        learningState,
        attempts,
        settings,
      );
    }
    return activeCollection.questionIds.filter((id) => questionsById.has(id));
  }, [activeCollection, curriculum.orderedQuestions, learningState, attempts, settings, questionsById]);

  const progress = useMemo(
    () => computeCollectionProgress(resolvedQuestionIds, learningState),
    [resolvedQuestionIds, learningState],
  );

  const addCandidates = useMemo(() => {
    const needle = addSearch.trim().toLowerCase();
    if (!needle) return curriculum.orderedQuestions.slice(0, 8);
    return curriculum.orderedQuestions
      .filter(
        (q) =>
          q.title.toLowerCase().includes(needle) ||
          String(q.practiceNumber).includes(needle) ||
          q.topicTitle.toLowerCase().includes(needle),
      )
      .slice(0, 8);
  }, [addSearch, curriculum.orderedQuestions]);

  if (!hydrated) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-sm text-ink-secondary">
        Loading collections...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <p className="text-sm text-warning">{loadError}</p>
        <Button size="sm" variant="secondary" onClick={onRetryLoad}>
          Retry
        </Button>
      </div>
    );
  }

  const handleCreate = () => {
    if (!newName.trim()) return;
    const created = onCreateCollection({
      name: newName.trim(),
      description: newDesc.trim(),
      kind: newKind,
      ...(newKind === "smart" ? { smartRule: { conditions: ["overdue"], match: "any" } } : {}),
    });
    setSelectedId(created.id);
    setNewName("");
    setNewDesc("");
    setStatusMessage(`Created ${created.kind} collection "${created.name}".`);
  };

  const handleToggleCondition = (cond: SmartConditionKind) => {
    if (!activeCollection || activeCollection.kind !== "smart") return;
    const current = activeCollection.smartRule ?? { conditions: [], match: "all" };
    const exists = current.conditions.includes(cond);
    const nextConds = exists
      ? current.conditions.filter((c) => c !== cond)
      : [...current.conditions, cond];
    onUpdateCollection(activeCollection.id, {
      smartRule: { ...current, conditions: nextConds },
    });
  };

  const handleExport = () => {
    if (!activeCollection) return;
    const json = exportCollectionJson(activeCollection);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeCollection.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "collection"}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(`Exported "${activeCollection.name}".`);
  };

  const handleImport = () => {
    const parsed = importCollectionJson(importText);
    if (!parsed) {
      setStatusMessage("Invalid collection JSON.");
      return;
    }
    onImportCollection(parsed);
    setSelectedId(parsed.id);
    setImportText("");
    setShowImport(false);
    setStatusMessage(`Imported "${parsed.name}".`);
  };

  return (
    <div
      data-testid="collections-workspace"
      className="flex h-full overflow-hidden bg-background text-ink-primary"
    >
      <aside className="flex w-72 shrink-0 flex-col border-r border-border bg-sidebar">
        <div className="border-b border-border p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Collections</h2>
            <Button size="sm" variant="ghost" onClick={() => setShowImport((v) => !v)}>
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Import
            </Button>
          </div>

          <div className="space-y-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Collection name..."
              data-testid="collection-new-name"
              className="h-8 w-full rounded-control border border-border bg-background px-2.5 text-xs text-ink-primary"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Description (optional)"
              className="h-8 w-full rounded-control border border-border bg-background px-2.5 text-xs text-ink-primary"
            />
            <div className="flex gap-1.5">
              <select
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as "manual" | "smart")}
                aria-label="Collection type"
                data-testid="collection-new-kind"
                className="h-8 flex-1 rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
              >
                <option value="manual">Manual</option>
                <option value="smart">Smart</option>
              </select>
              <Button
                size="sm"
                onClick={handleCreate}
                data-testid="collection-create-button"
              >
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Create
              </Button>
            </div>
          </div>

          {showImport && (
            <div className="mt-3 space-y-2 border-t border-border pt-3">
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={4}
                placeholder="Paste exported collection JSON..."
                className="w-full rounded-control border border-border bg-background p-2 font-mono text-[11px]"
              />
              <Button size="sm" variant="secondary" className="w-full" onClick={handleImport}>
                Import JSON
              </Button>
            </div>
          )}
        </div>

        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
          {collections.length === 0 ? (
            <li className="p-3 text-center text-xs text-ink-secondary">
              No collections yet. Create a manual or smart collection above.
            </li>
          ) : (
            collections.map((col) => {
              const isSelected = activeCollection?.id === col.id;
              return (
                <li key={col.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(col.id)}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between gap-2 rounded-control px-3 py-2 text-left text-xs transition-colors motion-reduce:transition-none",
                      isSelected
                        ? "bg-accent/15 text-ink-primary"
                        : "text-ink-secondary hover:bg-surface-elevated hover:text-ink-primary",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {col.kind === "smart" && (
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                      )}
                      <span className="truncate font-medium">{col.name}</span>
                    </span>
                    <span className="text-[11px] uppercase opacity-70">{col.kind}</span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </aside>

      <main className="min-w-0 flex-1 overflow-y-auto p-5">
        {statusMessage && (
          <div className="mb-4 rounded-control border border-border bg-surface px-3 py-2 text-xs text-accent">
            {statusMessage}
          </div>
        )}

        {!activeCollection ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <Sparkles className="mb-2 h-7 w-7 text-ink-secondary" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Build targeted practice sets</h3>
            <p className="mt-1 max-w-sm text-xs text-ink-secondary">
              Group overlapping questions manually or save smart rules for weakened, slow, overdue, repeated-help, and hard unsolved problems.
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-4xl space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-card border border-border bg-surface p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold">{activeCollection.name}</h3>
                  <span className="rounded-control border border-border bg-background px-2 py-0.5 text-[11px] uppercase text-ink-secondary">
                    {activeCollection.kind}
                  </span>
                </div>
                {activeCollection.description && (
                  <p className="mt-1 text-xs text-ink-secondary">{activeCollection.description}</p>
                )}
                <p className="mt-2 text-xs text-ink-secondary">
                  {progress.total} questions · {progress.mastered} mastered ({progress.completionPercent}%) · {progress.due} due · {progress.overdue} overdue
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={resolvedQuestionIds.length === 0}
                  onClick={() => onStartSession(resolvedQuestionIds, true)}
                  data-testid="collection-start-blind"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Blind session
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={resolvedQuestionIds.length === 0}
                  onClick={() => onStartSession(resolvedQuestionIds, false)}
                >
                  Guided session
                </Button>
                <Button size="sm" variant="ghost" onClick={handleExport}>
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    onDeleteCollection(activeCollection.id);
                    setSelectedId(null);
                  }}
                  aria-label="Delete collection"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>

            {activeCollection.kind === "smart" && activeCollection.smartRule && (
              <section className="rounded-card border border-border bg-surface p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold">Smart Conditions</h4>
                  <select
                    value={activeCollection.smartRule.match}
                    onChange={(e) =>
                      onUpdateCollection(activeCollection.id, {
                        smartRule: {
                          ...activeCollection.smartRule!,
                          match: e.target.value as "all" | "any",
                        },
                      })
                    }
                    className="h-7 rounded-control border border-border bg-background px-2 text-xs"
                  >
                    <option value="all">Match ALL conditions</option>
                    <option value="any">Match ANY condition</option>
                  </select>
                </div>

                <div className="grid gap-2 md:grid-cols-2">
                  {ALL_SMART_CONDITIONS.map((cond) => {
                    const checked = activeCollection.smartRule!.conditions.includes(cond);
                    const meta = SMART_CONDITION_LABELS[cond];
                    return (
                      <label
                        key={cond}
                        className={cn(
                          "flex cursor-pointer items-start gap-2.5 rounded-control border px-3 py-2 text-xs",
                          checked ? "border-accent/60 bg-accent/10" : "border-border bg-background",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleCondition(cond)}
                          className="mt-0.5"
                        />
                        <span>
                          <span className="block font-medium text-ink-primary">{meta.label}</span>
                          <span className="block text-[11px] text-ink-secondary">{meta.description}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <select
                    value={activeCollection.smartRule.difficulty ?? ""}
                    onChange={(e) =>
                      onUpdateCollection(activeCollection.id, {
                        smartRule: {
                          ...activeCollection.smartRule!,
                          difficulty: (e.target.value || undefined) as Difficulty | undefined,
                        },
                      })
                    }
                    className="h-8 rounded-control border border-border bg-background px-2 text-xs"
                  >
                    <option value="">Any difficulty</option>
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                  <select
                    value={activeCollection.smartRule.topicId ?? ""}
                    onChange={(e) =>
                      onUpdateCollection(activeCollection.id, {
                        smartRule: {
                          ...activeCollection.smartRule!,
                          topicId: e.target.value || undefined,
                        },
                      })
                    }
                    className="h-8 rounded-control border border-border bg-background px-2 text-xs"
                  >
                    <option value="">Any topic</option>
                    {curriculum.topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>
              </section>
            )}

            {activeCollection.kind === "manual" && (
              <section className="rounded-card border border-border bg-surface p-4">
                <h4 className="mb-2 text-sm font-semibold">Add Questions</h4>
                <input
                  type="text"
                  value={addSearch}
                  onChange={(e) => setAddSearch(e.target.value)}
                  placeholder="Search by title, #, or topic..."
                  className="mb-3 h-8 w-full rounded-control border border-border bg-background px-2.5 text-xs"
                />
                <ul className="space-y-1">
                  {addCandidates.map((q) => {
                    const already = activeCollection.questionIds.includes(q.id);
                    return (
                      <li
                        key={q.id}
                        className="flex items-center justify-between gap-2 rounded-control border border-border bg-background px-3 py-1.5 text-xs"
                      >
                        <span className="truncate">
                          #{q.practiceNumber} {q.title}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={already}
                          onClick={() => onAddQuestion(activeCollection.id, q.id)}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          {already ? "Added" : "Add"}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            <section className="rounded-card border border-border bg-surface p-4">
              <h4 className="mb-3 text-sm font-semibold">
                Questions ({resolvedQuestionIds.length})
              </h4>
              {resolvedQuestionIds.length === 0 ? (
                <p className="text-xs text-ink-secondary">No questions match this collection yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {resolvedQuestionIds.map((qId, idx) => {
                    const q = questionsById.get(qId);
                    if (!q) return null;
                    return (
                      <li
                        key={qId}
                        className="flex items-center justify-between gap-3 rounded-control border border-border bg-background px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onOpenQuestionDetail(q.id)}
                            className="cursor-pointer truncate text-left font-medium text-ink-primary hover:text-accent"
                          >
                            #{q.practiceNumber} {q.title}
                          </button>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-ink-secondary">
                            <DifficultyBadge difficulty={q.difficulty} />
                            <span>{q.topicTitle}</span>
                          </div>
                        </div>
                        {activeCollection.kind === "manual" && (
                          <div className="flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={idx === 0}
                              onClick={() => onReorderQuestion(activeCollection.id, idx, idx - 1)}
                              aria-label={`Move ${q.title} up`}
                            >
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={idx === resolvedQuestionIds.length - 1}
                              onClick={() => onReorderQuestion(activeCollection.id, idx, idx + 1)}
                              aria-label={`Move ${q.title} down`}
                            >
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => onRemoveQuestion(activeCollection.id, q.id)}
                              aria-label={`Remove ${q.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
