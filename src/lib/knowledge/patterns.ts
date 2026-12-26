import type { AttemptRecord } from "@/lib/learning/attempts";
import type { PatternEntry } from "./types";

export interface WeakPatternSummary {
  pattern: PatternEntry;
  attemptedCount: number;
  strugglingCount: number;
  latestMistakeTags: string[];
  practiceQuestionIds: string[];
}

export function createPatternEntry(input: {
  id: string;
  name: string;
  summary?: string;
  recognitionCues?: readonly string[];
  topicIds?: readonly string[];
  questionIds?: readonly string[];
  templateIds?: readonly string[];
  mistakeTags?: readonly string[];
  nowIso?: string;
}): PatternEntry {
  const now = input.nowIso ?? new Date().toISOString();
  const dedupe = (list?: readonly string[]) =>
    Array.from(new Set((list ?? []).map((item) => item.trim()).filter(Boolean)));
  return {
    id: input.id,
    name: input.name.trim() || "Untitled pattern",
    summary: input.summary?.trim() ?? "",
    recognitionCues: dedupe(input.recognitionCues),
    topicIds: dedupe(input.topicIds),
    questionIds: dedupe(input.questionIds),
    templateIds: dedupe(input.templateIds),
    mistakeTags: dedupe(input.mistakeTags),
    createdAt: now,
    updatedAt: now,
  };
}

export function concealPatternQuestions(
  pattern: PatternEntry,
  concealedQuestionIds: ReadonlySet<string>,
): PatternEntry {
  if (concealedQuestionIds.size === 0) return pattern;
  return {
    ...pattern,
    questionIds: pattern.questionIds.filter((qid) => !concealedQuestionIds.has(qid)),
  };
}

export function searchPatterns(
  patterns: readonly PatternEntry[],
  rawQuery: string,
  concealedQuestionIds: ReadonlySet<string> = new Set(),
): PatternEntry[] {
  const q = rawQuery.trim().toLowerCase();
  const sanitized = patterns.map((p) => concealPatternQuestions(p, concealedQuestionIds));
  if (!q) return sanitized;
  return sanitized.filter((p) => {
    const haystack = [
      p.name,
      p.summary,
      ...p.recognitionCues,
      ...p.mistakeTags,
      ...p.topicIds,
      ...p.questionIds,
      ...p.templateIds,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function findPatternsForTarget(
  patterns: readonly PatternEntry[],
  target: {
    questionId?: string;
    topicId?: string;
    templateId?: string;
    concealedQuestionIds?: ReadonlySet<string>;
  },
): PatternEntry[] {
  const concealed = target.concealedQuestionIds ?? new Set<string>();
  if (target.questionId && concealed.has(target.questionId)) {
    return [];
  }
  return patterns
    .filter((p) => {
      if (target.questionId && p.questionIds.includes(target.questionId)) return true;
      if (target.topicId && p.topicIds.includes(target.topicId)) return true;
      if (target.templateId && p.templateIds.includes(target.templateId)) return true;
      return false;
    })
    .map((p) => concealPatternQuestions(p, concealed));
}

export function computeWeakPatterns(
  patterns: readonly PatternEntry[],
  attempts: readonly AttemptRecord[],
  concealedQuestionIds: ReadonlySet<string> = new Set(),
): WeakPatternSummary[] {
  const latestByQuestion = new Map<string, AttemptRecord>();
  for (const attempt of attempts) {
    if (concealedQuestionIds.has(attempt.questionId)) continue;
    const prev = latestByQuestion.get(attempt.questionId);
    if (!prev || Date.parse(attempt.recordedAt) >= Date.parse(prev.recordedAt)) {
      latestByQuestion.set(attempt.questionId, attempt);
    }
  }

  const summaries: WeakPatternSummary[] = [];
  for (const rawPattern of patterns) {
    const pattern = concealPatternQuestions(rawPattern, concealedQuestionIds);
    let attemptedCount = 0;
    let strugglingCount = 0;
    const tagSet = new Set<string>(pattern.mistakeTags);
    const strugglingIds: string[] = [];
    const unattemptedIds: string[] = [];

    for (const qid of pattern.questionIds) {
      const latest = latestByQuestion.get(qid);
      if (!latest) {
        unattemptedIds.push(qid);
        continue;
      }
      attemptedCount += 1;
      if (
        latest.outcome === "could_not_solve" ||
        latest.outcome === "solved_with_help" ||
        (latest.assistance ?? 0) >= 2
      ) {
        strugglingCount += 1;
        strugglingIds.push(qid);
      }
      for (const tag of latest.tags ?? []) {
        tagSet.add(tag);
      }
    }

    const practiceIds = [...strugglingIds, ...unattemptedIds];
    if (strugglingCount > 0 || (pattern.mistakeTags.length > 0 && pattern.questionIds.length > 0)) {
      summaries.push({
        pattern,
        attemptedCount,
        strugglingCount,
        latestMistakeTags: Array.from(tagSet).slice(0, 6),
        practiceQuestionIds: practiceIds.length > 0 ? practiceIds : pattern.questionIds,
      });
    }
  }

  return summaries.sort((a, b) => b.strugglingCount - a.strugglingCount);
}
