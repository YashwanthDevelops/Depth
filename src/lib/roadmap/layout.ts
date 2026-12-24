import ELK from "elkjs/lib/elk.bundled.js";
import {
  Position,
  type Edge,
  type Node,
} from "@xyflow/react";
import {
  getPrerequisiteEdgeId,
  getRegionSlug,
  ROADMAP_REGIONS,
} from "@/lib/curriculum/roadmap-graph";
import type {
  PrerequisiteEdge,
  RegionName,
  TopicDetail,
} from "@/lib/curriculum/types";

export const TOPIC_NODE_WIDTH = 280;
export const TOPIC_NODE_HEIGHT = 156;
export const CONNECTOR_BORDER_RADIUS = 12;
export const CONNECTOR_OFFSET = 20;

export type TopicTraceState = "idle" | "active" | "prerequisite" | "dimmed";
export type PrerequisiteDepth = "direct" | "transitive" | null;
export type EdgeTraceState = "idle" | "traced" | "dimmed";

export interface RegionNodeData extends Record<string, unknown> {
  region: RegionName;
  slug: string;
  topicCount: number;
  width: number;
  height: number;
}

export interface TopicNodeData extends Record<string, unknown> {
  topic: TopicDetail;
  isRecommended: boolean;
  traceState: TopicTraceState;
  prerequisiteDepth: PrerequisiteDepth;
}

export interface DependencyEdgeData extends Record<string, unknown> {
  prerequisiteTopicId: string;
  topicId: string;
  traceState: EdgeTraceState;
}

export type RegionFlowNode = Node<RegionNodeData, "region">;
export type TopicFlowNode = Node<TopicNodeData, "topic">;
export type RoadmapFlowNode = RegionFlowNode | TopicFlowNode;
export type DependencyFlowEdge = Edge<DependencyEdgeData, "smoothstep"> & {
  pathOptions?: {
    borderRadius?: number;
    offset?: number;
  };
};

export interface RoadmapLayoutResult {
  nodes: RoadmapFlowNode[];
  edges: DependencyFlowEdge[];
}

export function isTopicFlowNode(node: RoadmapFlowNode): node is TopicFlowNode {
  return node.type === "topic";
}

const elk = new ELK();

export async function layoutDependencyRoadmap(
  topics: TopicDetail[],
  prerequisiteEdges: readonly PrerequisiteEdge[],
  recommendedTopicId?: string,
): Promise<RoadmapLayoutResult> {
  const topicIds = new Set(topics.map((topic) => topic.id));
  const topicsByRegion = new Map<RegionName, TopicDetail[]>();

  for (const region of ROADMAP_REGIONS) {
    topicsByRegion.set(region, []);
  }
  for (const topic of topics) {
    const group = topicsByRegion.get(topic.region);
    if (group) {
      group.push(topic);
    }
  }

  const activeRegions = ROADMAP_REGIONS.map((region) => ({
    region,
    slug: getRegionSlug(region),
    id: `region-${getRegionSlug(region)}`,
    topics: topicsByRegion.get(region) ?? [],
  })).filter((entry) => entry.topics.length > 0);

  const validEdges = prerequisiteEdges.filter(
    (edge) => topicIds.has(edge.prerequisiteTopicId) && topicIds.has(edge.topicId),
  );

  const layoutGraph = await elk.layout({
    id: "depth-roadmap",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.spacing.nodeNode": "48",
      "elk.layered.spacing.nodeNodeBetweenLayers": "88",
      "elk.spacing.componentComponent": "64",
      "elk.padding": "[top=36,left=36,bottom=36,right=36]",
    },
    children: activeRegions.map((entry) => ({
      id: entry.id,
      layoutOptions: {
        "elk.padding": "[top=60,left=28,bottom=28,right=28]",
        "elk.spacing.nodeNode": "36",
        "elk.layered.spacing.nodeNodeBetweenLayers": "72",
      },
      children: entry.topics.map((topic) => ({
        id: topic.id,
        width: TOPIC_NODE_WIDTH,
        height: TOPIC_NODE_HEIGHT,
      })),
    })),
    edges: validEdges.map((edge) => ({
      id: getPrerequisiteEdgeId(edge),
      sources: [edge.prerequisiteTopicId],
      targets: [edge.topicId],
    })),
  });

  const regionNodes: RegionFlowNode[] = [];
  const topicPositions = new Map<string, { x: number; y: number }>();

  const regionMetaById = new Map(activeRegions.map((entry) => [entry.id, entry]));

  for (const regionChild of layoutGraph.children ?? []) {
    const meta = regionMetaById.get(regionChild.id);
    if (!meta) {
      continue;
    }

    const regionX = regionChild.x ?? 0;
    const regionY = regionChild.y ?? 0;
    const width = regionChild.width ?? TOPIC_NODE_WIDTH + 56;
    const height = regionChild.height ?? TOPIC_NODE_HEIGHT + 88;

    regionNodes.push({
      id: meta.id,
      type: "region",
      position: { x: regionX, y: regionY },
      initialWidth: width,
      initialHeight: height,
      selectable: false,
      focusable: false,
      draggable: false,
      connectable: false,
      zIndex: -1,
      style: {
        width,
        height,
        pointerEvents: "none",
      },
      data: {
        region: meta.region,
        slug: meta.slug,
        topicCount: meta.topics.length,
        width,
        height,
      },
    });

    for (const topicChild of regionChild.children ?? []) {
      topicPositions.set(topicChild.id, {
        x: regionX + (topicChild.x ?? 0),
        y: regionY + (topicChild.y ?? 0),
      });
    }
  }

  const topicNodes: TopicFlowNode[] = topics.map((topic) => ({
    id: topic.id,
    type: "topic",
    position: topicPositions.get(topic.id) ?? { x: 0, y: 0 },
    initialWidth: TOPIC_NODE_WIDTH,
    initialHeight: TOPIC_NODE_HEIGHT,
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    zIndex: 1,
    ariaLabel: `${topic.title} topic in ${topic.region}, ${topic.questionCount} problems`,
    data: {
      topic,
      isRecommended: topic.id === recommendedTopicId,
      traceState: "idle",
      prerequisiteDepth: null,
    },
  }));

  const edges: DependencyFlowEdge[] = validEdges.map((edge) => ({
    id: getPrerequisiteEdgeId(edge),
    type: "smoothstep",
    source: edge.prerequisiteTopicId,
    target: edge.topicId,
    selectable: false,
    focusable: false,
    pathOptions: {
      borderRadius: CONNECTOR_BORDER_RADIUS,
      offset: CONNECTOR_OFFSET,
    },
    data: {
      prerequisiteTopicId: edge.prerequisiteTopicId,
      topicId: edge.topicId,
      traceState: "idle",
    },
  }));

  return {
    nodes: [...regionNodes, ...topicNodes],
    edges,
  };
}
