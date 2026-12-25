import { describe, expect, it } from "vitest";
import { MAX_ROADMAP_ZOOM, MIN_ROADMAP_ZOOM } from "@/lib/roadmap/semantic-zoom";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import {
  createRoadmapViewportPersistenceController,
  type RoadmapViewportRepositoryPort,
} from "@/lib/storage/use-roadmap-viewport-persistence";
import {
  sanitizeCanvasViewport,
  sanitizeRoadmapViewportState,
  upsertViewportForMode,
  type RoadmapViewportState,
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

  it("recovers isViewportPersisted to true when saving via resetViewport after an initial read failure", async () => {
    let savedState: RoadmapViewportState | null = null;
    const repository: RoadmapViewportRepositoryPort = {
      durable: true,
      async getViewportState() {
        throw new Error("Transient IndexedDB read failure");
      },
      async saveViewportState(state) {
        savedState = state;
      },
    };

    const controller = createRoadmapViewportPersistenceController(
      repository,
      (state) => state,
    );
    controller.mount();
    await controller.whenIdle();

    expect(controller.getSnapshot().viewportHydrated).toBe(true);
    expect(controller.getSnapshot().storageStatus).toBe("read-failed");
    expect(controller.getSnapshot().isViewportPersisted).toBe(false);

    // Recovering via resetViewport triggers a durable save and must report persisted
    controller.resetViewport();
    await controller.whenIdle();

    expect(savedState).not.toBeNull();
    expect(controller.getSnapshot().storageStatus).toBe("ready");
    expect(controller.getSnapshot().isViewportPersisted).toBe(true);
  });

  it("marks isViewportPersisted true on successful save even before initial load settles, while keeping memory-only false", async () => {
    let resolveLoad!: (value: RoadmapViewportState | null) => void;
    let saveDone!: () => void;
    const saveSettled = new Promise<void>((resolve) => {
      saveDone = resolve;
    });
    const durableRepo: RoadmapViewportRepositoryPort = {
      durable: true,
      getViewportState: () =>
        new Promise<RoadmapViewportState | null>((resolve) => {
          resolveLoad = resolve;
        }),
      saveViewportState: async () => {
        saveDone();
      },
    };

    const durableController = createRoadmapViewportPersistenceController(
      durableRepo,
      (state) => state,
    );
    durableController.mount();
    durableController.resetViewport();
    await saveSettled;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(durableController.getSnapshot().storageStatus).toBe("ready");
    expect(durableController.getSnapshot().isViewportPersisted).toBe(true);
    resolveLoad(upsertViewportForMode(null, "dependency", { x: 50, y: 80, zoom: 1 }));
    await durableController.whenIdle();
    expect(durableController.getSnapshot().savedViewportState?.viewports).toEqual({});
    expect(durableController.getSnapshot().viewportHydrated).toBe(true);

    const memoryRepo: RoadmapViewportRepositoryPort = {
      durable: false,
      getViewportState: async () => {
        throw new Error("Read failed");
      },
      saveViewportState: async () => {},
    };
    const memoryController = createRoadmapViewportPersistenceController(
      memoryRepo,
      (state) => state,
    );
    memoryController.mount();
    await memoryController.whenIdle();
    memoryController.resetViewport();
    await memoryController.whenIdle();
    expect(memoryController.getSnapshot().storageStatus).toBe("memory-only");
    expect(memoryController.getSnapshot().isViewportPersisted).toBe(false);
  });
});
