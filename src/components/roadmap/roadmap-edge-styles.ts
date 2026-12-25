import { MarkerType } from "@xyflow/react";
import type {
  EdgeTraceState,
  RoadmapEdgeKind,
  RoadmapFlowEdge,
} from "@/lib/roadmap/layout";

interface EdgeVisualStyle {
  zIndex: number;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  strokeDasharray?: string;
  markerColor?: string;
  markerSize?: number;
}

const PRIMARY_EDGE_STYLES: Readonly<Record<EdgeTraceState, EdgeVisualStyle>> = {
  idle: {
    zIndex: 0,
    stroke: "#404040",
    strokeWidth: 1.5,
    opacity: 1,
    markerColor: "#525252",
    markerSize: 14,
  },
  traced: {
    zIndex: 2,
    stroke: "#FAFAFA",
    strokeWidth: 2.25,
    opacity: 1,
    markerColor: "#FAFAFA",
    markerSize: 16,
  },
  dimmed: {
    zIndex: 0,
    stroke: "#1F1F1F",
    strokeWidth: 1.25,
    opacity: 0.45,
    markerColor: "#262626",
    markerSize: 14,
  },
};

const EDGE_TRACE_STYLES: Readonly<
  Record<RoadmapEdgeKind, Readonly<Record<EdgeTraceState, EdgeVisualStyle>>>
> = {
  prerequisite: PRIMARY_EDGE_STYLES,
  "study-path": PRIMARY_EDGE_STYLES,
  "subtopic-branch": {
    idle: {
      zIndex: 0,
      stroke: "#383838",
      strokeWidth: 1.25,
      opacity: 0.95,
    },
    traced: {
      zIndex: 2,
      stroke: "#D4D4D4",
      strokeWidth: 1.75,
      opacity: 1,
    },
    dimmed: {
      zIndex: 0,
      stroke: "#1F1F1F",
      strokeWidth: 1.25,
      opacity: 0.35,
    },
  },
  "internal-study-path": {
    idle: {
      zIndex: 1,
      stroke: "#525252",
      strokeWidth: 1.5,
      strokeDasharray: "3 3",
      opacity: 0.95,
      markerColor: "#525252",
      markerSize: 11,
    },
    traced: {
      zIndex: 3,
      stroke: "#FAFAFA",
      strokeWidth: 1.75,
      strokeDasharray: "3 3",
      opacity: 1,
      markerColor: "#FAFAFA",
      markerSize: 12,
    },
    dimmed: {
      zIndex: 0,
      stroke: "#262626",
      strokeWidth: 1.25,
      strokeDasharray: "3 3",
      opacity: 0.35,
      markerColor: "#262626",
      markerSize: 10,
    },
  },
};

export function styleRoadmapEdge(
  edge: RoadmapFlowEdge,
  edgeKind: RoadmapEdgeKind,
  traceState: EdgeTraceState,
): RoadmapFlowEdge {
  const edgeStyle = EDGE_TRACE_STYLES[edgeKind][traceState];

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
      edgeKind,
    },
  };
}
