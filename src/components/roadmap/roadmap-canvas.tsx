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
import {
  Background,
  BackgroundVariant,
  MiniMap,
  Panel,
  ReactFlow,
  type EdgeTypes,
  type NodeMouseHandler,
  type NodeTypes,
  type OnMoveEnd,
  type OnNodesChange,
} from "@xyflow/react";
import { getSubtopicNodeId } from "@/lib/curriculum/internal-paths";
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
  deriveDependencyExpansionContext,
  deriveStudyPathExpansionContext,
  type DependencyExpansionContext,
  type StudyPathExpansionContext,
} from "@/lib/roadmap/expansion";
import {
  isStudyStepFlowNode,
  isSubtopicFlowNode,
  isTopicFlowNode,
  layoutDependencyRoadmap,
  layoutStudyPathRoadmap,
  type EdgeTraceState,
  type ExpansionNodeRole,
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
  resolveEffectiveExpandedTopicIds,
  resolveSelectedPathEdgeIds,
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
import { RoadmapCanvasSkeleton } from "@/components/shell/skeletons";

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
  minimapVisible: boolean;
  isFocusModeActive: boolean;
  viewportPersistence: RoadmapViewportPersistence;
  onSelectTopic: (topicId: string, returnFocusTo?: FocusReturnTarget) => void;
  onSelectSubtopic: (
    topicId: string,
    subtopicId: string,
    returnFocusTo?: FocusReturnTarget,
  ) => void;
  onClearSelection: () => void;
  onToggleExpandTopic: (topicId: string) => void;
  onToggleMinimap: () => void;
  onToggleFocusMode: () => void;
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

function doesSubtopicNodeMatchSubtopicId(
  nodeId: string,
  subtopicId: string,
): boolean {
  return nodeId === subtopicId || nodeId.endsWith(`--${subtopicId}`);
}

type ActiveExpansionContext =
  | {
      mode: "dependency";
      context: DependencyExpansionContext;
      activeRegions: ReadonlySet<string>;
    }
  | {
      mode: "study-path";
      context: StudyPathExpansionContext;
    };

function projectFlowNode(
  node: RoadmapFlowNode,
  progress: RoadmapProgress,
  progressTransitions: RoadmapProgressTransitions,
  activeTrace: ActiveTrace,
  expansionContext: ActiveExpansionContext,
  selectedTopicId: string | null,
  selectedSubtopicId: string | null,
  selectedSubtopicNodeId: string | null,
  hasExactSelectedSubtopicNode: boolean,
  measured?: { width?: number; height?: number },
): RoadmapFlowNode {
  const counts = progress.byNode.get(node.id);
  const next = progress.next;
  const isRecommended = isSubtopicFlowNode(node)
    ? Boolean(
        next &&
          (node.id === next.question.subtopicId ||
            node.id === getSubtopicNodeId(next.stepId, next.question.subtopicId)),
      )
    : node.id === next?.topicId || node.id === next?.stepId;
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

  if (node.type === "region" && expansionContext.mode === "dependency") {
    const isMuted = Boolean(
      expansionContext.context.activeTopicId &&
        !expansionContext.activeRegions.has(node.data.region),
    );
    return {
      ...node,
      ...(measured ? { measured } : {}),
      data: {
        ...node.data,
        expansionMuted: isMuted,
      },
    };
  }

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

    let expansionRole: ExpansionNodeRole = null;
    if (
      expansionContext.mode === "dependency" &&
      expansionContext.context.activeTopicId
    ) {
      if (node.id === expansionContext.context.activeTopicId) {
        expansionRole = "active";
      } else if (expansionContext.context.directPrerequisiteIds.has(node.id)) {
        expansionRole = "direct-prerequisite";
      } else {
        expansionRole = "unrelated";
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
        expansionRole,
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

    let expansionRole: ExpansionNodeRole = null;
    if (
      expansionContext.mode === "study-path" &&
      expansionContext.context.activeStepIds.size > 0
    ) {
      if (expansionContext.context.activeStepIds.has(node.id)) {
        expansionRole = "active";
      } else if (expansionContext.context.directNeighborStepIds.has(node.id)) {
        expansionRole = "direct-prerequisite";
      } else {
        expansionRole = "unrelated";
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
        expansionRole,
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
        isRecommended,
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
  minimapVisible,
  isFocusModeActive,
  viewportPersistence,
  onSelectTopic,
  onSelectSubtopic,
  onClearSelection,
  onToggleExpandTopic,
  onToggleMinimap,
  onToggleFocusMode,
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
  const [manualCameraInputSeq, setManualCameraInputSeq] = useState(0);

  const prefersReducedMotion = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const pointerFocusingRef = useRef(false);
  const foldedTopicInTickRef = useRef<string | null>(null);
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

  const effectiveExpandedTopicIds = useMemo(
    () => resolveEffectiveExpandedTopicIds(expandedTopicIds, zoomScale),
    [expandedTopicIds, zoomScale],
  );

  const activeDependencyLayout =
    effectiveExpandedTopicIds.size === 0
      ? dependencyLayout
      : (expandedDependencyLayout ?? dependencyLayout);

  const activeStudyPathLayout = useMemo(
    () =>
      effectiveExpandedTopicIds.size === 0
        ? studyPathLayout
        : layoutStudyPathRoadmap(
            studyPath,
            undefined,
            topics,
            effectiveExpandedTopicIds,
          ),
    [effectiveExpandedTopicIds, studyPath, studyPathLayout, topics],
  );

  const activeLayout =
    viewMode === "dependency" ? activeDependencyLayout : activeStudyPathLayout;

  const stepTopicIdByStepId = useMemo(
    () => new Map(studyPath.steps.map((step) => [step.id, step.topicId])),
    [studyPath.steps],
  );

  const effectiveSelectedStepId =
    selectedTopicId &&
    selectedStepId &&
    stepTopicIdByStepId.get(selectedStepId) === selectedTopicId
      ? selectedStepId
      : null;

  useEffect(() => {
    if (
      selectedStepId !== null &&
      (!selectedTopicId || stepTopicIdByStepId.get(selectedStepId) !== selectedTopicId)
    ) {
      setSelectedStepId(null);
    }
  }, [selectedStepId, selectedTopicId, stepTopicIdByStepId]);

  useEffect(() => {
    if (
      selectedSubtopicNodeId !== null &&
      (!selectedSubtopicId ||
        !doesSubtopicNodeMatchSubtopicId(selectedSubtopicNodeId, selectedSubtopicId))
    ) {
      setSelectedSubtopicNodeId(null);
    }
  }, [selectedSubtopicId, selectedSubtopicNodeId]);

  const currentTopicTarget = useMemo(
    () =>
      resolveCurrentTopicTargetNode(activeLayout.nodes, {
        viewMode,
        selectedTopicId,
        selectedStepId: effectiveSelectedStepId,
        recommendedTopicId,
        recommendedStepId,
      }),
    [
      activeLayout.nodes,
      effectiveSelectedStepId,
      recommendedStepId,
      recommendedTopicId,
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
  const activeSelectedNodeId =
    hasExactSelectedSubtopicNode && selectedSubtopicNodeId
      ? selectedSubtopicNodeId
      : viewMode === "study-path" && effectiveSelectedStepId && nodeTopicIdById.has(effectiveSelectedStepId)
        ? effectiveSelectedStepId
        : selectedTopicId && nodeTopicIdById.has(selectedTopicId)
          ? selectedTopicId
          : null;
  const tracedRawNodeId =
    activeHoveredNodeId ?? activeFocusedNodeId ?? activeSelectedNodeId;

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

  const expandedTopicId = useMemo(
    () => [...effectiveExpandedTopicIds][0] ?? null,
    [effectiveExpandedTopicIds],
  );

  const expansionContext = useMemo<ActiveExpansionContext>(() => {
    if (viewMode === "dependency") {
      const context = deriveDependencyExpansionContext(
        expandedTopicId,
        prerequisiteEdges,
      );
      const activeRegions = new Set<string>();
      if (context.activeTopicId) {
        for (const topic of topics) {
          if (
            topic.id === context.activeTopicId ||
            context.directPrerequisiteIds.has(topic.id)
          ) {
            activeRegions.add(topic.region);
          }
        }
      }
      return {
        mode: "dependency",
        context,
        activeRegions,
      };
    }

    return {
      mode: "study-path",
      context: deriveStudyPathExpansionContext(
        expandedTopicId,
        activeLayout.nodes,
        studyPath.edges,
      ),
    };
  }, [
    activeLayout.nodes,
    expandedTopicId,
    prerequisiteEdges,
    studyPath.edges,
    topics,
    viewMode,
  ]);

  const nodes = useMemo<RoadmapFlowNode[]>(
    () =>
      activeLayout.nodes.map((node) =>
        projectFlowNode(
          node,
          progress,
          progressTransitions,
          activeTrace,
          expansionContext,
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
      expansionContext,
      hasExactSelectedSubtopicNode,
      measuredById,
      selectedSubtopicId,
      selectedSubtopicNodeId,
      selectedTopicId,
    ],
  );

  const selectedPathEdgeIds = useMemo<ReadonlySet<string>>(
    () =>
      resolveSelectedPathEdgeIds({
        viewMode,
        nodes: activeLayout.nodes,
        edges: activeLayout.edges,
        prerequisiteEdges,
        studyPathEdges: studyPath.edges,
        selectedTopicId,
        selectedStepId: effectiveSelectedStepId,
        selectedSubtopicId,
        selectedSubtopicNodeId,
      }),
    [
      activeLayout.edges,
      activeLayout.nodes,
      effectiveSelectedStepId,
      prerequisiteEdges,
      selectedSubtopicId,
      selectedSubtopicNodeId,
      selectedTopicId,
      studyPath.edges,
      viewMode,
    ],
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

        const progressState = deriveEdgeProgressState(
          edgeKind,
          progress.byNode.get(edge.source),
          progress.byNode.get(edge.target),
        );
        const isSelectedPath = selectedPathEdgeIds.has(edge.id);
        let isExpansionMuted = false;
        if (!activeTrace.activeBranchNodeId && expandedTopicId) {
          if (edgeKind === "prerequisite" && expansionContext.mode === "dependency") {
            isExpansionMuted = !expansionContext.context.directPrerequisiteEdgeIds.has(
              edge.id,
            );
          } else if (
            edgeKind === "study-path" &&
            expansionContext.mode === "study-path"
          ) {
            isExpansionMuted = !expansionContext.context.directEdgeIds.has(edge.id);
          }
        }

        const styledEdge = styleRoadmapEdge(
          edge,
          edgeKind,
          traceState,
          progressState,
          isSelectedPath,
          isExpansionMuted,
        );
        return {
          ...styledEdge,
          data: styledEdge.data
            ? {
                ...styledEdge.data,
                traceKey: activeTrace.activeBranchNodeId,
              }
            : styledEdge.data,
        };
      }),
    [
      activeLayout.edges,
      activeTrace,
      expandedTopicId,
      expansionContext,
      progress.byNode,
      selectedPathEdgeIds,
      subtopicParentById,
    ],
  );

  const handleToggleExpandBranch = useCallback(
    (topicId: string, anchorNodeId: string) => {
      const isAlreadyExpanded = expandedTopicIds.has(topicId);
      const isRestoringFromOverview =
        zoomScale === "overview" && isAlreadyExpanded;
      const willExpand = isRestoringFromOverview || !isAlreadyExpanded;
      const willCollapseAll = !willExpand;
      const activeEl = document.activeElement;
      const restoreToggleFocus =
        activeEl instanceof HTMLElement &&
        activeEl.dataset.expandToggleFor === anchorNodeId;

      const anchorNode = activeLayout.nodes.find((node) => node.id === anchorNodeId);
      const previousParentPosition = anchorNode
        ? { x: anchorNode.position.x, y: anchorNode.position.y }
        : null;
      const previousViewport = getViewportRef.current?.() ?? null;

      if (willCollapseAll) {
        setExpandedDependencyLayout(null);
      }
      if (willExpand && anchorNodeId.startsWith("study-step-")) {
        setSelectedStepId(anchorNodeId);
      }
      if (!isRestoringFromOverview) {
        onToggleExpandTopic(topicId);
      }

      const seq = ++cameraSeqRef.current;
      setBranchCameraRequest({
        seq,
        mode: viewMode,
        topicId,
        anchorNodeId,
        action: willExpand ? "expand" : "collapse",
        ensureDetailZoom: willExpand && zoomScale === "overview",
        restoreToggleFocus,
        previousParentPosition,
        previousViewport,
      });
    },
    [activeLayout.nodes, expandedTopicIds, onToggleExpandTopic, viewMode, zoomScale],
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
        if (effectiveExpandedTopicIds.has(nextSelectedTopic.topicId)) {
          // Pointer clicks fold in handleNodeClick; keyboard Enter folds in handleKeyDownCapture.
          return;
        }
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
      effectiveExpandedTopicIds,
      handleToggleExpandBranch,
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
        if (effectiveExpandedTopicIds.has(topicId)) {
          if (foldedTopicInTickRef.current === topicId) {
            return;
          }
          foldedTopicInTickRef.current = topicId;
          queueMicrotask(() => {
            if (foldedTopicInTickRef.current === topicId) {
              foldedTopicInTickRef.current = null;
            }
          });
          handleToggleExpandBranch(topicId, node.id);
          return;
        }
        setSelectedSubtopicNodeId(null);
        setSelectedStepId(getFlowNodeStudyStepId(node));
        onSelectTopic(topicId, {
          kind: "roadmap-node",
          nodeId: node.id,
        });
      }
    },
    [effectiveExpandedTopicIds, handleToggleExpandBranch, onSelectSubtopic, onSelectTopic],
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

  const handleKeyDownCapture = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      pointerFocusingRef.current = false;
      if (event.key !== "Enter" && event.key !== " ") {
        return;
      }
      const target = event.target;
      if (
        !(target instanceof HTMLElement) ||
        target.closest("[data-expand-toggle-for]")
      ) {
        return;
      }
      if (
        !target.classList.contains("react-flow__node-topic") &&
        !target.classList.contains("react-flow__node-studyStep")
      ) {
        return;
      }
      const nodeId = target.dataset.id;
      const topicId = nodeId ? nodeTopicIdById.get(nodeId) : undefined;
      if (nodeId && topicId && effectiveExpandedTopicIds.has(topicId)) {
        event.preventDefault();
        event.stopPropagation();
        handleToggleExpandBranch(topicId, nodeId);
      }
    },
    [effectiveExpandedTopicIds, handleToggleExpandBranch, nodeTopicIdById],
  );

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
      data-children-suppressed={
        expandedTopicIds.size > 0 && effectiveExpandedTopicIds.size === 0
          ? "true"
          : "false"
      }
      data-minimap-visible={minimapVisible ? "true" : "false"}
      className="relative h-full w-full overflow-hidden bg-canvas"
      onPointerDownCapture={handlePointerDownCapture}
      onKeyDownCapture={handleKeyDownCapture}
      onFocus={handleCanvasFocus}
      onBlur={handleCanvasBlur}
    >
      <RoadmapInteractionProvider value={interactionContextValue}>
        {!(viewportHydrated && initialViewportReady && attemptsHydrated) && (
          <RoadmapCanvasSkeleton />
        )}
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
            onMoveStart={(event) => {
              if (event) {
                setManualCameraInputSeq((seq) => seq + 1);
              }
            }}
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
              selectedNodeId={activeSelectedNodeId}
              manualCameraInputSeq={manualCameraInputSeq}
              branchCameraRequest={branchCameraRequest}
              expandedTopicIds={expandedTopicIds}
              attemptsHydrated={attemptsHydrated}
              isModalOpen={isModalOpen}
              minimapVisible={minimapVisible}
              isFocusModeActive={isFocusModeActive}
              viewportPersistence={viewportPersistence}
              canPersistViewportRef={canPersistViewportRef}
              getViewportRef={getViewportRef}
              onScaleChange={setZoomScale}
              onInitialViewportReady={handleInitialViewportReady}
              onToggleMinimap={onToggleMinimap}
              onToggleFocusMode={onToggleFocusMode}
            />
            {minimapVisible && (
              <MiniMap
                ariaLabel="Roadmap minimap"
                position="bottom-right"
                pannable
                zoomable
                bgColor="#0D1015"
                maskColor="rgba(9, 11, 15, 0.72)"
                nodeColor={(node) => {
                  if (node.type === "region") return "rgba(38, 45, 56, 0.35)";
                  if (node.selected) return "#7FA2D6";
                  if (node.type === "subtopic") return "#2B3444";
                  return "#1E2532";
                }}
                nodeStrokeColor={(node) => {
                  if (node.type === "region") return "#262D38";
                  if (node.selected) return "#7FA2D6";
                  return "#3A4556";
                }}
                className="!m-4 !rounded-card !border !border-border !bg-sidebar/95 !shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
              />
            )}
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
