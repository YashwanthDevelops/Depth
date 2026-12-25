"use client";

import {
  BaseEdge,
  getSmoothStepPath,
  type EdgeProps,
} from "@xyflow/react";
import {
  CONNECTOR_BORDER_RADIUS,
  CONNECTOR_OFFSET,
  type RoadmapFlowEdge,
} from "@/lib/roadmap/layout";

export function DependencyEdge({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  style,
  pathOptions,
  data,
}: EdgeProps<RoadmapFlowEdge>) {
  const [path] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: pathOptions?.borderRadius ?? CONNECTOR_BORDER_RADIUS,
    offset: pathOptions?.offset ?? CONNECTOR_OFFSET,
  });

  const traceState = data?.traceState ?? "idle";
  const edgeKind = data?.edgeKind ?? "prerequisite";

  return (
    <g
      data-testid={`roadmap-edge-${id}`}
      data-source={source}
      data-target={target}
      data-trace-state={traceState}
      data-edge-kind={edgeKind}
    >
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={style}
        interactionWidth={0}
      />
    </g>
  );
}
