"use client";

import {
  useCallback,
  useEffect,
  useRef,
  type RefObject,
} from "react";
import {
  Panel,
  useNodesInitialized,
  useReactFlow,
  useStore,
} from "@xyflow/react";
import {
  BRANCH_INSPECTION_ENTRANCE_MS,
  computeMinimalRevealViewport,
  createInspectionCameraState,
  onInspectionBranchSelected,
  onInspectionClosed,
  onInspectionManualCameraInput,
  type InspectionCameraState,
} from "@/lib/roadmap/branch-inspection";
import {
  computeBranchRevealViewport,
  type GraphRectBounds,
} from "@/lib/roadmap/expansion";
import {
  isSubtopicFlowNode,
  SUBTOPIC_NODE_HEIGHT,
  SUBTOPIC_NODE_WIDTH,
  TOPIC_NODE_HEIGHT,
  TOPIC_NODE_WIDTH,
  type RoadmapLayoutResult,
  type RoadmapViewMode,
} from "@/lib/roadmap/layout";
import {
  areViewportsEqual,
  BUTTON_PAN_STEP_PX,
  computeCenteredNodeViewport,
  computePannedViewport,
  computeSteppedZoom,
  DETAIL_FOCUS_ZOOM,
  getSemanticZoomScale,
  isInitialCameraFramingReady,
  KEYBOARD_PAN_STEP_PX,
  resolveBranchCameraStep,
  resolveInitialViewportAction,
  type CanvasViewport,
  type CurrentTopicTarget,
  type PanDirection,
  type SemanticZoomScale,
} from "@/lib/roadmap/semantic-zoom";
import type { RoadmapViewportPersistence } from "@/lib/storage/use-roadmap-viewport-persistence";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { RoadmapNavigationControls } from "./roadmap-navigation-controls";

export interface BranchCameraRequest {
  seq: number;
  mode: RoadmapViewMode;
  topicId: string;
  anchorNodeId: string;
  action: "expand" | "collapse";
  ensureDetailZoom?: boolean;
  restoreToggleFocus: boolean;
  previousParentPosition: { x: number; y: number } | null;
  previousViewport: CanvasViewport | null;
}

const DEFAULT_FIT_VIEW_OPTIONS = {
  padding: { top: 0.08, right: 0.08, bottom: 0.18, left: 0.08 },
  maxZoom: 1,
} as const;

const INITIAL_FIT_SETTLE_QUIET_MS = 60;
const INITIAL_FIT_SETTLE_MAX_WAIT_MS = 600;

const ARROW_KEY_TO_DIRECTION: Partial<Record<string, PanDirection>> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName;
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true;
  }
  return target.isContentEditable || Boolean(target.closest('[contenteditable="true"]'));
}

function maybeRestoreToggleFocus(
  anchorNodeId: string,
  restoreToggleFocus: boolean,
): void {
  if (!restoreToggleFocus) {
    return;
  }
  const activeEl = document.activeElement;
  if (!activeEl || activeEl === document.body) {
    const toggleButton = document.querySelector<HTMLButtonElement>(
      `[data-expand-toggle-for="${anchorNodeId}"]`,
    );
    toggleButton?.focus({ preventScroll: true });
  }
}

interface RoadmapCameraControllerProps {
  canvasRef: RefObject<HTMLDivElement | null>;
  viewMode: RoadmapViewMode;
  activeLayout: RoadmapLayoutResult;
  currentTopicTarget: CurrentTopicTarget | null;
  selectedNodeId: string | null;
  manualCameraInputSeq: number;
  branchCameraRequest: BranchCameraRequest | null;
  expandedTopicIds: ReadonlySet<string>;
  attemptsHydrated: boolean;
  isModalOpen?: boolean;
  minimapVisible: boolean;
  isFocusModeActive: boolean;
  viewportPersistence: RoadmapViewportPersistence;
  canPersistViewportRef: RefObject<boolean>;
  getViewportRef: RefObject<(() => CanvasViewport) | null>;
  onScaleChange: (scale: SemanticZoomScale) => void;
  onInitialViewportReady: () => void;
  onToggleMinimap: () => void;
  onToggleFocusMode: () => void;
}

export function RoadmapCameraController({
  canvasRef,
  viewMode,
  activeLayout,
  currentTopicTarget,
  selectedNodeId,
  manualCameraInputSeq,
  branchCameraRequest,
  expandedTopicIds,
  attemptsHydrated,
  isModalOpen = false,
  minimapVisible,
  isFocusModeActive,
  viewportPersistence,
  canPersistViewportRef,
  getViewportRef,
  onScaleChange,
  onInitialViewportReady,
  onToggleMinimap,
  onToggleFocusMode,
}: RoadmapCameraControllerProps) {
  const { fitView, setCenter, setViewport, zoomTo, getZoom, getViewport } =
    useReactFlow();
  const nodesInitialized = useNodesInitialized();
  const paneWidth = useStore((state) => state.width);
  const paneHeight = useStore((state) => state.height);
  const prefersReducedMotion = usePrefersReducedMotion();
  const scale = useStore((state) => getSemanticZoomScale(state.transform[2]));

  const didApplyInitialViewportRef = useRef(false);
  const previousViewModeRef = useRef<RoadmapViewMode>(viewMode);
  const handledSeqRef = useRef<number>(0);
  const zoomedInForSeqRef = useRef<number>(0);
  const pendingPanTargetRef = useRef<CanvasViewport | null>(null);
  const panSeqRef = useRef(0);
  const inspectionCameraRef = useRef<InspectionCameraState>(createInspectionCameraState());
  const previousSelectedNodeIdRef = useRef<string | null>(null);
  const previousManualInputSeqRef = useRef<number>(manualCameraInputSeq);

  const { savedViewportState, viewportHydrated, commitViewport } = viewportPersistence;

  useEffect(() => {
    onScaleChange(scale);
  }, [onScaleChange, scale]);

  useEffect(() => {
    getViewportRef.current = () => pendingPanTargetRef.current ?? getViewport();
    return () => {
      getViewportRef.current = null;
    };
  }, [getViewport, getViewportRef]);

  const commitAfterCameraMove = useCallback(
    (mode: RoadmapViewMode, movePromise: Promise<boolean>, expectedViewport?: CanvasViewport) => {
      void movePromise.then(() => {
        if (!canPersistViewportRef.current) {
          return;
        }
        commitViewport(mode, expectedViewport ?? getViewport());
      });
    },
    [canPersistViewportRef, commitViewport, getViewport],
  );

  const handlePan = useCallback(
    (direction: PanDirection, stepPx: number = BUTTON_PAN_STEP_PX) => {
      inspectionCameraRef.current = onInspectionManualCameraInput(
        inspectionCameraRef.current,
      );
      const baseViewport = pendingPanTargetRef.current ?? getViewport();
      const nextViewport = computePannedViewport(baseViewport, direction, stepPx);
      pendingPanTargetRef.current = nextViewport;
      const seq = ++panSeqRef.current;

      const duration = prefersReducedMotion ? 0 : 140;
      void setViewport(nextViewport, { duration }).then(() => {
        if (panSeqRef.current === seq) {
          pendingPanTargetRef.current = null;
          if (canPersistViewportRef.current) {
            commitViewport(viewMode, nextViewport);
          }
        }
      });
    },
    [canPersistViewportRef, commitViewport, getViewport, prefersReducedMotion, setViewport, viewMode],
  );

  const handleZoomIn = useCallback(() => {
    inspectionCameraRef.current = onInspectionManualCameraInput(
      inspectionCameraRef.current,
    );
    pendingPanTargetRef.current = null;
    const targetZoom = computeSteppedZoom(getZoom(), "in");
    const duration = prefersReducedMotion ? 0 : 160;
    commitAfterCameraMove(viewMode, zoomTo(targetZoom, { duration }));
  }, [commitAfterCameraMove, getZoom, prefersReducedMotion, viewMode, zoomTo]);

  const handleZoomOut = useCallback(() => {
    inspectionCameraRef.current = onInspectionManualCameraInput(
      inspectionCameraRef.current,
    );
    pendingPanTargetRef.current = null;
    const targetZoom = computeSteppedZoom(getZoom(), "out");
    const duration = prefersReducedMotion ? 0 : 160;
    commitAfterCameraMove(viewMode, zoomTo(targetZoom, { duration }));
  }, [commitAfterCameraMove, getZoom, prefersReducedMotion, viewMode, zoomTo]);

  const handleFitView = useCallback(() => {
    inspectionCameraRef.current = onInspectionManualCameraInput(
      inspectionCameraRef.current,
    );
    pendingPanTargetRef.current = null;
    const duration = prefersReducedMotion ? 0 : 200;
    commitAfterCameraMove(
      viewMode,
      fitView({ ...DEFAULT_FIT_VIEW_OPTIONS, duration }),
    );
  }, [commitAfterCameraMove, fitView, prefersReducedMotion, viewMode]);

  const handleCenterCurrent = useCallback(() => {
    if (!currentTopicTarget) {
      return;
    }
    inspectionCameraRef.current = onInspectionManualCameraInput(
      inspectionCameraRef.current,
    );
    pendingPanTargetRef.current = null;
    const duration = prefersReducedMotion ? 0 : 220;
    commitAfterCameraMove(
      viewMode,
      setCenter(currentTopicTarget.centerX, currentTopicTarget.centerY, {
        zoom: DETAIL_FOCUS_ZOOM,
        duration,
      }),
    );
  }, [commitAfterCameraMove, currentTopicTarget, prefersReducedMotion, setCenter, viewMode]);

  // Initial viewport setup: restore persisted IndexedDB viewport if present,
  // otherwise fit the whole curriculum once the canvas size stops transitioning
  // (mobile navigation/panel width transitions otherwise fit at a transient width).
  useEffect(() => {
    const savedViewport = savedViewportState?.viewports[viewMode];
    if (
      didApplyInitialViewportRef.current ||
      !isInitialCameraFramingReady({
        viewportHydrated,
        attemptsHydrated,
        hasSavedViewport: Boolean(savedViewport),
        nodesInitialized,
        canvasWidth: paneWidth,
        canvasHeight: paneHeight,
      })
    ) {
      return;
    }

    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    let maxWaitTimer: ReturnType<typeof setTimeout> | undefined;
    let frameId: number | undefined;

    const scheduleFraming = () => {
      if (frameId !== undefined) {
        return;
      }
      frameId = requestAnimationFrame(() => {
        if (didApplyInitialViewportRef.current) {
          return;
        }
        didApplyInitialViewportRef.current = true;
        previousViewModeRef.current = viewMode;

        const action = resolveInitialViewportAction(savedViewport);
        const applyPromise =
          action.kind === "restore"
            ? setViewport(action.viewport, { duration: 0 })
            : fitView({ ...DEFAULT_FIT_VIEW_OPTIONS, duration: 0 });

        void applyPromise.then(() => {
          canPersistViewportRef.current = true;
          onInitialViewportReady();
        });
      });
    };

    if (savedViewport) {
      scheduleFraming();
    } else {
      settleTimer = setTimeout(scheduleFraming, INITIAL_FIT_SETTLE_QUIET_MS);
      maxWaitTimer = setTimeout(
        scheduleFraming,
        INITIAL_FIT_SETTLE_MAX_WAIT_MS,
      );
    }

    return () => {
      if (settleTimer !== undefined) {
        clearTimeout(settleTimer);
      }
      if (maxWaitTimer !== undefined) {
        clearTimeout(maxWaitTimer);
      }
      if (frameId !== undefined) {
        cancelAnimationFrame(frameId);
      }
    };
  }, [
    attemptsHydrated,
    canPersistViewportRef,
    fitView,
    nodesInitialized,
    onInitialViewportReady,
    paneHeight,
    paneWidth,
    savedViewportState,
    setViewport,
    viewMode,
    viewportHydrated,
  ]);

  // View-mode switch: restore that view's saved viewport if available, otherwise
  // fit the whole curriculum in that view.
  useEffect(() => {
    if (!didApplyInitialViewportRef.current) {
      return;
    }
    if (previousViewModeRef.current === viewMode) {
      return;
    }
    previousViewModeRef.current = viewMode;
    pendingPanTargetRef.current = null;

    const frameId = requestAnimationFrame(() => {
      const duration = prefersReducedMotion ? 0 : 180;
      const action = resolveInitialViewportAction(savedViewportState?.viewports[viewMode]);
      if (action.kind === "restore") {
        commitAfterCameraMove(
          viewMode,
          setViewport(action.viewport, { duration }),
          action.viewport,
        );
        return;
      }

      commitAfterCameraMove(
        viewMode,
        fitView({ ...DEFAULT_FIT_VIEW_OPTIONS, duration }),
      );
    });

    return () => cancelAnimationFrame(frameId);
  }, [
    commitAfterCameraMove,
    fitView,
    prefersReducedMotion,
    savedViewportState,
    setViewport,
    viewMode,
  ]);

  // Track user-initiated pointer/wheel camera moves during branch inspection
  useEffect(() => {
    if (manualCameraInputSeq === previousManualInputSeqRef.current) {
      return;
    }
    previousManualInputSeqRef.current = manualCameraInputSeq;
    inspectionCameraRef.current = onInspectionManualCameraInput(
      inspectionCameraRef.current,
    );
  }, [manualCameraInputSeq]);

  // Branch inspection: pan only when obscured, and restore camera on close if not manually interrupted
  useEffect(() => {
    if (!didApplyInitialViewportRef.current) {
      return;
    }
    const previousSelectedNodeId = previousSelectedNodeIdRef.current;
    if (previousSelectedNodeId === selectedNodeId) {
      return;
    }
    previousSelectedNodeIdRef.current = selectedNodeId;

    if (!selectedNodeId) {
      const { restoreViewport, nextState } = onInspectionClosed(
        inspectionCameraRef.current,
      );
      inspectionCameraRef.current = nextState;
      if (restoreViewport) {
        const duration = prefersReducedMotion ? 0 : BRANCH_INSPECTION_ENTRANCE_MS;
        commitAfterCameraMove(
          viewMode,
          setViewport(restoreViewport, { duration }),
          restoreViewport,
        );
      }
      return;
    }

    const selectedNode = activeLayout.nodes.find((node) => node.id === selectedNodeId);
    if (!selectedNode) {
      return;
    }

    const frameId = requestAnimationFrame(() => {
      const canvasRect = canvasRef.current?.getBoundingClientRect();
      const canvasSize = {
        width: canvasRect?.width ?? 0,
        height: canvasRect?.height ?? 0,
      };
      const nodeWidth =
        selectedNode.initialWidth ??
        (isSubtopicFlowNode(selectedNode) ? SUBTOPIC_NODE_WIDTH : TOPIC_NODE_WIDTH);
      const nodeHeight =
        selectedNode.initialHeight ??
        (isSubtopicFlowNode(selectedNode) ? SUBTOPIC_NODE_HEIGHT : TOPIC_NODE_HEIGHT);
      const currentViewport = getViewport();
      const reveal = computeMinimalRevealViewport({
        viewport: currentViewport,
        nodeBounds: {
          minX: selectedNode.position.x,
          minY: selectedNode.position.y,
          maxX: selectedNode.position.x + nodeWidth,
          maxY: selectedNode.position.y + nodeHeight,
        },
        canvasSize,
      });

      inspectionCameraRef.current = onInspectionBranchSelected(
        inspectionCameraRef.current,
        {
          currentViewport,
          didAutoPan: reveal.didPan,
        },
      );

      if (reveal.didPan && !areViewportsEqual(currentViewport, reveal.viewport)) {
        const duration = prefersReducedMotion ? 0 : BRANCH_INSPECTION_ENTRANCE_MS;
        commitAfterCameraMove(
          viewMode,
          setViewport(reveal.viewport, { duration }),
          reveal.viewport,
        );
      }
    });

    return () => cancelAnimationFrame(frameId);
  }, [
    activeLayout.nodes,
    canvasRef,
    commitAfterCameraMove,
    getViewport,
    prefersReducedMotion,
    selectedNodeId,
    setViewport,
    viewMode,
  ]);

  // Branch expand / collapse framing
  useEffect(() => {
    if (!branchCameraRequest || branchCameraRequest.mode !== viewMode) {
      return;
    }

    const {
      seq,
      topicId,
      anchorNodeId,
      action,
      ensureDetailZoom = false,
      restoreToggleFocus,
      previousParentPosition,
      previousViewport,
    } = branchCameraRequest;

    const branchSubtopics = activeLayout.nodes.filter(
      (node) => isSubtopicFlowNode(node) && node.data.parentNodeId === anchorNodeId,
    );

    const step = resolveBranchCameraStep({
      action,
      seq,
      handledSeq: handledSeqRef.current,
      zoomedInForSeq: zoomedInForSeqRef.current,
      ensureDetailZoom,
      scale,
      isTopicExpanded: expandedTopicIds.has(topicId),
      branchSubtopicCount: branchSubtopics.length,
    });

    if (step.kind === "ignore" || step.kind === "wait-for-layout") {
      return;
    }

    if (step.kind === "cancel-stale") {
      handledSeqRef.current = seq;
      return;
    }

    const anchorNode = activeLayout.nodes.find((node) => node.id === anchorNodeId);
    if (!anchorNode) {
      return;
    }

    if (step.kind === "zoom-in-for-expand") {
      const frameId = requestAnimationFrame(() => {
        if (zoomedInForSeqRef.current === seq || handledSeqRef.current >= seq) {
          return;
        }
        zoomedInForSeqRef.current = seq;
        pendingPanTargetRef.current = null;
        const parentWidth = anchorNode.initialWidth ?? TOPIC_NODE_WIDTH;
        const parentHeight = anchorNode.initialHeight ?? TOPIC_NODE_HEIGHT;
        const duration = prefersReducedMotion ? 0 : 200;
        void setCenter(
          anchorNode.position.x + parentWidth / 2,
          anchorNode.position.y + parentHeight / 2,
          { zoom: step.targetZoom, duration },
        );
      });

      return () => cancelAnimationFrame(frameId);
    }

    const frameId = requestAnimationFrame(() => {
      if (handledSeqRef.current >= seq) {
        return;
      }
      handledSeqRef.current = seq;
      pendingPanTargetRef.current = null;

      const parentWidth = anchorNode.initialWidth ?? TOPIC_NODE_WIDTH;
      const parentHeight = anchorNode.initialHeight ?? TOPIC_NODE_HEIGHT;
      const canvasRect = canvasRef.current?.getBoundingClientRect();
      const canvasSize = {
        width: canvasRect?.width ?? 0,
        height: canvasRect?.height ?? 0,
      };

      const currentViewport = step.fromOverviewZoomIn
        ? canvasSize.width > 0 && canvasSize.height > 0
          ? computeCenteredNodeViewport({
              nodePosition: anchorNode.position,
              nodeWidth: parentWidth,
              nodeHeight: parentHeight,
              zoom: DETAIL_FOCUS_ZOOM,
              canvasSize,
            })
          : getViewport()
        : (previousViewport ?? getViewport());
      const prevParentPos = step.fromOverviewZoomIn
        ? anchorNode.position
        : (previousParentPosition ?? anchorNode.position);

      const branchBounds: GraphRectBounds = {
        minX: anchorNode.position.x,
        minY: anchorNode.position.y,
        maxX: anchorNode.position.x + parentWidth,
        maxY: anchorNode.position.y + parentHeight,
      };

      if (action === "expand") {
        for (const subtopic of branchSubtopics) {
          const width = subtopic.initialWidth ?? SUBTOPIC_NODE_WIDTH;
          const height = subtopic.initialHeight ?? SUBTOPIC_NODE_HEIGHT;
          branchBounds.minX = Math.min(branchBounds.minX, subtopic.position.x);
          branchBounds.minY = Math.min(branchBounds.minY, subtopic.position.y);
          branchBounds.maxX = Math.max(branchBounds.maxX, subtopic.position.x + width);
          branchBounds.maxY = Math.max(branchBounds.maxY, subtopic.position.y + height);
        }
      }

      const { viewport: targetViewport, didPan: didPanToReveal } =
        computeBranchRevealViewport({
          viewport: currentViewport,
          previousParentPosition: prevParentPos,
          nextParentPosition: anchorNode.position,
          branchBounds,
          canvasSize,
        });

      const duration =
        (didPanToReveal || step.fromOverviewZoomIn) && !prefersReducedMotion
          ? 200
          : 0;

      if (areViewportsEqual(getViewport(), targetViewport)) {
        if (canPersistViewportRef.current) {
          commitViewport(viewMode, targetViewport);
        }
      } else {
        commitAfterCameraMove(
          viewMode,
          setViewport(targetViewport, { duration }),
          targetViewport,
        );
      }

      maybeRestoreToggleFocus(anchorNodeId, restoreToggleFocus);
    });

    return () => cancelAnimationFrame(frameId);
  }, [
    activeLayout.nodes,
    branchCameraRequest,
    canPersistViewportRef,
    canvasRef,
    commitAfterCameraMove,
    commitViewport,
    expandedTopicIds,
    getViewport,
    prefersReducedMotion,
    scale,
    setCenter,
    setViewport,
    viewMode,
  ]);

  // Keyboard navigation shortcuts for panning, zooming, fitting, and centering current topic
  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (
        isModalOpen ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }
      if (isEditableElement(event.target)) {
        return;
      }

      const targetElement = event.target instanceof HTMLElement ? event.target : null;
      const isInTablist = Boolean(targetElement?.closest('[role="tablist"]'));
      const isInCanvasOrBody =
        !targetElement ||
        targetElement === document.body ||
        Boolean(canvasRef.current?.contains(targetElement));

      const panDirection = ARROW_KEY_TO_DIRECTION[event.key];
      if (panDirection && isInCanvasOrBody && !isInTablist) {
        event.preventDefault();
        const step = event.shiftKey ? KEYBOARD_PAN_STEP_PX * 2 : KEYBOARD_PAN_STEP_PX;
        handlePan(panDirection, step);
        return;
      }

      if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        handleZoomIn();
        return;
      }

      if (event.key === "-" || event.key === "_") {
        event.preventDefault();
        handleZoomOut();
        return;
      }

      if (event.key === "0") {
        event.preventDefault();
        handleFitView();
        return;
      }

      if (event.key === "c" || event.key === "C") {
        event.preventDefault();
        handleCenterCurrent();
        return;
      }

      if ((event.key === "g" || event.key === "G") && !event.repeat) {
        event.preventDefault();
        onToggleMinimap();
        return;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    canvasRef,
    handleCenterCurrent,
    handleFitView,
    handlePan,
    handleZoomIn,
    handleZoomOut,
    isModalOpen,
    onToggleMinimap,
  ]);

  return (
    <Panel position="bottom-left" className="m-4">
      <RoadmapNavigationControls
        currentTopicTitle={currentTopicTarget?.title ?? null}
        minimapVisible={minimapVisible}
        isFocusModeActive={isFocusModeActive}
        onPan={handlePan}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onFitView={handleFitView}
        onCenterCurrentTopic={handleCenterCurrent}
        onToggleMinimap={onToggleMinimap}
        onToggleFocusMode={onToggleFocusMode}
      />
    </Panel>
  );
}
