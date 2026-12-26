"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getDepthRepository } from "./repository";
import type {
  ActiveTimeInterval,
  FlashcardReviewEvent,
  FlashcardSchedule,
  JavaTemplateOverride,
  JavaTemplateVersion,
  LearningResource,
  PatternEntry,
  TheoryTimeRecord,
  TopicTheoryOverride,
} from "@/lib/knowledge/types";
import { accumulateActiveTheoryTime } from "@/lib/knowledge/starter-theory";

const SYNC_CHANNEL_NAME = "depth-study-library-sync";

export interface UseStudyLibraryReturn {
  hydrated: boolean;
  error: string | null;
  theoryOverrides: TopicTheoryOverride[];
  theoryTimeRecords: TheoryTimeRecord[];
  templateOverrides: JavaTemplateOverride[];
  templateVersions: JavaTemplateVersion[];
  patterns: PatternEntry[];
  resources: LearningResource[];
  flashcardSchedules: FlashcardSchedule[];
  flashcardReviews: FlashcardReviewEvent[];
  retry: () => void;
  saveTheoryOverride: (override: TopicTheoryOverride) => Promise<void>;
  recordActiveTheoryInterval: (topicId: string, interval: ActiveTimeInterval) => Promise<void>;
  saveTemplateOverride: (override: JavaTemplateOverride) => Promise<void>;
  deleteTemplateOverride: (id: string) => Promise<void>;
  saveTemplateVersion: (version: JavaTemplateVersion) => Promise<void>;
  savePattern: (pattern: PatternEntry) => Promise<void>;
  deletePattern: (patternId: string) => Promise<void>;
  saveResource: (resource: LearningResource) => Promise<void>;
  deleteResource: (resourceId: string) => Promise<void>;
  recordFlashcardOutcome: (schedule: FlashcardSchedule, event: FlashcardReviewEvent) => Promise<void>;
}

export function useStudyLibrary(): UseStudyLibraryReturn {
  const repoRef = useRef(getDepthRepository());
  const channelRef = useRef<BroadcastChannel | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [theoryOverrides, setTheoryOverrides] = useState<TopicTheoryOverride[]>([]);
  const [theoryTimeRecords, setTheoryTimeRecords] = useState<TheoryTimeRecord[]>([]);
  const [templateOverrides, setTemplateOverrides] = useState<JavaTemplateOverride[]>([]);
  const [templateVersions, setTemplateVersions] = useState<JavaTemplateVersion[]>([]);
  const [patterns, setPatterns] = useState<PatternEntry[]>([]);
  const [resources, setResources] = useState<LearningResource[]>([]);
  const [flashcardSchedules, setFlashcardSchedules] = useState<FlashcardSchedule[]>([]);
  const [flashcardReviews, setFlashcardReviews] = useState<FlashcardReviewEvent[]>([]);
  const [loadSeq, setLoadSeq] = useState(0);

  const loadAll = useCallback(async () => {
    const repo = repoRef.current;
    try {
      const [
        loadedTheoryOverrides,
        loadedTheoryTime,
        loadedTemplateOverrides,
        loadedTemplateVersions,
        loadedPatterns,
        loadedResources,
        loadedSchedules,
        loadedReviews,
      ] = await Promise.all([
        repo.getTheoryOverrides(),
        repo.getTheoryTimeRecords(),
        repo.getTemplateOverrides(),
        repo.getTemplateVersions(),
        repo.getPatterns(),
        repo.getLearningResources(),
        repo.getFlashcardSchedules(),
        repo.getFlashcardReviews(),
      ]);
      loadedTemplateVersions.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      loadedPatterns.sort((a, b) => a.name.localeCompare(b.name));
      loadedResources.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      loadedReviews.sort((a, b) => Date.parse(b.reviewedAt) - Date.parse(a.reviewedAt));
      setTheoryOverrides(loadedTheoryOverrides);
      setTheoryTimeRecords(loadedTheoryTime);
      setTemplateOverrides(loadedTemplateOverrides);
      setTemplateVersions(loadedTemplateVersions);
      setPatterns(loadedPatterns);
      setResources(loadedResources);
      setFlashcardSchedules(loadedSchedules);
      setFlashcardReviews(loadedReviews);
      setError(null);
      setHydrated(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load study library.");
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
      // Ignore in restricted contexts
    }
  }, []);

  const retry = useCallback(() => setLoadSeq((s) => s + 1), []);

  const saveTheoryOverride = useCallback(
    async (override: TopicTheoryOverride) => {
      try {
        await repoRef.current.saveTheoryOverride(override);
        setTheoryOverrides((prev) => [
          override,
          ...prev.filter((o) => o.topicId !== override.topicId),
        ]);
        setError(null);
        broadcast("theory-override");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save theory notes.");
      }
    },
    [broadcast],
  );

  const recordActiveTheoryInterval = useCallback(
    async (topicId: string, interval: ActiveTimeInterval) => {
      try {
        const existingList = await repoRef.current.getTheoryTimeRecords();
        const existing = existingList.find((r) => r.topicId === topicId);
        const updated = accumulateActiveTheoryTime(existing, interval, topicId);
        await repoRef.current.saveTheoryTimeRecord(updated);
        setTheoryTimeRecords((prev) => [
          updated,
          ...prev.filter((r) => r.topicId !== topicId),
        ]);
        broadcast("theory-time");
      } catch {
        // Non-fatal background timer save
      }
    },
    [broadcast],
  );

  const saveTemplateOverride = useCallback(
    async (override: JavaTemplateOverride) => {
      try {
        await repoRef.current.saveTemplateOverride(override);
        setTemplateOverrides((prev) => [override, ...prev.filter((t) => t.id !== override.id)]);
        setError(null);
        broadcast("template");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save Java template.");
      }
    },
    [broadcast],
  );

  const deleteTemplateOverride = useCallback(
    async (id: string) => {
      try {
        await repoRef.current.deleteTemplateOverride(id);
        setTemplateOverrides((prev) => prev.filter((t) => t.id !== id));
        setError(null);
        broadcast("template-delete");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to reset Java template.");
      }
    },
    [broadcast],
  );

  const saveTemplateVersion = useCallback(
    async (version: JavaTemplateVersion) => {
      try {
        await repoRef.current.saveTemplateVersion(version);
        setTemplateVersions((prev) => [version, ...prev.filter((v) => v.id !== version.id)]);
        broadcast("template-version");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save template snapshot.");
      }
    },
    [broadcast],
  );

  const savePattern = useCallback(
    async (pattern: PatternEntry) => {
      try {
        await repoRef.current.savePattern(pattern);
        setPatterns((prev) =>
          [pattern, ...prev.filter((p) => p.id !== pattern.id)].sort((a, b) =>
            a.name.localeCompare(b.name),
          ),
        );
        setError(null);
        broadcast("pattern");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save pattern.");
      }
    },
    [broadcast],
  );

  const deletePattern = useCallback(
    async (patternId: string) => {
      try {
        await repoRef.current.deletePattern(patternId);
        setPatterns((prev) => prev.filter((p) => p.id !== patternId));
        setError(null);
        broadcast("pattern-delete");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to delete pattern.");
      }
    },
    [broadcast],
  );

  const saveResource = useCallback(
    async (resource: LearningResource) => {
      try {
        await repoRef.current.saveLearningResource(resource);
        setResources((prev) =>
          [resource, ...prev.filter((r) => r.id !== resource.id)].sort(
            (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
          ),
        );
        setError(null);
        broadcast("resource");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save learning resource.");
      }
    },
    [broadcast],
  );

  const deleteResource = useCallback(
    async (resourceId: string) => {
      try {
        await repoRef.current.deleteLearningResource(resourceId);
        setResources((prev) => prev.filter((r) => r.id !== resourceId));
        setError(null);
        broadcast("resource-delete");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to delete learning resource.");
      }
    },
    [broadcast],
  );

  const recordFlashcardOutcome = useCallback(
    async (schedule: FlashcardSchedule, event: FlashcardReviewEvent) => {
      try {
        await Promise.all([
          repoRef.current.saveFlashcardSchedule(schedule),
          repoRef.current.saveFlashcardReview(event),
        ]);
        setFlashcardSchedules((prev) => [
          schedule,
          ...prev.filter((s) => s.id !== schedule.id),
        ]);
        setFlashcardReviews((prev) => [event, ...prev.filter((e) => e.id !== event.id)]);
        setError(null);
        broadcast("flashcard");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save flashcard rating.");
      }
    },
    [broadcast],
  );

  return {
    hydrated,
    error,
    theoryOverrides,
    theoryTimeRecords,
    templateOverrides,
    templateVersions,
    patterns,
    resources,
    flashcardSchedules,
    flashcardReviews,
    retry,
    saveTheoryOverride,
    recordActiveTheoryInterval,
    saveTemplateOverride,
    deleteTemplateOverride,
    saveTemplateVersion,
    savePattern,
    deletePattern,
    saveResource,
    deleteResource,
    recordFlashcardOutcome,
  };
}
