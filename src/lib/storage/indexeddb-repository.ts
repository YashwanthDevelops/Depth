import {
  sanitizeAttemptRecord,
  sanitizeAttemptRecords,
  type AttemptRecord,
} from "@/lib/learning/attempts";
import {
  sanitizeRoadmapViewportState,
  type RoadmapViewportState,
} from "./viewport";
import type { DepthRepository } from "./repository";

const DB_NAME = "depth-prototype-db";
const DB_VERSION = 2;
const PREFERENCES_STORE = "preferences";
const ATTEMPTS_STORE = "attempts";
const VIEWPORT_RECORD_KEY = "roadmap-viewport";

function openDepthDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PREFERENCES_STORE)) {
        db.createObjectStore(PREFERENCES_STORE);
      }
      if (!db.objectStoreNames.contains(ATTEMPTS_STORE)) {
        const attemptStore = db.createObjectStore(ATTEMPTS_STORE, {
          keyPath: "id",
        });
        attemptStore.createIndex("by_question", "questionId", { unique: false });
        attemptStore.createIndex("by_recorded_at", "recordedAt", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
    request.onblocked = () => reject(new Error("IndexedDB open blocked"));
  });
}

export class IndexedDbDepthRepository implements DepthRepository {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private getDatabase(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = openDepthDatabase().catch((error) => {
        this.dbPromise = null;
        throw error;
      });
    }
    return this.dbPromise;
  }

  async getViewportState(): Promise<RoadmapViewportState | null> {
    try {
      const db = await this.getDatabase();
      const raw = await new Promise<unknown>((resolve, reject) => {
        const transaction = db.transaction(PREFERENCES_STORE, "readonly");
        const store = transaction.objectStore(PREFERENCES_STORE);
        const request = store.get(VIEWPORT_RECORD_KEY);

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      return sanitizeRoadmapViewportState(raw);
    } catch {
      return null;
    }
  }

  async saveViewportState(state: RoadmapViewportState): Promise<void> {
    const sanitized = sanitizeRoadmapViewportState(state);
    if (!sanitized) {
      return;
    }

    try {
      const db = await this.getDatabase();
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(PREFERENCES_STORE, "readwrite");
        const store = transaction.objectStore(PREFERENCES_STORE);
        store.put(sanitized, VIEWPORT_RECORD_KEY);

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error ?? new Error("Transaction aborted"));
      });
    } catch {
      // Non-fatal in private browsing or storage-restricted contexts
    }
  }

  async getAttempts(): Promise<AttemptRecord[]> {
    try {
      const db = await this.getDatabase();
      const raw = await new Promise<unknown[]>((resolve, reject) => {
        const transaction = db.transaction(ATTEMPTS_STORE, "readonly");
        const store = transaction.objectStore(ATTEMPTS_STORE);
        const request = store.getAll();

        request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result : []);
        request.onerror = () => reject(request.error);
      });
      return sanitizeAttemptRecords(raw);
    } catch {
      return [];
    }
  }

  async saveAttempt(attempt: AttemptRecord): Promise<void> {
    const sanitized = sanitizeAttemptRecord(attempt);
    if (!sanitized) {
      return;
    }

    try {
      const db = await this.getDatabase();
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(ATTEMPTS_STORE, "readwrite");
        const store = transaction.objectStore(ATTEMPTS_STORE);
        store.put(sanitized);

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error ?? new Error("Transaction aborted"));
      });
    } catch {
      // Non-fatal in private browsing or storage-restricted contexts
    }
  }
}
