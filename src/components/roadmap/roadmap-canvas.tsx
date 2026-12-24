"use client";

import { useCallback, useMemo, useRef, useState, type FocusEvent } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  ReactFlow,
  type EdgeTypes,
  type NodeMouseHandler,
  type NodeTypes,
  type OnNodesChange,
} from "@xyflow/react";
import { traceTopicPrerequisites } from "@/lib/curriculum/roadmap-graph";
import type { PrerequisiteEdge } from "@/lib/curriculum/types";
import {
  isTopicFlowNode,
  type DependencyFlowEdge,
  type EdgeTraceState,
  type PrerequisiteDepth,
  type RoadmapFlowNode,
  type TopicTraceState,
} from "@/lib/roadmap/layout";
import { DependencyEdge } from "./dependency-edge";
import { RegionNode } from "./region-node";
import { TopicNode } from "./topic-node";

interface RoadmapCanvasProps {
  initialNodes: RoadmapFlowNode[];
  initialEdges: DependencyFlowEdge[];
  prerequisiteEdges: readonly PrerequisiteEdge[];
  selectedTopicId: string | null;
  onSelectTopic: (topicId: string | null) => void;
}

const nodeTypes: NodeTypes = {
  region: RegionNode,
  topic: TopicNode,
};

const edgeTypes: EdgeTypes = {
  smoothstep: DependencyEdge,
};

const EDGE_TRACE_STYLES: Readonly<
  Record<
    EdgeTraceState,
    {
      zIndex: number;
      stroke: string;
      strokeWidth: number;
      opacity: number;
      markerColor: string;
      markerSize: number;
    }
  >
> = {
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

function getTopicNodeIdFromElement(element: EventTarget | null): string | null {
  if (!(element instanceof HTMLElement)) {
    return null;
  }
  const nodeElement = element.closest<HTMLElement>(".react-flow__node-topic[data-id]");
  return nodeElement?.dataset.id ?? null;
}

export function RoadmapCanvas({
  initialNodes,
  initialEdges,
  prerequisiteEdges,
  selectedTopicId,
  onSelectTopic,
}: RoadmapCanvasProps) {
  const [hoveredTopicId, setHoveredTopicId] = useState<string | null>(null);
  const [focusedTopicId, setFocusedTopicId] = useState<string | null>(null);
  const [measuredById, setMeasuredById] = useState<
    ReadonlyMap<string, { width?: number; height?: number }>
  >(() => new Map());
  const pointerFocusingRef = useRef(false);

  const topicIds = useMemo(
    () => new Set(initialNodes.filter(isTopicFlowNode).map((node) => node.id)),
    [initialNodes],
  );

  const tracedTopicId = hoveredTopicId ?? focusedTopicId;

  const trace = useMemo(
    () => traceTopicPrerequisites(tracedTopicId, prerequisiteEdges),
    [prerequisiteEdges, tracedTopicId],
  );

  const nodes = useMemo<RoadmapFlowNode[]>(
    () =>
      initialNodes.map((node) => {
        const measured = measuredById.get(node.id);
        if (!isTopicFlowNode(node)) {
          return measured ? { ...node, measured } : node;
        }

        let traceState: TopicTraceState = "idle";
        let prerequisiteDepth: PrerequisiteDepth = null;

        if (trace.activeTopicId) {
          if (node.id === trace.activeTopicId) {
            traceState = "active";
          } else if (trace.prerequisiteTopicIds.has(node.id)) {
            traceState = "prerequisite";
            prerequisiteDepth = trace.directPrerequisiteIds.has(node.id)
              ? "direct"
              : "transitive";
          } else {
            traceState = "dimmed";
          }
        }

        return {
          ...node,
          ...(measured ? { measured } : {}),
          selected: node.id === selectedTopicId,
          data: {
            ...node.data,
            traceState,
            prerequisiteDepth,
          },
        };
      }),
    [initialNodes, measuredById, selectedTopicId, trace],
  );

  const edges = useMemo<DependencyFlowEdge[]>(
    () =>
      initialEdges.map((edge) => {
        const traceState: EdgeTraceState = trace.activeTopicId
          ? trace.tracedEdgeIds.has(edge.id)
            ? "traced"
            : "dimmed"
          : "idle";
        const edgeStyle = EDGE_TRACE_STYLES[traceState];

        return {
          ...edge,
          zIndex: edgeStyle.zIndex,
          style: {
            stroke: edgeStyle.stroke,
            strokeWidth: edgeStyle.strokeWidth,
            opacity: edgeStyle.opacity,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: edgeStyle.markerColor,
            width: edgeStyle.markerSize,
            height: edgeStyle.markerSize,
          },
          data: {
            traceState,
          },
        };
      }),
    [initialEdges, trace],
  );

  const handleNodesChange: OnNodesChange<RoadmapFlowNode> = useCallback(
    (changes) => {
      let nextSelectedId: string | undefined;
      let deselectedCurrent = false;
      const dimensionUpdates: Array<[string, { width?: number; height?: number }]> = [];

      for (const change of changes) {
        if (change.type === "dimensions" && change.dimensions) {
          dimensionUpdates.push([change.id, change.dimensions]);
          continue;
        }
        if (change.type !== "select" || !topicIds.has(change.id)) {
          continue;
        }
        if (change.selected) {
          nextSelectedId = change.id;
        } else if (change.id === selectedTopicId) {
          deselectedCurrent = true;
        }
      }

      if (dimensionUpdates.length > 0) {
        setMeasuredById((previous) => {
          let changed = false;
          const next = new Map(previous);
          for (const [id, dims] of dimensionUpdates) {
            const current = previous.get(id);
            if (current?.width !== dims.width || current?.height !== dims.height) {
              next.set(id, dims);
              changed = true;
            }
          }
          return changed ? next : previous;
        });
      }

      if (nextSelectedId !== undefined) {
        onSelectTopic(nextSelectedId);
      } else if (deselectedCurrent) {
        onSelectTopic(null);
      }
    },
    [onSelectTopic, selectedTopicId, topicIds],
  );

  const handleNodeClick: NodeMouseHandler<RoadmapFlowNode> = useCallback(
    (_event, node) => {
      if (isTopicFlowNode(node)) {
        onSelectTopic(node.id);
      }
    },
    [onSelectTopic],
  );

  const handleNodeMouseEnter: NodeMouseHandler<RoadmapFlowNode> = useCallback(
    (_event, node) => {
      if (isTopicFlowNode(node)) {
        setHoveredTopicId(node.id);
      }
    },
    [],
  );

  const handleNodeMouseLeave: NodeMouseHandler<RoadmapFlowNode> = useCallback(
    (_event, node) => {
      if (isTopicFlowNode(node)) {
        setHoveredTopicId((current) => (current === node.id ? null : current));
      }
    },
    [],
  );

  const handlePointerDownCapture = useCallback(() => {
    pointerFocusingRef.current = true;
    requestAnimationFrame(() => {
      pointerFocusingRef.current = false;
    });
  }, []);

  const handleKeyDownCapture = useCallback(() => {
    pointerFocusingRef.current = false;
  }, []);

  const handleCanvasFocus = useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      if (pointerFocusingRef.current) {
        return;
      }
      const topicId = getTopicNodeIdFromElement(event.target);
      if (topicId && topicIds.has(topicId)) {
        setHoveredTopicId(null);
        setFocusedTopicId(topicId);
      }
    },
    [topicIds],
  );

  const handleCanvasBlur = useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      const nextTopicId = getTopicNodeIdFromElement(event.relatedTarget);
      if (!nextTopicId || !topicIds.has(nextTopicId)) {
        setFocusedTopicId(null);
      }
    },
    [topicIds],
  );

  return (
    <div
      data-testid="roadmap-canvas"
      data-traced-topic={trace.activeTopicId ?? ""}
      className="relative h-full w-full bg-canvas"
      aria-label="Curriculum roadmap canvas"
      onPointerDownCapture={handlePointerDownCapture}
      onKeyDownCapture={handleKeyDownCapture}
      onFocus={handleCanvasFocus}
      onBlur={handleCanvasBlur}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={handleNodesChange}
        onNodeClick={handleNodeClick}
        onNodeMouseEnter={handleNodeMouseEnter}
        onNodeMouseLeave={handleNodeMouseLeave}
        onPaneClick={() => {
          setFocusedTopicId(null);
          onSelectTopic(null);
        }}
        nodesDraggable={false}
        nodesConnectable={false}
        edgesFocusable={false}
        elementsSelectable
        fitView
        fitViewOptions={{ padding: 0.08, maxZoom: 1 }}
        minZoom={0.15}
        maxZoom={1.6}
        colorMode="dark"
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.25}
          color="#242424"
        />
        <Controls showInteractive={false} position="bottom-left" />
      </ReactFlow>
    </div>
  );
}
