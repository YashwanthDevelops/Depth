import { describe, expect, it } from "vitest";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import {
  DEFAULT_LEARNING_SETTINGS,
  type QuestionOverride,
} from "@/lib/learning/spaced-repetition";
import { mergeCanonicalAttempts, type AttemptRecord } from "@/lib/learning/attempts";
import {
  changeSession,
  createSession,
  defaultSettings,
} from "@/lib/learning/solve-session";
import { restoreSessions } from "@/lib/learning/session-state";

describe("learning settings, overrides, canonical attempt reconciliation and v3->v4 session compatibility", () => {
  it("persists and restores learning settings and manual overrides in repository", async () => {
    const repo = new MemoryDepthRepository();
    const customSettings = {
      ...DEFAULT_LEARNING_SETTINGS,
      studyDay: { timezone: "UTC", boundaryHour: 3, boundaryMinute: 30 },
      reviewOrder: "new_first" as const,
    };
    await repo.saveLearningSettings(customSettings);
    expect(await repo.getLearningSettings()).toEqual(customSettings);

    const override: QuestionOverride = {
      questionId: "lc-485",
      manualDueDate: "2026-05-01",
      manualDueReason: "Busy week",
      manualMastery: "mastered",
      manualMasteryReason: "Verified",
      updatedAt: "2026-04-01T10:00:00.000Z",
    };
    await repo.saveQuestionOverride(override);
    expect(await repo.getQuestionOverrides()).toEqual([override]);

    await repo.deleteQuestionOverride("lc-485");
    expect(await repo.getQuestionOverrides()).toEqual([]);
  });

  it("reconciles edited and soft-deleted canonical attempts over historical session snapshots", () => {
    const original: AttemptRecord = {
      id: "s1/lc-485",
      sessionId: "s1",
      questionId: "lc-485",
      leetcodeId: 485,
      outcome: "could_not_solve",
      recordedAt: "2026-04-01T10:00:00.000Z",
      durationMs: 600_000,
    };
    const edited: AttemptRecord = {
      ...original,
      outcome: "confident_and_optimal",
      editedAt: "2026-04-01T11:00:00.000Z",
    };

    const merged = mergeCanonicalAttempts([edited], [original]);
    expect(merged).toEqual([edited]);

    const deleted: AttemptRecord = {
      ...edited,
      deletedAt: "2026-04-01T12:00:00.000Z",
    };
    const mergedDeleted = mergeCanonicalAttempts([deleted], [original]);
    expect(mergedDeleted[0].deletedAt).toBe("2026-04-01T12:00:00.000Z");
  });

  it("supports blind reveal actions in SolveSession and remains backward-compatible with v3 session records", () => {
    // Legacy v3 session settings without reviewOrder / blindMode / revisionMode
    const legacyHead = {
      revision: 1,
      settings: {
        minutes: 60,
        mode: "Elapsed" as const,
        breaks: false,
        budget: 240,
        targets: { Easy: 15, Medium: 30, Hard: 45 },
        source: "New" as const,
        custom: [],
      },
      active: null,
    };
    expect(restoreSessions(legacyHead, []).revision).toBe(1);

    const session = createSession("rev-1", ["lc-485", "lc-121"], 0, {
      ...defaultSettings,
      source: "Revision",
    });
    session.blind = true;
    changeSession(session, { type: "reveal", cue: "pattern" }, 1000);
    expect(session.drafts["lc-485"]?.revealedCues).toEqual(["pattern"]);
    expect(session.drafts["lc-485"]?.assistance).toBe(2);

    changeSession(session, { type: "mode", mode: "recall" }, 2000);
    const attempt = changeSession(session, { type: "record", outcome: "solved_with_help" }, 3000);
    expect(attempt?.mode).toBe("recall");
    expect(attempt?.blindMode).toBe(true);
    expect(attempt?.revealedCues).toEqual(["pattern"]);
  });
});
