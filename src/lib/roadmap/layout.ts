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
import type { StudyPath, StudyPathStep } from "@/lib/curriculum/study-path";
import type {
  PrerequisiteEdge,
  RegionName,
  TopicDetail,
} from "@/lib/curriculum/types";

export const TOPIC_NODE_WIDTH = 280;
export const TOPIC_NODE_HEIGHT = 156;
export const STUDY_STEP_NODE_WIDTH = TOPIC_NODE_WIDTH;
export const STUDY_STEP_NODE_HEIGHT = 188;
export const STUDY_PATH_COLUMNS = 6;
export const STUDY_PATH_COL_GAP = 68;
export const STUDY_PATH_ROW_GAP = 68;
export const STUDY_PATH_PADDING = 36;
export const CONNECTOR_BORDER_RADIUS = 12;
export const CONNECTOR_OFFSET = 20;

export type RoadmapViewMode = "dependency" | "study-path";
export type TopicTraceState = "idle" | "active" | "prerequisite" | "dimmed";
export type StudyStepTraceState = "idle" | "active" | "neighbor" | "dimmed";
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

export interface StudyStepNodeData extends Record<string, unknown> {
  step: StudyPathStep;
  isRecommended: boolean;
  traceState: StudyStepTraceState;
  dependencyLabels: string[];
}

export interface RoadmapEdgeData extends Record<string, unknown> {
  traceState: EdgeTraceState;
}

export type RegionFlowNode = Node<RegionNodeData, "region">;
export type TopicFlowNode = Node<TopicNodeData, "topic">;
export type StudyStepFlowNode = Node<StudyStepNodeData, "studyStep">;
export type RoadmapFlowNode = RegionFlowNode | TopicFlowNode | StudyStepFlowNode;
export type RoadmapFlowEdge = Edge<RoadmapEdgeData, "smoothstep"> & {
  pathOptions?: {
    borderRadius?: number;
    offset?: number;
  };
};

export interface RoadmapLayoutResult {
  nodes: RoadmapFlowNode[];
  edges: RoadmapFlowEdge[];
}

export function isTopicFlowNode(node: RoadmapFlowNode): node is TopicFlowNode {
  return node.type === "topic";
}

export function isStudyStepFlowNode(node: RoadmapFlowNode): node is StudyStepFlowNode {
  return node.type === "studyStep";
}

function createRoadmapEdge(
  id: string,
  source: string,
  target: string,
): RoadmapFlowEdge {
  return {
    id,
    type: "smoothstep",
    source,
    target,
    selectable: false,
    focusable: false,
    pathOptions: {
      borderRadius: CONNECTOR_BORDER_RADIUS,
      offset: CONNECTOR_OFFSET,
    },
    data: {
      traceState: "idle",
    },
  };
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

  const topicNodes: TopicFlowNode[] = topics.map((topic) => {
    const isRecommended = topic.id === recommendedTopicId;
    const recommendedSuffix = isRecommended ? ", recommended next" : "";

    return {
      id: topic.id,
      type: "topic",
      position: topicPositions.get(topic.id) ?? { x: 0, y: 0 },
      initialWidth: TOPIC_NODE_WIDTH,
      initialHeight: TOPIC_NODE_HEIGHT,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      zIndex: 1,
      ariaLabel: `${topic.title} topic in ${topic.region}, ${topic.questionCount} problems${recommendedSuffix}`,
      data: {
        topic,
        isRecommended,
        traceState: "idle",
        prerequisiteDepth: null,
      },
    };
  });

  const edges: RoadmapFlowEdge[] = validEdges.map((edge) =>
    createRoadmapEdge(getPrerequisiteEdgeId(edge), edge.prerequisiteTopicId, edge.topicId),
  );

  return {
    nodes: [...regionNodes, ...topicNodes],
    edges,
  };
}

/**
 * Deterministic 6-column serpentine layout for the 26-step linear study sequence.
 * ELK's layered algorithm stretches a 26-node linear chain into 26 columns; wrapping
 * into alternating rows preserves reading legibility, zero crossings, and ~16:9 framing.
 */
export function layoutStudyPathRoadmap(
  studyPath: StudyPath,
  recommendedStepId?: string,
  allTopics?: readonly TopicDetail[],
): RoadmapLayoutResult {
  const topicTitleById = new Map<string, string>();
  for (const step of studyPath.steps) {
    topicTitleById.set(step.topicId, step.topic.title);
  }
  if (allTopics) {
    for (const topic of allTopics) {
      topicTitleById.set(topic.id, topic.title);
    }
  }

  const totalSteps = studyPath.steps.length;

  const nodes: StudyStepFlowNode[] = studyPath.steps.map((step, index) => {
    const row = Math.floor(index / STUDY_PATH_COLUMNS);
    const isLeftToRight = row % 2 === 0;
    const colInRow = index % STUDY_PATH_COLUMNS;
    const col = isLeftToRight ? colInRow : STUDY_PATH_COLUMNS - 1 - colInRow;

    const x = STUDY_PATH_PADDING + col * (STUDY_STEP_NODE_WIDTH + STUDY_PATH_COL_GAP);
    const y = STUDY_PATH_PADDING + row * (STUDY_STEP_NODE_HEIGHT + STUDY_PATH_ROW_GAP);

    const targetPosition =
      index === 0
        ? Position.Left
        : colInRow === 0
          ? Position.Top
          : isLeftToRight
            ? Position.Left
            : Position.Right;

    const sourcePosition =
      index === totalSteps - 1
        ? isLeftToRight
          ? Position.Right
          : Position.Left
        : colInRow === STUDY_PATH_COLUMNS - 1
          ? Position.Bottom
          : isLeftToRight
            ? Position.Right
            : Position.Left;

    const isRecommended = step.id === recommendedStepId;
    const dependencyLabels = (step.returnRecommendation?.prerequisiteTopicIds ?? [])
      .map((topicId) => topicTitleById.get(topicId))
      .filter((title): title is string => Boolean(title));

    const rangeLabel =
      step.startPracticeNumber === step.endPracticeNumber
        ? `problem ${step.startPracticeNumber}`
        : `problems ${step.startPracticeNumber} to ${step.endPracticeNumber}`;
    const titlePrefix = step.isReturnVisit ? `Return to ${step.topic.title}` : step.topic.title;
    const dependencySuffix =
      step.returnRecommendation && dependencyLabels.length > 0
        ? `, after problem ${step.returnRecommendation.recommendedAfterPracticeNumber} ${dependencyLabels.join(", ")}`
        : "";
    const recommendedSuffix = isRecommended ? ", recommended next" : "";

    return {
      id: step.id,
      type: "studyStep",
      position: { x, y },
      initialWidth: STUDY_STEP_NODE_WIDTH,
      initialHeight: STUDY_STEP_NODE_HEIGHT,
      sourcePosition,
      targetPosition,
      zIndex: 1,
      ariaLabel: `Step ${step.stepNumber}, ${titlePrefix}, ${rangeLabel}, ${step.topic.region}${dependencySuffix}${recommendedSuffix}`,
      data: {
        step,
        isRecommended,
        traceState: "idle",
        dependencyLabels,
      },
    };
  });

  const edges: RoadmapFlowEdge[] = studyPath.edges.map((edge) =>
    createRoadmapEdge(edge.id, edge.fromStepId, edge.toStepId),
  );

  return {
    nodes,
    edges,
  };
}
