import ELK from "elkjs/lib/elk.bundled.js";
import type { Node } from "@xyflow/react";
import type { TopicDetail } from "@/lib/curriculum/types";

export const TOPIC_NODE_WIDTH = 280;
export const TOPIC_NODE_HEIGHT = 132;

export interface TopicNodeData extends Record<string, unknown> {
  topic: TopicDetail;
  isRecommended: boolean;
}

export type TopicFlowNode = Node<TopicNodeData, "topic">;

const elk = new ELK();

export async function layoutTopicNodes(
  topics: TopicDetail[],
  recommendedTopicId?: string,
): Promise<TopicFlowNode[]> {
  const layoutGraph = await elk.layout({
    id: "depth-roadmap",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.spacing.nodeNode": "64",
      "elk.layered.spacing.nodeNodeBetweenLayers": "96",
      "elk.padding": "[top=48,left=48,bottom=48,right=48]",
    },
    children: topics.map((topic) => ({
      id: topic.id,
      width: TOPIC_NODE_WIDTH,
      height: TOPIC_NODE_HEIGHT,
    })),
    edges: [],
  });

  const positionsById = new Map<string, { x: number; y: number }>();
  for (const child of layoutGraph.children ?? []) {
    positionsById.set(child.id, {
      x: child.x ?? 0,
      y: child.y ?? 0,
    });
  }

  return topics.map((topic) => ({
    id: topic.id,
    type: "topic",
    position: positionsById.get(topic.id) ?? { x: 0, y: 0 },
    ariaLabel: `${topic.title} topic, ${topic.questionCount} problems`,
    data: {
      topic,
      isRecommended: topic.id === recommendedTopicId,
    },
  }));
}
