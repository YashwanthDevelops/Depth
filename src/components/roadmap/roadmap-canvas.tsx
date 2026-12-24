"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
} from "react";
import { useReducedMotion } from "motion/react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  Panel,
  ReactFlow,
  useReactFlow,
  type EdgeTypes,
  type NodeMouseHandler,
  type NodeTypes,
  type OnNodesChange,
} from "@xyflow/react";
import {
  traceTopicPrerequisites,
  type PrerequisiteTrace,
} from "@/lib/curriculum/roadmap-graph";
import {
  traceStudyPathStep,
  type StudyPathEdge,
  type StudyPathTrace,
} from "@/lib/curriculum/study-path";
import type { PrerequisiteEdge } from "@/lib/curriculum/types";
import {
  isStudyStepFlowNode,
  isTopicFlowNode,
  type EdgeTraceState,
  type PrerequisiteDepth,
  type RoadmapFlowEdge,
  type RoadmapFlowNode,
  type RoadmapLayoutResult,
  type RoadmapViewMode,
  type StudyStepTraceState,
  type TopicTraceState,
} from "@/lib/roadmap/layout";
import { DependencyEdge } from "./dependency-edge";
import { RegionNode } from "./region-node";
import {
  getRoadmapTabId,
  ROADMAP_VIEW_PANEL_ID,
  RoadmapViewSwitcher,
} from "./roadmap-view-switcher";
import { StudyStepNode } from "./study-step-node";
import { TopicNode } from "./topic-node";

interface RoadmapCanvasProps {
  viewMode: RoadmapViewMode;
  onViewModeChange: (mode: RoadmapViewMode) => void;
  dependencyLayout: RoadmapLayoutResult;
  studyPathLayout: RoadmapLayoutResult;
  prerequisiteEdges: readonly PrerequisiteEdge[];
  studyPathEdges: readonly StudyPathEdge[];
  selectedTopicId: string | null;
  onSelectTopic: (topicId: string | null) => void;
}

const nodeTypes: NodeTypes = {
  region: RegionNode,
  topic: TopicNode,
  studyStep: StudyStepNode,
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

type ActiveTrace =
  | { mode: "dependency"; activeId: string | null; trace: PrerequisiteTrace }
  | { mode: "study-path"; activeId: string | null; trace: StudyPathTrace };

function getInteractiveNodeIdFromElement(element: EventTarget | null): string | null {
  if (!(element instanceof HTMLElement)) {
    return null;
  }
  const nodeElement = element.closest<HTMLElement>(
    ".react-flow__node-topic[data-id], .react-flow__node-studyStep[data-id]",
  );
  return nodeElement?.dataset.id ?? null;
}

function getFlowNodeTopicId(node: RoadmapFlowNode): string | null {
  if (isTopicFlowNode(node)) {
    return node.data.topic.id;
  }
  if (isStudyStepFlowNode(node)) {
    return node.data.step.topicId;
  }
  return null;
}

function projectFlowNode(
  node: RoadmapFlowNode,
  activeTrace: ActiveTrace,
  selectedTopicId: string | null,
  measured?: { width?: number; height?: number },
): RoadmapFlowNode {
  if (isTopicFlowNode(node) && activeTrace.mode === "dependency") {
    const { trace } = activeTrace;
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
      selected: node.data.topic.id === selectedTopicId,
      data: {
        ...node.data,
        traceState,
        prerequisiteDepth,
      },
    };
  }

  if (isStudyStepFlowNode(node) && activeTrace.mode === "study-path") {
    const { trace } = activeTrace;
    let traceState: StudyStepTraceState = "idle";

    if (trace.activeStepId) {
      if (node.id === trace.activeStepId) {
        traceState = "active";
      } else if (trace.neighborStepIds.has(node.id)) {
        traceState = "neighbor";
      } else {
        traceState = "dimmed";
      }
    }

    return {
      ...node,
      ...(measured ? { measured } : {}),
      selected: node.data.step.topicId === selectedTopicId,
      data: {
        ...node.data,
        traceState,
      },
    };
  }

  return measured ? { ...node, measured } : node;
}

function RoadmapViewportController({ viewMode }: { viewMode: RoadmapViewMode }) {
  const { fitView } = useReactFlow();
  const prefersReducedMotion = useReducedMotion();
  const previousViewModeRef = useRef<RoadmapViewMode>(viewMode);

  useEffect(() => {
    if (previousViewModeRef.current === viewMode) {
      return;
    }
    previousViewModeRef.current = viewMode;

    const frameId = requestAnimationFrame(() => {
      void fitView({
        padding: 0.08,
        maxZoom: 1,
        duration: prefersReducedMotion ? 0 : 180,
      });
    });

    return () => cancelAnimationFrame(frameId);
  }, [fitView, prefersReducedMotion, viewMode]);

  return null;
}

export function RoadmapCanvas({
  viewMode,
  onViewModeChange,
  dependencyLayout,
  studyPathLayout,
  prerequisiteEdges,
  studyPathEdges,
  selectedTopicId,
  onSelectTopic,
}: RoadmapCanvasProps) {
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [measuredById, setMeasuredById] = useState<
    ReadonlyMap<string, { width?: number; height?: number }>
  >(() => new Map());
  const pointerFocusingRef = useRef(false);

  const activeLayout = viewMode === "dependency" ? dependencyLayout : studyPathLayout;

  const nodeTopicIdById = useMemo(() => {
    const map = new Map<string, string>();
    for (const node of activeLayout.nodes) {
      const topicId = getFlowNodeTopicId(node);
      if (topicId) {
        map.set(node.id, topicId);
      }
    }
    return map;
  }, [activeLayout.nodes]);

  const activeHoveredNodeId =
    hoveredNodeId && nodeTopicIdById.has(hoveredNodeId) ? hoveredNodeId : null;
  const activeFocusedNodeId =
    focusedNodeId && nodeTopicIdById.has(focusedNodeId) ? focusedNodeId : null;
  const tracedNodeId = activeHoveredNodeId ?? activeFocusedNodeId;

  const activeTrace = useMemo<ActiveTrace>(() => {
    if (viewMode === "dependency") {
      const trace = traceTopicPrerequisites(tracedNodeId, prerequisiteEdges);
      return { mode: "dependency", activeId: trace.activeTopicId, trace };
    }
    const trace = traceStudyPathStep(tracedNodeId, studyPathEdges);
    return { mode: "study-path", activeId: trace.activeStepId, trace };
  }, [prerequisiteEdges, studyPathEdges, tracedNodeId, viewMode]);

  const nodes = useMemo<RoadmapFlowNode[]>(
    () =>
      activeLayout.nodes.map((node) =>
        projectFlowNode(node, activeTrace, selectedTopicId, measuredById.get(node.id)),
      ),
    [activeLayout.nodes, activeTrace, measuredById, selectedTopicId],
  );

  const edges = useMemo<RoadmapFlowEdge[]>(
    () =>
      activeLayout.edges.map((edge) => {
        const traceState: EdgeTraceState = activeTrace.activeId
          ? activeTrace.trace.tracedEdgeIds.has(edge.id)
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
    [activeLayout.edges, activeTrace],
  );

  const handleViewModeSwitch = useCallback(
    (nextMode: RoadmapViewMode) => {
      if (nextMode === viewMode) {
        return;
      }
      setHoveredNodeId(null);
      setFocusedNodeId(null);
      onViewModeChange(nextMode);
    },
    [onViewModeChange, viewMode],
  );

  const handleNodesChange: OnNodesChange<RoadmapFlowNode> = useCallback(
    (changes) => {
      let nextSelectedTopicId: string | undefined;
      const deselectedNodeIds = new Set<string>();
      const dimensionUpdates: Array<[string, { width?: number; height?: number }]> = [];

      for (const change of changes) {
        if (change.type === "dimensions" && change.dimensions) {
          dimensionUpdates.push([change.id, change.dimensions]);
          continue;
        }
        if (change.type !== "select") {
          continue;
        }
        const topicId = nodeTopicIdById.get(change.id);
        if (!topicId) {
          continue;
        }
        if (change.selected) {
          nextSelectedTopicId = topicId;
        } else if (topicId === selectedTopicId) {
          deselectedNodeIds.add(change.id);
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

      if (nextSelectedTopicId !== undefined) {
        onSelectTopic(nextSelectedTopicId);
        return;
      }

      if (selectedTopicId && deselectedNodeIds.size > 0) {
        const currentTopicNodeIds: string[] = [];
        for (const [nodeId, topicId] of nodeTopicIdById) {
          if (topicId === selectedTopicId) {
            currentTopicNodeIds.push(nodeId);
          }
        }
        if (
          currentTopicNodeIds.length > 0 &&
          currentTopicNodeIds.every((nodeId) => deselectedNodeIds.has(nodeId))
        ) {
          onSelectTopic(null);
        }
      }
    },
    [nodeTopicIdById, onSelectTopic, selectedTopicId],
  );

  const handleNodeClick: NodeMouseHandler<RoadmapFlowNode> = useCallback(
    (_event, node) => {
      const topicId = getFlowNodeTopicId(node);
      if (topicId) {
        onSelectTopic(topicId);
      }
    },
    [onSelectTopic],
  );

  const handleNodeMouseEnter: NodeMouseHandler<RoadmapFlowNode> = useCallback(
    (_event, node) => {
      if (getFlowNodeTopicId(node)) {
        setHoveredNodeId(node.id);
      }
    },
    [],
  );

  const handleNodeMouseLeave: NodeMouseHandler<RoadmapFlowNode> = useCallback(
    (_event, node) => {
      if (getFlowNodeTopicId(node)) {
        setHoveredNodeId((current) => (current === node.id ? null : current));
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
      const nodeId = getInteractiveNodeIdFromElement(event.target);
      if (nodeId && nodeTopicIdById.has(nodeId)) {
        setHoveredNodeId(null);
        setFocusedNodeId(nodeId);
      }
    },
    [nodeTopicIdById],
  );

  const handleCanvasBlur = useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      const nextNodeId = getInteractiveNodeIdFromElement(event.relatedTarget);
      if (!nextNodeId || !nodeTopicIdById.has(nextNodeId)) {
        setFocusedNodeId(null);
      }
    },
    [nodeTopicIdById],
  );

  return (
    <div
      id={ROADMAP_VIEW_PANEL_ID}
      role="tabpanel"
      aria-labelledby={getRoadmapTabId(viewMode)}
      data-testid="roadmap-canvas"
      data-view-mode={viewMode}
      data-traced-node={activeTrace.activeId ?? ""}
      data-traced-topic={viewMode === "dependency" ? (activeTrace.activeId ?? "") : ""}
      className="relative h-full w-full bg-canvas"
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
          setFocusedNodeId(null);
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
        <RoadmapViewportController viewMode={viewMode} />
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.25}
          color="#242424"
        />
        <Panel position="top-left" className="m-4">
          <RoadmapViewSwitcher
            viewMode={viewMode}
            onViewModeChange={handleViewModeSwitch}
          />
        </Panel>
        <Controls showInteractive={false} position="bottom-left" />
      </ReactFlow>
    </div>
  );
}
