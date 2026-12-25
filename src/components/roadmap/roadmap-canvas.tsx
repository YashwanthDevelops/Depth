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
  type StudyPath,
  type StudyPathTrace,
} from "@/lib/curriculum/study-path";
import type { PrerequisiteEdge, TopicDetail } from "@/lib/curriculum/types";
import {
  isStudyStepFlowNode,
  isSubtopicFlowNode,
  isTopicFlowNode,
  layoutDependencyRoadmap,
  layoutStudyPathRoadmap,
  STUDY_STEP_NODE_HEIGHT,
  STUDY_STEP_NODE_WIDTH,
  TOPIC_NODE_HEIGHT,
  TOPIC_NODE_WIDTH,
  type EdgeTraceState,
  type PrerequisiteDepth,
  type RoadmapEdgeKind,
  type RoadmapFlowEdge,
  type RoadmapFlowNode,
  type RoadmapLayoutResult,
  type RoadmapViewMode,
  type StudyStepTraceState,
  type SubtopicTraceState,
  type TopicTraceState,
} from "@/lib/roadmap/layout";
import { DependencyEdge } from "./dependency-edge";
import { RegionNode } from "./region-node";
import { RoadmapInteractionProvider } from "./roadmap-interaction-context";
import {
  getRoadmapTabId,
  ROADMAP_VIEW_PANEL_ID,
  RoadmapViewSwitcher,
} from "./roadmap-view-switcher";
import { StudyStepNode } from "./study-step-node";
import { SubtopicNode } from "./subtopic-node";
import { TopicNode } from "./topic-node";

interface RoadmapCanvasProps {
  topics: TopicDetail[];
  studyPath: StudyPath;
  viewMode: RoadmapViewMode;
  onViewModeChange: (mode: RoadmapViewMode) => void;
  dependencyLayout: RoadmapLayoutResult;
  studyPathLayout: RoadmapLayoutResult;
  prerequisiteEdges: readonly PrerequisiteEdge[];
  recommendedTopicId: string | null;
  recommendedStepId: string | null;
  selectedTopicId: string | null;
  selectedSubtopicId: string | null;
  expandedTopicIds: ReadonlySet<string>;
  onSelectTopic: (topicId: string | null) => void;
  onSelectSubtopic: (topicId: string, subtopicId: string) => void;
  onToggleExpandTopic: (topicId: string) => void;
}

interface BranchCameraRequest {
  seq: number;
  mode: RoadmapViewMode;
  anchorNodeId: string;
  topicId: string;
  action: "expand" | "collapse";
  restoreToggleFocus: boolean;
}

const nodeTypes: NodeTypes = {
  region: RegionNode,
  topic: TopicNode,
  studyStep: StudyStepNode,
  subtopic: SubtopicNode,
};

const edgeTypes: EdgeTypes = {
  smoothstep: DependencyEdge,
};

interface EdgeVisualStyle {
  zIndex: number;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  strokeDasharray?: string;
  markerColor?: string;
  markerSize?: number;
}

const EDGE_TRACE_STYLES: Readonly<
  Record<RoadmapEdgeKind, Readonly<Record<EdgeTraceState, EdgeVisualStyle>>>
> = {
  prerequisite: {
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
  },
  "study-path": {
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
  },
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

type ActiveTrace =
  | {
      mode: "dependency";
      activeId: string | null;
      activeSubtopicNodeId: string | null;
      trace: PrerequisiteTrace;
    }
  | {
      mode: "study-path";
      activeId: string | null;
      activeSubtopicNodeId: string | null;
      trace: StudyPathTrace;
    };

function getInteractiveNodeIdFromElement(element: EventTarget | null): string | null {
  if (!(element instanceof HTMLElement)) {
    return null;
  }
  const nodeElement = element.closest<HTMLElement>(
    ".react-flow__node-topic[data-id], .react-flow__node-studyStep[data-id], .react-flow__node-subtopic[data-id]",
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
  if (isSubtopicFlowNode(node)) {
    return node.data.step.topicId;
  }
  return null;
}

function projectFlowNode(
  node: RoadmapFlowNode,
  activeTrace: ActiveTrace,
  selectedTopicId: string | null,
  selectedSubtopicId: string | null,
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
      selected: node.data.topic.id === selectedTopicId && selectedSubtopicId === null,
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
      selected: node.data.step.topicId === selectedTopicId && selectedSubtopicId === null,
      data: {
        ...node.data,
        traceState,
      },
    };
  }

  if (isSubtopicFlowNode(node)) {
    let traceState: SubtopicTraceState = "idle";

    if (activeTrace.activeId) {
      if (activeTrace.activeSubtopicNodeId === node.id) {
        traceState = "active";
      } else if (node.data.parentNodeId === activeTrace.activeId) {
        traceState = "sibling";
      } else {
        traceState = "dimmed";
      }
    }

    return {
      ...node,
      ...(measured ? { measured } : {}),
      selected:
        node.data.step.topicId === selectedTopicId &&
        node.data.step.subtopicId === selectedSubtopicId,
      data: {
        ...node.data,
        traceState,
      },
    };
  }

  return measured ? { ...node, measured } : node;
}

function RoadmapViewportController({
  viewMode,
  activeLayout,
  branchCameraRequest,
  onBranchCameraHandled,
}: {
  viewMode: RoadmapViewMode;
  activeLayout: RoadmapLayoutResult;
  branchCameraRequest: BranchCameraRequest | null;
  onBranchCameraHandled: (seq: number) => void;
}) {
  const { fitView, setCenter, getZoom } = useReactFlow();
  const prefersReducedMotion = useReducedMotion();
  const previousViewModeRef = useRef<RoadmapViewMode>(viewMode);
  const handledSeqRef = useRef<number>(0);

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

  useEffect(() => {
    if (!branchCameraRequest || branchCameraRequest.mode !== viewMode) {
      return;
    }
    if (branchCameraRequest.seq <= handledSeqRef.current) {
      return;
    }

    const { seq, anchorNodeId, action, restoreToggleFocus } = branchCameraRequest;
    const anchorNode = activeLayout.nodes.find((node) => node.id === anchorNodeId);
    if (!anchorNode) {
      return;
    }

    const branchSubtopics = activeLayout.nodes.filter(
      (node) => isSubtopicFlowNode(node) && node.data.parentNodeId === anchorNodeId,
    );

    // Wait until the active layout reflects the requested expand/collapse state
    if (action === "expand" && branchSubtopics.length === 0) {
      return;
    }
    if (action === "collapse" && branchSubtopics.length > 0) {
      return;
    }

    handledSeqRef.current = seq;
    onBranchCameraHandled(seq);

    const frameId = requestAnimationFrame(() => {
      const duration = prefersReducedMotion ? 0 : 200;

      if (action === "expand") {
        void fitView({
          nodes: [
            { id: anchorNodeId },
            ...branchSubtopics.map((subtopic) => ({ id: subtopic.id })),
          ],
          padding: 0.22,
          maxZoom: 0.92,
          duration,
        });
      } else {
        const width = isStudyStepFlowNode(anchorNode)
          ? STUDY_STEP_NODE_WIDTH
          : TOPIC_NODE_WIDTH;
        const height = isStudyStepFlowNode(anchorNode)
          ? STUDY_STEP_NODE_HEIGHT
          : TOPIC_NODE_HEIGHT;
        const targetZoom = Math.min(Math.max(getZoom(), 0.55), 0.92);

        void setCenter(
          anchorNode.position.x + width / 2,
          anchorNode.position.y + height / 2,
          {
            zoom: targetZoom,
            duration,
          },
        );
      }

      if (restoreToggleFocus) {
        const activeEl = document.activeElement;
        if (!activeEl || activeEl === document.body) {
          const toggleButton = document.querySelector<HTMLButtonElement>(
            `[data-expand-toggle-for="${anchorNodeId}"]`,
          );
          toggleButton?.focus({ preventScroll: true });
        }
      }
    });

    return () => cancelAnimationFrame(frameId);
  }, [
    activeLayout.nodes,
    branchCameraRequest,
    fitView,
    getZoom,
    onBranchCameraHandled,
    prefersReducedMotion,
    setCenter,
    viewMode,
  ]);

  return null;
}

export function RoadmapCanvas({
  topics,
  studyPath,
  viewMode,
  onViewModeChange,
  dependencyLayout,
  studyPathLayout,
  prerequisiteEdges,
  recommendedTopicId,
  recommendedStepId,
  selectedTopicId,
  selectedSubtopicId,
  expandedTopicIds,
  onSelectTopic,
  onSelectSubtopic,
  onToggleExpandTopic,
}: RoadmapCanvasProps) {
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [measuredById, setMeasuredById] = useState<
    ReadonlyMap<string, { width?: number; height?: number }>
  >(() => new Map());
  const [expandedDependencyLayout, setExpandedDependencyLayout] = useState<{
    key: string;
    layout: RoadmapLayoutResult;
  } | null>(null);
  const [branchCameraRequest, setBranchCameraRequest] =
    useState<BranchCameraRequest | null>(null);

  const pointerFocusingRef = useRef(false);
  const layoutRequestIdRef = useRef(0);
  const cameraSeqRef = useRef(0);

  const expandedKey = useMemo(
    () => [...expandedTopicIds].sort().join(","),
    [expandedTopicIds],
  );

  useEffect(() => {
    if (expandedTopicIds.size === 0) {
      return;
    }

    const requestId = ++layoutRequestIdRef.current;
    let cancelled = false;

    void layoutDependencyRoadmap(
      topics,
      prerequisiteEdges,
      recommendedTopicId ?? undefined,
      expandedTopicIds,
    ).then((layout) => {
      if (!cancelled && requestId === layoutRequestIdRef.current) {
        setExpandedDependencyLayout({ key: expandedKey, layout });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [expandedKey, expandedTopicIds, prerequisiteEdges, recommendedTopicId, topics]);

  const activeDependencyLayout =
    expandedTopicIds.size === 0
      ? dependencyLayout
      : expandedDependencyLayout?.key === expandedKey
        ? expandedDependencyLayout.layout
        : (expandedDependencyLayout?.layout ?? dependencyLayout);

  const activeStudyPathLayout = useMemo(
    () =>
      expandedTopicIds.size === 0
        ? studyPathLayout
        : layoutStudyPathRoadmap(
            studyPath,
            recommendedStepId ?? undefined,
            topics,
            expandedTopicIds,
          ),
    [expandedTopicIds, recommendedStepId, studyPath, studyPathLayout, topics],
  );

  const activeLayout =
    viewMode === "dependency" ? activeDependencyLayout : activeStudyPathLayout;

  const { nodeTopicIdById, subtopicMetaById } = useMemo(() => {
    const topicMap = new Map<string, string>();
    const subtopicMap = new Map<
      string,
      { topicId: string; subtopicId: string; parentNodeId: string }
    >();

    for (const node of activeLayout.nodes) {
      const topicId = getFlowNodeTopicId(node);
      if (topicId) {
        topicMap.set(node.id, topicId);
      }
      if (isSubtopicFlowNode(node)) {
        subtopicMap.set(node.id, {
          topicId: node.data.step.topicId,
          subtopicId: node.data.step.subtopicId,
          parentNodeId: node.data.parentNodeId,
        });
      }
    }

    return { nodeTopicIdById: topicMap, subtopicMetaById: subtopicMap };
  }, [activeLayout.nodes]);

  const activeHoveredNodeId =
    hoveredNodeId && nodeTopicIdById.has(hoveredNodeId) ? hoveredNodeId : null;
  const activeFocusedNodeId =
    focusedNodeId && nodeTopicIdById.has(focusedNodeId) ? focusedNodeId : null;
  const tracedRawNodeId = activeHoveredNodeId ?? activeFocusedNodeId;

  const activeTrace = useMemo<ActiveTrace>(() => {
    const subtopicMeta = tracedRawNodeId ? subtopicMetaById.get(tracedRawNodeId) : undefined;
    const tracedParentNodeId = subtopicMeta ? subtopicMeta.parentNodeId : tracedRawNodeId;
    const activeSubtopicNodeId = subtopicMeta ? tracedRawNodeId : null;

    if (viewMode === "dependency") {
      const trace = traceTopicPrerequisites(tracedParentNodeId, prerequisiteEdges);
      return {
        mode: "dependency",
        activeId: trace.activeTopicId,
        activeSubtopicNodeId,
        trace,
      };
    }

    const trace = traceStudyPathStep(tracedParentNodeId, studyPath.edges);
    return {
      mode: "study-path",
      activeId: trace.activeStepId,
      activeSubtopicNodeId,
      trace,
    };
  }, [prerequisiteEdges, studyPath.edges, subtopicMetaById, tracedRawNodeId, viewMode]);

  const nodes = useMemo<RoadmapFlowNode[]>(
    () =>
      activeLayout.nodes.map((node) =>
        projectFlowNode(
          node,
          activeTrace,
          selectedTopicId,
          selectedSubtopicId,
          measuredById.get(node.id),
        ),
      ),
    [activeLayout.nodes, activeTrace, measuredById, selectedSubtopicId, selectedTopicId],
  );

  const edges = useMemo<RoadmapFlowEdge[]>(
    () =>
      activeLayout.edges.map((edge) => {
        const edgeKind: RoadmapEdgeKind = edge.data?.edgeKind ?? "prerequisite";
        let traceState: EdgeTraceState = "idle";

        if (activeTrace.activeId) {
          if (edgeKind === "subtopic-branch") {
            traceState = edge.source === activeTrace.activeId ? "traced" : "dimmed";
          } else if (edgeKind === "internal-study-path") {
            const sourceMeta = subtopicMetaById.get(edge.source);
            traceState =
              sourceMeta?.parentNodeId === activeTrace.activeId ? "traced" : "dimmed";
          } else {
            traceState = activeTrace.trace.tracedEdgeIds.has(edge.id)
              ? "traced"
              : "dimmed";
          }
        }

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
            traceState,
            edgeKind,
          },
        };
      }),
    [activeLayout.edges, activeTrace, subtopicMetaById],
  );

  const handleToggleExpandWithFocus = useCallback(
    (topicId: string, anchorNodeId: string) => {
      const willExpand = !expandedTopicIds.has(topicId);
      const activeEl = document.activeElement;
      const restoreToggleFocus =
        activeEl instanceof HTMLElement &&
        activeEl.dataset.expandToggleFor === anchorNodeId;

      onToggleExpandTopic(topicId);

      const seq = ++cameraSeqRef.current;
      setBranchCameraRequest({
        seq,
        mode: viewMode,
        anchorNodeId,
        topicId,
        action: willExpand ? "expand" : "collapse",
        restoreToggleFocus,
      });
    },
    [expandedTopicIds, onToggleExpandTopic, viewMode],
  );

  const handleBranchCameraHandled = useCallback((seq: number) => {
    setBranchCameraRequest((current) => (current?.seq === seq ? null : current));
  }, []);

  const interactionContextValue = useMemo(
    () => ({ onToggleExpandTopic: handleToggleExpandWithFocus }),
    [handleToggleExpandWithFocus],
  );

  const handleViewModeSwitch = useCallback(
    (nextMode: RoadmapViewMode) => {
      if (nextMode === viewMode) {
        return;
      }
      setHoveredNodeId(null);
      setFocusedNodeId(null);
      setBranchCameraRequest(null);
      onViewModeChange(nextMode);
    },
    [onViewModeChange, viewMode],
  );

  const handleNodesChange: OnNodesChange<RoadmapFlowNode> = useCallback(
    (changes) => {
      let nextSelectedTopicId: string | undefined;
      let nextSelectedSubtopic: { topicId: string; subtopicId: string } | undefined;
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
        const subtopicMeta = subtopicMetaById.get(change.id);
        if (subtopicMeta) {
          if (change.selected) {
            nextSelectedSubtopic = {
              topicId: subtopicMeta.topicId,
              subtopicId: subtopicMeta.subtopicId,
            };
          } else if (subtopicMeta.topicId === selectedTopicId) {
            deselectedNodeIds.add(change.id);
          }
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

      if (nextSelectedSubtopic !== undefined) {
        onSelectSubtopic(nextSelectedSubtopic.topicId, nextSelectedSubtopic.subtopicId);
        return;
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
    [
      nodeTopicIdById,
      onSelectSubtopic,
      onSelectTopic,
      selectedTopicId,
      subtopicMetaById,
    ],
  );

  const handleNodeClick: NodeMouseHandler<RoadmapFlowNode> = useCallback(
    (_event, node) => {
      if (isSubtopicFlowNode(node)) {
        onSelectSubtopic(node.data.step.topicId, node.data.step.subtopicId);
        return;
      }
      const topicId = getFlowNodeTopicId(node);
      if (topicId) {
        onSelectTopic(topicId);
      }
    },
    [onSelectSubtopic, onSelectTopic],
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
      data-expanded-topics={expandedKey}
      className="relative h-full w-full bg-canvas"
      onPointerDownCapture={handlePointerDownCapture}
      onKeyDownCapture={handleKeyDownCapture}
      onFocus={handleCanvasFocus}
      onBlur={handleCanvasBlur}
    >
      <RoadmapInteractionProvider value={interactionContextValue}>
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
          <RoadmapViewportController
            viewMode={viewMode}
            activeLayout={activeLayout}
            branchCameraRequest={branchCameraRequest}
            onBranchCameraHandled={handleBranchCameraHandled}
          />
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
      </RoadmapInteractionProvider>
    </div>
  );
}
