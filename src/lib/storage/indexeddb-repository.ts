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
import type { DepthRepository, SaveNoteResult } from "./repository";

import { restoreSessions, type SessionState, type SessionWrite } from "@/lib/learning/session-state";
import {
  sanitizeLearningSettings,
  sanitizeQuestionOverride,
  type LearningSettings,
  type QuestionOverride,
} from "@/lib/learning/spaced-repetition";
import {
  sanitizeEditorPreferences,
  sanitizeKnowledgeNote,
  sanitizeMistakeLessonState,
  sanitizeNoteDraft,
  sanitizeNoteFolder,
  sanitizeNoteVersion,
  type EditorPreferences,
  type KnowledgeNote,
  type MistakeLessonState,
  type NoteDraftRecord,
  type NoteFolder,
  type NoteVersion,
} from "@/lib/knowledge/types";

const SESSIONS_STORE = "sessions";
const DB_NAME = "depth-prototype-db";
const DB_VERSION = 5;
const PREFERENCES_STORE = "preferences";
const ATTEMPTS_STORE = "attempts";
const OVERRIDES_STORE = "overrides";
const NOTES_STORE = "notes";
const NOTE_FOLDERS_STORE = "noteFolders";
const NOTE_VERSIONS_STORE = "noteVersions";
const NOTE_DRAFTS_STORE = "noteDrafts";
const MISTAKE_STATES_STORE = "mistakeStates";
const VIEWPORT_RECORD_KEY = "roadmap-viewport";
const SHELL_PREFERENCES_RECORD_KEY = "shell-preferences";
const PROBLEMS_VIEW_RECORD_KEY = "problems-view-state";
const LEARNING_SETTINGS_RECORD_KEY = "learning-settings";
const EDITOR_PREFERENCES_RECORD_KEY = "editor-preferences";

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
      if (!db.objectStoreNames.contains(NOTES_STORE)) {
        db.createObjectStore(NOTES_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(NOTE_FOLDERS_STORE)) {
        db.createObjectStore(NOTE_FOLDERS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(NOTE_VERSIONS_STORE)) {
        db.createObjectStore(NOTE_VERSIONS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(NOTE_DRAFTS_STORE)) {
        db.createObjectStore(NOTE_DRAFTS_STORE, { keyPath: "noteId" });
      }
      if (!db.objectStoreNames.contains(MISTAKE_STATES_STORE)) {
        db.createObjectStore(MISTAKE_STATES_STORE, { keyPath: "id" });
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

  async getNotes(): Promise<KnowledgeNote[]> {
    const raw = await this.readFromStore<unknown[]>(NOTES_STORE, (store) => store.getAll());
    if (!Array.isArray(raw)) return [];
    return raw.map(sanitizeKnowledgeNote).filter((n): n is KnowledgeNote => n !== null);
  }

  async saveNote(note: KnowledgeNote, expectedRevision?: number): Promise<SaveNoteResult> {
    const clean = sanitizeKnowledgeNote(note);
    if (!clean) return { saved: false, latest: null };
    const db = await this.getDatabase();
    return new Promise<SaveNoteResult>((resolve, reject) => {
      const tx = db.transaction(NOTES_STORE, "readwrite");
      const store = tx.objectStore(NOTES_STORE);
      const getReq = store.get(clean.id);
      let result: SaveNoteResult = { saved: false, latest: null };
      getReq.onsuccess = () => {
        const existing = sanitizeKnowledgeNote(getReq.result);
        if (expectedRevision !== undefined && existing && existing.revision > expectedRevision) {
          result = { saved: false, latest: existing };
          return;
        }
        store.put(clean);
        result = { saved: true, latest: clean };
      };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error ?? new Error("Failed to save note"));
      tx.onabort = () => reject(tx.error ?? new Error("Note save transaction aborted"));
    });
  }

  async deleteNote(noteId: string): Promise<void> {
    if (!noteId) return;
    const db = await this.getDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([NOTES_STORE, NOTE_DRAFTS_STORE, NOTE_VERSIONS_STORE], "readwrite");
      tx.objectStore(NOTES_STORE).delete(noteId);
      tx.objectStore(NOTE_DRAFTS_STORE).delete(noteId);
      const versionStore = tx.objectStore(NOTE_VERSIONS_STORE);
      const allReq = versionStore.getAll();
      allReq.onsuccess = () => {
        if (Array.isArray(allReq.result)) {
          for (const item of allReq.result) {
            if (item && typeof item === "object" && (item as NoteVersion).noteId === noteId) {
              versionStore.delete((item as NoteVersion).id);
            }
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to delete note"));
      tx.onabort = () => reject(tx.error ?? new Error("Note delete transaction aborted"));
    });
  }

  async getNoteFolders(): Promise<NoteFolder[]> {
    const raw = await this.readFromStore<unknown[]>(NOTE_FOLDERS_STORE, (store) => store.getAll());
    if (!Array.isArray(raw)) return [];
    return raw.map(sanitizeNoteFolder).filter((f): f is NoteFolder => f !== null);
  }

  async saveNoteFolder(folder: NoteFolder): Promise<void> {
    const clean = sanitizeNoteFolder(folder);
    if (!clean) return;
    await this.writeToStore(NOTE_FOLDERS_STORE, (store) => {
      store.put(clean);
    });
  }

  async deleteNoteFolder(folderId: string): Promise<void> {
    if (!folderId) return;
    const db = await this.getDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([NOTE_FOLDERS_STORE, NOTES_STORE], "readwrite");
      tx.objectStore(NOTE_FOLDERS_STORE).delete(folderId);
      const noteStore = tx.objectStore(NOTES_STORE);
      const allReq = noteStore.getAll();
      allReq.onsuccess = () => {
        if (Array.isArray(allReq.result)) {
          for (const item of allReq.result) {
            const clean = sanitizeKnowledgeNote(item);
            if (clean && clean.folderId === folderId) {
              noteStore.put({ ...clean, folderId: null });
            }
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to delete folder"));
      tx.onabort = () => reject(tx.error ?? new Error("Folder delete transaction aborted"));
    });
  }

  async getNoteVersions(noteId?: string): Promise<NoteVersion[]> {
    const raw = await this.readFromStore<unknown[]>(NOTE_VERSIONS_STORE, (store) => store.getAll());
    if (!Array.isArray(raw)) return [];
    return raw
      .map(sanitizeNoteVersion)
      .filter((v): v is NoteVersion => v !== null && (!noteId || v.noteId === noteId));
  }

  async saveNoteVersion(version: NoteVersion): Promise<void> {
    const clean = sanitizeNoteVersion(version);
    if (!clean) return;
    await this.writeToStore(NOTE_VERSIONS_STORE, (store) => {
      store.put(clean);
    });
  }

  async getNoteDrafts(): Promise<NoteDraftRecord[]> {
    const raw = await this.readFromStore<unknown[]>(NOTE_DRAFTS_STORE, (store) => store.getAll());
    if (!Array.isArray(raw)) return [];
    return raw.map(sanitizeNoteDraft).filter((d): d is NoteDraftRecord => d !== null);
  }

  async saveNoteDraft(draft: NoteDraftRecord): Promise<void> {
    const clean = sanitizeNoteDraft(draft);
    if (!clean) return;
    await this.writeToStore(NOTE_DRAFTS_STORE, (store) => {
      store.put(clean);
    });
  }

  async deleteNoteDraft(noteId: string): Promise<void> {
    if (!noteId) return;
    await this.writeToStore(NOTE_DRAFTS_STORE, (store) => {
      store.delete(noteId);
    });
  }

  async getMistakeStates(): Promise<MistakeLessonState[]> {
    const raw = await this.readFromStore<unknown[]>(MISTAKE_STATES_STORE, (store) => store.getAll());
    if (!Array.isArray(raw)) return [];
    return raw.map(sanitizeMistakeLessonState).filter((s): s is MistakeLessonState => s !== null);
  }

  async saveMistakeState(state: MistakeLessonState): Promise<void> {
    const clean = sanitizeMistakeLessonState(state);
    if (!clean) return;
    await this.writeToStore(MISTAKE_STATES_STORE, (store) => {
      store.put(clean);
    });
  }

  async getEditorPreferences(): Promise<EditorPreferences | null> {
    const raw = await this.readFromStore<unknown>(PREFERENCES_STORE, (store) =>
      store.get(EDITOR_PREFERENCES_RECORD_KEY),
    );
    return raw ? sanitizeEditorPreferences(raw) : null;
  }

  async saveEditorPreferences(prefs: EditorPreferences): Promise<void> {
    const clean = sanitizeEditorPreferences(prefs);
    await this.writeToStore(PREFERENCES_STORE, (store) => {
      store.put(clean, EDITOR_PREFERENCES_RECORD_KEY);
    });
  }
}
