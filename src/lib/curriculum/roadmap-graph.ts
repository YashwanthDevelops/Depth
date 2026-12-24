import type { PrerequisiteEdge, RegionName } from "./types";

const TOPIC_REGIONS: Record<number, RegionName> = {
  1: "Foundations",
};

export const PREREQUISITE_EDGES: readonly PrerequisiteEdge[] = [];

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
