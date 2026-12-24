"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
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
import { GitBranch, Route } from "lucide-react";
import { traceTopicPrerequisites } from "@/lib/curriculum/roadmap-graph";
import {
  traceStudyPathStep,
  type StudyPathEdge,
} from "@/lib/curriculum/study-path";
import type { PrerequisiteEdge } from "@/lib/curriculum/types";
import {
  isStudyStepFlowNode,
  isTopicFlowNode,
  type DependencyFlowEdge,
  type EdgeTraceState,
  type PrerequisiteDepth,
  type RoadmapFlowNode,
  type RoadmapViewMode,
  type StudyStepTraceState,
  type TopicTraceState,
} from "@/lib/roadmap/layout";
import { cn } from "@/lib/utils";
import { DependencyEdge } from "./dependency-edge";
import { RegionNode } from "./region-node";
import { StudyStepNode } from "./study-step-node";
import { TopicNode } from "./topic-node";

interface RoadmapCanvasProps {
  viewMode: RoadmapViewMode;
  onViewModeChange: (mode: RoadmapViewMode) => void;
  dependencyNodes: RoadmapFlowNode[];
  dependencyEdges: DependencyFlowEdge[];
  studyPathNodes: RoadmapFlowNode[];
  studyPathEdges: DependencyFlowEdge[];
  prerequisiteEdges: readonly PrerequisiteEdge[];
  studyPathEdgesModel: readonly StudyPathEdge[];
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
  dependencyNodes,
  dependencyEdges,
  studyPathNodes,
  studyPathEdges,
  prerequisiteEdges,
  studyPathEdgesModel,
  selectedTopicId,
  onSelectTopic,
}: RoadmapCanvasProps) {
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [measuredById, setMeasuredById] = useState<
    ReadonlyMap<string, { width?: number; height?: number }>
  >(() => new Map());
  const pointerFocusingRef = useRef(false);
  const dependencyTabRef = useRef<HTMLButtonElement>(null);
  const studyPathTabRef = useRef<HTMLButtonElement>(null);

  const baseNodes = viewMode === "dependency" ? dependencyNodes : studyPathNodes;
  const baseEdges = viewMode === "dependency" ? dependencyEdges : studyPathEdges;

  const nodeTopicIdById = useMemo(() => {
    const map = new Map<string, string>();
    for (const node of baseNodes) {
      const topicId = getFlowNodeTopicId(node);
      if (topicId) {
        map.set(node.id, topicId);
      }
    }
    return map;
  }, [baseNodes]);

  const activeHoveredNodeId =
    hoveredNodeId && nodeTopicIdById.has(hoveredNodeId) ? hoveredNodeId : null;
  const activeFocusedNodeId =
    focusedNodeId && nodeTopicIdById.has(focusedNodeId) ? focusedNodeId : null;
  const tracedNodeId = activeHoveredNodeId ?? activeFocusedNodeId;

  const dependencyTrace = useMemo(
    () =>
      viewMode === "dependency"
        ? traceTopicPrerequisites(tracedNodeId, prerequisiteEdges)
        : traceTopicPrerequisites(null, prerequisiteEdges),
    [prerequisiteEdges, tracedNodeId, viewMode],
  );

  const studyPathTrace = useMemo(
    () =>
      viewMode === "study-path"
        ? traceStudyPathStep(tracedNodeId, studyPathEdgesModel)
        : traceStudyPathStep(null, studyPathEdgesModel),
    [studyPathEdgesModel, tracedNodeId, viewMode],
  );

  const activeTracedId =
    viewMode === "dependency" ? dependencyTrace.activeTopicId : studyPathTrace.activeStepId;

  const nodes = useMemo<RoadmapFlowNode[]>(
    () =>
      baseNodes.map((node) => {
        const measured = measuredById.get(node.id);
        if (isTopicFlowNode(node)) {
          let traceState: TopicTraceState = "idle";
          let prerequisiteDepth: PrerequisiteDepth = null;

          if (dependencyTrace.activeTopicId) {
            if (node.id === dependencyTrace.activeTopicId) {
              traceState = "active";
            } else if (dependencyTrace.prerequisiteTopicIds.has(node.id)) {
              traceState = "prerequisite";
              prerequisiteDepth = dependencyTrace.directPrerequisiteIds.has(node.id)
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

        if (isStudyStepFlowNode(node)) {
          let traceState: StudyStepTraceState = "idle";

          if (studyPathTrace.activeStepId) {
            if (node.id === studyPathTrace.activeStepId) {
              traceState = "active";
            } else if (studyPathTrace.neighborStepIds.has(node.id)) {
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
      }),
    [baseNodes, dependencyTrace, measuredById, selectedTopicId, studyPathTrace],
  );

  const edges = useMemo<DependencyFlowEdge[]>(
    () =>
      baseEdges.map((edge) => {
        const tracedEdgeIds =
          viewMode === "dependency"
            ? dependencyTrace.tracedEdgeIds
            : studyPathTrace.tracedEdgeIds;
        const traceState: EdgeTraceState = activeTracedId
          ? tracedEdgeIds.has(edge.id)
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
    [activeTracedId, baseEdges, dependencyTrace.tracedEdgeIds, studyPathTrace.tracedEdgeIds, viewMode],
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

  const handleTabKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        const nextMode: RoadmapViewMode =
          viewMode === "dependency" ? "study-path" : "dependency";
        handleViewModeSwitch(nextMode);
        if (nextMode === "dependency") {
          dependencyTabRef.current?.focus();
        } else {
          studyPathTabRef.current?.focus();
        }
      }
    },
    [handleViewModeSwitch, viewMode],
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
      data-testid="roadmap-canvas"
      data-view-mode={viewMode}
      data-traced-topic={activeTracedId ?? ""}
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
          <div
            role="tablist"
            aria-label="Roadmap view mode"
            data-testid="roadmap-view-switcher"
            className="inline-flex rounded-lg border border-neutral-800 bg-surface/95 p-0.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-sm"
          >
            <button
              ref={dependencyTabRef}
              type="button"
              role="tab"
              aria-selected={viewMode === "dependency"}
              onClick={() => handleViewModeSwitch("dependency")}
              onKeyDown={handleTabKeyDown}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors motion-reduce:transition-none",
                viewMode === "dependency"
                  ? "bg-neutral-800 text-ink-primary"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span>Dependency</span>
            </button>
            <button
              ref={studyPathTabRef}
              type="button"
              role="tab"
              aria-selected={viewMode === "study-path"}
              onClick={() => handleViewModeSwitch("study-path")}
              onKeyDown={handleTabKeyDown}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors motion-reduce:transition-none",
                viewMode === "study-path"
                  ? "bg-neutral-800 text-ink-primary"
                  : "text-ink-secondary hover:text-ink-primary",
              )}
            >
              <Route className="h-3.5 w-3.5" />
              <span>Study path</span>
            </button>
          </div>
        </Panel>
        <Controls showInteractive={false} position="bottom-left" />
      </ReactFlow>
    </div>
  );
}
