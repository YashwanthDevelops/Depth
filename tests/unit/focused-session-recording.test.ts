import { describe, expect, it } from "vitest";
import { createSession, minute } from "@/lib/learning/solve-session";
import { emptySessions, nextState, restoreSessions } from "@/lib/learning/session-state";
import {
  DEFAULT_LEARNING_SETTINGS,
  deriveLearningState,
  deriveLearningStateForDay,
} from "@/lib/learning/spaced-repetition";
import { createBlindCueState, isCueConcealed } from "@/lib/learning/blind-revision";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import { makeSyntheticCurriculum } from "./synthetic-curriculum";

describe("Focused session attempt recording, retry, and fixed-clock scheduling", () => {
  const fixedStart = Date.UTC(2026, 10, 10, 14, 0, 0); // 2026-11-10T14:00:00.000Z

  it("records the timed draft and advances to the next item", () => {
    let state = emptySessions();
    const session = createSession("session-fixed-1", ["lc-9001", "lc-9002"], fixedStart);
    state = nextState(state, { type: "begin", session }, fixedStart);
    state = nextState(state, { type: "start" }, fixedStart);
    state = nextState(
      state,
      {
        type: "draft",
        patch: {
          note: "Watch zero reset",
          tags: ["Edge cases"],
          assistance: 1,
        },
      },
      fixedStart + 5 * minute,
    );

    const recordWrite = nextState(
      state,
      { type: "record", outcome: "independent_with_difficulty" },
      fixedStart + 12 * minute,
    );

    expect(recordWrite.attempt).toBeDefined();
    expect(recordWrite.active?.attempts).toHaveLength(1);
    expect(recordWrite.attempt).toEqual(recordWrite.active?.attempts[0]);
    expect(recordWrite.attempt).toMatchObject({
      id: "session-fixed-1/lc-9001",
      sessionId: "session-fixed-1",
      questionId: "lc-9001",
      leetcodeId: 9001,
      outcome: "independent_with_difficulty",
      durationMs: 12 * minute,
      recordedAt: new Date(fixedStart + 12 * minute).toISOString(),
      note: "Watch zero reset",
      tags: ["Edge cases"],
      assistance: 1,
    });
    // Queue advances to the next problem
    expect(recordWrite.active?.queue).toEqual(["lc-9002"]);
  });

  it("rejects a duplicate write and preserves scheduling after restore", async () => {
    const curriculum = makeSyntheticCurriculum();
    const repo = new MemoryDepthRepository();
    const session = createSession("session-retry-1", ["lc-9001", "lc-9002"], fixedStart);
    const state = nextState(await repo.getSessions(), { type: "begin", session }, fixedStart);
    expect(await repo.commitSession(state)).toBe(true);

    const write = nextState(
      state,
      { type: "record", outcome: "confident_and_optimal" },
      fixedStart + 8 * minute,
    );

    expect(await repo.commitSession(write)).toBe(true);
    expect(await repo.commitSession(write)).toBe(false);
    const committedAttempts = await repo.getAttempts();
    expect(committedAttempts).toEqual([write.attempt]);

    const fixedNow = fixedStart + 8 * minute;
    const directSchedule = deriveLearningState(
      curriculum,
      write.attempt ? [write.attempt] : [],
      [],
      DEFAULT_LEARNING_SETTINGS,
      fixedNow,
    );
    const persistedSchedule = deriveLearningStateForDay(
      curriculum,
      committedAttempts,
      [],
      DEFAULT_LEARNING_SETTINGS,
      "2026-11-10",
    );

    const restored = restoreSessions(
      {
        revision: write.revision,
        settings: write.settings,
        active: write.active,
      },
      write.history,
    );
    const restoredSchedule = deriveLearningState(
      curriculum,
      restored.active?.attempts ?? [],
      [],
      DEFAULT_LEARNING_SETTINGS,
      fixedNow,
    );

    const directQ = directSchedule.byQuestion.get("lc-9001");
    const persistedQ = persistedSchedule.byQuestion.get("lc-9001");
    const restoredQ = restoredSchedule.byQuestion.get("lc-9001");

    expect(directQ).toBeDefined();
    expect(persistedQ).toEqual(directQ);
    expect(restoredQ).toEqual(directQ);
    expect(directQ?.dueDate).toBe("2026-11-24");
  });

  it("preserves blind revision boundaries until cues are explicitly revealed", () => {
    let state = emptySessions();
    const session = createSession(
      "session-blind-1",
      ["lc-9001"],
      fixedStart,
      undefined,
      { blind: true, reviewIds: ["lc-9001"] },
    );
    state = nextState(state, { type: "begin", session }, fixedStart);

    const initialBlind = createBlindCueState(
      Boolean(state.active?.blind),
      [],
    );
    expect(isCueConcealed(initialBlind, "difficulty")).toBe(true);
    expect(isCueConcealed(initialBlind, "pattern")).toBe(true);
    expect(isCueConcealed(initialBlind, "notes_mistakes")).toBe(true);
    expect(isCueConcealed(initialBlind, "previous_work")).toBe(true);

    // Reveal only pattern; other cues remain concealed and assistance is suggested
    const afterReveal = nextState(
      state,
      { type: "reveal", cue: "pattern" },
      fixedStart + minute,
    );
    const revealedDraft = afterReveal.active?.drafts["lc-9001"];
    expect(revealedDraft?.revealedCues).toEqual(["pattern"]);
    expect(revealedDraft?.assistance).toBeGreaterThanOrEqual(1);

    const updatedBlind = createBlindCueState(
      Boolean(afterReveal.active?.blind),
      (revealedDraft?.revealedCues ?? []) as ("pattern" | "difficulty" | "notes_mistakes" | "previous_work")[],
    );
    expect(isCueConcealed(updatedBlind, "pattern")).toBe(false);
    expect(isCueConcealed(updatedBlind, "difficulty")).toBe(true);
    expect(isCueConcealed(updatedBlind, "previous_work")).toBe(true);
  });
});
