import {
  isStudyStepFlowNode,
  isTopicFlowNode,
  STUDY_STEP_NODE_HEIGHT,
  STUDY_STEP_NODE_WIDTH,
  TOPIC_NODE_HEIGHT,
  TOPIC_NODE_WIDTH,
  type RoadmapFlowEdge,
  type RoadmapFlowNode,
  type RoadmapViewMode,
} from "@/lib/roadmap/layout";

export const MIN_ROADMAP_ZOOM = 0.15;
export const MAX_ROADMAP_ZOOM = 1.6;
export const INITIAL_OVERVIEW_ZOOM = 0.35;
export const SEMANTIC_ZOOM_DETAIL_THRESHOLD = 0.65;
export const INITIAL_FOCUS_MIN_ZOOM = 0.72;
export const DETAIL_FOCUS_ZOOM = 0.95;
export const ZOOM_STEP_FACTOR = 1.25;
export const KEYBOARD_PAN_STEP_PX = 160;
export const BUTTON_PAN_STEP_PX = 180;

export type SemanticZoomScale = "overview" | "detail";
export type PanDirection = "up" | "down" | "left" | "right";
export type NodeVisualStatus =
  | "unvisited"
  | "recommended"
  | "active"
  | "covered"
  | "mastered";

export interface CanvasViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface NodeVisualStateInput {
  totalCount: number;
  attemptedCount: number;
  independentCount: number;
  masteredCount: number;
  dueReviewCount: number;
  isRecommended: boolean;
}

export interface NodeVisualState {
  status: NodeVisualStatus;
  label: string;
  coverageRatio: number;
  independentRatio: number;
  masteredRatio: number;
  dueReviewCount: number;
  hasDueReviews: boolean;
}

export interface CurrentTopicTarget {
  id: string;
  topicId: string;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

const STATUS_LABELS: Record<NodeVisualStatus, string> = {
  unvisited: "Unvisited",
  recommended: "Recommended",
  active: "Active",
  covered: "Covered",
  mastered: "Mastered",
};

function clampRatio(numerator: number, denominator: number): number {
  if (denominator <= 0 || !Number.isFinite(numerator) || !Number.isFinite(denominator)) {
    return 0;
  }
  return Math.min(1, Math.max(0, numerator / denominator));
}

function toCurrentTopicTarget(
  id: string,
  topicId: string,
  title: string,
  position: { x: number; y: number },
  width: number,
  height: number,
): CurrentTopicTarget {
  return {
    id,
    topicId,
    title,
    x: position.x,
    y: position.y,
    width,
    height,
    centerX: position.x + width / 2,
    centerY: position.y + height / 2,
  };
}

export function clampRoadmapZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) {
    return MIN_ROADMAP_ZOOM;
  }
  return Math.min(MAX_ROADMAP_ZOOM, Math.max(MIN_ROADMAP_ZOOM, zoom));
}

export function getSemanticZoomScale(zoom: number): SemanticZoomScale {
  return zoom >= SEMANTIC_ZOOM_DETAIL_THRESHOLD ? "detail" : "overview";
}

export function formatZoomPercent(zoom: number): string {
  return `${Math.round(clampRoadmapZoom(zoom) * 100)}%`;
}

export function areViewportsEqual(
  a: CanvasViewport | undefined,
  b: CanvasViewport | undefined,
): boolean {
  if (!a || !b) {
    return false;
  }
  return (
    Math.abs(a.x - b.x) < 0.05 &&
    Math.abs(a.y - b.y) < 0.05 &&
    Math.abs(a.zoom - b.zoom) < 0.0005
  );
}

export function computeSteppedZoom(
  currentZoom: number,
  direction: "in" | "out",
  factor: number = ZOOM_STEP_FACTOR,
): number {
  const safeCurrent = clampRoadmapZoom(currentZoom);
  const next = direction === "in" ? safeCurrent * factor : safeCurrent / factor;
  return clampRoadmapZoom(Number(next.toFixed(4)));
}

export function computePannedViewport(
  viewport: CanvasViewport,
  direction: PanDirection,
  stepPx: number = KEYBOARD_PAN_STEP_PX,
): CanvasViewport {
  const delta = Math.abs(stepPx);
  switch (direction) {
    case "left":
      return { ...viewport, x: viewport.x + delta };
    case "right":
      return { ...viewport, x: viewport.x - delta };
    case "up":
      return { ...viewport, y: viewport.y + delta };
    case "down":
      return { ...viewport, y: viewport.y - delta };
  }
}

export function deriveNodeVisualState(input: NodeVisualStateInput): NodeVisualState {
  const safeTotal = Math.max(0, input.totalCount);
  const safeAttempted = Math.max(0, input.attemptedCount);
  const safeIndependent = Math.max(0, input.independentCount);
  const safeMastered = Math.max(0, input.masteredCount);
  const safeDueReviews = Math.max(0, Math.floor(input.dueReviewCount));

  let status: NodeVisualStatus;
  if (safeTotal > 0 && safeMastered >= safeTotal) {
    status = "mastered";
  } else if (safeTotal > 0 && safeAttempted >= safeTotal) {
    status = "covered";
  } else if (safeAttempted > 0) {
    status = "active";
  } else if (input.isRecommended) {
    status = "recommended";
  } else {
    status = "unvisited";
  }

  return {
    status,
    label: STATUS_LABELS[status],
    coverageRatio: clampRatio(safeAttempted, safeTotal),
    independentRatio: clampRatio(safeIndependent, safeTotal),
    masteredRatio: clampRatio(safeMastered, safeTotal),
    dueReviewCount: safeDueReviews,
    hasDueReviews: safeDueReviews > 0,
  };
}

export function resolveCurrentTopicTargetNode(
  nodes: readonly RoadmapFlowNode[],
  options: {
    viewMode: RoadmapViewMode;
    selectedTopicId: string | null;
    selectedStepId?: string | null;
    recommendedTopicId: string | null;
    recommendedStepId: string | null;
  },
): CurrentTopicTarget | null {
  if (options.viewMode === "dependency") {
    const topicNodes = nodes.filter(isTopicFlowNode);
    if (topicNodes.length === 0) {
      return null;
    }

    const target =
      (options.selectedTopicId
        ? topicNodes.find((node) => node.data.topic.id === options.selectedTopicId)
        : undefined) ??
      (options.recommendedTopicId
        ? topicNodes.find((node) => node.data.topic.id === options.recommendedTopicId)
        : undefined) ??
      topicNodes[0];

    return toCurrentTopicTarget(
      target.id,
      target.data.topic.id,
      target.data.topic.title,
      target.position,
      target.initialWidth ?? TOPIC_NODE_WIDTH,
      target.initialHeight ?? TOPIC_NODE_HEIGHT,
    );
  }

  const stepNodes = nodes.filter(isStudyStepFlowNode);
  if (stepNodes.length === 0) {
    return null;
  }

  const matchingSelectedSteps = options.selectedTopicId
    ? stepNodes.filter((node) => node.data.step.topicId === options.selectedTopicId)
    : [];

  const target =
    (matchingSelectedSteps.length > 0
      ? (options.selectedStepId
          ? matchingSelectedSteps.find((node) => node.id === options.selectedStepId)
          : undefined) ??
        matchingSelectedSteps.find((node) => node.id === options.recommendedStepId) ??
        matchingSelectedSteps[0]
      : undefined) ??
    (options.recommendedStepId
      ? stepNodes.find((node) => node.id === options.recommendedStepId)
      : undefined) ??
    (options.recommendedTopicId
      ? stepNodes.find((node) => node.data.step.topicId === options.recommendedTopicId)
      : undefined) ??
    stepNodes[0];

  return toCurrentTopicTarget(
    target.id,
    target.data.step.topicId,
    target.data.step.topic.title,
    target.position,
    target.initialWidth ?? STUDY_STEP_NODE_WIDTH,
    target.initialHeight ?? STUDY_STEP_NODE_HEIGHT,
  );
}

const EMPTY_EXPANDED_TOPICS: ReadonlySet<string> = new Set();

export function resolveEffectiveExpandedTopicIds(
  expandedTopicIds: ReadonlySet<string>,
  zoomScale: SemanticZoomScale,
): ReadonlySet<string> {
  if (zoomScale === "overview" || expandedTopicIds.size === 0) {
    return EMPTY_EXPANDED_TOPICS;
  }
  return expandedTopicIds;
}

export interface InitialFocusViewportInput {
  nodes: readonly RoadmapFlowNode[];
  edges: readonly RoadmapFlowEdge[];
  target: CurrentTopicTarget | null;
  viewMode: RoadmapViewMode;
  canvasSize: { width: number; height: number };
}

export function computeInitialFocusViewport(
  input: InitialFocusViewportInput,
): CanvasViewport | null {
  const { nodes, edges, target, viewMode, canvasSize } = input;
  if (!target || canvasSize.width <= 0 || canvasSize.height <= 0) {
    return null;
  }

  const neighborIds = new Set<string>();
  for (const edge of edges) {
    const edgeKind = edge.data?.edgeKind ?? "prerequisite";
    if (edgeKind === "subtopic-branch" || edgeKind === "internal-study-path") {
      continue;
    }
    if (edge.source === target.id) {
      neighborIds.add(edge.target);
    } else if (edge.target === target.id) {
      neighborIds.add(edge.source);
    }
  }

  const defaultWidth =
    viewMode === "dependency" ? TOPIC_NODE_WIDTH : STUDY_STEP_NODE_WIDTH;
  const defaultHeight =
    viewMode === "dependency" ? TOPIC_NODE_HEIGHT : STUDY_STEP_NODE_HEIGHT;

  let minX = target.x;
  let minY = target.y;
  let maxX = target.x + target.width;
  let maxY = target.y + target.height;

  for (const node of nodes) {
    if (!neighborIds.has(node.id)) {
      continue;
    }
    const width = node.initialWidth ?? defaultWidth;
    const height = node.initialHeight ?? defaultHeight;
    minX = Math.min(minX, node.position.x);
    minY = Math.min(minY, node.position.y);
    maxX = Math.max(maxX, node.position.x + width);
    maxY = Math.max(maxY, node.position.y + height);
  }

  const padLeft = Math.min(56, canvasSize.width * 0.1);
  const padRight = Math.min(56, canvasSize.width * 0.1);
  const padTop = Math.min(68, canvasSize.height * 0.12);
  const padBottom = Math.min(88, canvasSize.height * 0.16);

  const usableWidth = Math.max(1, canvasSize.width - padLeft - padRight);
  const usableHeight = Math.max(1, canvasSize.height - padTop - padBottom);

  const boundsWidth = Math.max(1, maxX - minX);
  const boundsHeight = Math.max(1, maxY - minY);
  const fitZoom = Math.min(usableWidth / boundsWidth, usableHeight / boundsHeight);
  const zoom = Math.min(
    DETAIL_FOCUS_ZOOM,
    Math.max(INITIAL_FOCUS_MIN_ZOOM, Number(fitZoom.toFixed(4))),
  );

  const boundsCenterX = (minX + maxX) / 2;
  const boundsCenterY = (minY + maxY) / 2;
  const usableCenterX = padLeft + usableWidth / 2;
  const usableCenterY = padTop + usableHeight / 2;

  let x = usableCenterX - boundsCenterX * zoom;
  let y = usableCenterY - boundsCenterY * zoom;

  // Ensure the recommended target card itself stays comfortably inside the canvas.
  const targetLeft = target.x * zoom + x;
  const targetRight = (target.x + target.width) * zoom + x;
  const targetTop = target.y * zoom + y;
  const targetBottom = (target.y + target.height) * zoom + y;

  if (targetLeft < padLeft) {
    x += padLeft - targetLeft;
  } else if (targetRight > canvasSize.width - padRight) {
    x -= targetRight - (canvasSize.width - padRight);
  }

  if (targetTop < padTop) {
    y += padTop - targetTop;
  } else if (targetBottom > canvasSize.height - padBottom) {
    y -= targetBottom - (canvasSize.height - padBottom);
  }

  return {
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2)),
    zoom,
  };
}
