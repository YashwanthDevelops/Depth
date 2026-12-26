"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Clock,
  ExternalLink,
  Plus,
  Save,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import type { PracticeCurriculum } from "@/lib/curriculum/types";
import {
  LEARNING_RESOURCE_TYPES,
  type LearningResourceType,
} from "@/lib/knowledge/types";
import {
  STARTER_THEORY_VERSION,
  formatActiveDuration,
  getAllStarterTheory,
  mergeStarterTheoryWithOverride,
} from "@/lib/knowledge/starter-theory";
import {
  createLearningResource,
  filterLearningResources,
  parseTimestampLine,
} from "@/lib/knowledge/resources";
import type { UseStudyLibraryReturn } from "@/lib/storage/use-study-library";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`;
}

export interface TheoryResourcesWorkspaceProps {
  curriculum: PracticeCurriculum;
  library: UseStudyLibraryReturn;
  concealedQuestionIds: ReadonlySet<string>;
  initialTopicId?: string | null;
}

export function TheoryResourcesWorkspace({
  library,
  concealedQuestionIds,
  initialTopicId,
}: TheoryResourcesWorkspaceProps) {
  const allTheory = useMemo(() => getAllStarterTheory(), []);
  const [selectedTopicId, setSelectedTopicId] = useState(initialTopicId ?? "topic-1");
  const [draftNotes, setDraftNotes] = useState<string | null>(null);
  const [draftPitfalls, setDraftPitfalls] = useState<string | null>(null);
  const [draftJavaNotes, setDraftJavaNotes] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Resource form & filters
  const [resQuery, setResQuery] = useState("");
  const [resTypeFilter, setResTypeFilter] = useState<"all" | LearningResourceType>("all");
  const [favOnly, setFavOnly] = useState(false);
  const [completedOnly, setCompletedOnly] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [newType, setNewType] = useState<LearningResourceType>("video");
  const [newTimestamps, setNewTimestamps] = useState("");
  const [newAnnotation, setNewAnnotation] = useState("");
  const [resError, setResError] = useState<string | null>(null);

  // Active theory timer: tracks one active visible interval per topic, counting active time once.
  const activeStartRef = useRef<number | null>(null);
  const [liveTickSec, setLiveTickSec] = useState(0);

  useEffect(() => {
    if (initialTopicId) {
      setSelectedTopicId(initialTopicId);
    }
  }, [initialTopicId]);

  useEffect(() => {
    const topicId = selectedTopicId;
    const flushInterval = () => {
      if (activeStartRef.current === null) return;
      const startMs = activeStartRef.current;
      const endMs = Date.now();
      activeStartRef.current = null;
      if (endMs - startMs >= 1000) {
        void library.recordActiveTheoryInterval(topicId, { startMs, endMs });
      }
      setLiveTickSec(0);
    };

    const startIfVisible = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        if (activeStartRef.current === null) activeStartRef.current = Date.now();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushInterval();
      else startIfVisible();
    };

    startIfVisible();
    document.addEventListener("visibilitychange", onVisibility);
    const tick = setInterval(() => {
      if (activeStartRef.current !== null) {
        setLiveTickSec(Math.floor((Date.now() - activeStartRef.current) / 1000));
      }
    }, 1000);

    return () => {
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisibility);
      flushInterval();
    };
    // Only restart timer when selected topic changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTopicId]);

  const merged = useMemo(() => {
    const ov = library.theoryOverrides.find((o) => o.topicId === selectedTopicId);
    return mergeStarterTheoryWithOverride(selectedTopicId, ov);
  }, [library.theoryOverrides, selectedTopicId]);

  const timeRecord = library.theoryTimeRecords.find((r) => r.topicId === selectedTopicId);
  const displayedSeconds = (timeRecord?.totalActiveSeconds ?? 0) + liveTickSec;

  const personalNotes = draftNotes ?? merged?.personalNotes ?? "";
  const personalPitfalls = draftPitfalls ?? merged?.personalPitfalls ?? "";
  const personalJavaNotes = draftJavaNotes ?? merged?.personalJavaNotes ?? "";

  const handleSaveTheoryAdditions = async () => {
    await library.saveTheoryOverride({
      topicId: selectedTopicId,
      baseVersion: STARTER_THEORY_VERSION,
      personalNotes,
      personalPitfalls,
      personalJavaNotes,
      updatedAt: new Date().toISOString(),
    });
    setDraftNotes(null);
    setDraftPitfalls(null);
    setDraftJavaNotes(null);
    setSavedNotice("Personal theory additions saved safely.");
    setTimeout(() => setSavedNotice(null), 2000);
  };

  const visibleResources = useMemo(
    () =>
      filterLearningResources(
        library.resources,
        {
          query: resQuery,
          type: resTypeFilter,
          topicId: selectedTopicId,
          favoritesOnly: favOnly,
          completedOnly,
        },
        concealedQuestionIds,
      ),
    [library.resources, resQuery, resTypeFilter, selectedTopicId, favOnly, completedOnly, concealedQuestionIds],
  );

  const handleAddResource = async () => {
    const timestamps = newTimestamps
      .split("\n")
      .map(parseTimestampLine)
      .filter((t): t is NonNullable<typeof t> => t !== null);
    const created = createLearningResource({
      id: makeId("res"),
      title: newTitle,
      url: newUrl,
      type: newType,
      topicId: selectedTopicId,
      timestamps,
      annotation: newAnnotation,
    });
    if (!created) {
      setResError("Enter a title and a valid http(s) or relative URL.");
      return;
    }
    setResError(null);
    await library.saveResource(created);
    setNewTitle("");
    setNewUrl("");
    setNewTimestamps("");
    setNewAnnotation("");
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
      <aside className="flex w-full shrink-0 flex-col gap-2 rounded-lg border border-border bg-surface p-3 lg:w-64">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
          All 25 Topics
        </h2>
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
          {allTheory.map((t) => {
            const hasNotes = library.theoryOverrides.some(
              (o) =>
                o.topicId === t.topicId &&
                (o.personalNotes || o.personalPitfalls || o.personalJavaNotes),
            );
            return (
              <button
                key={t.topicId}
                type="button"
                onClick={() => {
                  setSelectedTopicId(t.topicId);
                  setDraftNotes(null);
                  setDraftPitfalls(null);
                  setDraftJavaNotes(null);
                  setSavedNotice(null);
                }}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors",
                  selectedTopicId === t.topicId
                    ? "border-ink-primary/40 bg-canvas text-ink-primary"
                    : "border-transparent text-ink-secondary hover:bg-canvas/60 hover:text-ink-primary",
                )}
              >
                <span className="truncate">
                  <span className="mr-1.5 font-mono text-[10px] text-ink-secondary">
                    {String(t.order).padStart(2, "0")}
                  </span>
                  {t.title}
                </span>
                {hasNotes ? (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" title="Has personal notes" />
                ) : null}
              </button>
            );
          })}
        </div>
      </aside>

      {merged ? (
        <section className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto rounded-lg border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <span className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                Order #{merged.starter.order} · Starter theory v{STARTER_THEORY_VERSION}
              </span>
              <h1 className="text-lg font-semibold text-ink-primary">{merged.starter.title}</h1>
            </div>
            <div className="flex items-center gap-2 rounded-md border border-border bg-canvas px-2.5 py-1 text-xs">
              <Clock className="h-3.5 w-3.5 text-accent" />
              <span className="font-mono text-ink-primary">
                {formatActiveDuration(displayedSeconds)}
              </span>
              <span className="text-ink-secondary">active theory</span>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {[
              { label: "Intuition", body: merged.starter.intuition },
              { label: "Core Operations", body: merged.starter.operations },
              { label: "Complexity", body: merged.starter.complexity },
              { label: "Recognition Cues", body: merged.starter.recognition },
              { label: "Common Pitfalls", body: merged.starter.pitfalls },
              { label: "Prerequisites", body: merged.starter.prerequisites },
            ].map((item) => (
              <div key={item.label} className="rounded-md border border-border bg-canvas p-3">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                  {item.label}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-primary">{item.body}</p>
              </div>
            ))}
          </div>

          <div className="rounded-md border border-border bg-canvas p-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
              Java Guidance
            </h3>
            <p className="mt-1 font-mono text-xs leading-relaxed text-ink-primary">
              {merged.starter.javaGuidance}
            </p>
          </div>

          <div className="space-y-3 rounded-md border border-border bg-canvas p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-ink-primary">
                  Your Personal Additions
                </h3>
                <p className="text-[11px] text-ink-secondary">
                  Stored separately so starter theory updates never overwrite your notes.
                </p>
              </div>
              <Button type="button" size="sm" className="h-7 text-xs" onClick={handleSaveTheoryAdditions}>
                <Save className="mr-1 h-3 w-3" />
                Save additions
              </Button>
            </div>
            {savedNotice ? (
              <div className="flex items-center gap-1.5 text-xs text-accent">
                <Check className="h-3.5 w-3.5" />
                {savedNotice}
              </div>
            ) : null}
            <div className="grid gap-3 md:grid-cols-3">
              <label className="space-y-1 text-xs">
                <span className="text-ink-secondary">Personal notes</span>
                <textarea
                  rows={3}
                  value={personalNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Mental models, tricks, proofs…"
                  className="w-full rounded border border-border bg-surface p-2 text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-ink-secondary">Personal pitfalls</span>
                <textarea
                  rows={3}
                  value={personalPitfalls}
                  onChange={(e) => setDraftPitfalls(e.target.value)}
                  placeholder="Bugs you hit in this topic…"
                  className="w-full rounded border border-border bg-surface p-2 text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-ink-secondary">Java reminders</span>
                <textarea
                  rows={3}
                  value={personalJavaNotes}
                  onChange={(e) => setDraftJavaNotes(e.target.value)}
                  placeholder="APIs, comparator tips, edge cases…"
                  className="w-full rounded border border-border bg-surface p-2 font-mono text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
                />
              </label>
            </div>
          </div>

          <div className="space-y-3 rounded-md border border-border bg-canvas p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-ink-primary">
                Attached Learning Resources ({visibleResources.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <label className="relative">
                  <Search className="pointer-events-none absolute left-2 top-1.5 h-3 w-3 text-ink-secondary" />
                  <input
                    type="search"
                    value={resQuery}
                    onChange={(e) => setResQuery(e.target.value)}
                    placeholder="Search resources…"
                    className="rounded border border-border bg-surface py-1 pl-6 pr-2 text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
                  />
                </label>
                <select
                  aria-label="Filter resource type"
                  value={resTypeFilter}
                  onChange={(e) => setResTypeFilter(e.target.value as "all" | LearningResourceType)}
                  className="rounded border border-border bg-surface px-2 py-1 text-xs text-ink-primary"
                >
                  <option value="all">All types</option>
                  {LEARNING_RESOURCE_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setFavOnly((v) => !v)}
                  className={cn(
                    "rounded border px-2 py-1 text-[11px]",
                    favOnly
                      ? "border-accent/50 bg-accent/10 text-accent"
                      : "border-border text-ink-secondary",
                  )}
                >
                  Favorites
                </button>
                <button
                  type="button"
                  onClick={() => setCompletedOnly((v) => !v)}
                  className={cn(
                    "rounded border px-2 py-1 text-[11px]",
                    completedOnly
                      ? "border-accent/50 bg-accent/10 text-accent"
                      : "border-border text-ink-secondary",
                  )}
                >
                  Completed
                </button>
              </div>
            </div>

            <div className="grid gap-2 rounded border border-border/70 bg-surface p-2.5 md:grid-cols-4">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Resource title"
                className="rounded border border-border bg-canvas px-2 py-1 text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
              />
              <input
                type="url"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://..."
                className="rounded border border-border bg-canvas px-2 py-1 text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
              />
              <select
                aria-label="Resource type"
                value={newType}
                onChange={(e) => setNewType(e.target.value as LearningResourceType)}
                className="rounded border border-border bg-canvas px-2 py-1 text-xs text-ink-primary"
              >
                {LEARNING_RESOURCE_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <Button type="button" size="sm" className="h-7 text-xs" onClick={handleAddResource}>
                <Plus className="mr-1 h-3 w-3" />
                Attach resource
              </Button>
              <textarea
                rows={2}
                value={newTimestamps}
                onChange={(e) => setNewTimestamps(e.target.value)}
                placeholder="Timestamps (one per line), e.g. 04:30 - Key invariant"
                className="rounded border border-border bg-canvas px-2 py-1 font-mono text-[11px] text-ink-primary focus:border-ink-primary focus:outline-none md:col-span-2"
              />
              <textarea
                rows={2}
                value={newAnnotation}
                onChange={(e) => setNewAnnotation(e.target.value)}
                placeholder="Personal annotation…"
                className="rounded border border-border bg-canvas px-2 py-1 text-xs text-ink-primary focus:border-ink-primary focus:outline-none md:col-span-2"
              />
              {resError ? (
                <p className="text-xs text-red-400 md:col-span-4">{resError}</p>
              ) : null}
            </div>

            {visibleResources.length === 0 ? (
              <p className="rounded border border-dashed border-border p-3 text-xs text-ink-secondary">
                No resources attached for this topic yet.
              </p>
            ) : (
              <div className="space-y-2">
                {visibleResources.map((res) => (
                  <div
                    key={res.id}
                    className="space-y-1.5 rounded-md border border-border bg-surface p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] uppercase text-ink-secondary">
                          {res.type}
                        </span>
                        <a
                          href={res.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-ink-primary hover:text-accent hover:underline"
                        >
                          {res.title}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-1.5"
                          aria-label={res.favorite ? "Unfavorite resource" : "Favorite resource"}
                          onClick={() =>
                            void library.saveResource({
                              ...res,
                              favorite: !res.favorite,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                        >
                          <Star
                            className={cn(
                              "h-3.5 w-3.5",
                              res.favorite ? "fill-accent text-accent" : "text-ink-secondary",
                            )}
                          />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className={cn("h-6 px-2 text-[11px]", res.completed && "text-accent")}
                          onClick={() =>
                            void library.saveResource({
                              ...res,
                              completed: !res.completed,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                        >
                          <Check className="mr-1 h-3 w-3" />
                          {res.completed ? "Done" : "Mark done"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-1.5 text-ink-secondary hover:text-ink-primary"
                          aria-label="Delete resource"
                          onClick={() => void library.deleteResource(res.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    {res.annotation ? (
                      <p className="text-ink-secondary">{res.annotation}</p>
                    ) : null}
                    {res.timestamps.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {res.timestamps.map((ts, idx) => (
                          <span
                            key={idx}
                            className="rounded border border-border bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-primary"
                          >
                            {ts.time}
                            {ts.note ? ` · ${ts.note}` : ""}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
