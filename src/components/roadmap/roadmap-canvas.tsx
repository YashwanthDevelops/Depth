"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
} from "react";
import {
  Background,
  BackgroundVariant,
  Panel,
  ReactFlow,
  type EdgeTypes,
  type NodeMouseHandler,
  type NodeTypes,
  type OnMoveEnd,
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
  diffRoadmapProgressTransitions,
  EMPTY_ROADMAP_PROGRESS_TRANSITIONS,
  type RoadmapProgress,
  type RoadmapProgressTransitions,
} from "@/lib/roadmap/progress";
import type { FocusReturnTarget } from "@/lib/shell/context-panel";
import {
  isStudyStepFlowNode,
  isSubtopicFlowNode,
  isTopicFlowNode,
  layoutDependencyRoadmap,
  layoutStudyPathRoadmap,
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
import {
  INITIAL_OVERVIEW_ZOOM,
  MAX_ROADMAP_ZOOM,
  MIN_ROADMAP_ZOOM,
  resolveCurrentTopicTargetNode,
  type CanvasViewport,
  type SemanticZoomScale,
} from "@/lib/roadmap/semantic-zoom";
import type { RoadmapViewportPersistence } from "@/lib/storage/use-roadmap-viewport-persistence";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { DependencyEdge } from "./dependency-edge";
import { RegionNode } from "./region-node";
import {
  RoadmapCameraController,
  type BranchCameraRequest,
} from "./roadmap-camera-controller";
import { deriveEdgeProgressState, styleRoadmapEdge } from "./roadmap-edge-styles";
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
  progress: RoadmapProgress;
  attemptsHydrated: boolean;
  selectedTopicId: string | null;
  selectedSubtopicId: string | null;
  expandedTopicIds: ReadonlySet<string>;
  isModalOpen?: boolean;
  viewportPersistence: RoadmapViewportPersistence;
  onSelectTopic: (topicId: string, returnFocusTo?: FocusReturnTarget) => void;
  onSelectSubtopic: (
    topicId: string,
    subtopicId: string,
    returnFocusTo?: FocusReturnTarget,
  ) => void;
  onClearSelection: () => void;
  onToggleExpandTopic: (topicId: string, anchorNodeId: string) => void;
}

const DEFAULT_OVERVIEW_VIEWPORT: CanvasViewport = {
  x: 0,
  y: 0,
  zoom: INITIAL_OVERVIEW_ZOOM,
};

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

function getFlowNodeStudyStepId(node: RoadmapFlowNode): string | null {
  if (isStudyStepFlowNode(node)) {
    return node.id;
  }
  if (isSubtopicFlowNode(node) && node.data.parentNodeId.startsWith("study-step-")) {
    return node.data.parentNodeId;
  }
  return null;
}

function projectFlowNode(
  node: RoadmapFlowNode,
  progress: RoadmapProgress,
  progressTransitions: RoadmapProgressTransitions,
  activeTrace: ActiveTrace,
  selectedTopicId: string | null,
  selectedSubtopicId: string | null,
  selectedSubtopicNodeId: string | null,
  hasExactSelectedSubtopicNode: boolean,
  measured?: { width?: number; height?: number },
): RoadmapFlowNode {
  const counts = progress.byNode.get(node.id);
  const next = progress.next;
  const isRecommended = node.id === next?.topicId || node.id === next?.stepId;
  const nextPracticeNumber = isRecommended ? next?.question.practiceNumber : undefined;
  const animateRingEntry = progressTransitions.enteredCoverageNodeIds.has(node.id);
  const pulseComplete = progressTransitions.completedNodeIds.has(node.id);
  const baseAriaLabel = node.ariaLabel?.replace(/, recommended next(?:\s+#\d+)?/i, "") ?? "";
  const ariaLabel = counts
    ? `${baseAriaLabel}, ${counts.coveredCount} covered, ${counts.independentCount} independent` +
      (isRecommended && nextPracticeNumber !== undefined
        ? `, recommended next #${nextPracticeNumber}`
        : "")
    : node.ariaLabel;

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
      ariaLabel,
      ...(measured ? { measured } : {}),
      selected: selectedSubtopicId === null && node.data.topic.id === selectedTopicId,
      data: {
        ...node.data,
        isRecommended,
        nextPracticeNumber,
        counts,
        animateRingEntry,
        pulseComplete,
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
      ariaLabel,
      ...(measured ? { measured } : {}),
      selected: selectedSubtopicId === null && node.data.step.topicId === selectedTopicId,
      data: {
        ...node.data,
        isRecommended,
        nextPracticeNumber,
        counts,
        animateRingEntry,
        pulseComplete,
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

    const isSelected =
      selectedSubtopicId !== null &&
      node.data.step.subtopicId === selectedSubtopicId &&
      (!hasExactSelectedSubtopicNode || node.id === selectedSubtopicNodeId);

    return {
      ...node,
      ariaLabel,
      ...(measured ? { measured } : {}),
      selected: isSelected,
      data: {
        ...node.data,
        counts,
        animateRingEntry,
        pulseComplete,
        traceState,
      },
    };
  }

  return measured ? { ...node, measured } : node;
}

export function RoadmapCanvas({
  topics,
  studyPath,
  viewMode,
  onViewModeChange,
  dependencyLayout,
  studyPathLayout,
  prerequisiteEdges,
  progress,
  attemptsHydrated,
  selectedTopicId,
  selectedSubtopicId,
  expandedTopicIds,
  isModalOpen = false,
  viewportPersistence,
  onSelectTopic,
  onSelectSubtopic,
  onClearSelection,
  onToggleExpandTopic,
}: RoadmapCanvasProps) {
  const recommendedTopicId = progress.next?.topicId ?? null;
  const recommendedStepId = progress.next?.stepId ?? null;
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [selectedSubtopicNodeId, setSelectedSubtopicNodeId] = useState<string | null>(null);
  const [zoomScale, setZoomScale] = useState<SemanticZoomScale>("overview");
  const [initialViewportReady, setInitialViewportReady] = useState(false);
  const [measuredById, setMeasuredById] = useState<
    ReadonlyMap<string, { width?: number; height?: number }>
  >(() => new Map());
  const [expandedDependencyLayout, setExpandedDependencyLayout] =
    useState<RoadmapLayoutResult | null>(null);
  const [branchCameraRequest, setBranchCameraRequest] =
    useState<BranchCameraRequest | null>(null);

  const prefersReducedMotion = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const pointerFocusingRef = useRef(false);
  const layoutRequestIdRef = useRef(0);
  const cameraSeqRef = useRef(0);
  const canPersistViewportRef = useRef(false);
  const getViewportRef = useRef<(() => CanvasViewport) | null>(null);

  const { viewportHydrated, isViewportPersisted, commitViewport } = viewportPersistence;

  const expandedKey = useMemo(
    () => [...expandedTopicIds].sort().join(","),
    [expandedTopicIds],
  );

  // Track real live progress transitions synchronously on render so ring-entry and
  // completion animations fire only when an attempt crosses a threshold — never on
  // reload hydration, view switching, branch expansion, or semantic-zoom remounts.
  const [transitionState, setTransitionState] = useState<{
    hydrated: boolean;
    progress: RoadmapProgress;
    viewMode: RoadmapViewMode;
    zoomScale: SemanticZoomScale;
    expandedKey: string;
    transitions: RoadmapProgressTransitions;
  }>({
    hydrated: attemptsHydrated,
    progress,
    viewMode,
    zoomScale,
    expandedKey,
    transitions: EMPTY_ROADMAP_PROGRESS_TRANSITIONS,
  });

  if (
    transitionState.hydrated !== attemptsHydrated ||
    transitionState.progress !== progress ||
    transitionState.viewMode !== viewMode ||
    transitionState.zoomScale !== zoomScale ||
    transitionState.expandedKey !== expandedKey
  ) {
    const isLiveProgressUpdate =
      transitionState.hydrated &&
      attemptsHydrated &&
      transitionState.progress !== progress &&
      transitionState.viewMode === viewMode &&
      transitionState.zoomScale === zoomScale &&
      transitionState.expandedKey === expandedKey;

    setTransitionState({
      hydrated: attemptsHydrated,
      progress,
      viewMode,
      zoomScale,
      expandedKey,
      transitions: isLiveProgressUpdate
        ? diffRoadmapProgressTransitions(transitionState.progress, progress)
        : EMPTY_ROADMAP_PROGRESS_TRANSITIONS,
    });
  }

  const progressTransitions = transitionState.transitions;

  useEffect(() => {
    if (
      progressTransitions.enteredCoverageNodeIds.size === 0 &&
      progressTransitions.completedNodeIds.size === 0
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      setTransitionState((current) =>
        current.transitions === EMPTY_ROADMAP_PROGRESS_TRANSITIONS
          ? current
          : { ...current, transitions: EMPTY_ROADMAP_PROGRESS_TRANSITIONS },
      );
    }, 500);
    return () => window.clearTimeout(timer);
  }, [progressTransitions]);

  useEffect(() => {
    const requestId = ++layoutRequestIdRef.current;

    if (expandedTopicIds.size === 0) {
      return;
    }

    let cancelled = false;

    void layoutDependencyRoadmap(
      topics,
      prerequisiteEdges,
      undefined,
      expandedTopicIds,
    ).then((layout) => {
      if (!cancelled && requestId === layoutRequestIdRef.current) {
        setExpandedDependencyLayout(layout);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [expandedKey, expandedTopicIds, prerequisiteEdges, topics]);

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
            undefined,
            topics,
            expandedTopicIds,
          ),
    [expandedTopicIds, studyPath, studyPathLayout, topics],
  );

  const activeLayout =
    viewMode === "dependency" ? activeDependencyLayout : activeStudyPathLayout;

  const currentTopicTarget = useMemo(
    () =>
      resolveCurrentTopicTargetNode(activeLayout.nodes, {
        viewMode,
        selectedTopicId,
        selectedStepId,
        recommendedTopicId,
        recommendedStepId,
      }),
    [
      activeLayout.nodes,
      recommendedStepId,
      recommendedTopicId,
      selectedStepId,
      selectedTopicId,
      viewMode,
    ],
  );

  const { nodeTopicIdById, nodeStepIdById, subtopicParentById, subtopicMetaById } =
    useMemo(() => {
      const topicMap = new Map<string, string>();
      const stepMap = new Map<string, string>();
      const parentMap = new Map<string, string>();
      const subtopicMap = new Map<string, { topicId: string; subtopicId: string }>();

      for (const node of activeLayout.nodes) {
        const topicId = getFlowNodeTopicId(node);
        if (topicId) {
          topicMap.set(node.id, topicId);
        }
        const stepId = getFlowNodeStudyStepId(node);
        if (stepId) {
          stepMap.set(node.id, stepId);
        }
        if (isSubtopicFlowNode(node)) {
          parentMap.set(node.id, node.data.parentNodeId);
          subtopicMap.set(node.id, {
            topicId: node.data.step.topicId,
            subtopicId: node.data.step.subtopicId,
          });
        }
      }

      return {
        nodeTopicIdById: topicMap,
        nodeStepIdById: stepMap,
        subtopicParentById: parentMap,
        subtopicMetaById: subtopicMap,
      };
    }, [activeLayout.nodes]);

  const hasExactSelectedSubtopicNode = Boolean(
    selectedSubtopicId &&
      selectedSubtopicNodeId &&
      subtopicMetaById.get(selectedSubtopicNodeId)?.subtopicId === selectedSubtopicId,
  );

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
        projectFlowNode(
          node,
          progress,
          progressTransitions,
          activeTrace,
          selectedTopicId,
          selectedSubtopicId,
          selectedSubtopicNodeId,
          hasExactSelectedSubtopicNode,
          measuredById.get(node.id),
        ),
      ),
    [
      activeLayout.nodes,
      progress,
      progressTransitions,
      activeTrace,
      hasExactSelectedSubtopicNode,
      measuredById,
      selectedSubtopicId,
      selectedSubtopicNodeId,
      selectedTopicId,
    ],
  );

  const selectedPathEdgeIds = useMemo<ReadonlySet<string>>(() => {
    if (!selectedTopicId) {
      return new Set<string>();
    }

    const highlighted = new Set<string>();

    if (viewMode === "dependency") {
      const trace = traceTopicPrerequisites(selectedTopicId, prerequisiteEdges);
      for (const id of trace.tracedEdgeIds) {
        highlighted.add(id);
      }
      for (const edge of activeLayout.edges) {
        const edgeKind = edge.data?.edgeKind;
        if (edgeKind === "subtopic-branch" && edge.source === selectedTopicId) {
          if (!selectedSubtopicId || edge.target === selectedSubtopicNodeId) {
            highlighted.add(edge.id);
          }
        } else if (
          edgeKind === "internal-study-path" &&
          subtopicParentById.get(edge.source) === selectedTopicId
        ) {
          highlighted.add(edge.id);
        }
      }
      return highlighted;
    }

    const activeStepIds = new Set<string>();
    if (selectedStepId) {
      activeStepIds.add(selectedStepId);
    } else {
      for (const node of activeLayout.nodes) {
        if (isStudyStepFlowNode(node) && node.data.step.topicId === selectedTopicId) {
          activeStepIds.add(node.id);
        }
      }
    }

    for (const stepId of activeStepIds) {
      const trace = traceStudyPathStep(stepId, studyPath.edges);
      for (const id of trace.tracedEdgeIds) {
        highlighted.add(id);
      }
    }

    for (const edge of activeLayout.edges) {
      const edgeKind = edge.data?.edgeKind;
      if (edgeKind === "subtopic-branch" && activeStepIds.has(edge.source)) {
        if (!selectedSubtopicId || edge.target === selectedSubtopicNodeId) {
          highlighted.add(edge.id);
        }
      } else if (
        edgeKind === "internal-study-path" &&
        activeStepIds.has(subtopicParentById.get(edge.source) ?? "")
      ) {
        highlighted.add(edge.id);
      }
    }

    return highlighted;
  }, [
    activeLayout.edges,
    activeLayout.nodes,
    prerequisiteEdges,
    selectedStepId,
    selectedSubtopicId,
    selectedSubtopicNodeId,
    selectedTopicId,
    studyPath.edges,
    subtopicParentById,
    viewMode,
  ]);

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

        const progressState = deriveEdgeProgressState(
          edgeKind,
          progress.byNode.get(edge.source),
          progress.byNode.get(edge.target),
        );
        const isSelectedPath = selectedPathEdgeIds.has(edge.id);

        return styleRoadmapEdge(
          edge,
          edgeKind,
          traceState,
          progressState,
          isSelectedPath,
        );
      }),
    [
      activeLayout.edges,
      activeTrace,
      progress.byNode,
      selectedPathEdgeIds,
      subtopicParentById,
    ],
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
      if (willExpand && anchorNodeId.startsWith("study-step-")) {
        setSelectedStepId(anchorNodeId);
      }
      onToggleExpandTopic(topicId, anchorNodeId);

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
      if (canPersistViewportRef.current && getViewportRef.current) {
        commitViewport(viewMode, getViewportRef.current());
      }
      setHoveredNodeId(null);
      setFocusedNodeId(null);
      setBranchCameraRequest(null);
      onViewModeChange(nextMode);
    },
    [commitViewport, onViewModeChange, viewMode],
  );

  const handleMoveEnd: OnMoveEnd = useCallback(
    (_event, viewport) => {
      if (!canPersistViewportRef.current) {
        return;
      }
      commitViewport(viewMode, viewport);
    },
    [commitViewport, viewMode],
  );

  const handleClearSelection = useCallback(() => {
    setFocusedNodeId(null);
    setSelectedStepId(null);
    setSelectedSubtopicNodeId(null);
    onClearSelection();
  }, [onClearSelection]);

  const handleInitialViewportReady = useCallback(() => {
    setInitialViewportReady(true);
  }, []);

  const handleNodesChange: OnNodesChange<RoadmapFlowNode> = useCallback(
    (changes) => {
      let nextSelectedSubtopic:
        | { nodeId: string; topicId: string; subtopicId: string }
        | undefined;
      let nextSelectedTopic: { nodeId: string; topicId: string } | undefined;
      let nextSelectedStepId: string | null | undefined;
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
              nodeId: change.id,
              topicId: subtopicMeta.topicId,
              subtopicId: subtopicMeta.subtopicId,
            };
            nextSelectedStepId = nodeStepIdById.get(change.id) ?? null;
          } else if (subtopicMeta.subtopicId === selectedSubtopicId) {
            deselectedNodeIds.add(change.id);
          }
          continue;
        }

        const topicId = nodeTopicIdById.get(change.id);
        if (!topicId) {
          continue;
        }
        if (change.selected) {
          nextSelectedTopic = { nodeId: change.id, topicId };
          nextSelectedStepId = nodeStepIdById.get(change.id) ?? null;
        } else if (selectedSubtopicId === null && topicId === selectedTopicId) {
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

      if (nextSelectedSubtopic) {
        setSelectedSubtopicNodeId(nextSelectedSubtopic.nodeId);
        setSelectedStepId(nextSelectedStepId ?? null);
        onSelectSubtopic(
          nextSelectedSubtopic.topicId,
          nextSelectedSubtopic.subtopicId,
          {
            kind: "roadmap-node",
            nodeId: nextSelectedSubtopic.nodeId,
            fallbackTopicId: nextSelectedSubtopic.topicId,
          },
        );
        return;
      }

      if (nextSelectedTopic) {
        setSelectedSubtopicNodeId(null);
        setSelectedStepId(nextSelectedStepId ?? null);
        onSelectTopic(nextSelectedTopic.topicId, {
          kind: "roadmap-node",
          nodeId: nextSelectedTopic.nodeId,
        });
        return;
      }

      if (selectedSubtopicId && deselectedNodeIds.size > 0) {
        const selectedSubtopicNodeIds = activeLayout.nodes
          .filter(
            (node) =>
              isSubtopicFlowNode(node) &&
              node.data.step.subtopicId === selectedSubtopicId &&
              (!hasExactSelectedSubtopicNode || node.id === selectedSubtopicNodeId),
          )
          .map((node) => node.id);

        if (
          selectedSubtopicNodeIds.length > 0 &&
          selectedSubtopicNodeIds.every((nodeId) => deselectedNodeIds.has(nodeId))
        ) {
          setSelectedSubtopicNodeId(null);
          setSelectedStepId(null);
          onClearSelection();
        }
        return;
      }

      if (selectedTopicId && selectedSubtopicId === null && deselectedNodeIds.size > 0) {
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
          setSelectedStepId(null);
          onClearSelection();
        }
      }
    },
    [
      activeLayout.nodes,
      hasExactSelectedSubtopicNode,
      nodeStepIdById,
      nodeTopicIdById,
      onClearSelection,
      onSelectSubtopic,
      onSelectTopic,
      selectedSubtopicId,
      selectedSubtopicNodeId,
      selectedTopicId,
      subtopicMetaById,
    ],
  );

  const handleNodeClick: NodeMouseHandler<RoadmapFlowNode> = useCallback(
    (_event, node) => {
      if (isSubtopicFlowNode(node)) {
        setSelectedSubtopicNodeId(node.id);
        setSelectedStepId(getFlowNodeStudyStepId(node));
        onSelectSubtopic(node.data.step.topicId, node.data.step.subtopicId, {
          kind: "roadmap-node",
          nodeId: node.id,
          fallbackTopicId: node.data.step.topicId,
        });
        return;
      }

      const topicId = getFlowNodeTopicId(node);
      if (topicId) {
        setSelectedSubtopicNodeId(null);
        setSelectedStepId(getFlowNodeStudyStepId(node));
        onSelectTopic(topicId, {
          kind: "roadmap-node",
          nodeId: node.id,
        });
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
      ref={canvasRef}
      id={ROADMAP_VIEW_PANEL_ID}
      role="tabpanel"
      aria-labelledby={getRoadmapTabId(viewMode)}
      data-testid="roadmap-canvas"
      data-view-mode={viewMode}
      data-zoom-scale={zoomScale}
      data-viewport-hydrated={viewportHydrated && initialViewportReady ? "true" : "false"}
      data-viewport-persisted={isViewportPersisted ? "true" : "false"}
      data-reduced-motion={prefersReducedMotion ? "true" : "false"}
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
        <div
          className={
            initialViewportReady
              ? "h-full w-full"
              : "pointer-events-none invisible h-full w-full"
          }
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            defaultViewport={DEFAULT_OVERVIEW_VIEWPORT}
            onNodesChange={handleNodesChange}
            onNodeClick={handleNodeClick}
            onNodeMouseEnter={handleNodeMouseEnter}
            onNodeMouseLeave={handleNodeMouseLeave}
            onMoveEnd={handleMoveEnd}
            onPaneClick={handleClearSelection}
            nodesDraggable={false}
            nodesConnectable={false}
            edgesFocusable={false}
            elementsSelectable
            minZoom={MIN_ROADMAP_ZOOM}
            maxZoom={MAX_ROADMAP_ZOOM}
            colorMode="dark"
          >
            <RoadmapCameraController
              canvasRef={canvasRef}
              viewMode={viewMode}
              activeLayout={activeLayout}
              currentTopicTarget={currentTopicTarget}
              branchCameraRequest={branchCameraRequest}
              isModalOpen={isModalOpen}
              viewportPersistence={viewportPersistence}
              canPersistViewportRef={canPersistViewportRef}
              getViewportRef={getViewportRef}
              onScaleChange={setZoomScale}
              onInitialViewportReady={handleInitialViewportReady}
            />
            <Background
              variant={BackgroundVariant.Dots}
              gap={24}
              size={1.25}
              color="#1F2633"
            />
            <Panel position="top-left" className="m-4">
              <RoadmapViewSwitcher
                viewMode={viewMode}
                onViewModeChange={handleViewModeSwitch}
              />
            </Panel>
          </ReactFlow>
        </div>
      </RoadmapInteractionProvider>
    </div>
  );
}
