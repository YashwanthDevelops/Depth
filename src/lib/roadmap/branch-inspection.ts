import type { CanvasViewport } from "@/lib/roadmap/semantic-zoom";

export const BRANCH_INSPECTION_ENTRANCE_MS = 200;
export const BRANCH_PREREQUISITE_TRACE_MS = 320;
export const DEFAULT_OBSCURED_MARGIN_PX = 24;

export interface NodeRectBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface MinimalRevealInput {
  viewport: CanvasViewport;
  nodeBounds: NodeRectBounds;
  canvasSize: { width: number; height: number };
  marginPx?: number;
}

export interface MinimalRevealResult {
  viewport: CanvasViewport;
  didPan: boolean;
}

export interface InspectionCameraState {
  preInspectionViewport: CanvasViewport | null;
  manuallyInterrupted: boolean;
}

export function createInspectionCameraState(): InspectionCameraState {
  return {
    preInspectionViewport: null,
    manuallyInterrupted: false,
  };
}

/**
 * Keeps the roadmap stationary when the selected node is already visible inside
 * the canvas. Only pans the minimal screen-space delta needed to uncover an
 * obscured node.
 */
export function computeMinimalRevealViewport({
  viewport,
  nodeBounds,
  canvasSize,
  marginPx = DEFAULT_OBSCURED_MARGIN_PX,
}: MinimalRevealInput): MinimalRevealResult {
  if (canvasSize.width <= 0 || canvasSize.height <= 0 || viewport.zoom <= 0) {
    return { viewport, didPan: false };
  }

  const effectiveMarginX = Math.min(marginPx, Math.max(0, canvasSize.width / 4));
  const effectiveMarginY = Math.min(marginPx, Math.max(0, canvasSize.height / 4));

  const screenMinX = nodeBounds.minX * viewport.zoom + viewport.x;
  const screenMaxX = nodeBounds.maxX * viewport.zoom + viewport.x;
  const screenMinY = nodeBounds.minY * viewport.zoom + viewport.y;
  const screenMaxY = nodeBounds.maxY * viewport.zoom + viewport.y;

  const visibleMinX = effectiveMarginX;
  const visibleMaxX = canvasSize.width - effectiveMarginX;
  const visibleMinY = effectiveMarginY;
  const visibleMaxY = canvasSize.height - effectiveMarginY;

  let dx = 0;
  if (screenMaxX > visibleMaxX) {
    dx = visibleMaxX - screenMaxX;
  } else if (screenMinX < visibleMinX) {
    dx = visibleMinX - screenMinX;
  }

  let dy = 0;
  if (screenMaxY > visibleMaxY) {
    dy = visibleMaxY - screenMaxY;
  } else if (screenMinY < visibleMinY) {
    dy = visibleMinY - screenMinY;
  }

  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
    return { viewport, didPan: false };
  }

  return {
    viewport: {
      x: viewport.x + dx,
      y: viewport.y + dy,
      zoom: viewport.zoom,
    },
    didPan: true,
  };
}

export function onInspectionBranchSelected(
  state: InspectionCameraState,
  input: { currentViewport: CanvasViewport; didAutoPan: boolean },
): InspectionCameraState {
  if (!input.didAutoPan) {
    return state;
  }

  return {
    preInspectionViewport: state.preInspectionViewport ?? input.currentViewport,
    manuallyInterrupted: state.manuallyInterrupted,
  };
}

export function onInspectionManualCameraInput(
  state: InspectionCameraState,
): InspectionCameraState {
  if (state.manuallyInterrupted) {
    return state;
  }
  return {
    ...state,
    manuallyInterrupted: true,
  };
}

export function onInspectionClosed(state: InspectionCameraState): {
  restoreViewport: CanvasViewport | null;
  nextState: InspectionCameraState;
} {
  const restoreViewport =
    state.preInspectionViewport && !state.manuallyInterrupted
      ? state.preInspectionViewport
      : null;

  return {
    restoreViewport,
    nextState: createInspectionCameraState(),
  };
}
