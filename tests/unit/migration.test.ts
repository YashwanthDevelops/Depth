import { expect, test } from "vitest";
import { createEmptyPlannerState } from "@/lib/planner/types";
import { startMockSession } from "@/lib/mocks/mock-session";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import { createBlankNote } from "@/lib/knowledge/knowledge-service";
import { prepareMigration, validateMigration } from "@/lib/storage/migration";

const now = "2026-12-20T10:00:00.000Z";
test("an unfinished fictional assessment stays exclusively on the source device", async () => {
  const data = await sample();
  const planner = (data.plannerState = createEmptyPlannerState("2026-12-20"));
  const started = startMockSession({
    nowMs: Date.parse(now),
    slot: {
      id: "s",
      cycleId: "c",
      pairId: "p",
      pairOrder: 1,
      label: "Practice",
      phase: 2,
      status: "scheduled",
      scheduledDate: "2026-12-20",
      generatedDate: null,
      originalDate: null,
      durationMinutes: 60,
      pinned: false,
      pinnedDate: null,
    },
  });
  if (!started.ok) throw new Error("Fixture failed");
  planner.mockSessions = [started.session];
  expect(prepareMigration(data).data.plannerState?.mockSessions?.length).toBe(
    0,
  );
  expect(planner.mockSessions.length).toBe(1);
});
async function sample() {
  const repo = new MemoryDepthRepository();
  await repo.saveAttempt({
    id: "a",
    questionId: "lc-1",
    leetcodeId: 1,
    outcome: "confident_and_optimal",
    recordedAt: now,
    editedAt: now,
  });
  await repo.saveNote(
    createBlankNote({
      id: "n",
      title: "Example",
      questionId: "lc-1",
      nowIso: now,
    }),
  );
  await repo.saveAttachment({
    id: "file",
    noteId: "n",
    name: "sample.txt",
    size: 2,
    mimeType: "text/plain",
    dataUrl: "data:text/plain;base64,SGk=",
    createdAt: now,
  });
  return repo.exportAllData();
}

test("the migration preview counts corrected attempts and keeps linked bytes", async () => {
  const source = await sample();
  const preview = prepareMigration(source);
  expect(preview.counts).toMatchObject({
    attempts: 1,
    corrections: 1,
    notes: 1,
    attachments: 1,
    plans: 0,
    assessments: 0,
  });
  expect(validateMigration(JSON.parse(JSON.stringify(preview))).data).toEqual(
    source,
  );
});

test("rejects lossy, inconsistent or corrupt migrations without changing the source", async () => {
  const original = await sample();
  const preview = prepareMigration(original);
  for (const mutate of [
    (m: typeof preview) => m.schemaVersion++,
    (m: typeof preview) => m.counts.notes++,
    (m: typeof preview) => m.data.attempts.push(m.data.attempts[0]),
    (m: typeof preview) =>
      Object.assign(m.data.attempts[0], {
        sessionId: "missing",
        durationMs: 10,
      }),
    (m: typeof preview) => (m.data.attachments[0].noteId = "missing"),
    (m: typeof preview) => m.data.attachments[0].size++,
    (m: typeof preview) => (m.data.attachments[0].mimeType = "image/png"),
    (m: typeof preview) =>
      (m.data.attachments[0].dataUrl = "data:text/plain;base64,!!!!"),
  ]) {
    const copy = structuredClone(preview);
    mutate(copy);
    expect(() => validateMigration(copy)).toThrow();
  }
  expect(original).toEqual(await sample());
});
