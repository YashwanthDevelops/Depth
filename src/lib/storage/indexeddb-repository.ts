import type { Checkpoint } from "./workspace-sync";
import {
  sanitizePlannerState,
  type PlannerState,
} from "@/lib/planner/types";
import {
  sanitizeCurriculumOverlay,
  type CurriculumOverlay,
} from "@/lib/curriculum/overlay-engine";
import {
  sanitizeCollectionsState,
  type CollectionsState,
} from "@/lib/collections/collections";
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
import {
  computeStorageCounts,
  EMPTY_BACKUP_META,
  sanitizeBackupAttachment,
  sanitizeBackupMeta,
  type BackupAttachment,
  type BackupMeta,
  type DepthDataSnapshot,
  type DestructiveActionScope,
  type StorageCounts,
} from "./backup-types";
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
  sanitizeFlashcardReviewEvent,
  sanitizeFlashcardSchedule,
  sanitizeJavaTemplateOverride,
  sanitizeJavaTemplateVersion,
  sanitizeKnowledgeNote,
  sanitizeLearningResource,
  sanitizeMistakeLessonState,
  sanitizeNoteDraft,
  sanitizeNoteFolder,
  sanitizeNoteVersion,
  sanitizePatternEntry,
  sanitizeTheoryTimeRecord,
  sanitizeTopicTheoryOverride,
  type EditorPreferences,
  type FlashcardReviewEvent,
  type FlashcardSchedule,
  type JavaTemplateOverride,
  type JavaTemplateVersion,
  type KnowledgeNote,
  type LearningResource,
  type MistakeLessonState,
  type NoteDraftRecord,
  type NoteFolder,
  type NoteVersion,
  type PatternEntry,
  type TheoryTimeRecord,
  type TopicTheoryOverride,
} from "@/lib/knowledge/types";

const SESSIONS_STORE = "sessions";
export const DB_NAME = "depth-prototype-db";
export const DB_VERSION = 9;
const PREFERENCES_STORE = "preferences";
const ATTEMPTS_STORE = "attempts";
const OVERRIDES_STORE = "overrides";
const NOTES_STORE = "notes";
const NOTE_FOLDERS_STORE = "noteFolders";
const NOTE_VERSIONS_STORE = "noteVersions";
const NOTE_DRAFTS_STORE = "noteDrafts";
const MISTAKE_STATES_STORE = "mistakeStates";
const THEORY_OVERRIDES_STORE = "theoryOverrides";
const THEORY_TIME_STORE = "theoryTime";
const TEMPLATE_OVERRIDES_STORE = "templateOverrides";
const TEMPLATE_VERSIONS_STORE = "templateVersions";
const PATTERNS_STORE = "patterns";
const RESOURCES_STORE = "resources";
const FLASHCARDS_STORE = "flashcards";
const FLASHCARD_REVIEWS_STORE = "flashcardReviews";
const PLANNER_STORE = "planner";
const PLANNER_RECORD_KEY = "planner-state";
const CURRICULUM_OVERLAY_STORE = "curriculumOverlay";
const CURRICULUM_OVERLAY_RECORD_KEY = "curriculum-overlay";
const COLLECTIONS_STORE = "collections";
const COLLECTIONS_RECORD_KEY = "collections-state";
const ATTACHMENTS_STORE = "attachments";
const VIEWPORT_RECORD_KEY = "roadmap-viewport";
const SHELL_PREFERENCES_RECORD_KEY = "shell-preferences";
const PROBLEMS_VIEW_RECORD_KEY = "problems-view-state";
const LEARNING_SETTINGS_RECORD_KEY = "learning-settings";
const EDITOR_PREFERENCES_RECORD_KEY = "editor-preferences";
const BACKUP_META_RECORD_KEY = "backup-meta";

const ALL_STORES = [
  SESSIONS_STORE,
  PREFERENCES_STORE,
  ATTEMPTS_STORE,
  OVERRIDES_STORE,
  NOTES_STORE,
  NOTE_FOLDERS_STORE,
  NOTE_VERSIONS_STORE,
  NOTE_DRAFTS_STORE,
  MISTAKE_STATES_STORE,
  THEORY_OVERRIDES_STORE,
  THEORY_TIME_STORE,
  TEMPLATE_OVERRIDES_STORE,
  TEMPLATE_VERSIONS_STORE,
  PATTERNS_STORE,
  RESOURCES_STORE,
  FLASHCARDS_STORE,
  FLASHCARD_REVIEWS_STORE,
  PLANNER_STORE,
  CURRICULUM_OVERLAY_STORE,
  COLLECTIONS_STORE,
  ATTACHMENTS_STORE,
] as const;

const MIGRATION_STORE = "migration";

function openDepthDatabase(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(name, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (name !== DB_NAME && !db.objectStoreNames.contains(MIGRATION_STORE)) {
        db.createObjectStore(MIGRATION_STORE);
      }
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
      if (!db.objectStoreNames.contains(THEORY_OVERRIDES_STORE)) {
        db.createObjectStore(THEORY_OVERRIDES_STORE, { keyPath: "topicId" });
      }
      if (!db.objectStoreNames.contains(THEORY_TIME_STORE)) {
        db.createObjectStore(THEORY_TIME_STORE, { keyPath: "topicId" });
      }
      if (!db.objectStoreNames.contains(TEMPLATE_OVERRIDES_STORE)) {
        db.createObjectStore(TEMPLATE_OVERRIDES_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(TEMPLATE_VERSIONS_STORE)) {
        db.createObjectStore(TEMPLATE_VERSIONS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(PATTERNS_STORE)) {
        db.createObjectStore(PATTERNS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(RESOURCES_STORE)) {
        db.createObjectStore(RESOURCES_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(FLASHCARDS_STORE)) {
        db.createObjectStore(FLASHCARDS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(FLASHCARD_REVIEWS_STORE)) {
        db.createObjectStore(FLASHCARD_REVIEWS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(PLANNER_STORE)) {
        db.createObjectStore(PLANNER_STORE);
      }
      if (!db.objectStoreNames.contains(CURRICULUM_OVERLAY_STORE)) {
        db.createObjectStore(CURRICULUM_OVERLAY_STORE);
      }
      if (!db.objectStoreNames.contains(COLLECTIONS_STORE)) {
        db.createObjectStore(COLLECTIONS_STORE);
      }
      if (!db.objectStoreNames.contains(ATTACHMENTS_STORE)) {
        db.createObjectStore(ATTACHMENTS_STORE, { keyPath: "id" });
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
  constructor(readonly name = DB_NAME) {}

  async syncCheckpoint() {
    if (this.name === DB_NAME) return undefined;
    return this.readFromStore<Checkpoint | undefined>(MIGRATION_STORE, store => store.get("checkpoint"));
  }

  async saveCheckpoint(checkpoint: Checkpoint) {
    await this.writeToStore(MIGRATION_STORE, store => store.put(checkpoint, "checkpoint"));
  }

  async isReconciled() {
    return (await this.readFromStore(MIGRATION_STORE, store => store.get("verified"))) === true;
  }

  async markReconciled() {
    await this.writeToStore(MIGRATION_STORE, store => store.put(true, "verified"));
  }

  readonly durable = true;
  private dbPromise: Promise<IDBDatabase> | null = null;

  private getDatabase(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      const dbPromise = openDepthDatabase(this.name).catch((error) => {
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

  async getTheoryOverrides(): Promise<TopicTheoryOverride[]> {
    const raw = await this.readFromStore<unknown[]>(THEORY_OVERRIDES_STORE, (store) =>
      store.getAll(),
    );
    if (!Array.isArray(raw)) return [];
    return raw.map(sanitizeTopicTheoryOverride).filter((o): o is TopicTheoryOverride => o !== null);
  }

  async saveTheoryOverride(override: TopicTheoryOverride): Promise<void> {
    const clean = sanitizeTopicTheoryOverride(override);
    if (!clean) return;
    await this.writeToStore(THEORY_OVERRIDES_STORE, (store) => {
      store.put(clean);
    });
  }

  async getTheoryTimeRecords(): Promise<TheoryTimeRecord[]> {
    const raw = await this.readFromStore<unknown[]>(THEORY_TIME_STORE, (store) => store.getAll());
    if (!Array.isArray(raw)) return [];
    return raw.map(sanitizeTheoryTimeRecord).filter((r): r is TheoryTimeRecord => r !== null);
  }

  async saveTheoryTimeRecord(record: TheoryTimeRecord): Promise<void> {
    const clean = sanitizeTheoryTimeRecord(record);
    if (!clean) return;
    await this.writeToStore(THEORY_TIME_STORE, (store) => {
      store.put(clean);
    });
  }

  async getTemplateOverrides(): Promise<JavaTemplateOverride[]> {
    const raw = await this.readFromStore<unknown[]>(TEMPLATE_OVERRIDES_STORE, (store) =>
      store.getAll(),
    );
    if (!Array.isArray(raw)) return [];
    return raw
      .map(sanitizeJavaTemplateOverride)
      .filter((t): t is JavaTemplateOverride => t !== null);
  }

  async saveTemplateOverride(override: JavaTemplateOverride): Promise<void> {
    const clean = sanitizeJavaTemplateOverride(override);
    if (!clean) return;
    await this.writeToStore(TEMPLATE_OVERRIDES_STORE, (store) => {
      store.put(clean);
    });
  }

  async deleteTemplateOverride(id: string): Promise<void> {
    if (!id) return;
    await this.writeToStore(TEMPLATE_OVERRIDES_STORE, (store) => {
      store.delete(id);
    });
  }

  async getTemplateVersions(templateId?: string): Promise<JavaTemplateVersion[]> {
    const raw = await this.readFromStore<unknown[]>(TEMPLATE_VERSIONS_STORE, (store) =>
      store.getAll(),
    );
    if (!Array.isArray(raw)) return [];
    return raw
      .map(sanitizeJavaTemplateVersion)
      .filter(
        (v): v is JavaTemplateVersion => v !== null && (!templateId || v.templateId === templateId),
      );
  }

  async saveTemplateVersion(version: JavaTemplateVersion): Promise<void> {
    const clean = sanitizeJavaTemplateVersion(version);
    if (!clean) return;
    await this.writeToStore(TEMPLATE_VERSIONS_STORE, (store) => {
      store.put(clean);
    });
  }

  async getPatterns(): Promise<PatternEntry[]> {
    const raw = await this.readFromStore<unknown[]>(PATTERNS_STORE, (store) => store.getAll());
    if (!Array.isArray(raw)) return [];
    return raw.map(sanitizePatternEntry).filter((p): p is PatternEntry => p !== null);
  }

  async savePattern(pattern: PatternEntry): Promise<void> {
    const clean = sanitizePatternEntry(pattern);
    if (!clean) return;
    await this.writeToStore(PATTERNS_STORE, (store) => {
      store.put(clean);
    });
  }

  async deletePattern(patternId: string): Promise<void> {
    if (!patternId) return;
    await this.writeToStore(PATTERNS_STORE, (store) => {
      store.delete(patternId);
    });
  }

  async getLearningResources(): Promise<LearningResource[]> {
    const raw = await this.readFromStore<unknown[]>(RESOURCES_STORE, (store) => store.getAll());
    if (!Array.isArray(raw)) return [];
    return raw.map(sanitizeLearningResource).filter((r): r is LearningResource => r !== null);
  }

  async saveLearningResource(resource: LearningResource): Promise<void> {
    const clean = sanitizeLearningResource(resource);
    if (!clean) return;
    await this.writeToStore(RESOURCES_STORE, (store) => {
      store.put(clean);
    });
  }

  async deleteLearningResource(resourceId: string): Promise<void> {
    if (!resourceId) return;
    await this.writeToStore(RESOURCES_STORE, (store) => {
      store.delete(resourceId);
    });
  }

  async getFlashcardSchedules(): Promise<FlashcardSchedule[]> {
    const raw = await this.readFromStore<unknown[]>(FLASHCARDS_STORE, (store) => store.getAll());
    if (!Array.isArray(raw)) return [];
    return raw.map(sanitizeFlashcardSchedule).filter((c): c is FlashcardSchedule => c !== null);
  }

  async saveFlashcardSchedule(schedule: FlashcardSchedule): Promise<void> {
    const clean = sanitizeFlashcardSchedule(schedule);
    if (!clean) return;
    await this.writeToStore(FLASHCARDS_STORE, (store) => {
      store.put(clean);
    });
  }

  async getFlashcardReviews(): Promise<FlashcardReviewEvent[]> {
    const raw = await this.readFromStore<unknown[]>(FLASHCARD_REVIEWS_STORE, (store) =>
      store.getAll(),
    );
    if (!Array.isArray(raw)) return [];
    return raw
      .map(sanitizeFlashcardReviewEvent)
      .filter((e): e is FlashcardReviewEvent => e !== null);
  }

  async saveFlashcardReview(event: FlashcardReviewEvent): Promise<void> {
    const clean = sanitizeFlashcardReviewEvent(event);
    if (!clean) return;
    await this.writeToStore(FLASHCARD_REVIEWS_STORE, (store) => {
      store.put(clean);
    });
  }

  async getPlannerState(fallbackTodayKey = "2026-01-01"): Promise<PlannerState | null> {
    const raw = await this.readFromStore<unknown>(PLANNER_STORE, (store) =>
      store.get(PLANNER_RECORD_KEY),
    );
    return raw ? sanitizePlannerState(raw, fallbackTodayKey) : null;
  }

  async savePlannerState(state: PlannerState): Promise<void> {
    const clean = sanitizePlannerState(state, state.preferences.defaultStartDate);
    if (!clean) return;
    await this.writeToStore(PLANNER_STORE, (store) => {
      store.put(clean, PLANNER_RECORD_KEY);
    });
  }

  async getCurriculumOverlay(): Promise<CurriculumOverlay | null> {
    const raw = await this.readFromStore<unknown>(CURRICULUM_OVERLAY_STORE, (store) =>
      store.get(CURRICULUM_OVERLAY_RECORD_KEY),
    );
    return raw ? sanitizeCurriculumOverlay(raw) : null;
  }

  async saveCurriculumOverlay(overlay: CurriculumOverlay): Promise<void> {
    const clean = sanitizeCurriculumOverlay(overlay);
    await this.writeToStore(CURRICULUM_OVERLAY_STORE, (store) => {
      store.put(clean, CURRICULUM_OVERLAY_RECORD_KEY);
    });
  }

  async getCollectionsState(): Promise<CollectionsState | null> {
    const raw = await this.readFromStore<unknown>(COLLECTIONS_STORE, (store) =>
      store.get(COLLECTIONS_RECORD_KEY),
    );
    return raw ? sanitizeCollectionsState(raw) : null;
  }

  async saveCollectionsState(state: CollectionsState): Promise<void> {
    const clean = sanitizeCollectionsState(state);
    await this.writeToStore(COLLECTIONS_STORE, (store) => {
      store.put(clean, COLLECTIONS_RECORD_KEY);
    });
  }

  async getAttachments(): Promise<BackupAttachment[]> {
    const raw = await this.readFromStore<unknown[]>(ATTACHMENTS_STORE, (store) => store.getAll());
    if (!Array.isArray(raw)) return [];
    return raw.map(sanitizeBackupAttachment).filter((a): a is BackupAttachment => a !== null);
  }

  async saveAttachment(attachment: BackupAttachment): Promise<void> {
    const clean = sanitizeBackupAttachment(attachment);
    if (!clean) return;
    await this.writeToStore(ATTACHMENTS_STORE, (store) => {
      store.put(clean);
    });
  }

  async deleteAttachment(attachmentId: string): Promise<void> {
    if (!attachmentId) return;
    await this.writeToStore(ATTACHMENTS_STORE, (store) => {
      store.delete(attachmentId);
    });
  }

  async getBackupMeta(): Promise<BackupMeta | null> {
    const raw = await this.readFromStore<unknown>(PREFERENCES_STORE, (store) =>
      store.get(BACKUP_META_RECORD_KEY),
    );
    return raw ? sanitizeBackupMeta(raw) : null;
  }

  async saveBackupMeta(meta: BackupMeta): Promise<void> {
    const clean = sanitizeBackupMeta(meta);
    await this.writeToStore(PREFERENCES_STORE, (store) => {
      store.put(clean, BACKUP_META_RECORD_KEY);
    });
  }

  // Migration must see even malformed rows. The normal per-store readers
  // tolerate damage by dropping them, which would undercount the source.
  async readMigrationSource(): Promise<DepthDataSnapshot> {
    const db = await this.getDatabase();
    const tx = db.transaction([...ALL_STORES], "readonly");
    return new Promise((resolve, reject) => {
      this.readSnapshot(tx, resolve);
      tx.onabort = () => reject(tx.error);
    });
  }

  private readSnapshot(tx: IDBTransaction, ready: (data: DepthDataSnapshot) => void) {
    const rows = (name: string) => tx.objectStore(name).getAll();
    const pref = (key: string) => tx.objectStore(PREFERENCES_STORE).get(key);
    const viewport = pref(VIEWPORT_RECORD_KEY);
    const shell = pref(SHELL_PREFERENCES_RECORD_KEY);
    const problems = pref(PROBLEMS_VIEW_RECORD_KEY);
    const learning = pref(LEARNING_SETTINGS_RECORD_KEY);
    const editor = pref(EDITOR_PREFERENCES_RECORD_KEY);
    const meta = pref(BACKUP_META_RECORD_KEY);
    const sessions = tx.objectStore(SESSIONS_STORE);
    const head = sessions.get(0);
    const history = sessions.getAll(IDBKeyRange.lowerBound(1));
    const planner = tx.objectStore(PLANNER_STORE).get(PLANNER_RECORD_KEY);
    const overlay = tx.objectStore(CURRICULUM_OVERLAY_STORE).get(CURRICULUM_OVERLAY_RECORD_KEY);
    const collections = tx.objectStore(COLLECTIONS_STORE).get(COLLECTIONS_RECORD_KEY);
    const lists = {
      attempts: rows(ATTEMPTS_STORE),
      overrides: rows(OVERRIDES_STORE),
      notes: rows(NOTES_STORE),
      noteFolders: rows(NOTE_FOLDERS_STORE),
      noteVersions: rows(NOTE_VERSIONS_STORE),
      noteDrafts: rows(NOTE_DRAFTS_STORE),
      mistakeStates: rows(MISTAKE_STATES_STORE),
      theoryOverrides: rows(THEORY_OVERRIDES_STORE),
      theoryTimeRecords: rows(THEORY_TIME_STORE),
      templateOverrides: rows(TEMPLATE_OVERRIDES_STORE),
      templateVersions: rows(TEMPLATE_VERSIONS_STORE),
      patterns: rows(PATTERNS_STORE),
      resources: rows(RESOURCES_STORE),
      flashcardSchedules: rows(FLASHCARDS_STORE),
      flashcardReviews: rows(FLASHCARD_REVIEWS_STORE),
      attachments: rows(ATTACHMENTS_STORE),
    };
    // The final request runs while the transaction can still accept writes.
    lists.attachments.onsuccess = () => ready({
      ...Object.fromEntries(
        Object.entries(lists).map(([key, request]) => [key, request.result]),
      ) as Pick<DepthDataSnapshot, keyof typeof lists>,
      sessions: restoreSessions(head.result, history.result),
      viewportState: viewport.result ?? null,
      shellPreferences: shell.result ?? null,
      problemsViewState: problems.result ?? null,
      learningSettings: learning.result ?? null,
      editorPreferences: editor.result ?? null,
      backupMeta: meta.result ?? null,
      plannerState: planner.result ?? null,
      curriculumOverlay: overlay.result ?? null,
      collectionsState: collections.result ?? null,
    });
  }

  async exportAllData(): Promise<DepthDataSnapshot> {
    const [
      viewportState,
      shellPreferences,
      problemsViewState,
      learningSettings,
      editorPreferences,
      sessions,
      attempts,
      overrides,
      notes,
      noteFolders,
      noteVersions,
      noteDrafts,
      mistakeStates,
      theoryOverrides,
      theoryTimeRecords,
      templateOverrides,
      templateVersions,
      patterns,
      resources,
      flashcardSchedules,
      flashcardReviews,
      plannerState,
      curriculumOverlay,
      collectionsState,
      attachments,
      backupMeta,
    ] = await Promise.all([
      this.getViewportState(),
      this.getShellPreferences(),
      this.getProblemsViewState(),
      this.getLearningSettings(),
      this.getEditorPreferences(),
      this.getSessions(),
      this.getAttempts(),
      this.getQuestionOverrides(),
      this.getNotes(),
      this.getNoteFolders(),
      this.getNoteVersions(),
      this.getNoteDrafts(),
      this.getMistakeStates(),
      this.getTheoryOverrides(),
      this.getTheoryTimeRecords(),
      this.getTemplateOverrides(),
      this.getTemplateVersions(),
      this.getPatterns(),
      this.getLearningResources(),
      this.getFlashcardSchedules(),
      this.getFlashcardReviews(),
      this.getPlannerState(),
      this.getCurriculumOverlay(),
      this.getCollectionsState(),
      this.getAttachments(),
      this.getBackupMeta(),
    ]);

    return {
      viewportState,
      shellPreferences,
      problemsViewState,
      learningSettings,
      editorPreferences,
      sessions,
      attempts,
      overrides,
      notes,
      noteFolders,
      noteVersions,
      noteDrafts,
      mistakeStates,
      theoryOverrides,
      theoryTimeRecords,
      templateOverrides,
      templateVersions,
      patterns,
      resources,
      flashcardSchedules,
      flashcardReviews,
      plannerState,
      curriculumOverlay,
      collectionsState,
      attachments,
      backupMeta,
    };
  }

  async replaceAllData(snapshot: DepthDataSnapshot): Promise<void> {
    const db = await this.getDatabase();
    // Single atomic readwrite transaction across every store: any error aborts and preserves existing data.
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([...ALL_STORES], "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Restore transaction failed"));
      tx.onabort = () => reject(tx.error ?? new Error("Restore transaction aborted"));

      this.writeSnapshot(tx, snapshot);
    });
  }

  async restoreWithCheckpoint(
    snapshot: DepthDataSnapshot,
    checkpoint: Checkpoint,
  ): Promise<void> {
    const db = await this.getDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([...ALL_STORES, MIGRATION_STORE], "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Restore transaction failed"));
      tx.onabort = () => reject(tx.error ?? new Error("Restore transaction aborted"));

      this.writeSnapshot(tx, snapshot);
      tx.objectStore(MIGRATION_STORE).put(checkpoint, "checkpoint");
    });
  }

  async applySync(expected: DepthDataSnapshot, snapshot: DepthDataSnapshot, checkpoint: Checkpoint) {
    const db = await this.getDatabase();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction([...ALL_STORES, MIGRATION_STORE], "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("Local edits changed during sync"));
      this.readSnapshot(tx, current => {
        if (JSON.stringify(current) !== JSON.stringify(expected)) {
          tx.abort();
          return;
        }
        this.writeSnapshot(tx, snapshot);
        tx.objectStore(MIGRATION_STORE).put(checkpoint, "checkpoint");
      });
    });
  }

  private writeSnapshot(tx: IDBTransaction, snapshot: DepthDataSnapshot) {
    try {
        for (const name of ALL_STORES) {
          tx.objectStore(name).clear();
        }

        const prefs = tx.objectStore(PREFERENCES_STORE);
        const vp = snapshot.viewportState ? sanitizeRoadmapViewportState(snapshot.viewportState) : null;
        if (vp) prefs.put(vp, VIEWPORT_RECORD_KEY);
        const sp = snapshot.shellPreferences ? sanitizeShellPreferences(snapshot.shellPreferences) : null;
        if (sp) prefs.put(sp, SHELL_PREFERENCES_RECORD_KEY);
        const pv = snapshot.problemsViewState ? sanitizeProblemsViewState(snapshot.problemsViewState) : null;
        if (pv) prefs.put(pv, PROBLEMS_VIEW_RECORD_KEY);
        if (snapshot.learningSettings) prefs.put(sanitizeLearningSettings(snapshot.learningSettings), LEARNING_SETTINGS_RECORD_KEY);
        if (snapshot.editorPreferences) prefs.put(sanitizeEditorPreferences(snapshot.editorPreferences), EDITOR_PREFERENCES_RECORD_KEY);
        prefs.put(
          sanitizeBackupMeta({
            ...(snapshot.backupMeta ?? EMPTY_BACKUP_META),
            lastRestoreAt: new Date().toISOString(),
            lastSeenDbVersion: DB_VERSION,
          }),
          BACKUP_META_RECORD_KEY,
        );

        const sessionsStore = tx.objectStore(SESSIONS_STORE);
        if (snapshot.sessions) {
          sessionsStore.put(
            {
              revision: snapshot.sessions.revision,
              settings: snapshot.sessions.settings,
              active: snapshot.sessions.active,
            },
            0,
          );
          snapshot.sessions.history.forEach((completed, index) => {
            sessionsStore.put(completed, index + 1);
          });
        }

        const putAll = <T>(storeName: string, items: T[], sanitizer: (item: unknown) => T | null) => {
          const store = tx.objectStore(storeName);
          for (const item of items) {
            const clean = sanitizer(item);
            if (clean) store.put(clean);
          }
        };

        putAll(ATTEMPTS_STORE, snapshot.attempts, sanitizeAttemptRecord);
        putAll(OVERRIDES_STORE, snapshot.overrides, sanitizeQuestionOverride);
        putAll(NOTES_STORE, snapshot.notes, sanitizeKnowledgeNote);
        putAll(NOTE_FOLDERS_STORE, snapshot.noteFolders, sanitizeNoteFolder);
        putAll(NOTE_VERSIONS_STORE, snapshot.noteVersions, sanitizeNoteVersion);
        putAll(NOTE_DRAFTS_STORE, snapshot.noteDrafts, sanitizeNoteDraft);
        putAll(MISTAKE_STATES_STORE, snapshot.mistakeStates, sanitizeMistakeLessonState);
        putAll(THEORY_OVERRIDES_STORE, snapshot.theoryOverrides, sanitizeTopicTheoryOverride);
        putAll(THEORY_TIME_STORE, snapshot.theoryTimeRecords, sanitizeTheoryTimeRecord);
        putAll(TEMPLATE_OVERRIDES_STORE, snapshot.templateOverrides, sanitizeJavaTemplateOverride);
        putAll(TEMPLATE_VERSIONS_STORE, snapshot.templateVersions, sanitizeJavaTemplateVersion);
        putAll(PATTERNS_STORE, snapshot.patterns, sanitizePatternEntry);
        putAll(RESOURCES_STORE, snapshot.resources, sanitizeLearningResource);
        putAll(FLASHCARDS_STORE, snapshot.flashcardSchedules, sanitizeFlashcardSchedule);
        putAll(FLASHCARD_REVIEWS_STORE, snapshot.flashcardReviews, sanitizeFlashcardReviewEvent);
        putAll(ATTACHMENTS_STORE, snapshot.attachments, sanitizeBackupAttachment);

        if (snapshot.plannerState) {
          const cleanPlanner = sanitizePlannerState(
            snapshot.plannerState,
            snapshot.plannerState.preferences.defaultStartDate,
          );
          if (cleanPlanner) tx.objectStore(PLANNER_STORE).put(cleanPlanner, PLANNER_RECORD_KEY);
        }
        if (snapshot.curriculumOverlay) {
          tx.objectStore(CURRICULUM_OVERLAY_STORE).put(
            sanitizeCurriculumOverlay(snapshot.curriculumOverlay),
            CURRICULUM_OVERLAY_RECORD_KEY,
          );
        }
        if (snapshot.collectionsState) {
          tx.objectStore(COLLECTIONS_STORE).put(
            sanitizeCollectionsState(snapshot.collectionsState),
            COLLECTIONS_RECORD_KEY,
          );
        }
    } catch (error) {
      tx.abort();
      throw error;
    }
  }

  async getStorageCounts(): Promise<StorageCounts> {
    return computeStorageCounts(await this.exportAllData());
  }

  async clearStores(scope: DestructiveActionScope): Promise<void> {
    const db = await this.getDatabase();

    if (scope === "workspace-reset") {
      await this.writeToStore(PREFERENCES_STORE, (store) => {
        store.delete(VIEWPORT_RECORD_KEY);
        store.delete(SHELL_PREFERENCES_RECORD_KEY);
        store.delete(PROBLEMS_VIEW_RECORD_KEY);
        store.delete(EDITOR_PREFERENCES_RECORD_KEY);
      });
      return;
    }

    if (scope === "archive-cycle") {
      const current = await this.getPlannerState();
      if (current?.activeCycle) {
        const archived = {
          ...current.activeCycle,
          status: "archived" as const,
          updatedAt: new Date().toISOString(),
        };
        await this.savePlannerState({
          ...current,
          activeCycle: null,
          archivedCycles: [...current.archivedCycles, archived],
        });
      }
      return;
    }

    if (scope === "experimental-cleanup") {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([NOTE_DRAFTS_STORE, NOTES_STORE, NOTE_VERSIONS_STORE], "readwrite");
        tx.objectStore(NOTE_DRAFTS_STORE).clear();
        const notesReq = tx.objectStore(NOTES_STORE).getAllKeys();
        const versionStore = tx.objectStore(NOTE_VERSIONS_STORE);
        const versionsReq = versionStore.getAll();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Experimental cleanup failed"));
        tx.onabort = () => reject(tx.error ?? new Error("Experimental cleanup aborted"));
        let noteIds: Set<string> | null = null;
        let versions: NoteVersion[] | null = null;
        const maybePrune = () => {
          if (!noteIds || !versions) return;
          for (const v of versions) {
            if (v && typeof v === "object" && !noteIds.has(v.noteId)) {
              versionStore.delete(v.id);
            }
          }
        };
        notesReq.onsuccess = () => {
          noteIds = new Set(Array.isArray(notesReq.result) ? notesReq.result.map(String) : []);
          maybePrune();
        };
        versionsReq.onsuccess = () => {
          versions = Array.isArray(versionsReq.result) ? (versionsReq.result as NoteVersion[]) : [];
          maybePrune();
        };
      });
      return;
    }

    if (scope === "progress-reset") {
      await new Promise<void>((resolve, reject) => {
        const stores = [
          ATTEMPTS_STORE,
          SESSIONS_STORE,
          OVERRIDES_STORE,
          FLASHCARDS_STORE,
          FLASHCARD_REVIEWS_STORE,
          THEORY_TIME_STORE,
        ];
        const tx = db.transaction(stores, "readwrite");
        for (const s of stores) tx.objectStore(s).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Progress reset failed"));
        tx.onabort = () => reject(tx.error ?? new Error("Progress reset aborted"));
      });
      return;
    }

    // full-delete
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([...ALL_STORES], "readwrite");
      for (const s of ALL_STORES) tx.objectStore(s).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Full deletion failed"));
      tx.onabort = () => reject(tx.error ?? new Error("Full deletion aborted"));
    });
  }
}
