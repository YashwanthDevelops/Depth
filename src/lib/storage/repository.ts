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

import { emptySessions, type SessionState, type SessionWrite } from "@/lib/learning/session-state";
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

export interface SaveNoteResult {
  saved: boolean;
  latest: KnowledgeNote | null;
}

export interface DepthRepository {
  getSessions(): Promise<SessionState>;
  commitSession(write: SessionWrite): Promise<boolean>;
  readonly durable: boolean;
  getViewportState(): Promise<RoadmapViewportState | null>;
  saveViewportState(state: RoadmapViewportState): Promise<void>;
  getShellPreferences(): Promise<ShellPreferences | null>;
  saveShellPreferences(preferences: ShellPreferences): Promise<void>;
  getProblemsViewState(): Promise<ProblemsViewState | null>;
  saveProblemsViewState(state: ProblemsViewState): Promise<void>;
  getLearningSettings(): Promise<LearningSettings | null>;
  saveLearningSettings(settings: LearningSettings): Promise<void>;
  getQuestionOverrides(): Promise<QuestionOverride[]>;
  saveQuestionOverride(override: QuestionOverride): Promise<void>;
  deleteQuestionOverride(questionId: string): Promise<void>;
  getAttempts(): Promise<AttemptRecord[]>;
  saveAttempt(attempt: AttemptRecord): Promise<void>;
  deleteAttempt(attemptId: string): Promise<void>;
  getNotes(): Promise<KnowledgeNote[]>;
  saveNote(note: KnowledgeNote, expectedRevision?: number): Promise<SaveNoteResult>;
  deleteNote(noteId: string): Promise<void>;
  getNoteFolders(): Promise<NoteFolder[]>;
  saveNoteFolder(folder: NoteFolder): Promise<void>;
  deleteNoteFolder(folderId: string): Promise<void>;
  getNoteVersions(noteId?: string): Promise<NoteVersion[]>;
  saveNoteVersion(version: NoteVersion): Promise<void>;
  getNoteDrafts(): Promise<NoteDraftRecord[]>;
  saveNoteDraft(draft: NoteDraftRecord): Promise<void>;
  deleteNoteDraft(noteId: string): Promise<void>;
  getMistakeStates(): Promise<MistakeLessonState[]>;
  saveMistakeState(state: MistakeLessonState): Promise<void>;
  getEditorPreferences(): Promise<EditorPreferences | null>;
  saveEditorPreferences(prefs: EditorPreferences): Promise<void>;
}

export class MemoryDepthRepository implements DepthRepository {
  readonly durable = false;
  private sessions = emptySessions();

  async getSessions() {
    return structuredClone(this.sessions);
  }

  async commitSession({ revision, settings, active, history, attempt }: SessionWrite) {
    if (revision !== this.sessions.revision + 1) return false;
    this.sessions = structuredClone({ revision, settings, active, history });
    if (attempt) this.attemptsById.set(attempt.id, structuredClone(attempt));
    return true;
  }
  private viewportState: RoadmapViewportState | null = null;
  private shellPreferences: ShellPreferences | null = null;
  private problemsViewState: ProblemsViewState | null = null;
  private learningSettings: LearningSettings | null = null;
  private overridesByQuestion = new Map<string, QuestionOverride>();
  private attemptsById = new Map<string, AttemptRecord>();
  private notesById = new Map<string, KnowledgeNote>();
  private noteFoldersById = new Map<string, NoteFolder>();
  private noteVersionsById = new Map<string, NoteVersion>();
  private noteDraftsById = new Map<string, NoteDraftRecord>();
  private mistakeStatesById = new Map<string, MistakeLessonState>();
  private editorPreferences: EditorPreferences | null = null;

  async getLearningSettings(): Promise<LearningSettings | null> {
    return this.learningSettings ? sanitizeLearningSettings(this.learningSettings) : null;
  }

  async saveLearningSettings(settings: LearningSettings): Promise<void> {
    this.learningSettings = sanitizeLearningSettings(settings);
  }

  async getQuestionOverrides(): Promise<QuestionOverride[]> {
    return Array.from(this.overridesByQuestion.values()).map((o) => structuredClone(o));
  }

  async saveQuestionOverride(override: QuestionOverride): Promise<void> {
    const clean = sanitizeQuestionOverride(override);
    if (!clean) return;
    this.overridesByQuestion.set(clean.questionId, clean);
  }

  async deleteQuestionOverride(questionId: string): Promise<void> {
    this.overridesByQuestion.delete(questionId);
  }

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

  async getNotes(): Promise<KnowledgeNote[]> {
    return Array.from(this.notesById.values()).map((n) => structuredClone(n));
  }

  async saveNote(note: KnowledgeNote, expectedRevision?: number): Promise<SaveNoteResult> {
    const clean = sanitizeKnowledgeNote(note);
    if (!clean) return { saved: false, latest: null };
    const existing = this.notesById.get(clean.id);
    if (expectedRevision !== undefined && existing && existing.revision > expectedRevision) {
      return { saved: false, latest: structuredClone(existing) };
    }
    this.notesById.set(clean.id, clean);
    return { saved: true, latest: structuredClone(clean) };
  }

  async deleteNote(noteId: string): Promise<void> {
    this.notesById.delete(noteId);
    this.noteDraftsById.delete(noteId);
    for (const [vid, v] of this.noteVersionsById.entries()) {
      if (v.noteId === noteId) this.noteVersionsById.delete(vid);
    }
  }

  async getNoteFolders(): Promise<NoteFolder[]> {
    return Array.from(this.noteFoldersById.values()).map((f) => structuredClone(f));
  }

  async saveNoteFolder(folder: NoteFolder): Promise<void> {
    const clean = sanitizeNoteFolder(folder);
    if (!clean) return;
    this.noteFoldersById.set(clean.id, clean);
  }

  async deleteNoteFolder(folderId: string): Promise<void> {
    this.noteFoldersById.delete(folderId);
    for (const note of this.notesById.values()) {
      if (note.folderId === folderId) {
        this.notesById.set(note.id, { ...note, folderId: null });
      }
    }
  }

  async getNoteVersions(noteId?: string): Promise<NoteVersion[]> {
    return Array.from(this.noteVersionsById.values())
      .filter((v) => !noteId || v.noteId === noteId)
      .map((v) => structuredClone(v));
  }

  async saveNoteVersion(version: NoteVersion): Promise<void> {
    const clean = sanitizeNoteVersion(version);
    if (!clean) return;
    this.noteVersionsById.set(clean.id, clean);
  }

  async getNoteDrafts(): Promise<NoteDraftRecord[]> {
    return Array.from(this.noteDraftsById.values()).map((d) => structuredClone(d));
  }

  async saveNoteDraft(draft: NoteDraftRecord): Promise<void> {
    const clean = sanitizeNoteDraft(draft);
    if (!clean) return;
    this.noteDraftsById.set(clean.noteId, clean);
  }

  async deleteNoteDraft(noteId: string): Promise<void> {
    this.noteDraftsById.delete(noteId);
  }

  async getMistakeStates(): Promise<MistakeLessonState[]> {
    return Array.from(this.mistakeStatesById.values()).map((s) => structuredClone(s));
  }

  async saveMistakeState(state: MistakeLessonState): Promise<void> {
    const clean = sanitizeMistakeLessonState(state);
    if (!clean) return;
    this.mistakeStatesById.set(clean.id, clean);
  }

  async getEditorPreferences(): Promise<EditorPreferences | null> {
    return this.editorPreferences ? sanitizeEditorPreferences(this.editorPreferences) : null;
  }

  async saveEditorPreferences(prefs: EditorPreferences): Promise<void> {
    this.editorPreferences = sanitizeEditorPreferences(prefs);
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
