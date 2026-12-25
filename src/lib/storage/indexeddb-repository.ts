import {
  sanitizeProblemsViewState,
  type ProblemsViewState,
} from "@/lib/curriculum/problems-filter";
import {
  sanitizeAttemptRecord,
  sanitizeAttemptRecords,
  type AttemptRecord,
} from "@/lib/learning/attempts";
import {
  sanitizeShellPreferences,
  type ShellPreferences,
} from "./shell-preferences";
import {
  sanitizeRoadmapViewportState,
  type RoadmapViewportState,
} from "./viewport";
import type { DepthRepository } from "./repository";

import { restoreSessions, type SessionState, type SessionWrite } from "@/lib/learning/session-state";
import {
  sanitizeLearningSettings,
  sanitizeQuestionOverride,
  type LearningSettings,
  type QuestionOverride,
} from "@/lib/learning/spaced-repetition";

const SESSIONS_STORE = "sessions";
const DB_NAME = "depth-prototype-db";
const DB_VERSION = 4;
const PREFERENCES_STORE = "preferences";
const ATTEMPTS_STORE = "attempts";
const OVERRIDES_STORE = "overrides";
const VIEWPORT_RECORD_KEY = "roadmap-viewport";
const SHELL_PREFERENCES_RECORD_KEY = "shell-preferences";
const PROBLEMS_VIEW_RECORD_KEY = "problems-view-state";
const LEARNING_SETTINGS_RECORD_KEY = "learning-settings";

function openDepthDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SESSIONS_STORE)) {
        db.createObjectStore(SESSIONS_STORE);
      }
      if (!db.objectStoreNames.contains(PREFERENCES_STORE)) {
        db.createObjectStore(PREFERENCES_STORE);
      }
      if (!db.objectStoreNames.contains(ATTEMPTS_STORE)) {
        db.createObjectStore(ATTEMPTS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(OVERRIDES_STORE)) {
        db.createObjectStore(OVERRIDES_STORE, { keyPath: "questionId" });
      }
    };

    request.onblocked = () => {
      request.onsuccess = () => request.result.close();
      reject(new Error("Close older Depth tabs and retry."));
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
  });
}

export class IndexedDbDepthRepository implements DepthRepository {
  readonly durable = true;
  private dbPromise: Promise<IDBDatabase> | null = null;

  private getDatabase(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      const dbPromise = openDepthDatabase().catch((error) => {
        this.dbPromise = null;
        throw error;
      });
      this.dbPromise = dbPromise;
      void dbPromise.then(
        (db) => {
          db.onversionchange = () => {
            db.close();
            if (this.dbPromise === dbPromise) {
              this.dbPromise = null;
            }
          };
        },
        () => undefined,
      );
    }
    return this.dbPromise;
  }

  private async readFromStore<T>(
    storeName: string,
    read: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await this.getDatabase();
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, "readonly");
      const store = transaction.objectStore(storeName);
      const request = read(store);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error(`IndexedDB read failed: ${storeName}`));
    });
  }

  private async writeToStore(
    storeName: string,
    write: (store: IDBObjectStore) => void,
  ): Promise<void> {
    const db = await this.getDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, "readwrite");
      const store = transaction.objectStore(storeName);
      write(store);

      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error(`IndexedDB write failed: ${storeName}`));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
    });
  }

  async getViewportState(): Promise<RoadmapViewportState | null> {
    const raw = await this.readFromStore<unknown>(PREFERENCES_STORE, (store) =>
      store.get(VIEWPORT_RECORD_KEY),
    );
    return sanitizeRoadmapViewportState(raw);
  }

  async saveViewportState(state: RoadmapViewportState): Promise<void> {
    const sanitized = sanitizeRoadmapViewportState(state);
    if (!sanitized) {
      return;
    }

    await this.writeToStore(PREFERENCES_STORE, (store) => {
      store.put(sanitized, VIEWPORT_RECORD_KEY);
    });
  }

  async getShellPreferences(): Promise<ShellPreferences | null> {
    const raw = await this.readFromStore<unknown>(PREFERENCES_STORE, (store) =>
      store.get(SHELL_PREFERENCES_RECORD_KEY),
    );
    return sanitizeShellPreferences(raw);
  }

  async saveShellPreferences(preferences: ShellPreferences): Promise<void> {
    const sanitized = sanitizeShellPreferences(preferences);
    if (!sanitized) {
      return;
    }

    await this.writeToStore(PREFERENCES_STORE, (store) => {
      store.put(sanitized, SHELL_PREFERENCES_RECORD_KEY);
    });
  }

  async getProblemsViewState(): Promise<ProblemsViewState | null> {
    const raw = await this.readFromStore<unknown>(PREFERENCES_STORE, (store) =>
      store.get(PROBLEMS_VIEW_RECORD_KEY),
    );
    return sanitizeProblemsViewState(raw);
  }

  async saveProblemsViewState(state: ProblemsViewState): Promise<void> {
    const sanitized = sanitizeProblemsViewState(state);
    if (!sanitized) {
      return;
    }

    await this.writeToStore(PREFERENCES_STORE, (store) => {
      store.put(sanitized, PROBLEMS_VIEW_RECORD_KEY);
    });
  }

  async getLearningSettings(): Promise<LearningSettings | null> {
    const raw = await this.readFromStore<unknown>(PREFERENCES_STORE, (store) =>
      store.get(LEARNING_SETTINGS_RECORD_KEY),
    );
    return raw ? sanitizeLearningSettings(raw) : null;
  }

  async saveLearningSettings(settings: LearningSettings): Promise<void> {
    const sanitized = sanitizeLearningSettings(settings);
    await this.writeToStore(PREFERENCES_STORE, (store) => {
      store.put(sanitized, LEARNING_SETTINGS_RECORD_KEY);
    });
  }

  async getQuestionOverrides(): Promise<QuestionOverride[]> {
    const raw = await this.readFromStore<unknown[]>(OVERRIDES_STORE, (store) =>
      store.getAll(),
    );
    if (!Array.isArray(raw)) return [];
    const results: QuestionOverride[] = [];
    for (const item of raw) {
      const clean = sanitizeQuestionOverride(item);
      if (clean) results.push(clean);
    }
    return results;
  }

  async saveQuestionOverride(override: QuestionOverride): Promise<void> {
    const clean = sanitizeQuestionOverride(override);
    if (!clean) return;
    await this.writeToStore(OVERRIDES_STORE, (store) => {
      store.put(clean);
    });
  }

  async deleteQuestionOverride(questionId: string): Promise<void> {
    if (typeof questionId !== "string" || questionId.trim().length === 0) return;
    await this.writeToStore(OVERRIDES_STORE, (store) => {
      store.delete(questionId);
    });
  }

  async getSessions(): Promise<SessionState> {
    const db = await this.getDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(SESSIONS_STORE, "readonly");
      const store = tx.objectStore(SESSIONS_STORE);
      const head = store.get(0);
      const history = store.getAll(IDBKeyRange.lowerBound(1));
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => {
        try {
          resolve(restoreSessions(head.result, history.result));
        } catch (error) {
          reject(error);
        }
      };
    });
  }

  async commitSession({ revision, settings, active, attempt, completed }: SessionWrite): Promise<boolean> {
    const db = await this.getDatabase();
    return new Promise((resolve, reject) => {
      const stores = attempt ? [SESSIONS_STORE, ATTEMPTS_STORE] : [SESSIONS_STORE];
      const tx = db.transaction(stores, "readwrite");
      const store = tx.objectStore(SESSIONS_STORE);
      const head = store.get(0);
      let accepted = false;
      // All writers check the same head inside the transaction, including other tabs.
      head.onsuccess = () => {
        if ((head.result?.revision ?? 0) !== revision - 1) return;
        try {
          store.put({ revision, settings, active }, 0);
          if (completed) store.add(completed, revision);
          if (attempt) tx.objectStore(ATTEMPTS_STORE).add(attempt);
          accepted = true;
        } catch {
          tx.abort();
        }
      };
      tx.oncomplete = () => resolve(accepted);
      tx.onabort = () => reject(tx.error ?? new Error("Session save failed"));
    });
  }

  async getAttempts(): Promise<AttemptRecord[]> {
    const raw = await this.readFromStore<unknown[]>(ATTEMPTS_STORE, (store) =>
      store.getAll(),
    );
    return sanitizeAttemptRecords(Array.isArray(raw) ? raw : []);
  }

  async saveAttempt(attempt: AttemptRecord): Promise<void> {
    const sanitized = sanitizeAttemptRecord(attempt);
    if (!sanitized) {
      return;
    }

    await this.writeToStore(ATTEMPTS_STORE, (store) => {
      store.put(sanitized);
    });
  }

  async deleteAttempt(attemptId: string): Promise<void> {
    if (typeof attemptId !== "string" || attemptId.trim().length === 0) {
      return;
    }

    await this.writeToStore(ATTEMPTS_STORE, (store) => {
      store.delete(attemptId);
    });
  }
}
