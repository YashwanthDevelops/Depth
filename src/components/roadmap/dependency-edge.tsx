"use client";

import {
  BaseEdge,
  getSmoothStepPath,
  type EdgeProps,
  type XYPosition,
} from "@xyflow/react";
import {
  CONNECTOR_BORDER_RADIUS,
  CONNECTOR_OFFSET,
  type RoadmapFlowEdge,
} from "@/lib/roadmap/layout";

function roundedPath(points: XYPosition[]) {
  let path = `M${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const { x, y } = points[i];
    const before = points[i - 1];
    const after = points[i + 1];
    const radius = Math.min(
      CONNECTOR_BORDER_RADIUS,
      Math.hypot(before.x - x, before.y - y) / 2,
      Math.hypot(after.x - x, after.y - y) / 2,
    );
    const tangent = (p: XYPosition) =>
      `${x + Math.sign(p.x - x) * radius} ${y + Math.sign(p.y - y) * radius}`;
    path += ` L${tangent(before)} Q${x} ${y} ${tangent(after)}`;
  }
  const last = points[points.length - 1];
  return path + ` L${last.x} ${last.y}`;
}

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
  const path = data?.route ? roundedPath(data.route) : getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: pathOptions?.borderRadius ?? CONNECTOR_BORDER_RADIUS,
    offset: pathOptions?.offset ?? CONNECTOR_OFFSET,
  })[0];

  const traceState = data?.traceState ?? "idle";
  const traceKey = data?.traceKey ?? "";
  const progressState = data?.progressState ?? "unvisited";
  const isSelectedPath = data?.isSelectedPath ?? false;
  const isExpansionMuted = data?.expansionMuted ?? false;
  const edgeKind = data?.edgeKind ?? "prerequisite";
  const shouldTraceDraw = traceState === "traced" || isSelectedPath;

  return (
    <g
      data-testid={`roadmap-edge-${id}`}
      data-source={source}
      data-target={target}
      data-trace-state={traceState}
      data-trace-key={traceKey}
      data-progress-state={progressState}
      data-selected-path={isSelectedPath ? "true" : "false"}
      data-expansion-muted={isExpansionMuted ? "true" : "false"}
      data-edge-kind={edgeKind}
    >
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={style}
        interactionWidth={0}
      />
      {shouldTraceDraw && (
        <path
          key={`${id}:${traceKey || "selected"}`}
          d={path}
          pathLength={1}
          fill="none"
          stroke={typeof style?.stroke === "string" ? style.stroke : "#7FA2D6"}
          strokeWidth={typeof style?.strokeWidth === "number" ? style.strokeWidth : 2.25}
          strokeLinecap="round"
          className="roadmap-trace-overlay pointer-events-none"
          data-testid={`roadmap-edge-trace-${id}`}
          data-trace-duration="320"
        />
      )}
    </g>
  );
}
