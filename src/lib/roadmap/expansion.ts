import { getPrerequisiteEdgeId } from "@/lib/curriculum/roadmap-graph";
import type { StudyPathEdge } from "@/lib/curriculum/study-path";
import type { PrerequisiteEdge } from "@/lib/curriculum/types";
import {
  isStudyStepFlowNode,
  type RoadmapFlowNode,
} from "@/lib/roadmap/layout";
import type { CanvasViewport } from "@/lib/roadmap/semantic-zoom";

export interface DependencyExpansionContext {
  activeTopicId: string | null;
  directPrerequisiteIds: ReadonlySet<string>;
  directPrerequisiteEdgeIds: ReadonlySet<string>;
}

export interface StudyPathExpansionContext {
  activeStepIds: ReadonlySet<string>;
  directNeighborStepIds: ReadonlySet<string>;
  directEdgeIds: ReadonlySet<string>;
}

export interface GraphRectBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface BranchRevealViewportInput {
  viewport: CanvasViewport;
  previousParentPosition: { x: number; y: number };
  nextParentPosition: { x: number; y: number };
  branchBounds: GraphRectBounds;
  canvasSize: { width: number; height: number };
  padding?: number;
}

export function toggleExpandedTopic(
  current: ReadonlySet<string>,
  topicId: string,
): ReadonlySet<string> {
  if (current.has(topicId)) {
    return new Set();
  }
  return new Set([topicId]);
}

export function normalizeExpandedTopicIds(
  ids: readonly string[] | undefined,
  validTopicIds: ReadonlySet<string>,
): ReadonlySet<string> {
  if (!ids || ids.length === 0) {
    return new Set();
  }
  for (let index = ids.length - 1; index >= 0; index -= 1) {
    const candidate = ids[index];
    if (validTopicIds.has(candidate)) {
      return new Set([candidate]);
    }
  }
  return new Set();
}

export function deriveDependencyExpansionContext(
  expandedTopicId: string | null,
  prerequisiteEdges: readonly PrerequisiteEdge[],
): DependencyExpansionContext {
  if (!expandedTopicId) {
    return {
      activeTopicId: null,
      directPrerequisiteIds: new Set(),
      directPrerequisiteEdgeIds: new Set(),
    };
  }

  const directPrerequisiteIds = new Set<string>();
  const directPrerequisiteEdgeIds = new Set<string>();

  for (const edge of prerequisiteEdges) {
    if (edge.topicId === expandedTopicId) {
      directPrerequisiteIds.add(edge.prerequisiteTopicId);
      directPrerequisiteEdgeIds.add(getPrerequisiteEdgeId(edge));
    }
  }

  return {
    activeTopicId: expandedTopicId,
    directPrerequisiteIds,
    directPrerequisiteEdgeIds,
  };
}

export function deriveStudyPathExpansionContext(
  expandedTopicId: string | null,
  nodes: readonly RoadmapFlowNode[],
  edges: readonly StudyPathEdge[],
): StudyPathExpansionContext {
  if (!expandedTopicId) {
    return {
      activeStepIds: new Set(),
      directNeighborStepIds: new Set(),
      directEdgeIds: new Set(),
    };
  }

  const activeStepIds = new Set<string>();
  for (const node of nodes) {
    if (isStudyStepFlowNode(node) && node.data.step.topicId === expandedTopicId) {
      activeStepIds.add(node.id);
    }
  }

  const directNeighborStepIds = new Set<string>();
  const directEdgeIds = new Set<string>();

  for (const edge of edges) {
    if (activeStepIds.has(edge.fromStepId) || activeStepIds.has(edge.toStepId)) {
      directEdgeIds.add(edge.id);
      if (!activeStepIds.has(edge.fromStepId)) {
        directNeighborStepIds.add(edge.fromStepId);
      }
      if (!activeStepIds.has(edge.toStepId)) {
        directNeighborStepIds.add(edge.toStepId);
      }
    }
  }

  return {
    activeStepIds,
    directNeighborStepIds,
    directEdgeIds,
  };
}

export interface BranchRevealResult {
  viewport: CanvasViewport;
  didPan: boolean;
}

export function computeBranchRevealViewport(
  input: BranchRevealViewportInput,
): BranchRevealResult {
  const {
    viewport,
    previousParentPosition,
    nextParentPosition,
    branchBounds,
    canvasSize,
    padding = 24,
  } = input;

  const zoom = viewport.zoom;
  const baseX = viewport.x + (previousParentPosition.x - nextParentPosition.x) * zoom;
  const baseY = viewport.y + (previousParentPosition.y - nextParentPosition.y) * zoom;

  if (canvasSize.width <= 0 || canvasSize.height <= 0) {
    return { viewport: { x: baseX, y: baseY, zoom }, didPan: false };
  }

  const safePaddingX = Math.min(padding, canvasSize.width / 4);
  const safePaddingY = Math.min(padding, canvasSize.height / 4);

  const screenLeft = branchBounds.minX * zoom + baseX;
  const screenRight = branchBounds.maxX * zoom + baseX;
  const screenTop = branchBounds.minY * zoom + baseY;
  const screenBottom = branchBounds.maxY * zoom + baseY;

  let dx = 0;
  if (screenRight > canvasSize.width - safePaddingX) {
    dx = canvasSize.width - safePaddingX - screenRight;
    if (screenLeft + dx < safePaddingX) {
      dx = safePaddingX - screenLeft;
    }
  } else if (screenLeft < safePaddingX) {
    dx = safePaddingX - screenLeft;
  }

  let dy = 0;
  if (screenBottom > canvasSize.height - safePaddingY) {
    dy = canvasSize.height - safePaddingY - screenBottom;
    if (screenTop + dy < safePaddingY) {
      dy = safePaddingY - screenTop;
    }
  } else if (screenTop < safePaddingY) {
    dy = safePaddingY - screenTop;
  }

  return {
    viewport: {
      x: baseX + dx,
      y: baseY + dy,
      zoom,
    },
    didPan: Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5,
  };
}
