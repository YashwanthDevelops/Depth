import { MarkerType } from "@xyflow/react";
import type {
  EdgeProgressState,
  EdgeTraceState,
  RoadmapEdgeKind,
  RoadmapFlowEdge,
} from "@/lib/roadmap/layout";
import type { NodeCounts } from "@/lib/roadmap/progress";

interface EdgeVisualStyle {
  zIndex: number;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  strokeDasharray?: string;
  markerColor?: string;
  markerSize?: number;
}

const PRIMARY_PROGRESS_STYLES: Readonly<Record<EdgeProgressState, EdgeVisualStyle>> = {
  unvisited: {
    zIndex: 0,
    stroke: "#364050",
    strokeWidth: 1.5,
    opacity: 1,
    markerColor: "#485468",
    markerSize: 14,
  },
  "in-progress": {
    zIndex: 1,
    stroke: "#5E7CA8",
    strokeWidth: 1.75,
    opacity: 1,
    markerColor: "#6E8CB8",
    markerSize: 15,
  },
  completed: {
    zIndex: 1,
    stroke: "#4E8A6A",
    strokeWidth: 1.75,
    opacity: 1,
    markerColor: "#5B9D7A",
    markerSize: 15,
  },
};

const PRIMARY_HIGHLIGHT_STYLE: EdgeVisualStyle = {
  zIndex: 2,
  stroke: "#7FA2D6",
  strokeWidth: 2.25,
  opacity: 1,
  markerColor: "#7FA2D6",
  markerSize: 16,
};

const PRIMARY_DIMMED_STYLE: EdgeVisualStyle = {
  zIndex: 0,
  stroke: "#1C222D",
  strokeWidth: 1.25,
  opacity: 0.45,
  markerColor: "#222935",
  markerSize: 14,
};

const SUBTOPIC_BRANCH_PROGRESS_STYLES: Readonly<Record<EdgeProgressState, EdgeVisualStyle>> = {
  unvisited: {
    zIndex: 0,
    stroke: "#303948",
    strokeWidth: 1.25,
    opacity: 0.95,
  },
  "in-progress": {
    zIndex: 1,
    stroke: "#5E7CA8",
    strokeWidth: 1.5,
    opacity: 1,
  },
  completed: {
    zIndex: 1,
    stroke: "#4E8A6A",
    strokeWidth: 1.5,
    opacity: 1,
  },
};

const INTERNAL_STUDY_PROGRESS_STYLES: Readonly<Record<EdgeProgressState, EdgeVisualStyle>> = {
  unvisited: {
    zIndex: 1,
    stroke: "#485468",
    strokeWidth: 1.5,
    strokeDasharray: "3 3",
    opacity: 0.95,
    markerColor: "#485468",
    markerSize: 11,
  },
  "in-progress": {
    zIndex: 1,
    stroke: "#5E7CA8",
    strokeWidth: 1.5,
    strokeDasharray: "3 3",
    opacity: 1,
    markerColor: "#6E8CB8",
    markerSize: 11,
  },
  completed: {
    zIndex: 1,
    stroke: "#4E8A6A",
    strokeWidth: 1.5,
    strokeDasharray: "3 3",
    opacity: 1,
    markerColor: "#5B9D7A",
    markerSize: 11,
  },
};

const EDGE_KIND_STYLES: Readonly<
  Record<
    RoadmapEdgeKind,
    {
      progress: Readonly<Record<EdgeProgressState, EdgeVisualStyle>>;
      highlighted: EdgeVisualStyle;
      dimmed: EdgeVisualStyle;
    }
  >
> = {
  prerequisite: {
    progress: PRIMARY_PROGRESS_STYLES,
    highlighted: PRIMARY_HIGHLIGHT_STYLE,
    dimmed: PRIMARY_DIMMED_STYLE,
  },
  "study-path": {
    progress: PRIMARY_PROGRESS_STYLES,
    highlighted: PRIMARY_HIGHLIGHT_STYLE,
    dimmed: PRIMARY_DIMMED_STYLE,
  },
  "subtopic-branch": {
    progress: SUBTOPIC_BRANCH_PROGRESS_STYLES,
    highlighted: {
      zIndex: 2,
      stroke: "#7FA2D6",
      strokeWidth: 1.75,
      opacity: 1,
    },
    dimmed: {
      zIndex: 0,
      stroke: "#1C222D",
      strokeWidth: 1.25,
      opacity: 0.35,
    },
  },
  "internal-study-path": {
    progress: INTERNAL_STUDY_PROGRESS_STYLES,
    highlighted: {
      zIndex: 3,
      stroke: "#7FA2D6",
      strokeWidth: 1.75,
      strokeDasharray: "3 3",
      opacity: 1,
      markerColor: "#7FA2D6",
      markerSize: 12,
    },
    dimmed: {
      zIndex: 0,
      stroke: "#222935",
      strokeWidth: 1.25,
      strokeDasharray: "3 3",
      opacity: 0.35,
      markerColor: "#222935",
      markerSize: 10,
    },
  },
};

function isNodeCompleted(counts?: NodeCounts): boolean {
  return Boolean(counts && counts.totalCount > 0 && counts.coveredCount >= counts.totalCount);
}

function isNodeStarted(counts?: NodeCounts): boolean {
  return Boolean(counts && counts.coveredCount > 0);
}

export function deriveEdgeProgressState(
  edgeKind: RoadmapEdgeKind,
  sourceCounts?: NodeCounts,
  targetCounts?: NodeCounts,
): EdgeProgressState {
  if (edgeKind === "subtopic-branch") {
    if (isNodeCompleted(targetCounts)) {
      return "completed";
    }
    if (isNodeStarted(targetCounts)) {
      return "in-progress";
    }
    return "unvisited";
  }

  if (isNodeCompleted(sourceCounts) && isNodeCompleted(targetCounts)) {
    return "completed";
  }
  if (isNodeStarted(sourceCounts) || isNodeStarted(targetCounts)) {
    return "in-progress";
  }
  return "unvisited";
}

export function styleRoadmapEdge(
  edge: RoadmapFlowEdge,
  edgeKind: RoadmapEdgeKind,
  traceState: EdgeTraceState,
  progressState: EdgeProgressState = "unvisited",
  isSelectedPath: boolean = false,
  isExpansionMuted: boolean = false,
): RoadmapFlowEdge {
  const palette = EDGE_KIND_STYLES[edgeKind];
  const edgeStyle =
    traceState === "traced"
      ? palette.highlighted
      : traceState === "dimmed"
        ? palette.dimmed
        : isSelectedPath
          ? palette.highlighted
          : isExpansionMuted
            ? palette.dimmed
            : palette.progress[progressState];

  return {
    ...edge,
    zIndex: edgeStyle.zIndex,
    style: {
      stroke: edgeStyle.stroke,
      strokeWidth: edgeStyle.strokeWidth,
      opacity: edgeStyle.opacity,
      ...(edgeStyle.strokeDasharray
        ? { strokeDasharray: edgeStyle.strokeDasharray }
        : {}),
    },
    markerEnd:
      edgeStyle.markerColor && edgeStyle.markerSize
        ? {
            type: MarkerType.ArrowClosed,
            color: edgeStyle.markerColor,
            width: edgeStyle.markerSize,
            height: edgeStyle.markerSize,
          }
        : undefined,
    data: {
      ...edge.data,
      traceState,
      progressState,
      isSelectedPath,
      expansionMuted: isExpansionMuted,
      edgeKind,
    },
  };
}
