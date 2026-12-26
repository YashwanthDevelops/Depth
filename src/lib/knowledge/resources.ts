import {
  isSafeResourceUrl,
  type LearningResource,
  type LearningResourceType,
  type ResourceTimestamp,
} from "./types";

export interface ResourceFilter {
  query: string;
  type: "all" | LearningResourceType;
  topicId?: string;
  favoritesOnly: boolean;
  completedOnly: boolean;
}

export function createLearningResource(input: {
  id: string;
  title: string;
  url: string;
  type: LearningResourceType;
  topicId?: string;
  patternId?: string;
  questionId?: string;
  timestamps?: readonly ResourceTimestamp[];
  annotation?: string;
  favorite?: boolean;
  completed?: boolean;
  nowIso?: string;
}): LearningResource | null {
  const title = input.title.trim();
  const url = input.url.trim();
  if (!title || !isSafeResourceUrl(url)) return null;
  const now = input.nowIso ?? new Date().toISOString();
  return {
    id: input.id,
    title,
    url,
    type: input.type,
    ...(input.topicId?.trim() ? { topicId: input.topicId.trim() } : {}),
    ...(input.patternId?.trim() ? { patternId: input.patternId.trim() } : {}),
    ...(input.questionId?.trim() ? { questionId: input.questionId.trim() } : {}),
    timestamps: input.timestamps ? input.timestamps.map((t) => ({ ...t })) : [],
    annotation: input.annotation?.trim() ?? "",
    favorite: Boolean(input.favorite),
    completed: Boolean(input.completed),
    createdAt: now,
    updatedAt: now,
  };
}

export function filterLearningResources(
  resources: readonly LearningResource[],
  filter: ResourceFilter,
  concealedQuestionIds: ReadonlySet<string> = new Set(),
): LearningResource[] {
  const q = filter.query.trim().toLowerCase();
  return resources.filter((res) => {
    if (res.questionId && concealedQuestionIds.has(res.questionId)) return false;
    if (filter.type !== "all" && res.type !== filter.type) return false;
    if (filter.topicId && res.topicId !== filter.topicId) return false;
    if (filter.favoritesOnly && !res.favorite) return false;
    if (filter.completedOnly && !res.completed) return false;
    if (!q) return true;
    const haystack = [
      res.title,
      res.url,
      res.type,
      res.annotation,
      ...res.timestamps.map((t) => `${t.time} ${t.note}`),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function parseTimestampLine(line: string): ResourceTimestamp | null {
  const trimmed = line.trim();
  const match = /^(\d{1,2}:\d{2}(?::\d{2})?)(?:\s*[-–—]\s*|\s+)(.*)$/.exec(trimmed);
  if (!match) return null;
  return {
    time: match[1],
    note: match[2].trim(),
  };
}
