"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getDepthRepository } from "./repository";
import {
  DEFAULT_EDITOR_PREFERENCES,
  type EditorPreferences,
  type KnowledgeNote,
  type MistakeLessonState,
  type NoteDraftRecord,
  type NoteFolder,
  type NoteVersion,
} from "@/lib/knowledge/types";
import { createVersionSnapshot, shouldAutoSnapshot } from "@/lib/knowledge/knowledge-service";

const SYNC_CHANNEL_NAME = "depth-knowledge-sync";

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`;
}

export interface KnowledgeConflict {
  noteId: string;
  local: KnowledgeNote;
  remote: KnowledgeNote;
}

export interface UseKnowledgeReturn {
  hydrated: boolean;
  durable: boolean;
  error: string | null;
  notes: KnowledgeNote[];
  folders: NoteFolder[];
  versions: NoteVersion[];
  drafts: Map<string, NoteDraftRecord>;
  mistakeStates: Map<string, MistakeLessonState>;
  editorPreferences: EditorPreferences;
  conflict: KnowledgeConflict | null;
  retry: () => void;
  saveNote: (note: KnowledgeNote, options?: { expectedRevision?: number; createSnapshotLabel?: string }) => Promise<{ saved: boolean; note: KnowledgeNote }>;
  deleteNote: (noteId: string) => Promise<void>;
  saveFolder: (folder: NoteFolder) => Promise<void>;
  deleteFolder: (folderId: string) => Promise<void>;
  createNamedVersion: (note: KnowledgeNote, label: string) => Promise<NoteVersion>;
  saveDraft: (draft: NoteDraftRecord) => Promise<void>;
  clearDraft: (noteId: string) => Promise<void>;
  resolveConflictKeepRemote: (noteId: string) => void;
  resolveConflictKeepLocal: (noteId: string) => Promise<void>;
  toggleMistakeUnderstood: (entryId: string, understood: boolean, lessonNote?: string) => Promise<void>;
  saveEditorPreferences: (prefs: EditorPreferences) => Promise<void>;
}

export function useKnowledge(): UseKnowledgeReturn {
  const repoRef = useRef(getDepthRepository());
  const channelRef = useRef<BroadcastChannel | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<KnowledgeNote[]>([]);
  const [folders, setFolders] = useState<NoteFolder[]>([]);
  const [versions, setVersions] = useState<NoteVersion[]>([]);
  const [drafts, setDrafts] = useState<Map<string, NoteDraftRecord>>(() => new Map());
  const [mistakeStates, setMistakeStates] = useState<Map<string, MistakeLessonState>>(() => new Map());
  const [editorPreferences, setEditorPreferences] = useState<EditorPreferences>(DEFAULT_EDITOR_PREFERENCES);
  const [conflict, setConflict] = useState<KnowledgeConflict | null>(null);
  const [loadSeq, setLoadSeq] = useState(0);

  const loadAll = useCallback(async () => {
    const repo = repoRef.current;
    try {
      const [loadedNotes, loadedFolders, loadedVersions, loadedDrafts, loadedMistakes, loadedPrefs] =
        await Promise.all([
          repo.getNotes(),
          repo.getNoteFolders(),
          repo.getNoteVersions(),
          repo.getNoteDrafts(),
          repo.getMistakeStates(),
          repo.getEditorPreferences(),
        ]);
      loadedNotes.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      loadedVersions.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      setNotes(loadedNotes);
      setFolders(loadedFolders);
      setVersions(loadedVersions);
      setDrafts(new Map(loadedDrafts.map((d) => [d.noteId, d])));
      setMistakeStates(new Map(loadedMistakes.map((m) => [m.id, m])));
      if (loadedPrefs) setEditorPreferences(loadedPrefs);
      setError(null);
      setHydrated(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Knowledge Base.");
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll, loadSeq]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    channelRef.current = channel;
    channel.onmessage = () => {
      void loadAll();
    };
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [loadAll]);

  const broadcast = useCallback((kind: string) => {
    try {
      channelRef.current?.postMessage({ kind, at: Date.now() });
    } catch {
      // Ignore BroadcastChannel errors in restricted contexts.
    }
  }, []);

  const retry = useCallback(() => {
    setLoadSeq((s) => s + 1);
  }, []);

  const saveNote = useCallback(
    async (
      note: KnowledgeNote,
      options?: { expectedRevision?: number; createSnapshotLabel?: string },
    ): Promise<{ saved: boolean; note: KnowledgeNote }> => {
      const repo = repoRef.current;
      const nowIso = new Date().toISOString();
      const shouldSnap =
        Boolean(options?.createSnapshotLabel) ||
        shouldAutoSnapshot(note, nowIso, editorPreferences.autoSnapshotIntervalMs);

      const candidate: KnowledgeNote = {
        ...note,
        updatedAt: nowIso,
        ...(shouldSnap ? { lastSnapshotAt: nowIso } : {}),
      };

      try {
        const result = await repo.saveNote(candidate, options?.expectedRevision);
        if (!result.saved) {
          if (result.latest) {
            setConflict({ noteId: candidate.id, local: candidate, remote: result.latest });
          }
          return { saved: false, note: result.latest ?? candidate };
        }
        const savedNote = result.latest ?? candidate;
        setNotes((prev) => {
          const filtered = prev.filter((n) => n.id !== savedNote.id);
          return [savedNote, ...filtered].sort(
            (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
          );
        });
        await repo.deleteNoteDraft(savedNote.id);
        setDrafts((prev) => {
          if (!prev.has(savedNote.id)) return prev;
          const next = new Map(prev);
          next.delete(savedNote.id);
          return next;
        });

        if (shouldSnap) {
          const version = createVersionSnapshot(savedNote, {
            id: makeId("ver"),
            label: options?.createSnapshotLabel,
            automatic: !options?.createSnapshotLabel,
            nowIso,
          });
          await repo.saveNoteVersion(version);
          setVersions((prev) => [version, ...prev]);
        }

        setError(null);
        broadcast("note");
        return { saved: true, note: savedNote };
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save note.");
        return { saved: false, note: candidate };
      }
    },
    [editorPreferences.autoSnapshotIntervalMs, broadcast],
  );

  const deleteNote = useCallback(
    async (noteId: string) => {
      try {
        await repoRef.current.deleteNote(noteId);
        setNotes((prev) => prev.filter((n) => n.id !== noteId));
        setVersions((prev) => prev.filter((v) => v.noteId !== noteId));
        setDrafts((prev) => {
          if (!prev.has(noteId)) return prev;
          const next = new Map(prev);
          next.delete(noteId);
          return next;
        });
        setError(null);
        broadcast("note-delete");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to delete note.");
      }
    },
    [broadcast],
  );

  const saveFolder = useCallback(
    async (folder: NoteFolder) => {
      try {
        await repoRef.current.saveNoteFolder(folder);
        setFolders((prev) => {
          const next = prev.filter((f) => f.id !== folder.id);
          return [...next, folder].sort((a, b) => a.name.localeCompare(b.name));
        });
        setError(null);
        broadcast("folder");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save folder.");
      }
    },
    [broadcast],
  );

  const deleteFolder = useCallback(
    async (folderId: string) => {
      try {
        await repoRef.current.deleteNoteFolder(folderId);
        setFolders((prev) => prev.filter((f) => f.id !== folderId));
        setNotes((prev) =>
          prev.map((n) => (n.folderId === folderId ? { ...n, folderId: null } : n)),
        );
        setError(null);
        broadcast("folder-delete");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to delete folder.");
      }
    },
    [broadcast],
  );

  const createNamedVersion = useCallback(
    async (note: KnowledgeNote, label: string): Promise<NoteVersion> => {
      const version = createVersionSnapshot(note, {
        id: makeId("ver"),
        label: label.trim() || "Named snapshot",
        automatic: false,
      });
      await repoRef.current.saveNoteVersion(version);
      setVersions((prev) => [version, ...prev]);
      broadcast("version");
      return version;
    },
    [broadcast],
  );

  const saveDraft = useCallback(async (draft: NoteDraftRecord) => {
    try {
      await repoRef.current.saveNoteDraft(draft);
      setDrafts((prev) => {
        const next = new Map(prev);
        next.set(draft.noteId, draft);
        return next;
      });
    } catch {
      // Non-fatal draft write failure; surface only on full note save.
    }
  }, []);

  const clearDraft = useCallback(async (noteId: string) => {
    try {
      await repoRef.current.deleteNoteDraft(noteId);
      setDrafts((prev) => {
        if (!prev.has(noteId)) return prev;
        const next = new Map(prev);
        next.delete(noteId);
        return next;
      });
    } catch {
      // Non-fatal
    }
  }, []);

  const resolveConflictKeepRemote = useCallback((noteId: string) => {
    setConflict((prev) => (prev?.noteId === noteId ? null : prev));
    void loadAll();
  }, [loadAll]);

  const resolveConflictKeepLocal = useCallback(
    async (noteId: string) => {
      if (!conflict || conflict.noteId !== noteId) return;
      const merged: KnowledgeNote = {
        ...conflict.local,
        revision: conflict.remote.revision + 1,
        updatedAt: new Date().toISOString(),
      };
      setConflict(null);
      await saveNote(merged, { expectedRevision: conflict.remote.revision });
    },
    [conflict, saveNote],
  );

  const toggleMistakeUnderstood = useCallback(
    async (entryId: string, understood: boolean, lessonNote?: string) => {
      const nowIso = new Date().toISOString();
      const prev = mistakeStates.get(entryId);
      const next: MistakeLessonState = {
        id: entryId,
        understood,
        ...(understood ? { understoodAt: nowIso } : {}),
        ...(lessonNote !== undefined
          ? { lessonNote }
          : prev?.lessonNote !== undefined
            ? { lessonNote: prev.lessonNote }
            : {}),
        updatedAt: nowIso,
      };
      try {
        await repoRef.current.saveMistakeState(next);
        setMistakeStates((curr) => {
          const map = new Map(curr);
          map.set(entryId, next);
          return map;
        });
        setError(null);
        broadcast("mistake");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save mistake lesson state.");
      }
    },
    [mistakeStates, broadcast],
  );

  const saveEditorPreferences = useCallback(
    async (prefs: EditorPreferences) => {
      const next = { ...prefs, updatedAt: new Date().toISOString() };
      try {
        await repoRef.current.saveEditorPreferences(next);
        setEditorPreferences(next);
        setError(null);
        broadcast("prefs");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save editor preferences.");
      }
    },
    [broadcast],
  );

  return {
    hydrated,
    durable: repoRef.current.durable,
    error,
    notes,
    folders,
    versions,
    drafts,
    mistakeStates,
    editorPreferences,
    conflict,
    retry,
    saveNote,
    deleteNote,
    saveFolder,
    deleteFolder,
    createNamedVersion,
    saveDraft,
    clearDraft,
    resolveConflictKeepRemote,
    resolveConflictKeepLocal,
    toggleMistakeUnderstood,
    saveEditorPreferences,
  };
}
