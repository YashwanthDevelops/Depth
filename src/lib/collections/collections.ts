import type { Difficulty, PracticeQuestion } from "@/lib/curriculum/types";
import { isIndependentOutcome, type AttemptRecord } from "@/lib/learning/attempts";
import type { DerivedLearningState, LearningSettings } from "@/lib/learning/spaced-repetition";

export type SmartConditionKind =
  | "weakened"
  | "slow"
  | "overdue"
  | "repeated_help"
  | "consecutive_failures"
  | "hard_no_independent";

export const SMART_CONDITION_LABELS: Record<SmartConditionKind, { label: string; description: string }> = {
  weakened: {
    label: "Weakened",
    description: "Previously mastered problems that dropped into weakened state.",
  },
  slow: {
    label: "Slow",
    description: "Latest attempt exceeded the difficulty time target.",
  },
  overdue: {
    label: "Overdue",
    description: "Scheduled revision due date has passed.",
  },
  repeated_help: {
    label: "Repeated help",
    description: "Two or more assisted solves or hints.",
  },
  consecutive_failures: {
    label: "Consecutive failures",
    description: "Last two attempts were failed or gave up.",
  },
  hard_no_independent: {
    label: "Hard without independent solve",
    description: "Hard difficulty problems with zero independent solves.",
  },
};

export const ALL_SMART_CONDITIONS: readonly SmartConditionKind[] = [
  "weakened",
  "slow",
  "overdue",
  "repeated_help",
  "consecutive_failures",
  "hard_no_independent",
] as const;

export interface SmartCollectionRule {
  conditions: SmartConditionKind[];
  match: "all" | "any";
  topicId?: string;
  difficulty?: Difficulty;
}

export interface ProblemCollection {
  id: string;
  name: string;
  description: string;
  kind: "manual" | "smart";
  questionIds: string[];
  smartRule?: SmartCollectionRule;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionsState {
  version: number;
  revision: number;
  collections: ProblemCollection[];
}

export interface CollectionProgress {
  total: number;
  mastered: number;
  practicing: number;
  learning: number;
  weakened: number;
  unseen: number;
  due: number;
  overdue: number;
  completionPercent: number;
}

const VALID_CONDITIONS = new Set<string>(ALL_SMART_CONDITIONS);
const VALID_DIFFICULTIES = new Set<string>(["Easy", "Medium", "Hard"]);
const MINUTE_MS = 60_000;

export function createEmptyCollectionsState(): CollectionsState {
  return {
    version: 1,
    revision: 0,
    collections: [],
  };
}

export function sanitizeSmartRule(raw: unknown): SmartCollectionRule | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  const conditions = Array.isArray(obj.conditions)
    ? Array.from(
        new Set(
          obj.conditions.filter((c): c is SmartConditionKind => typeof c === "string" && VALID_CONDITIONS.has(c)),
        ),
      )
    : [];
  const match = obj.match === "any" ? "any" : "all";
  const topicId = typeof obj.topicId === "string" && obj.topicId.trim() ? obj.topicId.trim() : undefined;
  const difficulty =
    typeof obj.difficulty === "string" && VALID_DIFFICULTIES.has(obj.difficulty)
      ? (obj.difficulty as Difficulty)
      : undefined;
  return {
    conditions,
    match,
    ...(topicId ? { topicId } : {}),
    ...(difficulty ? { difficulty } : {}),
  };
}

export function sanitizeProblemCollection(raw: unknown): ProblemCollection | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== "string" || !obj.id.trim()) return null;
  const name = typeof obj.name === "string" && obj.name.trim() ? obj.name.trim() : "";
  if (!name) return null;
  const kind = obj.kind === "smart" ? "smart" : "manual";
  const questionIds = Array.isArray(obj.questionIds)
    ? Array.from(
        new Set(obj.questionIds.filter((q): q is string => typeof q === "string" && q.trim().length > 0).map((q) => q.trim())),
      )
    : [];
  const nowIso = new Date(0).toISOString();
  const createdAt =
    typeof obj.createdAt === "string" && !Number.isNaN(Date.parse(obj.createdAt))
      ? obj.createdAt
      : nowIso;
  const updatedAt =
    typeof obj.updatedAt === "string" && !Number.isNaN(Date.parse(obj.updatedAt))
      ? obj.updatedAt
      : createdAt;
  const smartRule = kind === "smart" ? sanitizeSmartRule(obj.smartRule) ?? { conditions: [], match: "all" } : undefined;
  return {
    id: obj.id.trim(),
    name,
    description: typeof obj.description === "string" ? obj.description : "",
    kind,
    questionIds,
    ...(smartRule ? { smartRule } : {}),
    createdAt,
    updatedAt,
  };
}

export function sanitizeCollectionsState(raw: unknown): CollectionsState {
  if (!raw || typeof raw !== "object") return createEmptyCollectionsState();
  const obj = raw as Record<string, unknown>;
  const collections = Array.isArray(obj.collections)
    ? obj.collections
        .map(sanitizeProblemCollection)
        .filter((c): c is ProblemCollection => c !== null)
    : [];
  return {
    version: 1,
    revision:
      typeof obj.revision === "number" && Number.isInteger(obj.revision) && obj.revision >= 0
        ? obj.revision
        : 0,
    collections,
  };
}

function isFailureAttempt(a: AttemptRecord): boolean {
  return a.outcome === "could_not_solve" || Boolean(a.gaveUp);
}

function isHelpAttempt(a: AttemptRecord): boolean {
  return (
    a.outcome === "solved_with_help" ||
    (typeof a.assistance === "number" && a.assistance > 0 && a.outcome !== "could_not_solve" && !a.gaveUp)
  );
}

export function evaluateSmartCollection(
  rule: SmartCollectionRule,
  questions: readonly PracticeQuestion[],
  learningState: DerivedLearningState,
  attempts: readonly AttemptRecord[],
  settings: LearningSettings,
): string[] {
  const attemptsByQuestion = new Map<string, AttemptRecord[]>();
  for (const a of attempts) {
    if (a.deletedAt) continue;
    const list = attemptsByQuestion.get(a.questionId);
    if (list) list.push(a);
    else attemptsByQuestion.set(a.questionId, [a]);
  }
  for (const list of attemptsByQuestion.values()) {
    list.sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
  }

  const matched: string[] = [];

  for (const q of questions) {
    if (rule.topicId && q.topicId !== rule.topicId) continue;
    if (rule.difficulty && q.difficulty !== rule.difficulty) continue;

    if (rule.conditions.length === 0) {
      matched.push(q.id);
      continue;
    }

    const qLearning = learningState.byQuestion.get(q.id);
    const qAttempts = attemptsByQuestion.get(q.id) ?? [];
    const latest = qAttempts[qAttempts.length - 1];
    const targetMs = (settings.targets[q.difficulty] ?? 30) * MINUTE_MS;

    const checks = rule.conditions.map((cond): boolean => {
      switch (cond) {
        case "weakened":
          return qLearning?.masteryState === "weakened";
        case "slow":
          return Boolean(
            qLearning?.heldForDuration ||
              (latest && typeof latest.durationMs === "number" && latest.durationMs > targetMs),
          );
        case "overdue":
          return Boolean(qLearning?.isOverdue);
        case "repeated_help":
          return qAttempts.filter(isHelpAttempt).length >= 2;
        case "consecutive_failures": {
          if (qAttempts.length < 2) return false;
          return (
            isFailureAttempt(qAttempts[qAttempts.length - 1]) &&
            isFailureAttempt(qAttempts[qAttempts.length - 2])
          );
        }
        case "hard_no_independent":
          return (
            q.difficulty === "Hard" &&
            !qAttempts.some((a) => isIndependentOutcome(a.outcome) && (a.assistance === undefined || a.assistance === 0))
          );
      }
    });

    const passes = rule.match === "any" ? checks.some(Boolean) : checks.every(Boolean);
    if (passes) matched.push(q.id);
  }

  return matched;
}

export function computeCollectionProgress(
  questionIds: readonly string[],
  learningState: DerivedLearningState,
): CollectionProgress {
  let mastered = 0;
  let practicing = 0;
  let learning = 0;
  let weakened = 0;
  let unseen = 0;
  let due = 0;
  let overdue = 0;

  for (const id of questionIds) {
    const s = learningState.byQuestion.get(id);
    if (!s || s.masteryState === "unseen") {
      unseen += 1;
      continue;
    }
    if (s.masteryState === "mastered") mastered += 1;
    else if (s.masteryState === "practicing") practicing += 1;
    else if (s.masteryState === "learning") learning += 1;
    else if (s.masteryState === "weakened") weakened += 1;
    if (s.isDue) due += 1;
    if (s.isOverdue) overdue += 1;
  }

  const total = questionIds.length;
  const completionPercent = total === 0 ? 0 : Math.round((mastered / total) * 100);
  return { total, mastered, practicing, learning, weakened, unseen, due, overdue, completionPercent };
}

export function exportCollectionJson(collection: ProblemCollection): string {
  return JSON.stringify(
    {
      format: "depth-collection-v1",
      collection,
    },
    null,
    2,
  );
}

export function createCollectionId(): string {
  return `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function importCollectionJson(raw: string): ProblemCollection | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const candidate =
      "collection" in (parsed as Record<string, unknown>)
        ? (parsed as { collection: unknown }).collection
        : parsed;
    const clean = sanitizeProblemCollection(candidate);
    if (!clean) return null;
    return {
      ...clean,
      id: createCollectionId(),
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
