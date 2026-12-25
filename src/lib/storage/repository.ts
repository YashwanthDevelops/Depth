import { IndexedDbDepthRepository } from "./indexeddb-repository";
import {
  sanitizeRoadmapViewportState,
  type RoadmapViewportState,
} from "./viewport";

export interface DepthRepository {
  getViewportState(): Promise<RoadmapViewportState | null>;
  saveViewportState(state: RoadmapViewportState): Promise<void>;
}

export class MemoryDepthRepository implements DepthRepository {
  private viewportState: RoadmapViewportState | null = null;

  async getViewportState(): Promise<RoadmapViewportState | null> {
    return this.viewportState ? sanitizeRoadmapViewportState(this.viewportState) : null;
  }

  async saveViewportState(state: RoadmapViewportState): Promise<void> {
    this.viewportState = sanitizeRoadmapViewportState(state);
  }
}

let cachedRepository: DepthRepository | null = null;

export function getDepthRepository(): DepthRepository {
  if (cachedRepository) {
    return cachedRepository;
  }

  if (typeof window !== "undefined" && typeof window.indexedDB !== "undefined") {
    cachedRepository = new IndexedDbDepthRepository();
  } else {
    cachedRepository = new MemoryDepthRepository();
  }

  return cachedRepository;
}
