import { describe, expect, it } from "vitest";
import {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  createCompleteBackupBundle,
  evaluateBackupReminder,
  parseBackupFileBytes,
  serializeJsonBackup,
  validateAndPreviewBackup,
} from "@/lib/storage/backup";
import { computeStorageCounts, type BackupAttachment } from "@/lib/storage/backup-types";
import { createCrossTabSyncClient } from "@/lib/storage/cross-tab-sync";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import { createEmptyPlannerState, type PreparationCycle } from "@/lib/planner/types";
import { createEmptyCurriculumOverlay } from "@/lib/curriculum/overlay-engine";
import { createEmptyCollectionsState } from "@/lib/collections/collections";
import { createBlankNote } from "@/lib/knowledge/knowledge-service";

function makeSampleAttachment(): BackupAttachment {
  const text = "Hello offline attachment!";
  const dataUrl = `data:text/plain;base64,${btoa(text)}`;
  return {
    id: "att-1",
    noteId: "note-1",
    name: "diagram-notes.txt",
    mimeType: "text/plain",
    size: text.length,
    dataUrl,
    createdAt: "2026-12-20T10:00:00.000Z",
  };
}

function makeSampleCycle(startDate: string, endDate: string, budget: PreparationCycle["budget"]): PreparationCycle {
  return {
    id: "cycle-1",
    type: "full",
    status: "active",
    startDate,
    targetEndDate: endDate,
    originalEndDate: endDate,
    legacyChoice: "include_history",
    createdAt: `${startDate}T08:00:00.000Z`,
    updatedAt: `${startDate}T08:00:00.000Z`,
    budget: { ...budget },
    weekdayMinutes: [120, 120, 120, 120, 120, 90, 0],
    dayOverrides: {},
    pauses: [],
    tasks: [],
    mockDurationMinutes: 60,
    mockSlots: [],
    customMilestones: [],
    extraWorkOptInDays: [],
  };
}

async function seedRepository(repo: MemoryDepthRepository) {
  await repo.saveAttempt({
    id: "attempt-1",
    questionId: "lc-1",
    leetcodeId: 1,
    outcome: "confident_and_optimal",
    durationMs: 420_000,
    recordedAt: "2026-12-20T10:00:00.000Z",
  });
  await repo.saveNoteFolder({
    id: "folder-1",
    name: "Arrays",
    parentId: null,
    createdAt: "2026-12-20T09:00:00.000Z",
    updatedAt: "2026-12-20T09:00:00.000Z",
  });
  await repo.saveNote(
    createBlankNote({
      id: "note-1",
      title: "Hash Map Patterns",
      folderId: "folder-1",
      questionId: "lc-1",
      markdown: "Use a map to find complements in O(n).",
      nowIso: "2026-12-20T10:05:00.000Z",
    }),
  );
  await repo.saveNoteDraft({
    noteId: "note-1",
    baseRevision: 1,
    title: "Hash Map Patterns",
    markdown: "unsaved draft",
    sections: {},
    approaches: [],
    tags: [],
    savedAt: "2026-12-20T10:10:00.000Z",
  });
  await repo.saveNoteVersion({
    id: "ver-orphan",
    noteId: "missing-note-id",
    revision: 1,
    automatic: true,
    title: "Orphan",
    markdown: "old",
    sections: {},
    approaches: [],
    tags: [],
    createdAt: "2026-12-20T08:00:00.000Z",
  });
  await repo.saveAttachment(makeSampleAttachment());
  await repo.saveViewportState({
    viewMode: "dependency",
    viewports: { dependency: { x: 120, y: 80, zoom: 1.1 } },
    updatedAt: "2026-12-20T10:00:00.000Z",
  });

  const planner = createEmptyPlannerState("2026-12-20");
  planner.activeCycle = makeSampleCycle("2026-12-20", "2027-01-20", planner.preferences.budget);
  await repo.savePlannerState(planner);

  const overlay = createEmptyCurriculumOverlay();
  overlay.topicTitleOverrides["arrays"] = "Arrays & Hashing";
  await repo.saveCurriculumOverlay(overlay);

  const collections = createEmptyCollectionsState();
  collections.collections.push({
    id: "col-1",
    name: "Warmups",
    description: "Daily warmup set",
    kind: "manual",
    questionIds: ["lc-1"],
    createdAt: "2026-12-20T08:00:00.000Z",
    updatedAt: "2026-12-20T08:00:00.000Z",
  });
  await repo.saveCollectionsState(collections);
}

describe("backup and restore", () => {
  it("exports versioned JSON and validates round-trip preview counts", async () => {
    const repo = new MemoryDepthRepository();
    await seedRepository(repo);

    const snapshot = await repo.exportAllData();
    const json = serializeJsonBackup(snapshot, "2026-12-26T12:00:00.000Z");
    const parsed = JSON.parse(json);

    expect(parsed.format).toBe(BACKUP_FORMAT);
    expect(parsed.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(parsed.bundleType).toBe("json");

    const validation = validateAndPreviewBackup(json);
    expect(validation.valid).toBe(true);
    if (!validation.valid) return;
    expect(validation.migratedFromVersion).toBeNull();
    expect(validation.counts.attempts).toBe(1);
    expect(validation.counts.notes).toBe(1);
    expect(validation.counts.noteFolders).toBe(1);
    expect(validation.counts.attachments).toBe(1);
    expect(validation.counts.plannerCycles).toBe(1);
    expect(validation.counts.curriculumEdits).toBe(1);
    expect(validation.counts.collections).toBe(1);
  });

  it("exports complete ZIP bundle with attachments and restores atomically", async () => {
    const source = new MemoryDepthRepository();
    await seedRepository(source);
    const snapshot = await source.exportAllData();

    const bundleBytes = createCompleteBackupBundle(snapshot, "2026-12-26T12:00:00.000Z");
    const validation = parseBackupFileBytes(bundleBytes, "depth-bundle-2026-12-26.zip");

    expect(validation.valid).toBe(true);
    if (!validation.valid) return;
    expect(validation.bundleType).toBe("zip");
    expect(validation.counts.attachments).toBe(1);
    expect(validation.snapshot.attachments[0]?.name).toBe("diagram-notes.txt");
    expect(validation.snapshot.attachments[0]?.dataUrl).toBe(makeSampleAttachment().dataUrl);

    const target = new MemoryDepthRepository();
    await target.replaceAllData(validation.snapshot);

    expect(await target.getAttempts()).toHaveLength(1);
    expect(await target.getNotes()).toHaveLength(1);
    expect(await target.getAttachments()).toHaveLength(1);
    expect((await target.getAttachments())[0]?.dataUrl).toBe(makeSampleAttachment().dataUrl);
    expect((await target.getBackupMeta())?.lastRestoreAt).toBeTruthy();
  });

  it("migrates v1 backup payload cleanly and emits warning", () => {
    const v1Payload = {
      format: BACKUP_FORMAT,
      schemaVersion: 1,
      exportedAt: "2026-10-01T00:00:00.000Z",
      data: {
        attempts: [
          {
            id: "a-old",
            questionId: "lc-1",
            leetcodeId: 1,
            outcome: "solved_with_help",
            durationMs: 900_000,
            recordedAt: "2026-10-01T00:00:00.000Z",
          },
        ],
        notes: [],
        noteFolders: [],
      },
    };
    const result = validateAndPreviewBackup(JSON.stringify(v1Payload));
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.migratedFromVersion).toBe(1);
    expect(result.warnings.some((w) => w.includes("migrated from schema v1"))).toBe(true);
    expect(result.counts.attempts).toBe(1);
    expect(result.counts.attachments).toBe(0);
  });

  it("rejects invalid JSON, wrong format, future version, and fake zip files", () => {
    expect(validateAndPreviewBackup("{not-json").valid).toBe(false);
    expect(validateAndPreviewBackup({ format: "other", schemaVersion: 2, data: {} }).valid).toBe(false);
    expect(validateAndPreviewBackup({ format: BACKUP_FORMAT, schemaVersion: 99, data: {} }).valid).toBe(false);
    expect(parseBackupFileBytes(new TextEncoder().encode("not a zip"), "broken.zip").valid).toBe(false);
  });

  it("evaluates backup reminders accurately", async () => {
    const emptyRepo = new MemoryDepthRepository();
    const emptyCounts = computeStorageCounts(await emptyRepo.exportAllData());
    expect(evaluateBackupReminder(null, emptyCounts, Date.now()).due).toBe(false);

    const repo = new MemoryDepthRepository();
    await seedRepository(repo);
    const counts = computeStorageCounts(await repo.exportAllData());
    const now = Date.parse("2026-12-26T12:00:00.000Z");

    expect(evaluateBackupReminder(null, counts, now).due).toBe(true);
    expect(
      evaluateBackupReminder(
        {
          lastExportAt: "2026-12-25T12:00:00.000Z",
          lastExportFormat: "zip",
          lastRestoreAt: null,
          lastSeenDbVersion: 9,
          dismissedReminderAt: null,
        },
        counts,
        now,
      ).due,
    ).toBe(false);
    expect(
      evaluateBackupReminder(
        {
          lastExportAt: "2026-12-10T12:00:00.000Z",
          lastExportFormat: "json",
          lastRestoreAt: null,
          lastSeenDbVersion: 9,
          dismissedReminderAt: null,
        },
        counts,
        now,
      ).due,
    ).toBe(true);
    expect(evaluateBackupReminder(null, emptyCounts, now, true).due).toBe(true);
  });

  it("separates workspace reset, cycle archive, cleanup, progress reset, and full deletion", async () => {
    const repo = new MemoryDepthRepository();
    await seedRepository(repo);

    await repo.clearStores("workspace-reset");
    expect(await repo.getViewportState()).toBeNull();
    expect(await repo.getAttempts()).toHaveLength(1);
    expect(await repo.getNotes()).toHaveLength(1);

    await repo.clearStores("experimental-cleanup");
    expect(await repo.getNoteDrafts()).toHaveLength(0);
    expect(await repo.getNoteVersions()).toHaveLength(0);
    expect(await repo.getNotes()).toHaveLength(1);
    expect(await repo.getAttempts()).toHaveLength(1);

    await repo.clearStores("archive-cycle");
    const planner = await repo.getPlannerState();
    expect(planner?.activeCycle).toBeNull();
    expect(planner?.archivedCycles).toHaveLength(1);
    expect(planner?.archivedCycles[0]?.status).toBe("archived");
    expect(await repo.getAttempts()).toHaveLength(1);

    await repo.clearStores("progress-reset");
    expect(await repo.getAttempts()).toHaveLength(0);
    expect(await repo.getNotes()).toHaveLength(1);
    expect(await repo.getAttachments()).toHaveLength(1);
    expect(await repo.getCurriculumOverlay()).not.toBeNull();

    await repo.clearStores("full-delete");
    const counts = await repo.getStorageCounts();
    expect(counts.attempts).toBe(0);
    expect(counts.notes).toBe(0);
    expect(counts.attachments).toBe(0);
    expect(counts.plannerCycles).toBe(0);
    expect(counts.collections).toBe(0);
    expect(counts.curriculumEdits).toBe(0);
  });

  it("rejects corrupted ZIP bytes via CRC32 integrity check", async () => {
    const repo = new MemoryDepthRepository();
    await seedRepository(repo);
    const bundleBytes = createCompleteBackupBundle(await repo.exportAllData(), "2026-12-26T12:00:00.000Z");
    const corrupted = new Uint8Array(bundleBytes);
    // Flip a byte inside the first local entry payload (after 30-byte header + filename)
    corrupted[50] = corrupted[50] ^ 0xff;
    const result = parseBackupFileBytes(corrupted, "corrupted.zip");
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.errors.some((e) => e.includes("CRC32"))).toBe(true);
  });

  it("initializes cross-tab sync client safely without throwing", () => {
    const client = createCrossTabSyncClient("depth-test-sync");
    const unsubscribe = client.subscribe(() => undefined);
    client.broadcast("data-changed", "unit-test");
    unsubscribe();
    client.close();
    expect(client.tabId.length).toBeGreaterThan(0);
  });

  it("excludes unreleased mock material from exports while preserving released mock results", async () => {
    const repo = new MemoryDepthRepository();
    await seedRepository(repo);
    const planner = (await repo.getPlannerState())!;
    const qBase = {
      difficulty: "Medium" as const,
      topicId: "arrays",
      subtopicId: "hashing",
      activeMs: 0,
      attempted: false,
      firstWorkedAtMs: null,
      lastWorkedAtMs: null,
      lastResumedAtMs: null,
      markedDone: false,
      markedDoneAtMs: null,
    };
    planner.mockSessions = [
      {
        id: "mock-unassessed",
        cycleId: "cycle-1",
        slotId: "slot-1",
        pairId: "pair-1",
        pairOrder: 1,
        label: "Mock Pair 1",
        durationMinutes: 60,
        pauseAllowed: false,
        status: "active",
        startedAtMs: 1000,
        deadlineAtMs: 3601000,
        endedAtMs: null,
        lastTickAtMs: 1000,
        pausedAtMs: null,
        totalPausedMs: 0,
        activeQuestionId: "item-secret-1",
        submission: null,
        privateSitting: true,
        questions: [
          {
            ...qBase,
            itemId: "item-secret-1",
            label: "Secret Problem 1",
            prompt: "https://leetcode.com/problems/secret-1/",
            workText: "secret draft",
          },
          {
            ...qBase,
            itemId: "item-secret-2",
            label: "Secret Problem 2",
            prompt: "https://leetcode.com/problems/secret-2/",
            workText: "secret draft 2",
          },
        ],
      },
      {
        id: "mock-assessed",
        cycleId: "cycle-1",
        slotId: "slot-2",
        pairId: "pair-2",
        pairOrder: 2,
        label: "Mock Pair 2",
        durationMinutes: 60,
        pauseAllowed: false,
        status: "submitted",
        startedAtMs: 1000,
        deadlineAtMs: 3601000,
        endedAtMs: null,
        lastTickAtMs: 1000,
        pausedAtMs: null,
        totalPausedMs: 0,
        activeQuestionId: "item-released",
        privateSitting: true,
        questions: [
          {
            ...qBase,
            itemId: "item-released",
            label: "Two Sum",
            prompt: "https://leetcode.com/problems/two-sum/",
            workText: "released work",
          },
          {
            ...qBase,
            itemId: "item-unreleased",
            label: "Hidden Hard",
            prompt: "https://leetcode.com/problems/hidden-hard/",
            workText: "unreleased work",
          },
        ],
        submission: {
          submissionId: "sub-1",
          sessionId: "mock-assessed",
          slotId: "slot-2",
          pairId: "pair-2",
          pairOrder: 2,
          label: "Mock Pair 2",
          outcome: "submitted",
          startedAtMs: 1000,
          deadlineAtMs: 3601000,
          endedAtMs: 2000,
          durationMinutes: 60,
          pauseAllowed: false,
          elapsedActiveMs: 1000,
          totalQuestionActiveMs: 1000,
          totalPausedMs: 0,
          questions: [
            {
              itemId: "item-released",
              label: "Two Sum",
              activeMs: 500,
              attempted: true,
              firstWorkedAtMs: 1100,
              lastWorkedAtMs: 1600,
              markedDone: true,
              workText: "released work",
            },
            {
              itemId: "item-unreleased",
              label: "Hidden Hard",
              activeMs: 0,
              attempted: false,
              firstWorkedAtMs: null,
              lastWorkedAtMs: null,
              markedDone: false,
              workText: "unreleased work",
            },
          ],
        },
      },
    ];
    planner.mockAssessmentDrafts = [
      {
        sessionId: "mock-assessed",
        submissionId: "sub-1",
        slotId: "slot-2",
        pairId: "pair-2",
        pairOrder: 2,
        label: "Mock Pair 2",
        startedAtMs: 1000,
        updatedAtMs: 2500,
        pairNote: "draft pair note",
        questions: {},
      },
    ];
    planner.mockHistory = [
      {
        id: "hist-1",
        submissionId: "sub-1",
        sessionId: "mock-assessed",
        slotId: "slot-2",
        pairId: "pair-2",
        pairOrder: 2,
        label: "Mock Pair 2",
        deadlineOutcome: "submitted",
        startedAtMs: 1000,
        deadlineAtMs: 3601000,
        endedAtMs: 2000,
        durationMinutes: 60,
        elapsedActiveMs: 1000,
        totalQuestionActiveMs: 1000,
        totalPausedMs: 0,
        timingStudyDay: "2026-12-25",
        savedAtMs: 3000,
        pairNote: "pair summary",
        questions: [
          {
            itemId: "item-released",
            label: "Two Sum",
            activeMs: 500,
            markedDone: true,
            attempted: true,
            firstWorkedAtMs: 1100,
            lastWorkedAtMs: 1600,
            outcome: "confident_and_optimal",
            note: "released note",
            releasedToRevision: true,
          },
          {
            itemId: "item-unreleased",
            label: "Hidden Hard",
            activeMs: 0,
            markedDone: false,
            attempted: false,
            firstWorkedAtMs: null,
            lastWorkedAtMs: null,
            outcome: null,
            note: "secret note",
            releasedToRevision: false,
          },
        ],
        summary: {
          attemptedCount: 1,
          untouchedCount: 1,
          independentCount: 1,
          assistedOrFailedCount: 0,
          pairOutcome: "partial",
        },
      },
    ];
    await repo.savePlannerState(planner);

    const json = serializeJsonBackup(await repo.exportAllData(), "2026-12-26T12:00:00.000Z");
    expect(json).not.toContain("Secret Problem");
    expect(json).not.toContain("secret draft");
    expect(json).not.toContain("Hidden Hard");
    expect(json).not.toContain("unreleased work");
    expect(json).not.toContain("secret note");
    expect(json).not.toContain("draft pair note");
    expect(json).not.toContain("https://leetcode.com/problems/");
    expect(json).toContain("Two Sum");
    expect(json).toContain("released note");
  });

  it("rejects corrupted attachment dataUrl or size mismatch before preview", async () => {
    const repo = new MemoryDepthRepository();
    await seedRepository(repo);
    const snapshot = await repo.exportAllData();
    const json = serializeJsonBackup(snapshot, "2026-12-26T12:00:00.000Z");
    const parsed = JSON.parse(json);
    parsed.data.attachments[0].dataUrl = "data:text/plain;base64,!!!not-base64!!!";

    const result = validateAndPreviewBackup(JSON.stringify(parsed));
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.errors.some((e) => e.toLowerCase().includes("attachment"))).toBe(true);
  });
});
