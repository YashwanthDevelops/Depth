import {
  sanitizeAttemptRecord,
  sanitizeAttemptRecords,
  type AttemptRecord,
} from "@/lib/learning/attempts";
import { IndexedDbDepthRepository } from "./indexeddb-repository";
import {
  sanitizeRoadmapViewportState,
  type RoadmapViewportState,
} from "./viewport";

export interface DepthRepository {
  getViewportState(): Promise<RoadmapViewportState | null>;
  saveViewportState(state: RoadmapViewportState): Promise<void>;
  getAttempts(): Promise<AttemptRecord[]>;
  saveAttempt(attempt: AttemptRecord): Promise<void>;
}

export class MemoryDepthRepository implements DepthRepository {
  private viewportState: RoadmapViewportState | null = null;
  private attemptsById = new Map<string, AttemptRecord>();

  async getViewportState(): Promise<RoadmapViewportState | null> {
    return this.viewportState ? sanitizeRoadmapViewportState(this.viewportState) : null;
  }

  async saveViewportState(state: RoadmapViewportState): Promise<void> {
    this.viewportState = sanitizeRoadmapViewportState(state);
  }

  async getAttempts(): Promise<AttemptRecord[]> {
    return sanitizeAttemptRecords(Array.from(this.attemptsById.values()));
  }

  async saveAttempt(attempt: AttemptRecord): Promise<void> {
    const sanitized = sanitizeAttemptRecord(attempt);
    if (!sanitized) {
      return;
    }
    this.attemptsById.set(sanitized.id, sanitized);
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
