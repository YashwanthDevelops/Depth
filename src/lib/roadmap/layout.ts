import ELK, { type ElkNode } from "elkjs/lib/elk.bundled.js";
import {
  Position,
  type Edge,
  type XYPosition,
  type Node,
} from "@xyflow/react";
import {
  buildTopicInternalPath,
  type InternalPathStep,
  type TopicInternalPath,
} from "@/lib/curriculum/internal-paths";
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
import type { NodeCounts } from "./progress";

export const TOPIC_NODE_WIDTH = 200;
export const TOPIC_NODE_HEIGHT = 100;
export const STUDY_STEP_NODE_WIDTH = TOPIC_NODE_WIDTH;
export const STUDY_STEP_NODE_HEIGHT = 120;
export const SUBTOPIC_INDENT = 20;
export const SUBTOPIC_NODE_WIDTH = 200;
export const SUBTOPIC_NODE_HEIGHT = 68;
export const SUBTOPIC_BRANCH_TOP_GAP = 24;
export const SUBTOPIC_VERTICAL_GAP = 10;
export const EXPANDED_BRANCH_WIDTH = Math.max(
  TOPIC_NODE_WIDTH,
  SUBTOPIC_INDENT + SUBTOPIC_NODE_WIDTH,
);
export const STUDY_PATH_COLUMNS = 6;
export const STUDY_PATH_COL_GAP = 68;
export const STUDY_PATH_ROW_GAP = 68;
export const STUDY_PATH_PADDING = 36;
export const CONNECTOR_BORDER_RADIUS = 12;
export const CONNECTOR_OFFSET = 20;

export const ROADMAP_HANDLE_IDS = {
  branchOut: "branch-out",
  branchIn: "branch-in",
  studyIn: "study-in",
  studyOut: "study-out",
} as const;

export type RoadmapViewMode = "dependency" | "study-path";
export type TopicTraceState = "idle" | "active" | "prerequisite" | "dimmed";
export type StudyStepTraceState = "idle" | "active" | "neighbor" | "dimmed";
export type SubtopicTraceState = "idle" | "active" | "sibling" | "dimmed";
export type PrerequisiteDepth = "direct" | "transitive" | null;
export type EdgeTraceState = "idle" | "traced" | "dimmed";
export type EdgeProgressState = "unvisited" | "in-progress" | "completed";
export type ExpansionNodeRole = "active" | "direct-prerequisite" | "unrelated" | null;
export type RoadmapEdgeKind =
  | "prerequisite"
  | "study-path"
  | "subtopic-branch"
  | "internal-study-path";

export interface RegionNodeData extends Record<string, unknown> {
  region: RegionName;
  slug: string;
  topicCount: number;
  width: number;
  height: number;
  expansionMuted?: boolean;
}

interface NodeProgressOverlayData extends Record<string, unknown> {
  counts?: NodeCounts;
  animateRingEntry?: boolean;
  pulseComplete?: boolean;
}

interface RecommendedNodeData extends NodeProgressOverlayData {
  nextPracticeNumber?: number;
}

export interface TopicNodeData extends RecommendedNodeData {
  ports: { id: string; top: number; outgoing: boolean }[];
  topic: TopicDetail;
  isRecommended: boolean;
  isExpanded: boolean;
  hasInternalStudyPath: boolean;
  traceState: TopicTraceState;
  prerequisiteDepth: PrerequisiteDepth;
  expansionRole?: ExpansionNodeRole;
}

export interface StudyStepNodeData extends RecommendedNodeData {
  step: StudyPathStep;
  isRecommended: boolean;
  isExpanded: boolean;
  subtopicCount: number;
  hasInternalStudyPath: boolean;
  traceState: StudyStepTraceState;
  dependencyLabels: string[];
  expansionRole?: ExpansionNodeRole;
}

export interface SubtopicNodeData extends NodeProgressOverlayData {
  step: InternalPathStep;
  parentNodeId: string;
  isMultiStep: boolean;
  isRecommended?: boolean;
  traceState: SubtopicTraceState;
}

export interface RoadmapEdgeData extends Record<string, unknown> {
  traceState: EdgeTraceState;
  traceKey?: string | null;
  progressState?: EdgeProgressState;
  isSelectedPath?: boolean;
  expansionMuted?: boolean;
  edgeKind: RoadmapEdgeKind;
  route?: XYPosition[];
}

export type RegionFlowNode = Node<RegionNodeData, "region">;
export type TopicFlowNode = Node<TopicNodeData, "topic">;
export type StudyStepFlowNode = Node<StudyStepNodeData, "studyStep">;
export type SubtopicFlowNode = Node<SubtopicNodeData, "subtopic">;
export type RoadmapFlowNode =
  | RegionFlowNode
  | TopicFlowNode
  | StudyStepFlowNode
  | SubtopicFlowNode;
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

export function isSubtopicFlowNode(node: RoadmapFlowNode): node is SubtopicFlowNode {
  return node.type === "subtopic";
}

function computeExpandedBranchHeight(parentHeight: number, stepCount: number): number {
  if (stepCount <= 0) {
    return parentHeight;
  }
  return (
    parentHeight +
    SUBTOPIC_BRANCH_TOP_GAP +
    stepCount * SUBTOPIC_NODE_HEIGHT +
    Math.max(0, stepCount - 1) * SUBTOPIC_VERTICAL_GAP
  );
}

function createRoadmapEdge(
  id: string,
  source: string,
  target: string,
  edgeKind: RoadmapEdgeKind,
  options?: {
    sourceHandle?: string;
    targetHandle?: string;
    route?: XYPosition[];
    borderRadius?: number;
    offset?: number;
  },
): RoadmapFlowEdge {
  return {
    id,
    type: "smoothstep",
    source,
    target,
    ...(options?.sourceHandle ? { sourceHandle: options.sourceHandle } : {}),
    ...(options?.targetHandle ? { targetHandle: options.targetHandle } : {}),
    selectable: false,
    focusable: false,
    pathOptions: {
      borderRadius: options?.borderRadius ?? CONNECTOR_BORDER_RADIUS,
      offset: options?.offset ?? CONNECTOR_OFFSET,
    },
    data: {
      traceState: "idle",
      edgeKind,
      route: options?.route,
    },
  };
}

function buildExpandedSubtopicElements(
  internalPath: TopicInternalPath,
  topicTitle: string,
  parentPosition: { x: number; y: number },
  parentHeight: number,
): { nodes: SubtopicFlowNode[]; edges: RoadmapFlowEdge[] } {
  const nodes: SubtopicFlowNode[] = internalPath.steps.map((step, index) => {
    const x = parentPosition.x + SUBTOPIC_INDENT;
    const y =
      parentPosition.y +
      parentHeight +
      SUBTOPIC_BRANCH_TOP_GAP +
      index * (SUBTOPIC_NODE_HEIGHT + SUBTOPIC_VERTICAL_GAP);

    const problemLabel = step.questionCount === 1 ? "1 problem" : `${step.questionCount} problems`;
    const studyOrderSuffix = internalPath.isMultiStep
      ? ", suggested study order, non-blocking"
      : "";

    return {
      id: step.id,
      type: "subtopic",
      position: { x, y },
      initialWidth: SUBTOPIC_NODE_WIDTH,
      initialHeight: SUBTOPIC_NODE_HEIGHT,
      sourcePosition: Position.Bottom,
      targetPosition: Position.Left,
      zIndex: 2,
      ariaLabel: `${topicTitle} subtopic ${step.order} of ${step.totalSteps}: ${step.title}, ${step.practiceRangeLabel}, ${problemLabel}${studyOrderSuffix}`,
      data: {
        step,
        parentNodeId: internalPath.parentNodeId,
        isMultiStep: internalPath.isMultiStep,
        traceState: "idle",
      },
    };
  });

  const branchEdges = internalPath.branchEdges.map((edge) =>
    createRoadmapEdge(edge.id, edge.sourceId, edge.targetId, "subtopic-branch", {
      sourceHandle: ROADMAP_HANDLE_IDS.branchOut,
      targetHandle: ROADMAP_HANDLE_IDS.branchIn,
      borderRadius: 8,
      offset: 6,
    }),
  );

  const internalStudyEdges = internalPath.studyPathEdges.map((edge) =>
    createRoadmapEdge(edge.id, edge.sourceId, edge.targetId, "internal-study-path", {
      sourceHandle: ROADMAP_HANDLE_IDS.studyOut,
      targetHandle: ROADMAP_HANDLE_IDS.studyIn,
      borderRadius: 6,
      offset: 4,
    }),
  );

  return {
    nodes,
    edges: [...branchEdges, ...internalStudyEdges],
  };
}

const elk = new ELK();

export async function layoutDependencyRoadmap(
  topics: TopicDetail[],
  prerequisiteEdges: readonly PrerequisiteEdge[],
  recommendedTopicId?: string,
  expandedTopicIds: ReadonlySet<string> = new Set(),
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

  const expandedPathsByTopicId = new Map<string, TopicInternalPath>();
  for (const topic of topics) {
    if (expandedTopicIds.has(topic.id)) {
      expandedPathsByTopicId.set(topic.id, buildTopicInternalPath(topic));
    }
  }

  const activeRegions = ROADMAP_REGIONS.map((region) => ({
    region,
    slug: getRegionSlug(region),
    id: `region-${getRegionSlug(region)}`,
    topics: topicsByRegion.get(region) ?? [],
  })).filter((entry) => entry.topics.length > 0);

  const validEdges = prerequisiteEdges
    .filter((edge) => topicIds.has(edge.prerequisiteTopicId) && topicIds.has(edge.topicId))
    .map((edge) => {
      const id = getPrerequisiteEdgeId(edge);
      return { ...edge, id, sourceHandle: id + "-out", targetHandle: id + "-in" };
    });

  const edgeSpacing = {
    "elk.spacing.edgeEdge": "16",
    "elk.layered.spacing.edgeEdgeBetweenLayers": "16",
    "elk.layered.spacing.edgeNodeBetweenLayers": "24",
  };
  const layoutGraph: ElkNode = await elk.layout({
    id: "depth-roadmap",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.edgeRouting": "ORTHOGONAL",
      ...edgeSpacing,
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
        "elk.spacing.edgeNode": "20",
        ...edgeSpacing,
        "elk.layered.spacing.nodeNodeBetweenLayers": "72",
      },
      children: entry.topics.map((topic) => {
        const expandedPath = expandedPathsByTopicId.get(topic.id);
        const width = expandedPath ? EXPANDED_BRANCH_WIDTH : TOPIC_NODE_WIDTH;
        // Keep ports on the topic even when ELK reserves space for its entire branch.
        const ports = (outgoing: boolean) => {
          const incident = validEdges.filter(edge =>
            (outgoing ? edge.prerequisiteTopicId : edge.topicId) === topic.id);
          const portPadding = 10;
          const usableSpan = TOPIC_NODE_HEIGHT - portPadding * 2;
          const step = incident.length > 1
            ? Math.min(16, usableSpan / (incident.length - 1))
            : 0;
          return incident.map((edge, index) => ({
            id: outgoing ? edge.sourceHandle : edge.targetHandle,
            x: outgoing ? width : 0,
            y: TOPIC_NODE_HEIGHT / 2 + (index - (incident.length - 1) / 2) * step,
            width: 0,
            height: 0,
            layoutOptions: { "elk.port.side": outgoing ? "EAST" : "WEST" },
          }));
        };
        return {
          layoutOptions: { "elk.portConstraints": "FIXED_POS" },
          ports: [...ports(true), ...ports(false)],
          id: topic.id,
          width,
          height: expandedPath
            ? computeExpandedBranchHeight(TOPIC_NODE_HEIGHT, expandedPath.steps.length)
            : TOPIC_NODE_HEIGHT,
        };
      }),
    })),
    edges: validEdges.map((edge) => ({
      id: edge.id,
      sources: [edge.sourceHandle],
      targets: [edge.targetHandle],
    })),
  });

  const regionNodes: RegionFlowNode[] = [];
  const topicPorts = new Map<string, TopicNodeData["ports"]>();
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
      topicPorts.set(topicChild.id, (topicChild.ports ?? []).map(port => ({
        id: port.id,
        top: port.y!,
        outgoing: port.x === topicChild.width,
      })));
      topicPositions.set(topicChild.id, {
        x: regionX + (topicChild.x ?? 0),
        y: regionY + (topicChild.y ?? 0),
      });
    }
  }

  // Interleave each expanded topic's subtopics immediately after its parent topic
  // so keyboard Tab navigation moves directly from a topic into its own subtopics.
  const orderedTopicAndSubtopicNodes: Array<TopicFlowNode | SubtopicFlowNode> = [];
  const subtopicEdges: RoadmapFlowEdge[] = [];

  for (const topic of topics) {
    const position = topicPositions.get(topic.id) ?? { x: 0, y: 0 };
    const isRecommended = topic.id === recommendedTopicId;
    const expandedPath = expandedPathsByTopicId.get(topic.id);
    const isExpanded = Boolean(expandedPath);
    const recommendedSuffix = isRecommended ? ", recommended next" : "";
    const expandedSuffix = isExpanded ? ", expanded" : "";

    orderedTopicAndSubtopicNodes.push({
      id: topic.id,
      type: "topic",
      position,
      initialWidth: TOPIC_NODE_WIDTH,
      initialHeight: TOPIC_NODE_HEIGHT,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      zIndex: 1,
      ariaLabel: `${topic.title} topic in ${topic.region}, ${topic.questionCount} problems${recommendedSuffix}${expandedSuffix}`,
      data: {
        topic,
        ports: topicPorts.get(topic.id) ?? [],
        isRecommended,
        isExpanded,
        hasInternalStudyPath: topic.subtopics.length > 1,
        traceState: "idle",
        prerequisiteDepth: null,
      },
    });

    if (expandedPath) {
      const elements = buildExpandedSubtopicElements(
        expandedPath,
        topic.title,
        position,
        TOPIC_NODE_HEIGHT,
      );
      orderedTopicAndSubtopicNodes.push(...elements.nodes);
      subtopicEdges.push(...elements.edges);
    }
  }

  const prerequisiteFlowEdges = validEdges.map((edge) => {
    const { id, sourceHandle, targetHandle } = edge;
    const routed = layoutGraph.edges?.find(e => e.id === id);
    const section = routed?.sections?.[0];
    const origin = regionNodes.find(node => node.id === routed?.container)?.position ?? { x: 0, y: 0 };
    if (!section) throw new Error("Missing prerequisite route " + id);
    const source = topicPositions.get(edge.prerequisiteTopicId)!;
    const target = topicPositions.get(edge.topicId)!;
    const route = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]
      .map(point => ({ x: point.x + origin.x, y: point.y + origin.y }));
    route[0].x = source.x + TOPIC_NODE_WIDTH;
    route[route.length - 1].x = target.x;
    return createRoadmapEdge(id, edge.prerequisiteTopicId, edge.topicId, "prerequisite", {
      sourceHandle,
      targetHandle,
      route,
    });
  });

  return {
    nodes: [...regionNodes, ...orderedTopicAndSubtopicNodes],
    edges: [...prerequisiteFlowEdges, ...subtopicEdges],
  };
}

/**
 * Deterministic 6-column serpentine layout for the 26-step linear study sequence.
 * ELK's layered algorithm stretches a 26-node linear chain into 26 columns; wrapping
 * into alternating rows preserves reading legibility, zero crossings, and ~16:9 framing.
 * When steps are expanded, their serpentine row grows dynamically so subsequent rows
 * shift cleanly downward without overlap, and expanded row-turn steps route their
 * outgoing connector around the outer margin so it never cuts across subtopics.
 */
export function layoutStudyPathRoadmap(
  studyPath: StudyPath,
  recommendedStepId?: string,
  allTopics?: readonly TopicDetail[],
  expandedTopicIds: ReadonlySet<string> = new Set(),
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
  const rowCount = Math.ceil(totalSteps / STUDY_PATH_COLUMNS);
  const internalPathByStepId = new Map<string, TopicInternalPath>();
  const rowHeights = new Array<number>(rowCount).fill(STUDY_STEP_NODE_HEIGHT);

  studyPath.steps.forEach((step, index) => {
    const internalPath = buildTopicInternalPath(step.topic, step.questions, step.id);
    internalPathByStepId.set(step.id, internalPath);

    if (expandedTopicIds.has(step.topicId)) {
      const row = Math.floor(index / STUDY_PATH_COLUMNS);
      const branchHeight = computeExpandedBranchHeight(
        STUDY_STEP_NODE_HEIGHT,
        internalPath.steps.length,
      );
      if (branchHeight > rowHeights[row]) {
        rowHeights[row] = branchHeight;
      }
    }
  });

  const rowYOffsets: number[] = [];
  let currentY = STUDY_PATH_PADDING;
  for (let row = 0; row < rowCount; row += 1) {
    rowYOffsets.push(currentY);
    currentY += rowHeights[row] + STUDY_PATH_ROW_GAP;
  }

  const orderedStepAndSubtopicNodes: Array<StudyStepFlowNode | SubtopicFlowNode> = [];
  const subtopicEdges: RoadmapFlowEdge[] = [];
  const turnRoutes = new Map<string, XYPosition[]>();

  studyPath.steps.forEach((step, index) => {
    const row = Math.floor(index / STUDY_PATH_COLUMNS);
    const isLeftToRight = row % 2 === 0;
    const colInRow = index % STUDY_PATH_COLUMNS;
    const col = isLeftToRight ? colInRow : STUDY_PATH_COLUMNS - 1 - colInRow;

    const x = STUDY_PATH_PADDING + col * (STUDY_STEP_NODE_WIDTH + STUDY_PATH_COL_GAP);
    const y = rowYOffsets[row] ?? STUDY_PATH_PADDING;

    const isRecommended = step.id === recommendedStepId;
    const internalPath = internalPathByStepId.get(step.id)!;
    const isExpanded = expandedTopicIds.has(step.topicId);
    const isRowTurn = index < totalSteps - 1 && colInRow === STUDY_PATH_COLUMNS - 1;

    const targetPosition =
      index === 0
        ? Position.Left
        : colInRow === 0
          ? Position.Top
          : isLeftToRight
            ? Position.Left
            : Position.Right;

    // When a serpentine turn step is expanded, route the outgoing study-path connector
    // from its outer lateral edge around its subtopic stack rather than straight through it.
    let sourcePosition: Position;
    if (index === totalSteps - 1) {
      sourcePosition = isLeftToRight ? Position.Right : Position.Left;
    } else if (isRowTurn) {
      if (isExpanded) {
        const startX = isLeftToRight ? x + STUDY_STEP_NODE_WIDTH : x;
        const startY = y + STUDY_STEP_NODE_HEIGHT / 2;
        const laneX = isLeftToRight
          ? x + EXPANDED_BRANCH_WIDTH + CONNECTOR_OFFSET
          : x - CONNECTOR_OFFSET;
        const nextY = rowYOffsets[row + 1];
        const laneY = nextY - STUDY_PATH_ROW_GAP / 2;
        const targetX = x + STUDY_STEP_NODE_WIDTH / 2;
        turnRoutes.set(step.id, [
          { x: startX, y: startY },
          { x: laneX, y: startY },
          { x: laneX, y: laneY },
          { x: targetX, y: laneY },
          { x: targetX, y: nextY },
        ]);
        sourcePosition = isLeftToRight ? Position.Right : Position.Left;
      } else {
        sourcePosition = Position.Bottom;
      }
    } else {
      sourcePosition = isLeftToRight ? Position.Right : Position.Left;
    }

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
    const expandedSuffix = isExpanded ? ", expanded" : "";

    orderedStepAndSubtopicNodes.push({
      id: step.id,
      type: "studyStep",
      position: { x, y },
      initialWidth: STUDY_STEP_NODE_WIDTH,
      initialHeight: STUDY_STEP_NODE_HEIGHT,
      sourcePosition,
      targetPosition,
      zIndex: 1,
      ariaLabel: `Step ${step.stepNumber}, ${titlePrefix}, ${rangeLabel}, ${step.topic.region}${dependencySuffix}${recommendedSuffix}${expandedSuffix}`,
      data: {
        step,
        isRecommended,
        isExpanded,
        subtopicCount: internalPath.steps.length,
        hasInternalStudyPath: internalPath.isMultiStep,
        traceState: "idle",
        dependencyLabels,
      },
    });

    if (isExpanded) {
      const elements = buildExpandedSubtopicElements(
        internalPath,
        step.topic.title,
        { x, y },
        STUDY_STEP_NODE_HEIGHT,
      );
      orderedStepAndSubtopicNodes.push(...elements.nodes);
      subtopicEdges.push(...elements.edges);
    }
  });

  const studyPathFlowEdges = studyPath.edges.map((edge) => {
    return createRoadmapEdge(edge.id, edge.fromStepId, edge.toStepId, "study-path", {
      route: turnRoutes.get(edge.fromStepId),
    });
  });

  return {
    nodes: orderedStepAndSubtopicNodes,
    edges: [...studyPathFlowEdges, ...subtopicEdges],
  };
}
