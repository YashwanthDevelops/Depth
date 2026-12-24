import type { PrerequisiteEdge, QuestionRecommendation, RegionName } from "./types";

const TOPIC_REGIONS: Record<number, RegionName> = {
  1: "Foundations",
  2: "Foundations",
  3: "Foundations",
  4: "Foundations",
  5: "Array techniques",
  6: "Array techniques",
  7: "Array techniques",
  8: "Array techniques",
  9: "Array techniques",
  10: "Array techniques",
  11: "Mathematical foundations",
  12: "Mathematical foundations",
  13: "Recursive and hierarchical structures",
  14: "Recursive and hierarchical structures",
  15: "Linear structures",
  16: "Linear structures",
  17: "Linear structures",
  18: "Advanced algorithms",
  19: "Recursive and hierarchical structures",
  20: "Recursive and hierarchical structures",
  21: "Recursive and hierarchical structures",
  22: "Recursive and hierarchical structures",
  23: "Advanced algorithms",
  24: "Advanced algorithms",
  25: "Advanced algorithms",
};

export const PREREQUISITE_EDGES: readonly PrerequisiteEdge[] = [
  { topicId: "topic-2", prerequisiteTopicId: "topic-1" },
  { topicId: "topic-3", prerequisiteTopicId: "topic-1" },
  { topicId: "topic-4", prerequisiteTopicId: "topic-1" },
  { topicId: "topic-5", prerequisiteTopicId: "topic-4" },
  { topicId: "topic-6", prerequisiteTopicId: "topic-3" },
  { topicId: "topic-6", prerequisiteTopicId: "topic-5" },
  { topicId: "topic-7", prerequisiteTopicId: "topic-1" },
  { topicId: "topic-7", prerequisiteTopicId: "topic-3" },
  { topicId: "topic-8", prerequisiteTopicId: "topic-4" },
  { topicId: "topic-9", prerequisiteTopicId: "topic-1" },
  { topicId: "topic-10", prerequisiteTopicId: "topic-4" },
  { topicId: "topic-12", prerequisiteTopicId: "topic-11" },
  { topicId: "topic-14", prerequisiteTopicId: "topic-13" },
  { topicId: "topic-15", prerequisiteTopicId: "topic-1" },
  { topicId: "topic-16", prerequisiteTopicId: "topic-1" },
  { topicId: "topic-17", prerequisiteTopicId: "topic-1" },
  { topicId: "topic-18", prerequisiteTopicId: "topic-4" },
  { topicId: "topic-19", prerequisiteTopicId: "topic-1" },
  { topicId: "topic-20", prerequisiteTopicId: "topic-13" },
  { topicId: "topic-20", prerequisiteTopicId: "topic-17" },
  { topicId: "topic-21", prerequisiteTopicId: "topic-8" },
  { topicId: "topic-21", prerequisiteTopicId: "topic-20" },
  { topicId: "topic-22", prerequisiteTopicId: "topic-2" },
  { topicId: "topic-22", prerequisiteTopicId: "topic-20" },
  { topicId: "topic-23", prerequisiteTopicId: "topic-13" },
  { topicId: "topic-23", prerequisiteTopicId: "topic-17" },
  { topicId: "topic-24", prerequisiteTopicId: "topic-23" },
  { topicId: "topic-25", prerequisiteTopicId: "topic-13" },
];

export const QUESTION_RECOMMENDATIONS: Readonly<Record<number, QuestionRecommendation>> = {
  1044: {
    leetcodeId: 1044,
    prerequisiteTopicIds: ["topic-8"],
    recommendedAfterPracticeNumber: 100,
    studyNote: "Return after binary search",
  },
};

export function getTopicRegion(topicNumber: number): RegionName {
  const region = TOPIC_REGIONS[topicNumber];
  if (!region) {
    throw new Error(`Missing roadmap region metadata for topic #${topicNumber}.`);
  }
  return region;
}

export function getPrerequisiteTopicIds(
  topicId: string,
  edges: readonly PrerequisiteEdge[] = PREREQUISITE_EDGES,
): string[] {
  return edges
    .filter((edge) => edge.topicId === topicId)
    .map((edge) => edge.prerequisiteTopicId);
}

export function getQuestionRecommendation(
  leetcodeId: number,
  recommendations: Readonly<Record<number, QuestionRecommendation>> = QUESTION_RECOMMENDATIONS,
): QuestionRecommendation | null {
  return recommendations[leetcodeId] ?? null;
}
