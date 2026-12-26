import { ROADMAP_REGIONS } from "@/lib/curriculum/roadmap-graph";
import { DIFFICULTY_TASK_ESTIMATES } from "@/lib/planner/types";
import type {
  Difficulty,
  PracticeCurriculum,
  PracticeQuestion,
  PrerequisiteEdge,
  RegionName,
  SubtopicDetail,
  TopicDetail,
} from "@/lib/curriculum/types";
import {
  CURRICULUM_OVERLAY_VERSION,
  type CurriculumOverlay,
  type CustomSubtopicDef,
  type CustomTopicDef,
  type DraftHistory,
  type DraftValidationError,
  type DraftValidationResult,
  type EffectiveCurriculumResult,
  type ExtraPracticePriority,
  type QuestionMetadata,
  type QuestionOverlayItem,
  type QuestionPlatform,
  type WorkloadPreviewResult,
} from "./overlay-types";

export * from "./overlay-types";

const VALID_DIFFICULTIES: readonly Difficulty[] = ["Easy", "Medium", "Hard"];
const VALID_PRIORITIES: readonly ExtraPracticePriority[] = ["none", "low", "medium", "high"];
const VALID_REGIONS = new Set<string>(ROADMAP_REGIONS);

export function createEmptyCurriculumOverlay(): CurriculumOverlay {
  return {
    version: CURRICULUM_OVERLAY_VERSION,
    revision: 0,
    updatedAt: new Date(0).toISOString(),
    customTopics: [],
    topicTitleOverrides: {},
    topicRegionOverrides: {},
    topicOrder: [],
    customSubtopics: [],
    subtopicTitleOverrides: {},
    subtopicOrderByTopic: {},
    prerequisiteEdgesOverride: null,
    questionOrderBySubtopic: {},
    questions: {},
  };
}

function sanitizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

function sanitizeRegion(raw: unknown): RegionName {
  if (typeof raw === "string" && VALID_REGIONS.has(raw)) {
    return raw as RegionName;
  }
  return "Foundations";
}

function sanitizeDifficulty(raw: unknown): Difficulty | undefined {
  if (typeof raw === "string" && VALID_DIFFICULTIES.includes(raw as Difficulty)) {
    return raw as Difficulty;
  }
  return undefined;
}

function sanitizePriority(raw: unknown): ExtraPracticePriority | undefined {
  if (typeof raw === "string" && VALID_PRIORITIES.includes(raw as ExtraPracticePriority)) {
    return raw as ExtraPracticePriority;
  }
  return undefined;
}

function sanitizePlatform(raw: unknown): QuestionPlatform | undefined {
  if (raw === "leetcode" || raw === "other") return raw;
  return undefined;
}

function sanitizeStringRecord(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof key === "string" && key.trim() && typeof value === "string") {
      out[key] = value;
    }
  }
  return out;
}

function sanitizeStringArrayRecord(raw: unknown): Record<string, string[]> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof key === "string" && key.trim()) {
      out[key] = sanitizeStringArray(value);
    }
  }
  return out;
}

function sanitizeQuestionOverlayItem(raw: unknown, fallbackId: string): QuestionOverlayItem | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim() : fallbackId.trim();
  if (!id) return null;

  const item: QuestionOverlayItem = { id };
  if (typeof obj.isCustom === "boolean") item.isCustom = obj.isCustom;
  const platform = sanitizePlatform(obj.platform);
  if (platform) item.platform = platform;
  if (typeof obj.externalId === "string" && obj.externalId.trim()) {
    item.externalId = obj.externalId.trim();
  }
  if (typeof obj.leetcodeId === "number" && Number.isInteger(obj.leetcodeId) && obj.leetcodeId >= 0) {
    item.leetcodeId = obj.leetcodeId;
  }
  if (typeof obj.title === "string" && obj.title.trim()) {
    item.title = obj.title.trim();
  }
  if (typeof obj.url === "string" && obj.url.trim()) {
    item.url = obj.url.trim();
  }
  const difficulty = sanitizeDifficulty(obj.difficulty);
  if (difficulty) item.difficulty = difficulty;
  if (typeof obj.primaryTopicId === "string" && obj.primaryTopicId.trim()) {
    item.primaryTopicId = obj.primaryTopicId.trim();
  }
  if (typeof obj.primarySubtopicId === "string" && obj.primarySubtopicId.trim()) {
    item.primarySubtopicId = obj.primarySubtopicId.trim();
  }
  if (typeof obj.order === "number" && Number.isFinite(obj.order)) {
    item.order = obj.order;
  }
  if (typeof obj.afterQuestionId === "string" && obj.afterQuestionId.trim()) {
    item.afterQuestionId = obj.afterQuestionId.trim();
  }
  const secondaryTopicIds = sanitizeStringArray(obj.secondaryTopicIds);
  if (secondaryTopicIds.length > 0) item.secondaryTopicIds = secondaryTopicIds;
  const patternIds = sanitizeStringArray(obj.patternIds);
  if (patternIds.length > 0) item.patternIds = patternIds;
  const tags = sanitizeStringArray(obj.tags);
  if (tags.length > 0) item.tags = tags;
  if (typeof obj.bookmarked === "boolean") item.bookmarked = obj.bookmarked;
  const priority = sanitizePriority(obj.extraPracticePriority);
  if (priority) item.extraPracticePriority = priority;
  if (typeof obj.archived === "boolean") item.archived = obj.archived;
  if (typeof obj.excludedFromPlan === "boolean") item.excludedFromPlan = obj.excludedFromPlan;
  if (typeof obj.priorReview === "boolean") item.priorReview = obj.priorReview;
  if (typeof obj.originalPracticeNumber === "number" && Number.isInteger(obj.originalPracticeNumber)) {
    item.originalPracticeNumber = obj.originalPracticeNumber;
  }
  if (typeof obj.addedAt === "string" && !Number.isNaN(Date.parse(obj.addedAt))) {
    item.addedAt = obj.addedAt;
  }
  return item;
}

export function sanitizeCurriculumOverlay(raw: unknown): CurriculumOverlay {
  const empty = createEmptyCurriculumOverlay();
  if (!raw || typeof raw !== "object") return empty;
  const obj = raw as Record<string, unknown>;

  const customTopics: CustomTopicDef[] = [];
  if (Array.isArray(obj.customTopics)) {
    for (const item of obj.customTopics) {
      if (!item || typeof item !== "object") continue;
      const t = item as Record<string, unknown>;
      if (typeof t.id !== "string" || !t.id.trim()) continue;
      customTopics.push({
        id: t.id.trim(),
        title: typeof t.title === "string" ? t.title : "",
        region: sanitizeRegion(t.region),
        ...(typeof t.order === "number" && Number.isFinite(t.order) ? { order: t.order } : {}),
      });
    }
  }

  const customSubtopics: CustomSubtopicDef[] = [];
  if (Array.isArray(obj.customSubtopics)) {
    for (const item of obj.customSubtopics) {
      if (!item || typeof item !== "object") continue;
      const s = item as Record<string, unknown>;
      if (typeof s.id !== "string" || !s.id.trim()) continue;
      if (typeof s.topicId !== "string" || !s.topicId.trim()) continue;
      customSubtopics.push({
        id: s.id.trim(),
        topicId: s.topicId.trim(),
        title: typeof s.title === "string" ? s.title : "",
        order: typeof s.order === "number" && Number.isFinite(s.order) ? s.order : 0,
      });
    }
  }

  const topicRegionOverrides: Record<string, RegionName> = {};
  if (obj.topicRegionOverrides && typeof obj.topicRegionOverrides === "object") {
    for (const [k, v] of Object.entries(obj.topicRegionOverrides as Record<string, unknown>)) {
      if (k.trim() && typeof v === "string" && VALID_REGIONS.has(v)) {
        topicRegionOverrides[k] = v as RegionName;
      }
    }
  }

  let prerequisiteEdgesOverride: PrerequisiteEdge[] | null = null;
  if (Array.isArray(obj.prerequisiteEdgesOverride)) {
    prerequisiteEdgesOverride = [];
    const seen = new Set<string>();
    for (const item of obj.prerequisiteEdgesOverride) {
      if (!item || typeof item !== "object") continue;
      const e = item as Record<string, unknown>;
      if (typeof e.topicId !== "string" || !e.topicId.trim()) continue;
      if (typeof e.prerequisiteTopicId !== "string" || !e.prerequisiteTopicId.trim()) continue;
      const key = `${e.prerequisiteTopicId}->${e.topicId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      prerequisiteEdgesOverride.push({
        topicId: e.topicId.trim(),
        prerequisiteTopicId: e.prerequisiteTopicId.trim(),
      });
    }
  }

  const questions: Record<string, QuestionOverlayItem> = {};
  if (obj.questions && typeof obj.questions === "object") {
    for (const [key, val] of Object.entries(obj.questions as Record<string, unknown>)) {
      const clean = sanitizeQuestionOverlayItem(val, key);
      if (clean) questions[clean.id] = clean;
    }
  }

  return {
    version: CURRICULUM_OVERLAY_VERSION,
    revision:
      typeof obj.revision === "number" && Number.isInteger(obj.revision) && obj.revision >= 0
        ? obj.revision
        : 0,
    updatedAt:
      typeof obj.updatedAt === "string" && !Number.isNaN(Date.parse(obj.updatedAt))
        ? obj.updatedAt
        : empty.updatedAt,
    customTopics,
    topicTitleOverrides: sanitizeStringRecord(obj.topicTitleOverrides),
    topicRegionOverrides,
    topicOrder: sanitizeStringArray(obj.topicOrder),
    customSubtopics,
    subtopicTitleOverrides: sanitizeStringRecord(obj.subtopicTitleOverrides),
    subtopicOrderByTopic: sanitizeStringArrayRecord(obj.subtopicOrderByTopic),
    prerequisiteEdgesOverride,
    questionOrderBySubtopic: sanitizeStringArrayRecord(obj.questionOrderBySubtopic),
    questions,
  };
}

function orderByIds<T extends { id: string }>(items: T[], preferredOrder: readonly string[]): T[] {
  if (preferredOrder.length === 0) return items;
  const rank = new Map<string, number>();
  preferredOrder.forEach((id, idx) => rank.set(id, idx));
  return [...items].sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id)! : Number.MAX_SAFE_INTEGER;
    const rb = rank.has(b.id) ? rank.get(b.id)! : Number.MAX_SAFE_INTEGER;
    return ra - rb;
  });
}

export function applyCurriculumOverlay(
  baseCurriculum: PracticeCurriculum,
  baseEdges: readonly PrerequisiteEdge[],
  rawOverlay: CurriculumOverlay | null | undefined,
): EffectiveCurriculumResult {
  const overlay = rawOverlay ? sanitizeCurriculumOverlay(rawOverlay) : createEmptyCurriculumOverlay();

  // Build topic map (baseline + custom)
  const topicMetaMap = new Map<
    string,
    { id: string; number: number; title: string; region: RegionName; subtopics: Array<{ id: string; topicId: string; title: string; order: number }> }
  >();

  const maxBaseTopicNumber = baseCurriculum.topics.reduce((m, t) => Math.max(m, t.number), 0);

  for (const t of baseCurriculum.topics) {
    topicMetaMap.set(t.id, {
      id: t.id,
      number: t.number,
      title: overlay.topicTitleOverrides[t.id]?.trim() || t.title,
      region: overlay.topicRegionOverrides[t.id] ?? t.region,
      subtopics: t.subtopics.map((s) => ({
        id: s.id,
        topicId: t.id,
        title: overlay.subtopicTitleOverrides[s.id]?.trim() || s.title,
        order: s.order,
      })),
    });
  }

  let nextTopicNum = maxBaseTopicNumber + 1;
  for (const ct of overlay.customTopics) {
    if (topicMetaMap.has(ct.id)) continue;
    topicMetaMap.set(ct.id, {
      id: ct.id,
      number: nextTopicNum++,
      title: overlay.topicTitleOverrides[ct.id]?.trim() || ct.title.trim() || "Untitled Topic",
      region: overlay.topicRegionOverrides[ct.id] ?? ct.region,
      subtopics: [],
    });
  }

  // Add custom subtopics
  for (const cs of overlay.customSubtopics) {
    const topic = topicMetaMap.get(cs.topicId);
    if (!topic) continue;
    if (topic.subtopics.some((s) => s.id === cs.id)) continue;
    topic.subtopics.push({
      id: cs.id,
      topicId: cs.topicId,
      title: overlay.subtopicTitleOverrides[cs.id]?.trim() || cs.title.trim() || "Untitled Subtopic",
      order: cs.order || topic.subtopics.length + 1,
    });
  }

  // Ensure every custom topic has at least one subtopic if questions might land in it
  const orderedTopicShells = orderByIds(Array.from(topicMetaMap.values()), overlay.topicOrder);
  const subtopicToTopic = new Map<string, { topicId: string; topicNumber: number; topicTitle: string; subtopicTitle: string }>();

  for (const t of orderedTopicShells) {
    const orderedSubs = orderByIds(t.subtopics, overlay.subtopicOrderByTopic[t.id] ?? []);
    t.subtopics = orderedSubs.map((s, idx) => ({ ...s, order: idx + 1 }));
    for (const s of t.subtopics) {
      subtopicToTopic.set(s.id, {
        topicId: t.id,
        topicNumber: t.number,
        topicTitle: t.title,
        subtopicTitle: s.title,
      });
    }
  }

  const fallbackTopic = orderedTopicShells[0];
  const fallbackSubtopic = fallbackTopic?.subtopics[0];

  const allQuestionsById = new Map<string, PracticeQuestion>();
  const questionMetadataById = new Map<string, QuestionMetadata>();
  const excludedQuestionIds = new Set<string>();
  const archivedQuestions: PracticeQuestion[] = [];
  const activeQuestionsBySubtopic = new Map<string, PracticeQuestion[]>();

  const maxBasePracticeNumber = baseCurriculum.orderedQuestions.reduce(
    (m, q) => Math.max(m, q.practiceNumber),
    0,
  );

  // Baseline questions
  const seenQuestionIds = new Set<string>();
  for (const baseQ of baseCurriculum.orderedQuestions) {
    seenQuestionIds.add(baseQ.id);
    const ov = overlay.questions[baseQ.id];
    const targetSubtopicId =
      ov?.primarySubtopicId && subtopicToTopic.has(ov.primarySubtopicId)
        ? ov.primarySubtopicId
        : baseQ.subtopicId;
    const placement = subtopicToTopic.get(targetSubtopicId) ?? {
      topicId: baseQ.topicId,
      topicNumber: baseQ.topicNumber,
      topicTitle: baseQ.topicTitle,
      subtopicTitle: baseQ.subtopicTitle,
    };

    const effectiveQ: PracticeQuestion = {
      ...baseQ,
      title: ov?.title?.trim() || baseQ.title,
      url: ov?.url?.trim() || baseQ.url,
      difficulty: ov?.difficulty ?? baseQ.difficulty,
      priorReview: ov?.priorReview ?? baseQ.priorReview,
      // Preserve original practice number across moves
      practiceNumber: ov?.originalPracticeNumber ?? baseQ.practiceNumber,
      topicId: placement.topicId,
      topicNumber: placement.topicNumber,
      topicTitle: placement.topicTitle,
      subtopicId: targetSubtopicId,
      subtopicTitle: placement.subtopicTitle,
    };

    const archived = Boolean(ov?.archived);
    const excludedFromPlan = Boolean(ov?.excludedFromPlan);
    if (excludedFromPlan) excludedQuestionIds.add(effectiveQ.id);

    allQuestionsById.set(effectiveQ.id, effectiveQ);
    questionMetadataById.set(effectiveQ.id, {
      id: effectiveQ.id,
      isCustom: false,
      platform: ov?.platform ?? "leetcode",
      externalId: ov?.externalId ?? String(effectiveQ.leetcodeId),
      originalPracticeNumber: effectiveQ.practiceNumber,
      primaryTopicId: effectiveQ.topicId,
      primarySubtopicId: effectiveQ.subtopicId,
      secondaryTopicIds: (ov?.secondaryTopicIds ?? []).filter((tid) => tid !== effectiveQ.topicId),
      patternIds: ov?.patternIds ?? [],
      tags: ov?.tags ?? [],
      bookmarked: Boolean(ov?.bookmarked),
      extraPracticePriority: ov?.extraPracticePriority ?? "none",
      archived,
      excludedFromPlan,
    });

    if (archived) {
      archivedQuestions.push(effectiveQ);
    } else {
      const list = activeQuestionsBySubtopic.get(effectiveQ.subtopicId);
      if (list) list.push(effectiveQ);
      else activeQuestionsBySubtopic.set(effectiveQ.subtopicId, [effectiveQ]);
    }
  }

  // Custom questions added via overlay
  let nextPracticeNum = maxBasePracticeNumber + 1;
  for (const ov of Object.values(overlay.questions)) {
    if (seenQuestionIds.has(ov.id)) continue;
    if (!ov.isCustom && !ov.title && !ov.url) continue;
    const targetSubtopicId =
      ov.primarySubtopicId && subtopicToTopic.has(ov.primarySubtopicId)
        ? ov.primarySubtopicId
        : fallbackSubtopic?.id ?? "";
    const placement = subtopicToTopic.get(targetSubtopicId);
    if (!placement) continue;

    const practiceNumber = ov.originalPracticeNumber ?? nextPracticeNum++;
    const effectiveQ: PracticeQuestion = {
      id: ov.id,
      leetcodeId: ov.leetcodeId ?? 0,
      practiceNumber,
      topicId: placement.topicId,
      topicNumber: placement.topicNumber,
      topicTitle: placement.topicTitle,
      subtopicId: targetSubtopicId,
      subtopicTitle: placement.subtopicTitle,
      title: ov.title?.trim() || ov.externalId || ov.id,
      url: ov.url?.trim() || "https://leetcode.com/problemset/",
      difficulty: ov.difficulty ?? "Medium",
      priorReview: Boolean(ov.priorReview),
    };

    const archived = Boolean(ov.archived);
    const excludedFromPlan = Boolean(ov.excludedFromPlan);
    if (excludedFromPlan) excludedQuestionIds.add(effectiveQ.id);

    allQuestionsById.set(effectiveQ.id, effectiveQ);
    questionMetadataById.set(effectiveQ.id, {
      id: effectiveQ.id,
      isCustom: true,
      platform: ov.platform ?? "other",
      externalId: ov.externalId ?? effectiveQ.id,
      originalPracticeNumber: practiceNumber,
      primaryTopicId: effectiveQ.topicId,
      primarySubtopicId: effectiveQ.subtopicId,
      secondaryTopicIds: (ov.secondaryTopicIds ?? []).filter((tid) => tid !== effectiveQ.topicId),
      patternIds: ov.patternIds ?? [],
      tags: ov.tags ?? [],
      bookmarked: Boolean(ov.bookmarked),
      extraPracticePriority: ov.extraPracticePriority ?? "none",
      archived,
      excludedFromPlan,
    });

    if (archived) {
      archivedQuestions.push(effectiveQ);
    } else {
      const list = activeQuestionsBySubtopic.get(effectiveQ.subtopicId);
      if (list) list.push(effectiveQ);
      else activeQuestionsBySubtopic.set(effectiveQ.subtopicId, [effectiveQ]);
    }
  }

  // Assemble TopicDetail[] and orderedQuestions
  const topics: TopicDetail[] = [];
  const orderedQuestions: PracticeQuestion[] = [];
  let subtopicCount = 0;
  let priorReviewCount = 0;

  for (const t of orderedTopicShells) {
    const subtopics: SubtopicDetail[] = [];
    let topicQCount = 0;
    let topicPriorCount = 0;

    for (const s of t.subtopics) {
      const rawQuestions = activeQuestionsBySubtopic.get(s.id) ?? [];
      const explicitOrder = overlay.questionOrderBySubtopic[s.id] ?? [];
      const sortedQuestions = orderByIds(rawQuestions, explicitOrder);
      subtopics.push({
        id: s.id,
        topicId: t.id,
        title: s.title,
        order: s.order,
        questions: sortedQuestions,
      });
      topicQCount += sortedQuestions.length;
      topicPriorCount += sortedQuestions.filter((q) => q.priorReview).length;
      orderedQuestions.push(...sortedQuestions);
      subtopicCount += 1;
    }

    topics.push({
      id: t.id,
      number: t.number,
      title: t.title,
      region: t.region,
      questionCount: topicQCount,
      priorReviewCount: topicPriorCount,
      subtopics,
    });
    priorReviewCount += topicPriorCount;
  }

  const validTopicIds = new Set(topics.map((t) => t.id));
  const rawEdges = overlay.prerequisiteEdgesOverride ?? baseEdges;
  const prerequisiteEdges = rawEdges.filter(
    (e) => validTopicIds.has(e.topicId) && validTopicIds.has(e.prerequisiteTopicId) && e.topicId !== e.prerequisiteTopicId,
  );

  return {
    curriculum: {
      topics,
      orderedQuestions,
      topicCount: topics.length,
      subtopicCount,
      questionCount: orderedQuestions.length,
      priorReviewCount,
    },
    archivedQuestions,
    allQuestionsById,
    prerequisiteEdges,
    excludedQuestionIds,
    questionMetadataById,
  };
}

export function validateCurriculumDraft(
  baseCurriculum: PracticeCurriculum,
  baseEdges: readonly PrerequisiteEdge[],
  overlay: CurriculumOverlay,
): DraftValidationResult {
  const errors: DraftValidationError[] = [];

  const topicIds = new Set<string>(baseCurriculum.topics.map((t) => t.id));
  for (const ct of overlay.customTopics) {
    if (!ct.id.trim()) {
      errors.push({ kind: "empty_title", message: "Custom topic ID cannot be empty." });
      continue;
    }
    if (topicIds.has(ct.id)) {
      errors.push({ kind: "duplicate_id", message: `Duplicate topic ID: ${ct.id}.`, topicId: ct.id });
    }
    topicIds.add(ct.id);
    const effectiveTitle = overlay.topicTitleOverrides[ct.id] ?? ct.title;
    if (!effectiveTitle.trim()) {
      errors.push({ kind: "empty_title", message: `Topic "${ct.id}" needs a non-empty title.`, topicId: ct.id });
    }
  }

  for (const [topicId, title] of Object.entries(overlay.topicTitleOverrides)) {
    if (topicIds.has(topicId) && !title.trim()) {
      errors.push({ kind: "empty_title", message: `Topic "${topicId}" title cannot be empty.`, topicId });
    }
  }

  const subtopicIds = new Set<string>();
  for (const t of baseCurriculum.topics) {
    for (const s of t.subtopics) subtopicIds.add(s.id);
  }
  for (const cs of overlay.customSubtopics) {
    if (!cs.title.trim()) {
      errors.push({ kind: "empty_title", message: `Subtopic "${cs.id}" needs a non-empty title.`, topicId: cs.topicId });
    }
    if (!topicIds.has(cs.topicId)) {
      errors.push({ kind: "unknown_topic", message: `Subtopic "${cs.title}" references unknown topic "${cs.topicId}".`, topicId: cs.topicId });
    }
    if (subtopicIds.has(cs.id)) {
      errors.push({ kind: "duplicate_id", message: `Duplicate subtopic ID: ${cs.id}.`, topicId: cs.topicId });
    }
    subtopicIds.add(cs.id);
  }

  // Validate edges (use raw override if set so self-loops / unknown topics are caught)
  const edges = overlay.prerequisiteEdgesOverride ?? baseEdges;
  const adjacency = new Map<string, string[]>();

  for (const edge of edges) {
    if (edge.topicId === edge.prerequisiteTopicId) {
      errors.push({
        kind: "self_loop",
        message: `Topic "${edge.topicId}" cannot depend on itself.`,
        topicId: edge.topicId,
        prerequisiteTopicId: edge.prerequisiteTopicId,
      });
      continue;
    }
    if (!topicIds.has(edge.topicId) || !topicIds.has(edge.prerequisiteTopicId)) {
      errors.push({
        kind: "unknown_topic",
        message: `Prerequisite edge ${edge.prerequisiteTopicId} -> ${edge.topicId} references an unknown topic.`,
        topicId: edge.topicId,
        prerequisiteTopicId: edge.prerequisiteTopicId,
      });
      continue;
    }
    const list = adjacency.get(edge.prerequisiteTopicId);
    if (list) list.push(edge.topicId);
    else adjacency.set(edge.prerequisiteTopicId, [edge.topicId]);
  }

  // Cycle detection via 3-color DFS
  const color = new Map<string, 0 | 1 | 2>();
  let cycleReported = false;

  const visit = (node: string, path: string[]) => {
    if (cycleReported) return;
    color.set(node, 1);
    const nexts = adjacency.get(node) ?? [];
    for (const next of nexts) {
      const c = color.get(next) ?? 0;
      if (c === 1) {
        cycleReported = true;
        const startIdx = path.indexOf(next);
        const cyclePath = startIdx >= 0 ? [...path.slice(startIdx), next] : [node, next];
        errors.push({
          kind: "cycle",
          message: `Prerequisite cycle detected: ${cyclePath.join(" -> ")}.`,
          topicId: next,
          prerequisiteTopicId: node,
        });
        return;
      }
      if (c === 0) {
        visit(next, [...path, next]);
      }
    }
    color.set(node, 2);
  };

  for (const id of topicIds) {
    if ((color.get(id) ?? 0) === 0) {
      visit(id, [id]);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function previewIncrementalWorkload(
  items: ReadonlyArray<{ difficulty: Difficulty; excludedFromPlan?: boolean }>,
  dailyNewSolvingMinutes: number,
): WorkloadPreviewResult {
  let includedCount = 0;
  let excludedCount = 0;
  let solveMinutes = 0;
  let reflectionMinutes = 0;

  for (const item of items) {
    if (item.excludedFromPlan) {
      excludedCount += 1;
      continue;
    }
    const est = DIFFICULTY_TASK_ESTIMATES[item.difficulty] ?? DIFFICULTY_TASK_ESTIMATES.Medium;
    includedCount += 1;
    solveMinutes += est.solveMinutes;
    reflectionMinutes += est.reflectionMinutes;
  }

  const totalMinutes = solveMinutes + reflectionMinutes;
  const safeDaily = Math.max(15, dailyNewSolvingMinutes || 60);
  const extraDaysEstimate = totalMinutes === 0 ? 0 : Math.ceil(totalMinutes / safeDaily);

  return {
    includedCount,
    excludedCount,
    solveMinutes,
    reflectionMinutes,
    totalMinutes,
    extraDaysEstimate,
  };
}

export function moveItemInArray<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return [...items];
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function createDraftHistory<T>(initial: T): DraftHistory<T> {
  return {
    past: [],
    present: structuredClone(initial),
    future: [],
  };
}

export function pushDraft<T>(history: DraftHistory<T>, next: T, maxDepth = 40): DraftHistory<T> {
  const past = [...history.past, structuredClone(history.present)].slice(-maxDepth);
  return {
    past,
    present: structuredClone(next),
    future: [],
  };
}

export function undoDraft<T>(history: DraftHistory<T>): DraftHistory<T> {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: structuredClone(previous),
    future: [structuredClone(history.present), ...history.future],
  };
}

export function redoDraft<T>(history: DraftHistory<T>): DraftHistory<T> {
  if (history.future.length === 0) return history;
  const [next, ...rest] = history.future;
  return {
    past: [...history.past, structuredClone(history.present)],
    present: structuredClone(next),
    future: rest,
  };
}
