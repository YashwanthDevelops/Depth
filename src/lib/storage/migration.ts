import {
  createJsonBackupEnvelope,
  validateAndPreviewBackup,
  type DepthBackupEnvelope,
} from "./backup";
import { computeStorageCounts, type DepthDataSnapshot } from "./backup-types";

function cycles({ plannerState: p }: DepthDataSnapshot) {
  return [
    ...(p?.archivedCycles ?? []),
    ...(p?.activeCycle ? [p.activeCycle] : []),
  ];
}

function counts(data: DepthDataSnapshot) {
  const p = data.plannerState;
  return {
    ...computeStorageCounts(data),
    plans: cycles(data).reduce((n, c) => n + c.tasks.length, 0),
    corrections: data.attempts.filter((a) => a.editedAt || a.deletedAt).length,
    assessments: p?.mockHistory?.length ?? 0,
    mockReviews: p?.mockReviewItems?.length ?? 0,
    preferences: [
      data.shellPreferences,
      data.editorPreferences,
      data.viewportState,
      data.learningSettings,
      data.problemsViewState,
      p?.preferences,
      data.sessions.settings,
    ].filter(Boolean).length,
  };
}

export type Migration = DepthBackupEnvelope & {
  counts: ReturnType<typeof counts>;
};

function releasedOnly(source: DepthDataSnapshot) {
  const data = structuredClone(source);
  const p = data.plannerState;
  if (!p) return data;
  p.mockAssessmentDrafts = [];
  const history = p.mockHistory ?? [];
  p.mockSessions = (p.mockSessions ?? []).filter((s) =>
    history.some((h) => h.sessionId === s.id),
  );
  for (const session of p.mockSessions) {
    // Keep timing evidence for reports. Released prompts live in review items.
    for (const q of session.questions) q.prompt = "";
    const entry = history.find((h) => h.sessionId === session.id)!;
    for (const q of [
      ...session.questions,
      ...(session.submission?.questions ?? []),
    ]) {
      if (
        !entry.questions.some(
          (item) => item.itemId === q.itemId && item.releasedToRevision,
        )
      ) {
        q.label = "Unreleased";
        q.workText = "";
      }
    }
  }
  for (const h of history)
    for (const q of h.questions)
      if (!q.releasedToRevision) {
        q.label = "Unreleased";
        q.note = "";
      }
  return data;
}

export function prepareMigration(source: DepthDataSnapshot): Migration {
  const data = releasedOnly(source);
  return validateMigration({
    ...createJsonBackupEnvelope(data),
    counts: counts(data),
  });
}

export function validateMigration(input: unknown): Migration {
  const result = validateAndPreviewBackup(input);
  if (
    !result.valid ||
    result.warnings.length ||
    result.migratedFromVersion !== null
  )
    throw new Error("Invalid migration");
  const migration = {
    ...createJsonBackupEnvelope(result.snapshot, result.exportedAt),
    counts: counts(result.snapshot),
  };
  requireValid(sameContent(input, migration));
  requireValid(sameContent(result.snapshot, releasedOnly(result.snapshot)));
  validateLinks(result.snapshot);
  return migration;
}

// PostgreSQL jsonb can reorder object keys. Array order remains significant.
function canonical(value: unknown) {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}

export function sameContent(a: unknown, b: unknown) {
  return canonical(a) === canonical(b);
}

function requireValid(ok: unknown): asserts ok {
  if (!ok) throw new Error("Inconsistent migration");
}

function identifiers(items: readonly { id: string }[]) {
  const ids = new Set(items.map((i) => i.id));
  requireValid(
    ids.size === items.length &&
      [...ids].every((id) => id.trim() && id === id.trim()),
  );
  return ids;
}

function validateLinks(data: DepthDataSnapshot) {
  const sessions = [
    ...data.sessions.history,
    ...(data.sessions.active ? [data.sessions.active] : []),
  ];
  const sessionIds = identifiers(sessions);
  const attempts = new Map(data.attempts.map((a) => [a.id, a]));
  identifiers(data.attempts);
  for (const a of data.attempts)
    if (a.sessionId) requireValid(sessionIds.has(a.sessionId));
  for (const session of sessions) {
    identifiers(session.attempts);
    for (const a of session.attempts) {
      const record = attempts.get(a.id);
      requireValid(
        record?.sessionId === session.id && record.questionId === a.questionId,
      );
    }
  }
  const notes = identifiers(data.notes);
  const folders = identifiers(data.noteFolders);
  for (const f of data.noteFolders)
    if (f.parentId)
      requireValid(folders.has(f.parentId) && f.parentId !== f.id);
  for (const n of data.notes) {
    if (n.attemptContext?.attemptId)
      requireValid(attempts.has(n.attemptContext.attemptId));
    if (n.attemptContext?.sessionId)
      requireValid(sessionIds.has(n.attemptContext.sessionId));
  }
  for (const item of [
    ...data.noteDrafts,
    ...data.flashcardSchedules,
    ...data.flashcardReviews,
  ])
    requireValid(notes.has(item.noteId));
  const cards = new Map(data.flashcardSchedules.map((c) => [c.id, c.noteId]));
  for (const r of data.flashcardReviews)
    requireValid(cards.get(r.cardId) === r.noteId);
  for (const file of data.attachments) {
    const prefix = "data:" + file.mimeType + ";base64,";
    requireValid(file.dataUrl.startsWith(prefix));
    const encoded = file.dataUrl.slice(prefix.length);
    const bytes = atob(encoded);
    requireValid(bytes.length === file.size && btoa(bytes) === encoded);
  }
  identifiers(cycles(data));
  const p = data.plannerState;
  const history = p?.mockHistory ?? [];
  identifiers(history);
  identifiers(p?.mockSessions ?? []);
  identifiers(p?.mockReviewItems ?? []);
  for (const entry of history) {
    const s = p?.mockSessions?.find((s) => s.id === entry.sessionId);
    requireValid(
      s &&
        s.submission?.submissionId === entry.submissionId &&
        s.slotId === entry.slotId &&
        cycles(data).some(
          (c) =>
            c.id === s.cycleId &&
            c.mockSlots.some((slot) => slot.id === s.slotId),
        ),
    );
  }
  for (const review of p?.mockReviewItems ?? []) {
    const h = history.find((h) => h.id === review.historyId);
    requireValid(
      h &&
        h.sessionId === review.sessionId &&
        h.submissionId === review.submissionId &&
        h.questions.some(
          (q) =>
            q.itemId === review.itemId && q.attempted && q.releasedToRevision,
        ),
    );
  }
  for (const cycle of cycles(data)) {
    identifiers(cycle.tasks);
    identifiers(cycle.mockSlots);
    for (const item of [...cycle.tasks, ...cycle.mockSlots])
      requireValid(item.cycleId === cycle.id);
  }
  if (data.curriculumOverlay) {
    identifiers(data.curriculumOverlay.customTopics);
    identifiers(data.curriculumOverlay.customSubtopics);
    for (const [id, q] of Object.entries(data.curriculumOverlay.questions))
      requireValid(id === q.id);
  }
}
