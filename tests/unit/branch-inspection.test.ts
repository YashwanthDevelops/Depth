import { describe, expect, it } from "vitest";
import {
  BRANCH_INSPECTION_ENTRANCE_MS,
  BRANCH_PREREQUISITE_TRACE_MS,
  computeMinimalRevealViewport,
  createInspectionCameraState,
  onInspectionBranchSelected,
  onInspectionClosed,
  onInspectionManualCameraInput,
} from "@/lib/roadmap/branch-inspection";

describe("branch inspection camera and motion rules", () => {
  it("exports the approved 200ms entrance and 320ms trace durations", () => {
    expect(BRANCH_INSPECTION_ENTRANCE_MS).toBe(200);
    expect(BRANCH_PREREQUISITE_TRACE_MS).toBe(320);
  });

  it("does not pan when the selected node is already visible inside the canvas", () => {
    const result = computeMinimalRevealViewport({
      viewport: { x: 0, y: 0, zoom: 1 },
      nodeBounds: { minX: 120, minY: 100, maxX: 360, maxY: 196 },
      canvasSize: { width: 900, height: 640 },
    });

    expect(result.didPan).toBe(false);
    expect(result.viewport).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it("pans minimally left when the selected node is obscured past the right edge", () => {
    const result = computeMinimalRevealViewport({
      viewport: { x: 0, y: 0, zoom: 1 },
      nodeBounds: { minX: 760, minY: 120, maxX: 1000, maxY: 216 },
      canvasSize: { width: 900, height: 640 },
      marginPx: 24,
    });

    expect(result.didPan).toBe(true);
    // maxX (1000) needs to move to 900 - 24 = 876 -> dx = -124
    expect(result.viewport).toEqual({ x: -124, y: 0, zoom: 1 });
  });

  it("pans minimally down-right when the selected node is clipped at top-left", () => {
    const result = computeMinimalRevealViewport({
      viewport: { x: -100, y: -80, zoom: 1 },
      nodeBounds: { minX: 40, minY: 30, maxX: 280, maxY: 126 },
      canvasSize: { width: 900, height: 640 },
      marginPx: 24,
    });

    expect(result.didPan).toBe(true);
    // screenMinX = -60 -> needs +84 to reach 24; screenMinY = -50 -> needs +74 to reach 24
    expect(result.viewport).toEqual({ x: -16, y: -6, zoom: 1 });
  });

  it("restores the pre-inspection camera on close when auto-panned and not manually interrupted", () => {
    const initial = createInspectionCameraState();
    const opened = onInspectionBranchSelected(initial, {
      currentViewport: { x: 0, y: 0, zoom: 1 },
      didAutoPan: true,
    });

    expect(opened.preInspectionViewport).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(opened.manuallyInterrupted).toBe(false);

    // Rapid switch to another branch preserves the original pre-inspection viewport
    const switched = onInspectionBranchSelected(opened, {
      currentViewport: { x: -124, y: 0, zoom: 1 },
      didAutoPan: true,
    });
    expect(switched.preInspectionViewport).toEqual({ x: 0, y: 0, zoom: 1 });

    const closed = onInspectionClosed(switched);
    expect(closed.restoreViewport).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(closed.nextState).toEqual(createInspectionCameraState());
  });

  it("does not restore the camera on close if the user manually panned or zoomed", () => {
    const initial = createInspectionCameraState();
    const opened = onInspectionBranchSelected(initial, {
      currentViewport: { x: 0, y: 0, zoom: 1 },
      didAutoPan: true,
    });
    const interrupted = onInspectionManualCameraInput(opened);
    expect(interrupted.manuallyInterrupted).toBe(true);

    const closed = onInspectionClosed(interrupted);
    expect(closed.restoreViewport).toBeNull();
    expect(closed.nextState).toEqual(createInspectionCameraState());
  });

  it("does not restore the camera on close when no auto-pan occurred", () => {
    const initial = createInspectionCameraState();
    const opened = onInspectionBranchSelected(initial, {
      currentViewport: { x: 20, y: 30, zoom: 0.8 },
      didAutoPan: false,
    });

    const closed = onInspectionClosed(opened);
    expect(closed.restoreViewport).toBeNull();
  });
});
