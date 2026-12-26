import { describe, expect, it } from "vitest";
import type { PracticeCurriculum, PracticeQuestion } from "@/lib/curriculum/types";
import { createEmptyCurriculumOverlay } from "@/lib/curriculum/overlay-engine";
import { createEmptyCollectionsState } from "@/lib/collections/collections";
import { createBlankNote } from "@/lib/knowledge/knowledge-service";
import { mergeCanonicalAttempts, type AttemptRecord } from "@/lib/learning/attempts";
import { deriveLearningState, DEFAULT_LEARNING_SETTINGS } from "@/lib/learning/spaced-repetition";
import { addStudyDays } from "@/lib/learning/study-day";
import { createEmptyPlannerState, type PreparationCycle } from "@/lib/planner/types";
import {
  createCompleteBackupBundle,
  parseBackupFileBytes,
} from "@/lib/storage/backup";
import { MemoryDepthRepository } from "@/lib/storage/repository";

function makeSyntheticCurriculum(): PracticeCurriculum {
  const mkQ = (
    id: string,
    leetcodeId: number,
    title: string,
    topicId: string,
    topicNumber: number,
    topicTitle: string,
    subtopicId: string,
    subtopicTitle: string,
    difficulty: "Easy" | "Medium" | "Hard",
    practiceNumber: number,
  ): PracticeQuestion => ({
    id,
    leetcodeId,
    title,
    url: `https://example.com/problems/${id}`,
    difficulty,
    topicId,
    topicNumber,
    topicTitle,
    subtopicId,
    subtopicTitle,
    practiceNumber,
    priorReview: false,
  });

  const q1 = mkQ("lc-9001", 9001, "Synthetic Pair Sum", "arrays", 1, "Arrays", "hashing", "Hashing", "Easy", 1);
  const q2 = mkQ("lc-9002", 9002, "Synthetic Window Max", "arrays", 1, "Arrays", "sliding-window", "Sliding Window", "Medium", 2);
  const q3 = mkQ("lc-9003", 9003, "Synthetic Tree Path", "trees", 2, "Trees", "dfs", "DFS", "Hard", 3);

  return {
    topics: [
      {
        id: "arrays",
        number: 1,
        title: "Arrays",
        region: "Foundations",
        questionCount: 2,
        priorReviewCount: 0,
        subtopics: [
          { id: "hashing", topicId: "arrays", title: "Hashing", order: 1, questions: [q1] },
          { id: "sliding-window", topicId: "arrays", title: "Sliding Window", order: 2, questions: [q2] },
        ],
      },
      {
        id: "trees",
        number: 2,
        title: "Trees",
        region: "Foundations",
        questionCount: 1,
        priorReviewCount: 0,
        subtopics: [
          { id: "dfs", topicId: "trees", title: "DFS", order: 1, questions: [q3] },
        ],
      },
    ],
    orderedQuestions: [q1, q2, q3],
    topicCount: 2,
    subtopicCount: 3,
    questionCount: 3,
    priorReviewCount: 0,
  };
}

function makeCycle(startDate: string, endDate: string, budget: PreparationCycle["budget"]): PreparationCycle {
  return {
    id: "sim-cycle-1",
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

function isoAt(dayKey: string, hourUtc = 10): string {
  return `${dayKey}T${String(hourUtc).padStart(2, "0")}:00:00.000Z`;
}

describe("Phase 2 isolated 14-day simulation & accelerated clock", () => {
  it("runs a 14-day preparation cycle through backup/restore, historical edits, and reopening", async () => {
    const curriculum = makeSyntheticCurriculum();
    const repo = new MemoryDepthRepository();
    const day0 = "2026-12-01";
    const day = (offset: number) => addStudyDays(day0, offset);

    // Day 1: Onboarding + cycle creation + first confident solve + note + template
    const planner = createEmptyPlannerState(day(0));
    planner.activeCycle = makeCycle(day(0), day(14), planner.preferences.budget);
    await repo.savePlannerState(planner);

    await repo.saveAttempt({
      id: "sim-a1",
      questionId: "lc-9001",
      leetcodeId: 9001,
      outcome: "confident_and_optimal",
      durationMs: 360_000,
      recordedAt: isoAt(day(0), 10),
      mode: "full_solve",
      blindMode: true,
    });
    await repo.saveNote(
      createBlankNote({
        id: "sim-note-1",
        title: "Pair Sum Invariant",
        questionId: "lc-9001",
        markdown: "Store visited numbers and check target - num.",
        nowIso: isoAt(day(0), 11),
      }),
    );
    await repo.saveTemplateOverride({
      id: "tpl-hash-map",
      title: "Hash Map Lookup",
      topicIds: ["arrays"],
      code: "Map<Integer, Integer> seen = new HashMap<>();",
      useCases: "O(n) single pass",
      revision: 1,
      updatedAt: isoAt(day(0), 11),
    });

    // Day 2: Assisted attempt + failed attempt
    await repo.saveAttempt({
      id: "sim-a2",
      questionId: "lc-9002",
      leetcodeId: 9002,
      outcome: "solved_with_help",
      assistance: 2,
      durationMs: 1_200_000,
      recordedAt: isoAt(day(1), 10),
      mode: "full_solve",
      tags: ["edge-case"],
    });
    await repo.saveAttempt({
      id: "sim-a3",
      questionId: "lc-9003",
      leetcodeId: 9003,
      outcome: "could_not_solve",
      durationMs: 1_800_000,
      recordedAt: isoAt(day(1), 12),
      mode: "full_solve",
      gaveUp: true,
    });

    // Day 3: Recall review on lc-9003 (should NOT advance mastery!)
    await repo.saveAttempt({
      id: "sim-a4",
      questionId: "lc-9003",
      leetcodeId: 9003,
      outcome: "confident_and_optimal",
      durationMs: 300_000,
      recordedAt: isoAt(day(2), 10),
      mode: "recall",
    });

    // Days 4-6: Missed days -> Day 7 shows overdue reviews
    const day7Now = Date.parse(isoAt(day(6), 18));
    const day7Attempts = mergeCanonicalAttempts(await repo.getAttempts(), []);
    const day7Learning = deriveLearningState(
      curriculum,
      day7Attempts,
      [],
      DEFAULT_LEARNING_SETTINGS,
      day7Now,
    );
    expect(day7Learning.byQuestion.get("lc-9003")?.masteryState).not.toBe("mastered");
    expect(day7Learning.byQuestion.get("lc-9002")?.isOverdue).toBe(true);

    // Day 7: Historical correction on lc-9002 (updated from assisted -> independent_with_difficulty)
    const corrected: AttemptRecord = {
      id: "sim-a2",
      questionId: "lc-9002",
      leetcodeId: 9002,
      outcome: "independent_with_difficulty",
      durationMs: 900_000,
      recordedAt: isoAt(day(1), 10),
      editedAt: isoAt(day(6), 19),
      mode: "full_solve",
    };
    await repo.saveAttempt(corrected);
    const afterCorrection = deriveLearningState(
      curriculum,
      mergeCanonicalAttempts(await repo.getAttempts(), []),
      [],
      DEFAULT_LEARNING_SETTINGS,
      day7Now,
    );
    expect(afterCorrection.byQuestion.get("lc-9002")?.intervalDays).toBeGreaterThanOrEqual(7);

    // Day 9: Personal curriculum edit, collection & local attachment
    const overlay = createEmptyCurriculumOverlay();
    overlay.topicTitleOverrides["arrays"] = "Arrays & Windows";
    await repo.saveCurriculumOverlay(overlay);

    const collections = createEmptyCollectionsState();
    collections.collections.push({
      id: "sim-col-1",
      name: "Core Focus",
      description: "High-leverage problems",
      kind: "manual",
      questionIds: ["lc-9001", "lc-9002"],
      createdAt: isoAt(day(8)),
      updatedAt: isoAt(day(8)),
    });
    await repo.saveCollectionsState(collections);

    await repo.saveAttachment({
      id: "sim-att-1",
      noteId: "sim-note-1",
      name: "trace.txt",
      mimeType: "text/plain",
      size: 16,
      dataUrl: `data:text/plain;base64,${btoa("i=0, j=1, sum=9")}`,
      createdAt: isoAt(day(8)),
    });

    // Day 11: Export complete backup bundle, wipe, and restore in fresh repository
    const bundle = createCompleteBackupBundle(await repo.exportAllData(), isoAt(day(10)));
    const validation = parseBackupFileBytes(bundle, "sim-day11-bundle.zip");
    expect(validation.valid).toBe(true);
    if (!validation.valid) return;

    const reopenedRepo = new MemoryDepthRepository();
    await reopenedRepo.replaceAllData(validation.snapshot);

    // Verify all personal data survived backup/restore intact
    const restoredAttempts = await reopenedRepo.getAttempts();
    expect(restoredAttempts).toHaveLength(4);
    expect(restoredAttempts.reduce((s, a) => s + (a.durationMs ?? 0), 0)).toBe(
      360_000 + 900_000 + 1_800_000 + 300_000,
    );
    expect(await reopenedRepo.getNotes()).toHaveLength(1);
    expect(await reopenedRepo.getTemplateOverrides()).toHaveLength(1);
    expect((await reopenedRepo.getAttachments())[0]?.name).toBe("trace.txt");
    expect((await reopenedRepo.getCurriculumOverlay())?.topicTitleOverrides["arrays"]).toBe(
      "Arrays & Windows",
    );
    expect((await reopenedRepo.getCollectionsState())?.collections).toHaveLength(1);

    // Day 14: Archive cycle & confirm personal data and learning history are preserved
    await reopenedRepo.clearStores("archive-cycle");
    const finalPlanner = await reopenedRepo.getPlannerState();
    expect(finalPlanner?.activeCycle).toBeNull();
    expect(finalPlanner?.archivedCycles).toHaveLength(1);
    expect(await reopenedRepo.getAttempts()).toHaveLength(4);
    expect(await reopenedRepo.getNotes()).toHaveLength(1);
    expect(await reopenedRepo.getAttachments()).toHaveLength(1);
  });

  it("verifies long-interval mastery, weakening, and recovery with an accelerated clock", () => {
    const curriculum = makeSyntheticCurriculum();
    const start = "2026-01-01";
    const attempts: AttemptRecord[] = [
      // Baseline solve (day 0 -> 14d interval)
      {
        id: "acc-1",
        questionId: "lc-9001",
        leetcodeId: 9001,
        outcome: "confident_and_optimal",
        durationMs: 300_000,
        recordedAt: isoAt(start),
        mode: "full_solve",
      },
      // Scheduled review 1 (day 14 -> 30d interval)
      {
        id: "acc-2",
        questionId: "lc-9001",
        leetcodeId: 9001,
        outcome: "confident_and_optimal",
        durationMs: 260_000,
        recordedAt: isoAt(addStudyDays(start, 14)),
        mode: "full_solve",
      },
      // Scheduled review 2 (day 44 -> 60d interval)
      {
        id: "acc-3",
        questionId: "lc-9001",
        leetcodeId: 9001,
        outcome: "confident_and_optimal",
        durationMs: 250_000,
        recordedAt: isoAt(addStudyDays(start, 44)),
        mode: "full_solve",
      },
      // Scheduled review 3 (day 104 -> 90d interval, mastery earned!)
      {
        id: "acc-4",
        questionId: "lc-9001",
        leetcodeId: 9001,
        outcome: "confident_and_optimal",
        durationMs: 240_000,
        recordedAt: isoAt(addStudyDays(start, 104)),
        mode: "full_solve",
      },
    ];

    const stateAfterMastery = deriveLearningState(
      curriculum,
      mergeCanonicalAttempts(attempts, []),
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(isoAt(addStudyDays(start, 105))),
    );
    expect(stateAfterMastery.byQuestion.get("lc-9001")?.masteryState).toBe("mastered");
    expect(stateAfterMastery.byQuestion.get("lc-9001")?.intervalDays).toBeGreaterThanOrEqual(60);

    // Accelerated lapse on day 194 weakens mastery and resets interval to 1 day
    attempts.push({
      id: "acc-5",
      questionId: "lc-9001",
      leetcodeId: 9001,
      outcome: "could_not_solve",
      durationMs: 1_200_000,
      recordedAt: isoAt(addStudyDays(start, 194)),
      mode: "full_solve",
    });
    const stateAfterLapse = deriveLearningState(
      curriculum,
      mergeCanonicalAttempts(attempts, []),
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(isoAt(addStudyDays(start, 194), 12)),
    );
    expect(stateAfterLapse.byQuestion.get("lc-9001")?.masteryState).toBe("weakened");
    expect(stateAfterLapse.byQuestion.get("lc-9001")?.intervalDays).toBe(1);

    // Two subsequent scheduled independent reviews recover mastery
    attempts.push({
      id: "acc-6",
      questionId: "lc-9001",
      leetcodeId: 9001,
      outcome: "confident_and_optimal",
      durationMs: 240_000,
      recordedAt: isoAt(addStudyDays(start, 195)),
      mode: "full_solve",
    });
    attempts.push({
      id: "acc-7",
      questionId: "lc-9001",
      leetcodeId: 9001,
      outcome: "confident_and_optimal",
      durationMs: 220_000,
      recordedAt: isoAt(addStudyDays(start, 209)),
      mode: "full_solve",
    });
    const stateAfterRecovery = deriveLearningState(
      curriculum,
      mergeCanonicalAttempts(attempts, []),
      [],
      DEFAULT_LEARNING_SETTINGS,
      Date.parse(isoAt(addStudyDays(start, 210))),
    );
    expect(stateAfterRecovery.byQuestion.get("lc-9001")?.masteryState).toBe("mastered");
  });
});
