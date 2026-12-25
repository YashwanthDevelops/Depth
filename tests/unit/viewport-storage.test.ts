import { describe, expect, it } from "vitest";
import { MAX_ROADMAP_ZOOM, MIN_ROADMAP_ZOOM } from "@/lib/roadmap/semantic-zoom";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import {
  sanitizeCanvasViewport,
  sanitizeRoadmapViewportState,
  upsertViewportForMode,
} from "@/lib/storage/viewport";

describe("roadmap viewport storage", () => {
  it("sanitizes valid viewports and rejects malformed payloads", () => {
    expect(sanitizeCanvasViewport({ x: -120.5, y: 45, zoom: 0.95 })).toEqual({
      x: -120.5,
      y: 45,
      zoom: 0.95,
    });

    // Clamps out-of-range zoom values cleanly
    expect(sanitizeCanvasViewport({ x: 0, y: 0, zoom: 9 })).toEqual({
      x: 0,
      y: 0,
      zoom: MAX_ROADMAP_ZOOM,
    });
    expect(sanitizeCanvasViewport({ x: 0, y: 0, zoom: 0.01 })).toEqual({
      x: 0,
      y: 0,
      zoom: MIN_ROADMAP_ZOOM,
    });

    // Rejects NaN, Infinity, or missing fields
    expect(sanitizeCanvasViewport(null)).toBeNull();
    expect(sanitizeCanvasViewport({ x: Number.NaN, y: 0, zoom: 1 })).toBeNull();
    expect(sanitizeCanvasViewport({ x: 0, y: Number.POSITIVE_INFINITY, zoom: 1 })).toBeNull();
    expect(sanitizeCanvasViewport({ x: "10", y: 20, zoom: 1 })).toBeNull();
  });

  it("validates and merges per-view roadmap viewport state without losing the other view", () => {
    const initial = upsertViewportForMode(
      null,
      "dependency",
      { x: -320, y: -140, zoom: 0.92 },
      "2026-12-25T00:00:00.000Z",
    );
    expect(initial).toEqual({
      viewMode: "dependency",
      viewports: {
        dependency: { x: -320, y: -140, zoom: 0.92 },
      },
      updatedAt: "2026-12-25T00:00:00.000Z",
    });

    const updated = upsertViewportForMode(
      initial,
      "study-path",
      { x: -80, y: 24, zoom: 1.05 },
      "2026-12-25T00:05:00.000Z",
    );
    expect(updated).toEqual({
      viewMode: "study-path",
      viewports: {
        dependency: { x: -320, y: -140, zoom: 0.92 },
        "study-path": { x: -80, y: 24, zoom: 1.05 },
      },
      updatedAt: "2026-12-25T00:05:00.000Z",
    });

    expect(sanitizeRoadmapViewportState({ viewMode: "invalid", viewports: {} })).toBeNull();
    expect(sanitizeRoadmapViewportState(updated)).toEqual(updated);
  });

  it("persists and restores viewport state through the repository interface", async () => {
    const repository = new MemoryDepthRepository();
    expect(await repository.getViewportState()).toBeNull();

    const saved = upsertViewportForMode(
      null,
      "dependency",
      { x: -450, y: -210, zoom: 1.1 },
      "2026-12-25T01:00:00.000Z",
    );
    await repository.saveViewportState(saved);

    const restored = await repository.getViewportState();
    expect(restored).toEqual(saved);
  });
});
