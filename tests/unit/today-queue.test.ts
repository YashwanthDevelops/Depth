import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { buildStudyPath } from "@/lib/curriculum/study-path";
import {
  createAttemptRecord,
  deriveCurriculumProgress,
  type AttemptOutcome,
} from "@/lib/learning/attempts";
import {
  DEFAULT_TODAY_QUEUE_PREVIEW_LIMIT,
  deriveTodayPracticeQueue,
  resolveTodayReturnQueueIndex,
} from "@/lib/shell/today-queue";

const curriculum = loadPracticeCurriculum();
const studyPath = buildStudyPath(curriculum);

describe("Today curated practice queue", () => {
  it("lists remaining uncovered practice items in exact numeric curated order without crediting prior solves", () => {
    const progress = deriveCurriculumProgress(curriculum, []);
    const queue = deriveTodayPracticeQueue(studyPath, progress);

    expect(queue.totalCount).toBe(288);
    expect(queue.coveredCount).toBe(0);
    expect(queue.remainingCount).toBe(288);
    expect(queue.items).toHaveLength(DEFAULT_TODAY_QUEUE_PREVIEW_LIMIT);
    expect(queue.next).toEqual(queue.items[0]);

    expect(queue.items.map((item) => item.question.practiceNumber)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);
    expect(queue.items.map((item) => item.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(queue.next).toMatchObject({
      position: 1,
      topicId: "topic-1",
      stepId: "study-step-1",
      stepNumber: 1,
      subtopicId: "topic-1-running-state",
    });
    expect(queue.next?.question).toMatchObject({
      id: "lc-485",
      practiceNumber: 1,
      title: "Max Consecutive Ones",
      priorReview: true,
    });
    // Eighth item crosses cleanly into the next subtopic (Index placement)
    expect(queue.items[7]).toMatchObject({
      position: 8,
      subtopicId: "topic-1-index-placement",
    });
  });

  it("advances past the head item for every attempt outcome without adaptive rescheduling", () => {
    const outcomes: AttemptOutcome[] = [
      "could_not_solve",
      "solved_with_help",
      "independent_with_difficulty",
      "confident_and_optimal",
    ];
    const firstFour = curriculum.orderedQuestions.slice(0, 4);

    for (const outcome of outcomes) {
      const attempt = createAttemptRecord(
        firstFour[0],
        outcome,
        "2026-12-25T10:00:00.000Z",
        `attempt-${outcome}`,
      );
      const progress = deriveCurriculumProgress(curriculum, [attempt]);
      const queue = deriveTodayPracticeQueue(studyPath, progress);

      expect(queue.coveredCount).toBe(1);
      expect(queue.remainingCount).toBe(287);
      expect(queue.next?.question.practiceNumber).toBe(2);
      expect(queue.items.map((item) => item.question.practiceNumber)).toEqual([
        2, 3, 4, 5, 6, 7, 8, 9,
      ]);
    }
  });

  it("removes out-of-order covered items cleanly and ignores duplicate retries", () => {
    const q3 = curriculum.orderedQuestions.find((q) => q.practiceNumber === 3)!;
    const attempts = [
      createAttemptRecord(q3, "could_not_solve", "2026-12-25T10:00:00.000Z", "att-1"),
      createAttemptRecord(q3, "confident_and_optimal", "2026-12-25T10:15:00.000Z", "att-2"),
    ];

    const progress = deriveCurriculumProgress(curriculum, attempts);
    const queue = deriveTodayPracticeQueue(studyPath, progress);

    expect(queue.coveredCount).toBe(1);
    expect(queue.remainingCount).toBe(287);
    expect(queue.next?.question.practiceNumber).toBe(1);
    expect(queue.items.map((item) => item.question.practiceNumber)).toEqual([
      1, 2, 4, 5, 6, 7, 8, 9,
    ]);
  });

  it("keeps #101 in curated order right after #100 in the Strings return visit", () => {
    const attempts = curriculum.orderedQuestions
      .filter((question) => question.practiceNumber <= 99)
      .map((question, index) =>
        createAttemptRecord(
          question,
          "confident_and_optimal",
          `2026-12-25T10:${String(index % 60).padStart(2, "0")}:00.000Z`,
          `att-${question.id}`,
        ),
      );

    const progress = deriveCurriculumProgress(curriculum, attempts);
    const queue = deriveTodayPracticeQueue(studyPath, progress, 3);

    expect(queue.items.map((item) => item.question.practiceNumber)).toEqual([
      100, 101, 102,
    ]);
    expect(queue.items[1]).toMatchObject({
      topicId: "topic-2",
      stepId: "study-step-9",
      stepNumber: 9,
      subtopicId: "topic-2-exact-matching",
    });
    expect(queue.items[1]?.question.leetcodeId).toBe(1044);
  });

  it("returns an empty queue when all 288 practice items are covered", () => {
    const attempts = curriculum.orderedQuestions.map((question, index) =>
      createAttemptRecord(
        question,
        "solved_with_help",
        `2026-12-25T11:${String(index % 60).padStart(2, "0")}:00.000Z`,
        `att-all-${question.id}`,
      ),
    );

    const progress = deriveCurriculumProgress(curriculum, attempts);
    const queue = deriveTodayPracticeQueue(studyPath, progress);

    expect(queue.next).toBeNull();
    expect(queue.items).toEqual([]);
    expect(queue.coveredCount).toBe(288);
    expect(queue.remainingCount).toBe(0);
    expect(queue.totalCount).toBe(288);
  });

  it("clamps return queue index to the nearest remaining position or null when exhausted", () => {
    expect(resolveTodayReturnQueueIndex(8, 3)).toBe(3);
    expect(resolveTodayReturnQueueIndex(5, 7)).toBe(4);
    expect(resolveTodayReturnQueueIndex(5, -2)).toBe(0);
    expect(resolveTodayReturnQueueIndex(0, 2)).toBeNull();
  });
});
