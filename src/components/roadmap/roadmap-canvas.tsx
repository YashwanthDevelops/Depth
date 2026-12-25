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
import { styleRoadmapEdge } from "./roadmap-edge-styles";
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
  expandedTopicIds: ReadonlySet<string>;
  onSelectTopic: (topicId: string | null) => void;
  onToggleExpandTopic: (topicId: string) => void;
}

interface BranchCameraRequest {
  seq: number;
  mode: RoadmapViewMode;
  anchorNodeId: string;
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

type ActiveTrace =
  | {
      mode: "dependency";
      activeBranchNodeId: string | null;
      activeSubtopicNodeId: string | null;
      trace: PrerequisiteTrace;
    }
  | {
      mode: "study-path";
      activeBranchNodeId: string | null;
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

  if (isSubtopicFlowNode(node)) {
    let traceState: SubtopicTraceState = "idle";

    if (activeTrace.activeBranchNodeId) {
      if (activeTrace.activeSubtopicNodeId === node.id) {
        traceState = "active";
      } else if (node.data.parentNodeId === activeTrace.activeBranchNodeId) {
        traceState = "sibling";
      } else {
        traceState = "dimmed";
      }
    }

    return {
      ...node,
      ...(measured ? { measured } : {}),
      selected: false,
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
}: {
  viewMode: RoadmapViewMode;
  activeLayout: RoadmapLayoutResult;
  branchCameraRequest: BranchCameraRequest | null;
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
        const width = anchorNode.initialWidth ?? TOPIC_NODE_WIDTH;
        const height = anchorNode.initialHeight ?? TOPIC_NODE_HEIGHT;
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
  expandedTopicIds,
  onSelectTopic,
  onToggleExpandTopic,
}: RoadmapCanvasProps) {
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [measuredById, setMeasuredById] = useState<
    ReadonlyMap<string, { width?: number; height?: number }>
  >(() => new Map());
  const [expandedDependencyLayout, setExpandedDependencyLayout] =
    useState<RoadmapLayoutResult | null>(null);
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
    const requestId = ++layoutRequestIdRef.current;

    if (expandedTopicIds.size === 0) {
      return;
    }

    let cancelled = false;

    void layoutDependencyRoadmap(
      topics,
      prerequisiteEdges,
      recommendedTopicId ?? undefined,
      expandedTopicIds,
    ).then((layout) => {
      if (!cancelled && requestId === layoutRequestIdRef.current) {
        setExpandedDependencyLayout(layout);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [expandedKey, expandedTopicIds, prerequisiteEdges, recommendedTopicId, topics]);

  const activeDependencyLayout =
    expandedTopicIds.size === 0
      ? dependencyLayout
      : (expandedDependencyLayout ?? dependencyLayout);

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

  const { nodeTopicIdById, subtopicParentById } = useMemo(() => {
    const topicMap = new Map<string, string>();
    const parentMap = new Map<string, string>();

    for (const node of activeLayout.nodes) {
      const topicId = getFlowNodeTopicId(node);
      if (topicId) {
        topicMap.set(node.id, topicId);
      }
      if (isSubtopicFlowNode(node)) {
        parentMap.set(node.id, node.data.parentNodeId);
      }
    }

    return { nodeTopicIdById: topicMap, subtopicParentById: parentMap };
  }, [activeLayout.nodes]);

  const activeHoveredNodeId =
    hoveredNodeId && nodeTopicIdById.has(hoveredNodeId) ? hoveredNodeId : null;
  const activeFocusedNodeId =
    focusedNodeId && nodeTopicIdById.has(focusedNodeId) ? focusedNodeId : null;
  const tracedRawNodeId = activeHoveredNodeId ?? activeFocusedNodeId;

  const activeTrace = useMemo<ActiveTrace>(() => {
    const tracedParentNodeId =
      (tracedRawNodeId ? subtopicParentById.get(tracedRawNodeId) : undefined) ??
      tracedRawNodeId;
    const activeSubtopicNodeId =
      tracedRawNodeId && subtopicParentById.has(tracedRawNodeId) ? tracedRawNodeId : null;

    if (viewMode === "dependency") {
      const trace = traceTopicPrerequisites(tracedParentNodeId, prerequisiteEdges);
      return {
        mode: "dependency",
        activeBranchNodeId: trace.activeTopicId,
        activeSubtopicNodeId,
        trace,
      };
    }

    const trace = traceStudyPathStep(tracedParentNodeId, studyPath.edges);
    return {
      mode: "study-path",
      activeBranchNodeId: trace.activeStepId,
      activeSubtopicNodeId,
      trace,
    };
  }, [prerequisiteEdges, studyPath.edges, subtopicParentById, tracedRawNodeId, viewMode]);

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
        const edgeKind: RoadmapEdgeKind = edge.data?.edgeKind ?? "prerequisite";
        let traceState: EdgeTraceState = "idle";

        if (activeTrace.activeBranchNodeId) {
          if (edgeKind === "subtopic-branch") {
            traceState =
              edge.source === activeTrace.activeBranchNodeId ? "traced" : "dimmed";
          } else if (edgeKind === "internal-study-path") {
            traceState =
              subtopicParentById.get(edge.source) === activeTrace.activeBranchNodeId
                ? "traced"
                : "dimmed";
          } else {
            traceState = activeTrace.trace.tracedEdgeIds.has(edge.id)
              ? "traced"
              : "dimmed";
          }
        }

        return styleRoadmapEdge(edge, edgeKind, traceState);
      }),
    [activeLayout.edges, activeTrace, subtopicParentById],
  );

  const handleToggleExpandBranch = useCallback(
    (topicId: string, anchorNodeId: string) => {
      const willExpand = !expandedTopicIds.has(topicId);
      const willCollapseAll = !willExpand && expandedTopicIds.size === 1;
      const activeEl = document.activeElement;
      const restoreToggleFocus =
        activeEl instanceof HTMLElement &&
        activeEl.dataset.expandToggleFor === anchorNodeId;

      if (willCollapseAll) {
        setExpandedDependencyLayout(null);
      }
      onToggleExpandTopic(topicId);

      const seq = ++cameraSeqRef.current;
      setBranchCameraRequest({
        seq,
        mode: viewMode,
        anchorNodeId,
        action: willExpand ? "expand" : "collapse",
        restoreToggleFocus,
      });
    },
    [expandedTopicIds, onToggleExpandTopic, viewMode],
  );

  const interactionContextValue = useMemo(
    () => ({ onToggleExpandTopic: handleToggleExpandBranch }),
    [handleToggleExpandBranch],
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
        // Only parent topic / study-step nodes carry `selected: true`
        const selectedParentNodeIds = activeLayout.nodes
          .filter(
            (node) =>
              (isTopicFlowNode(node) && node.data.topic.id === selectedTopicId) ||
              (isStudyStepFlowNode(node) && node.data.step.topicId === selectedTopicId),
          )
          .map((node) => node.id);

        if (
          selectedParentNodeIds.length > 0 &&
          selectedParentNodeIds.every((nodeId) => deselectedNodeIds.has(nodeId))
        ) {
          onSelectTopic(null);
        }
      }
    },
    [activeLayout.nodes, nodeTopicIdById, onSelectTopic, selectedTopicId],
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
      data-traced-node={activeTrace.activeBranchNodeId ?? ""}
      data-traced-topic={
        viewMode === "dependency" ? (activeTrace.activeBranchNodeId ?? "") : ""
      }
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
