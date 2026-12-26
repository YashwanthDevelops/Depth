import { expect, test } from "vitest";
import {
  createEmptyPlannerState,
  DEFAULT_CYCLE_BUDGET,
  sanitizePlannerState,
} from "@/lib/planner/types";
import { startCycle } from "@/lib/planner/plan-engine";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { buildStudyPath } from "@/lib/curriculum/study-path";
import { DEFAULT_LEARNING_SETTINGS } from "@/lib/learning/spaced-repetition";
import {
  startMockSession,
  submitMockSession,
  updateMockQuestionWork,
} from "@/lib/mocks/mock-session";
import {
  createOrResumeAssessmentDraft,
  updateAssessmentDraftQuestion,
  saveMockAssessment,
} from "@/lib/mocks/mock-assessment";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import { createBlankNote } from "@/lib/knowledge/knowledge-service";
import { prepareMigration, validateMigration } from "@/lib/storage/migration";

const now = "2026-12-20T10:00:00.000Z";
test("a partial assessment retains timing and only its released review", async () => {
  const data = await sample();
  const day = now.slice(0, 10);
  const planner = createEmptyPlannerState(day);
  const cycle = startCycle({
    id: "example",
    type: "full",
    startDate: day,
    cycleDays: 90,
    budget: DEFAULT_CYCLE_BUDGET,
    weekdayMinutes: Array(7).fill(240),
    legacyChoice: "include_history",
    nowIso: now,
    studyPath: buildStudyPath(loadPracticeCurriculum()),
  });
  const t = Date.parse(now);
  const start = startMockSession({ slot: cycle.mockSlots[0], nowMs: t });
  if (!start.ok) throw new Error("Start failed");
  const id = start.session.questions[0].itemId;
  const session = submitMockSession(
    updateMockQuestionWork(start.session, id, "Example", t + 1000),
    t + 2000,
  );
  const draft = updateAssessmentDraftQuestion(
    createOrResumeAssessmentDraft(session, undefined, t + 3000),
    session,
    id,
    { outcome: "solved_with_help" },
    t + 4000,
  );
  const result = saveMockAssessment({
    session,
    draft,
    existingHistory: [],
    existingReviewItems: [],
    settings: DEFAULT_LEARNING_SETTINGS,
    nowMs: t + 5000,
  });
  if (!result.ok) throw new Error("Save failed");
  data.plannerState = sanitizePlannerState(
    {
      ...planner,
      activeCycle: cycle,
      mockSessions: [session],
      mockHistory: result.history,
      mockReviewItems: result.reviewItems,
    },
    day,
  );
  const snapshot = prepareMigration(data);
  expect(snapshot.counts).toMatchObject({ assessments: 1, mockReviews: 1 });
  expect(snapshot.data.plannerState?.mockSessions?.[0].endedAtMs).toBe(
    session.endedAtMs,
  );
  expect(
    snapshot.data.plannerState?.mockSessions?.[0].questions.every(
      (q) => !q.prompt,
    ),
  ).toBe(true);
});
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
  started.session.questions[0].prompt = "https://leetcode.com/problems/fiction-0/";
  planner.mockSessions = [started.session];
  const { serializeJsonBackup } = await import("@/lib/storage/backup");
  expect(serializeJsonBackup(data).includes(started.session.questions[0].prompt)).toBe(false);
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
    (m: typeof preview) => (m.data.notes[0].questionId = "lc-99999999"),
    (m: typeof preview) =>
      (m.data.notes[0].attemptContext = { attemptId: "missing" }),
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
