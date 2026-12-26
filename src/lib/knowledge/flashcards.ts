import type {
  FlashcardPromptKind,
  FlashcardRating,
  FlashcardReviewEvent,
  FlashcardSchedule,
  KnowledgeNote,
} from "./types";

export interface FlashcardItem {
  id: string;
  noteId: string;
  noteTitle: string;
  questionId?: string;
  topicId?: string;
  kind: FlashcardPromptKind;
  prompt: string;
  answer: string;
  schedule?: FlashcardSchedule;
  isDue: boolean;
}

export interface FlashcardDeckSummary {
  total: number;
  due: number;
  newCount: number;
  reviewedCount: number;
}

const PROMPT_LABELS: Record<FlashcardPromptKind, string> = {
  approach: "Recall the core approach & steps",
  complexity: "Recall the time & space complexity",
  edge_cases: "Recall the key edge cases & traps",
};

function addDaysIso(baseIso: string, days: number): string {
  const ms = Date.parse(baseIso);
  const safeMs = Number.isNaN(ms) ? Date.now() : ms;
  return new Date(safeMs + days * 86_400_000).toISOString();
}

function cardAnswerForKind(note: KnowledgeNote, kind: FlashcardPromptKind): string {
  const direct = note.sections[kind]?.trim();
  if (direct) return direct;
  if (kind === "approach") {
    const preferred =
      note.approaches.find((a) => a.id === note.preferredApproachId || a.preferred) ??
      note.approaches[0];
    if (preferred?.explanation.trim()) return preferred.explanation.trim();
  }
  if (kind === "complexity") {
    const preferred =
      note.approaches.find((a) => a.id === note.preferredApproachId || a.preferred) ??
      note.approaches[0];
    if (preferred && (preferred.timeComplexity.trim() || preferred.spaceComplexity.trim())) {
      return `Time: ${preferred.timeComplexity.trim() || "—"} | Space: ${preferred.spaceComplexity.trim() || "—"}`;
    }
  }
  return "";
}

export function buildFlashcardDeck(
  notes: readonly KnowledgeNote[],
  schedules: readonly FlashcardSchedule[],
  concealedQuestionIds: ReadonlySet<string> = new Set(),
  nowIso: string = new Date().toISOString(),
): FlashcardItem[] {
  const scheduleById = new Map(schedules.map((s) => [s.id, s]));
  const nowMs = Date.parse(nowIso);
  const cards: FlashcardItem[] = [];
  const kinds: readonly FlashcardPromptKind[] = ["approach", "complexity", "edge_cases"];

  for (const note of notes) {
    if (note.questionId && concealedQuestionIds.has(note.questionId)) continue;
    for (const kind of kinds) {
      const answer = cardAnswerForKind(note, kind);
      if (!answer) continue;
      const id = `fc:${note.id}:${kind}`;
      const schedule = scheduleById.get(id);
      const isDue = !schedule || Date.parse(schedule.dueAt) <= nowMs;
      cards.push({
        id,
        noteId: note.id,
        noteTitle: note.title,
        ...(note.questionId ? { questionId: note.questionId } : {}),
        ...(note.topicId ? { topicId: note.topicId } : {}),
        kind,
        prompt: `${PROMPT_LABELS[kind]} for "${note.title}"`,
        answer,
        ...(schedule ? { schedule } : {}),
        isDue,
      });
    }
  }

  return cards.sort((a, b) => {
    if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
    const dueA = a.schedule ? Date.parse(a.schedule.dueAt) : 0;
    const dueB = b.schedule ? Date.parse(b.schedule.dueAt) : 0;
    return dueA - dueB;
  });
}

// Separate from AttemptRecord / full-solve mastery scheduling.
export function rateFlashcard(
  card: FlashcardItem,
  rating: FlashcardRating,
  eventId: string,
  nowIso: string = new Date().toISOString(),
): { schedule: FlashcardSchedule; event: FlashcardReviewEvent } {
  const prev = card.schedule;
  const previousIntervalDays = prev?.intervalDays ?? 0;
  let nextIntervalDays: number;
  let nextStreak: number;
  let nextLapses = prev?.lapses ?? 0;

  if (rating === "forgot") {
    nextIntervalDays = 1;
    nextStreak = 0;
    nextLapses += 1;
  } else if (rating === "partial") {
    nextIntervalDays = previousIntervalDays <= 1 ? 1 : Math.max(1, Math.round(previousIntervalDays * 0.5));
    nextStreak = Math.max(0, (prev?.streak ?? 0));
  } else {
    // Remembered: gentle recall progression separate from solve intervals
    const nextMap = [4, 10, 21, 45, 75];
    const streakIdx = Math.min(nextMap.length - 1, prev?.streak ?? 0);
    nextIntervalDays = prev && prev.intervalDays >= nextMap[streakIdx]
      ? Math.min(90, Math.round(prev.intervalDays * 1.8))
      : nextMap[streakIdx];
    nextStreak = (prev?.streak ?? 0) + 1;
  }

  const schedule: FlashcardSchedule = {
    id: card.id,
    noteId: card.noteId,
    ...(card.questionId ? { questionId: card.questionId } : {}),
    kind: card.kind,
    intervalDays: nextIntervalDays,
    streak: nextStreak,
    lapses: nextLapses,
    lastRating: rating,
    lastReviewedAt: nowIso,
    dueAt: addDaysIso(nowIso, nextIntervalDays),
    updatedAt: nowIso,
  };

  const event: FlashcardReviewEvent = {
    id: eventId,
    cardId: card.id,
    noteId: card.noteId,
    rating,
    previousIntervalDays,
    nextIntervalDays,
    reviewedAt: nowIso,
  };

  return { schedule, event };
}

export function summarizeFlashcardDeck(cards: readonly FlashcardItem[]): FlashcardDeckSummary {
  let due = 0;
  let newCount = 0;
  let reviewedCount = 0;
  for (const card of cards) {
    if (card.isDue) due += 1;
    if (!card.schedule) newCount += 1;
    else reviewedCount += 1;
  }
  return { total: cards.length, due, newCount, reviewedCount };
}
