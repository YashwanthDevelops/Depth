import type { PracticeQuestion } from "@/lib/curriculum/types";
import type { AttemptRecord } from "@/lib/learning/attempts";
import type { MistakeLessonState } from "./types";

export interface MistakeJournalEntry {
  id: string;
  attemptId: string;
  questionId: string;
  leetcodeId: number;
  questionTitle: string;
  topicId?: string;
  topicTitle?: string;
  category: string;
  observation: string;
  recordedAt: string;
  understood: boolean;
  understoodAt?: string;
  lessonNote?: string;
}

export interface MistakeJournalFilter {
  category: string;
  status: "all" | "needs_review" | "understood";
  query: string;
}

export function deriveMistakeJournalEntries(
  attempts: readonly AttemptRecord[],
  questionsById: ReadonlyMap<string, PracticeQuestion>,
  lessonStates: ReadonlyMap<string, MistakeLessonState>,
  concealedQuestionIds: ReadonlySet<string> = new Set(),
): MistakeJournalEntry[] {
  const entries: MistakeJournalEntry[] = [];

  for (const attempt of attempts) {
    if (attempt.deletedAt) continue;
    if (concealedQuestionIds.has(attempt.questionId)) continue;

    const question = questionsById.get(attempt.questionId);
    const observationParts = [attempt.note?.trim(), attempt.reflection?.trim()].filter(
      (part): part is string => Boolean(part),
    );
    const observation = observationParts.join(" — ");
    const tags = (attempt.tags ?? []).map((t) => t.trim()).filter(Boolean);

    if (tags.length > 0) {
      for (const tag of tags) {
        const id = `attempt:${attempt.id}:tag:${tag}`;
        const state = lessonStates.get(id);
        entries.push({
          id,
          attemptId: attempt.id,
          questionId: attempt.questionId,
          leetcodeId: attempt.leetcodeId,
          questionTitle: question?.title ?? `LC ${attempt.leetcodeId}`,
          ...(question ? { topicId: question.topicId, topicTitle: question.topicTitle } : {}),
          category: tag,
          observation: observation || `Tagged "${tag}" during attempt.`,
          recordedAt: attempt.recordedAt,
          understood: Boolean(state?.understood),
          ...(state?.understoodAt ? { understoodAt: state.understoodAt } : {}),
          ...(state?.lessonNote ? { lessonNote: state.lessonNote } : {}),
        });
      }
    } else if (attempt.reflection?.trim()) {
      const id = `attempt:${attempt.id}:reflection`;
      const state = lessonStates.get(id);
      entries.push({
        id,
        attemptId: attempt.id,
        questionId: attempt.questionId,
        leetcodeId: attempt.leetcodeId,
        questionTitle: question?.title ?? `LC ${attempt.leetcodeId}`,
        ...(question ? { topicId: question.topicId, topicTitle: question.topicTitle } : {}),
        category: "Reflection",
        observation: attempt.reflection.trim(),
        recordedAt: attempt.recordedAt,
        understood: Boolean(state?.understood),
        ...(state?.understoodAt ? { understoodAt: state.understoodAt } : {}),
        ...(state?.lessonNote ? { lessonNote: state.lessonNote } : {}),
      });
    }
  }

  entries.sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt));
  return entries;
}

export function getMistakeCategories(entries: readonly MistakeJournalEntry[]): string[] {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    counts.set(entry.category, (counts.get(entry.category) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([category]) => category);
}

export function filterMistakeJournalEntries(
  entries: readonly MistakeJournalEntry[],
  filter: MistakeJournalFilter,
): MistakeJournalEntry[] {
  const q = filter.query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (filter.category !== "all" && entry.category !== filter.category) return false;
    if (filter.status === "understood" && !entry.understood) return false;
    if (filter.status === "needs_review" && entry.understood) return false;
    if (!q) return true;
    const haystack = [
      entry.category,
      entry.observation,
      entry.lessonNote ?? "",
      entry.questionTitle,
      entry.topicTitle ?? "",
      String(entry.leetcodeId),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function getRelatedPracticeQuestionIds(
  entries: readonly MistakeJournalEntry[],
): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const entry of entries) {
    if (!seen.has(entry.questionId)) {
      seen.add(entry.questionId);
      ordered.push(entry.questionId);
    }
  }
  return ordered;
}
