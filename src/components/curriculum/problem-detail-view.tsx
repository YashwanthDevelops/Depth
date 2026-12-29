"use client";

import { useMemo, useState } from "react";
import {
  Archive,
  ArrowLeft,
  Bookmark,
  Clock,
  ExternalLink,
  FileText,
  Pencil,
  Play,
  RotateCcw,
} from "lucide-react";
import type { Difficulty, PracticeCurriculum, PracticeQuestion } from "@/lib/curriculum/types";
import type {
  ExtraPracticePriority,
  QuestionMetadata,
  QuestionOverlayItem,
} from "@/lib/curriculum/overlay-types";
import { getAttemptOutcomeMeta, type AttemptRecord } from "@/lib/learning/attempts";
import {
  MASTERY_LABELS,
  type LearningSettings,
  type QuestionLearningState,
} from "@/lib/learning/spaced-repetition";
import type { KnowledgeNote } from "@/lib/knowledge/types";
import { Button } from "@/components/ui/button";
import { DifficultyBadge } from "./curriculum-badges";
import { cn } from "@/lib/utils";

interface ProblemDetailViewProps {
  question: PracticeQuestion;
  metadata: QuestionMetadata | undefined;
  curriculum: PracticeCurriculum;
  learningState: QuestionLearningState | undefined;
  settings: LearningSettings;
  attempts: readonly AttemptRecord[];
  notes: readonly KnowledgeNote[];
  onBack: () => void;
  onPractice: (questionId: string, blind: boolean) => void;
  onUpdateMetadata: (
    questionId: string,
    patch: Partial<QuestionOverlayItem>,
  ) => Promise<boolean> | boolean | void;
  onArchive: (questionId: string) => Promise<boolean> | boolean | void;
  onRestore: (questionId: string) => Promise<boolean> | boolean | void;
  onOpenNote: (noteId: string) => void;
  onCreateNote: (question: PracticeQuestion) => void;
  onOpenRelatedQuestion: (questionId: string) => void;
  saveError?: string | null;
  onRetrySave?: () => void;
}

function formatDuration(ms: number | undefined): string {
  if (typeof ms !== "number" || ms <= 0) return "—";
  const mins = Math.round(ms / 60_000);
  return mins < 1 ? "<1m" : `${mins}m`;
}

export function ProblemDetailView({
  question,
  metadata,
  curriculum,
  learningState,
  settings,
  attempts,
  notes,
  onBack,
  onPractice,
  onUpdateMetadata,
  onArchive,
  onRestore,
  onOpenNote,
  onCreateNote,
  onOpenRelatedQuestion,
  saveError,
  onRetrySave,
}: ProblemDetailViewProps) {
  const [tagDraft, setTagDraft] = useState("");
  const [compareLeftId, setCompareLeftId] = useState<string>("");
  const [compareRightId, setCompareRightId] = useState<string>("");
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(question.title);
  const [editUrl, setEditUrl] = useState(question.url);
  const [editDifficulty, setEditDifficulty] = useState<Difficulty>(question.difficulty);
  const [editTopicId, setEditTopicId] = useState(question.topicId);
  const [editSubtopicId, setEditSubtopicId] = useState(question.subtopicId);
  const [editValidationError, setEditValidationError] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const questionAttempts = useMemo(
    () =>
      attempts
        .filter((a) => a.questionId === question.id && !a.deletedAt)
        .sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt)),
    [attempts, question.id],
  );

  const linkedNotes = useMemo(
    () => notes.filter((n) => n.questionId === question.id),
    [notes, question.id],
  );

  const timings = useMemo(() => {
    const durations = questionAttempts
      .map((a) => a.durationMs)
      .filter((d): d is number => typeof d === "number" && d > 0);
    if (durations.length === 0) return { avg: undefined, best: undefined, count: 0 };
    const sum = durations.reduce((acc, v) => acc + v, 0);
    return { avg: sum / durations.length, best: Math.min(...durations), count: durations.length };
  }, [questionAttempts]);

  const relatedProblems = useMemo(() => {
    const secondarySet = new Set(metadata?.secondaryTopicIds ?? []);
    return curriculum.orderedQuestions
      .filter(
        (q) =>
          q.id !== question.id &&
          (q.subtopicId === question.subtopicId || secondarySet.has(q.topicId)),
      )
      .slice(0, 6);
  }, [curriculum.orderedQuestions, metadata?.secondaryTopicIds, question.id, question.subtopicId]);

  const leftAttempt =
    questionAttempts.find((a) => a.id === compareLeftId) ?? questionAttempts[0] ?? null;
  const rightAttempt =
    questionAttempts.find((a) => a.id === compareRightId) ?? questionAttempts[1] ?? null;

  const targetMinutes = settings.targets[question.difficulty] ?? 30;
  const isArchived = Boolean(metadata?.archived);
  const tags = metadata?.tags ?? [];
  const patterns = metadata?.patternIds ?? [];
  const secondaryTopics = metadata?.secondaryTopicIds ?? [];

  const handleAddTag = () => {
    const cleaned = tagDraft.trim();
    if (!cleaned || tags.includes(cleaned)) return;
    void onUpdateMetadata(question.id, { tags: [...tags, cleaned] });
    setTagDraft("");
  };

  const openEditPanel = () => {
    setEditTitle(question.title);
    setEditUrl(question.url);
    setEditDifficulty(question.difficulty);
    setEditTopicId(question.topicId);
    setEditSubtopicId(question.subtopicId);
    setEditValidationError(null);
    setIsEditing(true);
  };

  const selectedEditTopic =
    curriculum.topics.find((t) => t.id === editTopicId) ?? curriculum.topics[0];

  const handleSaveEdit = async () => {
    const trimmedTitle = editTitle.trim();
    const trimmedUrl = editUrl.trim();
    if (!trimmedTitle) {
      setEditValidationError("Title cannot be empty.");
      return;
    }
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      setEditValidationError("URL must start with http:// or https://.");
      return;
    }
    setEditValidationError(null);
    const result = await onUpdateMetadata(question.id, {
      title: trimmedTitle,
      url: trimmedUrl || question.url,
      difficulty: editDifficulty,
      primaryTopicId: editTopicId,
      primarySubtopicId: editSubtopicId,
    });
    if (result !== false) {
      setIsEditing(false);
    }
  };

  return (
    <div
      data-testid="problem-detail-view"
      className="h-full overflow-y-auto bg-background p-5 text-ink-primary"
    >
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button size="sm" variant="ghost" onClick={onBack}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={question.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border bg-surface px-3 text-xs font-medium text-ink-primary hover:bg-surface-elevated"
            >
              Open problem
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <Button size="sm" onClick={() => onPractice(question.id, true)}>
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Blind solve
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onPractice(question.id, false)}>
              Guided solve
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={isEditing ? () => setIsEditing(false) : openEditPanel}
              data-testid="detail-edit-button"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              {isEditing ? "Close edit" : "Edit & move"}
            </Button>
            {isArchived ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void onRestore(question.id)}
                data-testid="detail-restore-button"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Restore
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setConfirmArchive(true)}
                data-testid="detail-archive-button"
              >
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                Archive
              </Button>
            )}
          </div>
        </div>

        {saveError && (
          <div
            role="alert"
            data-testid="detail-save-error"
            className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-warning/40 bg-warning/10 px-4 py-2.5 text-xs text-warning"
          >
            <span>{saveError}</span>
            {onRetrySave && (
              <Button
                size="sm"
                variant="ghost"
                onClick={onRetrySave}
                data-testid="detail-retry-save"
              >
                Retry save
              </Button>
            )}
          </div>
        )}

        {confirmArchive && !isArchived && (
          <div
            role="alertdialog"
            aria-label="Confirm archive problem"
            data-testid="detail-archive-confirm-panel"
            className="rounded-card border border-warning/40 bg-warning/10 p-4 text-xs"
          >
            <p className="font-semibold text-ink-primary">
              Archive #{metadata?.originalPracticeNumber ?? question.practiceNumber} {question.title}?
            </p>
            <p className="mt-1 text-ink-secondary">
              Archiving removes this problem from active counts, roadmap progress, and scheduled plans.
              Its stable identity and all {questionAttempts.length} recorded attempt
              {questionAttempts.length === 1 ? "" : "s"} remain preserved and can be restored anytime from
              Curriculum Editor → Archived.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  const ok = await onArchive(question.id);
                  if (ok !== false) {
                    setConfirmArchive(false);
                  }
                }}
                data-testid="detail-archive-confirm"
              >
                Confirm archive
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setConfirmArchive(false)}
                data-testid="detail-archive-cancel"
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        {isEditing && (
          <section
            data-testid="detail-edit-panel"
            className="rounded-card border border-border bg-surface p-4 text-xs"
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-ink-primary">Edit & Move Problem</h3>
                <p className="text-ink-secondary">
                  Stable identity (#{metadata?.originalPracticeNumber ?? question.practiceNumber}) and
                  all {questionAttempts.length} recorded attempt{questionAttempts.length === 1 ? "" : "s"}{" "}
                  are preserved when editing or moving.
                </p>
              </div>
            </div>

            {editValidationError && (
              <p role="alert" className="mb-3 text-warning">
                {editValidationError}
              </p>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              <label className="space-y-1">
                <span className="text-ink-secondary">Title</span>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  data-testid="detail-edit-title"
                  className="h-8 w-full rounded-control border border-border bg-background px-2.5 text-xs text-ink-primary"
                />
              </label>
              <label className="space-y-1">
                <span className="text-ink-secondary">URL</span>
                <input
                  type="url"
                  value={editUrl}
                  onChange={(e) => setEditUrl(e.target.value)}
                  data-testid="detail-edit-url"
                  className="h-8 w-full rounded-control border border-border bg-background px-2.5 text-xs text-ink-primary"
                />
              </label>
              <label className="space-y-1">
                <span className="text-ink-secondary">Difficulty</span>
                <select
                  value={editDifficulty}
                  onChange={(e) => setEditDifficulty(e.target.value as Difficulty)}
                  data-testid="detail-edit-difficulty"
                  className="h-8 w-full rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-ink-secondary">Primary Topic</span>
                <select
                  value={editTopicId}
                  onChange={(e) => {
                    const nextTopicId = e.target.value;
                    setEditTopicId(nextTopicId);
                    const nextTopic = curriculum.topics.find((t) => t.id === nextTopicId);
                    setEditSubtopicId(nextTopic?.subtopics[0]?.id ?? "");
                  }}
                  data-testid="detail-edit-topic"
                  className="h-8 w-full rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                >
                  {curriculum.topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 md:col-span-2">
                <span className="text-ink-secondary">Primary Subtopic</span>
                <select
                  value={editSubtopicId}
                  onChange={(e) => setEditSubtopicId(e.target.value)}
                  data-testid="detail-edit-subtopic"
                  className="h-8 w-full rounded-control border border-border bg-background px-2 text-xs text-ink-primary"
                >
                  {(selectedEditTopic?.subtopics ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <Button size="sm" onClick={() => void handleSaveEdit()} data-testid="detail-edit-save">
                Save changes
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setIsEditing(false)}>
                Cancel
              </Button>
            </div>
          </section>
        )}

        <header className="rounded-card border border-border bg-surface p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                <span>#{metadata?.originalPracticeNumber ?? question.practiceNumber}</span>
                <DifficultyBadge difficulty={question.difficulty} />
                <span>{metadata?.platform ?? "leetcode"}</span>
                {isArchived && (
                  <span className="rounded-control border border-warning/40 bg-warning/10 px-2 py-0.5 text-[11px] text-warning">
                    Archived
                  </span>
                )}
              </div>
              <h2 className="text-xl font-semibold tracking-tight">{question.title}</h2>
              <p className="mt-1 text-xs text-ink-secondary">
                Primary placement: {question.topicTitle} / {question.subtopicTitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onUpdateMetadata(question.id, { bookmarked: !metadata?.bookmarked })}
              aria-pressed={Boolean(metadata?.bookmarked)}
              className={cn(
                "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-control border px-3 text-xs",
                metadata?.bookmarked
                  ? "border-accent/60 bg-accent/15 text-ink-primary"
                  : "border-border bg-background text-ink-secondary",
              )}
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              {metadata?.bookmarked ? "Bookmarked" : "Bookmark"}
            </button>
          </div>

          <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-4">
            <div>
              <p className="text-[11px] text-ink-secondary">Mastery state</p>
              <p className="text-sm font-semibold">
                {learningState ? MASTERY_LABELS[learningState.masteryState] : "Unseen"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-ink-secondary">Next review due</p>
              <p className="text-sm font-semibold">
                {learningState?.dueDate ?? "Not scheduled"}
                {learningState?.isOverdue ? ` (${learningState.overdueDays}d overdue)` : ""}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-ink-secondary">Timings (target {targetMinutes}m)</p>
              <p className="text-sm font-semibold">
                Avg {formatDuration(timings.avg)} · Best {formatDuration(timings.best)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-ink-secondary">Extra-practice priority</p>
              <select
                value={metadata?.extraPracticePriority ?? "none"}
                onChange={(e) =>
                  onUpdateMetadata(question.id, {
                    extraPracticePriority: e.target.value as ExtraPracticePriority,
                  })
                }
                aria-label="Extra-practice priority"
                className="mt-0.5 h-7 rounded-control border border-border bg-background px-2 text-xs"
              >
                <option value="none">None</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
        </header>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-card border border-border bg-surface p-4">
            <h3 className="mb-2 text-sm font-semibold">Revision Timeline</h3>
            <p className="text-xs text-ink-secondary">
              {learningState?.explanation ?? "No qualifying attempts yet."}
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded-control border border-border bg-background px-2 py-1">
                Attempts: {questionAttempts.length}
              </span>
              <span className="rounded-control border border-border bg-background px-2 py-1">
                Interval: {learningState?.intervalDays ? `${learningState.intervalDays}d` : "—"}
              </span>
              <span className="rounded-control border border-border bg-background px-2 py-1">
                Streak: {learningState?.independentReviewStreak ?? 0}/3
              </span>
            </div>

            <div className="mt-4 border-t border-border pt-3">
              <h4 className="mb-2 text-xs font-semibold text-ink-secondary">Personal Tags</h4>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-control border border-border bg-background px-2 py-0.5 text-xs"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMetadata(question.id, { tags: tags.filter((t) => t !== tag) })
                      }
                      className="cursor-pointer text-ink-secondary hover:text-ink-primary"
                      aria-label={`Remove tag ${tag}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  placeholder="Add personal tag..."
                  className="h-7 flex-1 rounded-control border border-border bg-background px-2 text-xs"
                />
                <Button size="sm" variant="secondary" onClick={handleAddTag}>
                  Add
                </Button>
              </div>
            </div>
          </section>

          <section className="rounded-card border border-border bg-surface p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Linked Notes ({linkedNotes.length})</h3>
              <Button size="sm" variant="secondary" onClick={() => onCreateNote(question)}>
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                New note
              </Button>
            </div>
            {linkedNotes.length === 0 ? (
              <p className="text-xs text-ink-secondary">No linked notes for this problem yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {linkedNotes.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => onOpenNote(n.id)}
                      className="w-full cursor-pointer rounded-control border border-border bg-background px-3 py-2 text-left text-xs font-medium hover:border-accent/60"
                    >
                      {n.title}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4 border-t border-border pt-3">
              <h4 className="mb-2 text-xs font-semibold text-ink-secondary">
                Secondary Topics ({secondaryTopics.length}) & Patterns ({patterns.length})
              </h4>
              <p className="text-xs text-ink-secondary">
                {secondaryTopics.length === 0 && patterns.length === 0
                  ? "No secondary topics or patterns assigned."
                  : [
                      secondaryTopics.length > 0 ? `Topics: ${secondaryTopics.join(", ")}` : null,
                      patterns.length > 0 ? `Patterns: ${patterns.join(", ")}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
              </p>
            </div>
          </section>
        </div>

        <section className="rounded-card border border-border bg-surface p-4">
          <h3 className="mb-3 text-sm font-semibold">
            Attempts History ({questionAttempts.length})
          </h3>
          {questionAttempts.length === 0 ? (
            <p className="text-xs text-ink-secondary">No attempts recorded yet.</p>
          ) : (
            <ul className="space-y-2">
              {questionAttempts.map((a) => (
                <li
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-background px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-medium">{getAttemptOutcomeMeta(a.outcome).label}</span>
                    <span className="ml-2 text-ink-secondary">
                      {new Date(a.recordedAt).toLocaleDateString()}
                    </span>
                    {a.note && <p className="mt-0.5 text-ink-secondary">{a.note}</p>}
                  </div>
                  <div className="flex items-center gap-2 text-ink-secondary">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{formatDuration(a.durationMs)}</span>
                    {typeof a.assistance === "number" && a.assistance > 0 && (
                      <span>· Help L{a.assistance}</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {questionAttempts.length >= 2 && (
          <section className="rounded-card border border-border bg-surface p-4">
            <h3 className="mb-3 text-sm font-semibold">Solution & Attempt Comparison</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-control border border-border bg-background p-3 text-xs">
                <select
                  value={leftAttempt?.id ?? ""}
                  onChange={(e) => setCompareLeftId(e.target.value)}
                  aria-label="Compare left attempt"
                  className="mb-2 h-7 w-full rounded-control border border-border bg-surface px-2 text-xs"
                >
                  {questionAttempts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {new Date(a.recordedAt).toLocaleDateString()} — {getAttemptOutcomeMeta(a.outcome).label}
                    </option>
                  ))}
                </select>
                <p className="text-ink-secondary">Duration: {formatDuration(leftAttempt?.durationMs)}</p>
                <p className="mt-1 whitespace-pre-wrap text-ink-primary">
                  {leftAttempt?.note || "No notes saved for this attempt."}
                </p>
              </div>
              <div className="rounded-control border border-border bg-background p-3 text-xs">
                <select
                  value={rightAttempt?.id ?? ""}
                  onChange={(e) => setCompareRightId(e.target.value)}
                  aria-label="Compare right attempt"
                  className="mb-2 h-7 w-full rounded-control border border-border bg-surface px-2 text-xs"
                >
                  {questionAttempts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {new Date(a.recordedAt).toLocaleDateString()} — {getAttemptOutcomeMeta(a.outcome).label}
                    </option>
                  ))}
                </select>
                <p className="text-ink-secondary">Duration: {formatDuration(rightAttempt?.durationMs)}</p>
                <p className="mt-1 whitespace-pre-wrap text-ink-primary">
                  {rightAttempt?.note || "No notes saved for this attempt."}
                </p>
              </div>
            </div>
          </section>
        )}

        <section className="rounded-card border border-border bg-surface p-4">
          <h3 className="mb-3 text-sm font-semibold">Related Problems</h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {relatedProblems.map((rq) => (
              <button
                key={rq.id}
                type="button"
                onClick={() => onOpenRelatedQuestion(rq.id)}
                className="cursor-pointer rounded-control border border-border bg-background p-3 text-left text-xs hover:border-accent/60"
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-ink-secondary">#{rq.practiceNumber}</span>
                  <DifficultyBadge difficulty={rq.difficulty} />
                </div>
                <p className="truncate font-medium text-ink-primary">{rq.title}</p>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
