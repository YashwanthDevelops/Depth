import {
  sanitizeProblemsViewState,
  type ProblemsViewState,
} from "@/lib/curriculum/problems-filter";
import {
  sanitizeAttemptRecord,
  sanitizeAttemptRecords,
  type AttemptRecord,
} from "@/lib/learning/attempts";
import { IndexedDbDepthRepository } from "./indexeddb-repository";
import {
  sanitizeShellPreferences,
  type ShellPreferences,
} from "./shell-preferences";
import {
  sanitizeRoadmapViewportState,
  type RoadmapViewportState,
} from "./viewport";

export interface DepthRepository {
  readonly durable: boolean;
  getViewportState(): Promise<RoadmapViewportState | null>;
  saveViewportState(state: RoadmapViewportState): Promise<void>;
  getShellPreferences(): Promise<ShellPreferences | null>;
  saveShellPreferences(preferences: ShellPreferences): Promise<void>;
  getProblemsViewState(): Promise<ProblemsViewState | null>;
  saveProblemsViewState(state: ProblemsViewState): Promise<void>;
  getAttempts(): Promise<AttemptRecord[]>;
  saveAttempt(attempt: AttemptRecord): Promise<void>;
  deleteAttempt(attemptId: string): Promise<void>;
}

export class MemoryDepthRepository implements DepthRepository {
  readonly durable = false;
  private viewportState: RoadmapViewportState | null = null;
  private shellPreferences: ShellPreferences | null = null;
  private problemsViewState: ProblemsViewState | null = null;
  private attemptsById = new Map<string, AttemptRecord>();

  async getViewportState(): Promise<RoadmapViewportState | null> {
    return this.viewportState ? sanitizeRoadmapViewportState(this.viewportState) : null;
  }

  async saveViewportState(state: RoadmapViewportState): Promise<void> {
    this.viewportState = sanitizeRoadmapViewportState(state);
  }

  async getShellPreferences(): Promise<ShellPreferences | null> {
    return this.shellPreferences
      ? sanitizeShellPreferences(this.shellPreferences)
      : null;
  }

  async saveShellPreferences(preferences: ShellPreferences): Promise<void> {
    this.shellPreferences = sanitizeShellPreferences(preferences);
  }

  async getProblemsViewState(): Promise<ProblemsViewState | null> {
    return this.problemsViewState
      ? sanitizeProblemsViewState(this.problemsViewState)
      : null;
  }

  async saveProblemsViewState(state: ProblemsViewState): Promise<void> {
    this.problemsViewState = sanitizeProblemsViewState(state);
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

  async deleteAttempt(attemptId: string): Promise<void> {
    if (typeof attemptId !== "string" || attemptId.trim().length === 0) {
      return;
    }
    this.attemptsById.delete(attemptId);
  }
}

let cachedRepository: DepthRepository | null = null;

export function getDepthRepository(): DepthRepository {
  if (cachedRepository) {
    return cachedRepository;
  }

  try {
    if (typeof window !== "undefined" && window.indexedDB) {
      cachedRepository = new IndexedDbDepthRepository();
    }
  } catch {
    // Restricted browser contexts can throw SecurityError on property access.
  }

  cachedRepository ??= new MemoryDepthRepository();
  return cachedRepository;
}
