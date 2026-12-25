import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import {
  createAttemptRecord,
  deriveCurriculumProgress,
} from "@/lib/learning/attempts";
import {
  DEFAULT_DRAWER_ACCORDION_SELECTION,
  deriveDrawerFilterCounts,
  filterDrawerQuestions,
  resolveActiveAccordionQuestionId,
  toggleAccordionSelection,
} from "@/lib/shell/drawer-questions";

const curriculum = loadPracticeCurriculum();
const runningStateQuestions = curriculum.topics[0]!.subtopics[0]!.questions;

describe("drawer question filtering and accordion state", () => {
  it("preserves exact practice order across all, unattempted, attempted, and independent filters", () => {
    // Running state has 7 questions: #1..#7
    const q1 = runningStateQuestions[0]!; // #1
    const q3 = runningStateQuestions[2]!; // #3
    const q5 = runningStateQuestions[4]!; // #5
    const q6 = runningStateQuestions[5]!; // #6

    const attempts = [
      createAttemptRecord(q5, "could_not_solve", "2026-12-25T10:00:00.000Z", "a1"),
      createAttemptRecord(q1, "independent_with_difficulty", "2026-12-25T10:01:00.000Z", "a2"),
      createAttemptRecord(q6, "confident_and_optimal", "2026-12-25T10:02:00.000Z", "a3"),
      createAttemptRecord(q3, "solved_with_help", "2026-12-25T10:03:00.000Z", "a4"),
      // Later non-independent retry on q1 still keeps q1 independent (any unaided solve)
      createAttemptRecord(q1, "solved_with_help", "2026-12-25T10:04:00.000Z", "a5"),
    ];

    const progress = deriveCurriculumProgress(curriculum, attempts);

    expect(
      filterDrawerQuestions(runningStateQuestions, progress.byQuestion, "all").map(
        (q) => q.practiceNumber,
      ),
    ).toEqual([1, 2, 3, 4, 5, 6, 7]);

    expect(
      filterDrawerQuestions(runningStateQuestions, progress.byQuestion, "attempted").map(
        (q) => q.practiceNumber,
      ),
    ).toEqual([1, 3, 5, 6]);

    expect(
      filterDrawerQuestions(runningStateQuestions, progress.byQuestion, "unattempted").map(
        (q) => q.practiceNumber,
      ),
    ).toEqual([2, 4, 7]);

    expect(
      filterDrawerQuestions(runningStateQuestions, progress.byQuestion, "independent").map(
        (q) => q.practiceNumber,
      ),
    ).toEqual([1, 6]);

    expect(deriveDrawerFilterCounts(runningStateQuestions, progress.byQuestion)).toEqual({
      all: 7,
      unattempted: 3,
      attempted: 4,
      independent: 2,
    });
  });

  it("does not treat prior experience alone as attempted or independent", () => {
    const progress = deriveCurriculumProgress(curriculum, []);
    // Running state has 3 prior-review questions (#1, #2, #3)
    expect(runningStateQuestions.some((q) => q.priorReview)).toBe(true);

    expect(
      filterDrawerQuestions(runningStateQuestions, progress.byQuestion, "attempted"),
    ).toEqual([]);
    expect(
      filterDrawerQuestions(runningStateQuestions, progress.byQuestion, "independent"),
    ).toEqual([]);
    expect(
      filterDrawerQuestions(runningStateQuestions, progress.byQuestion, "unattempted"),
    ).toHaveLength(7);
  });

  it("auto-selects a requested question from Today or search, supports single-item toggling, and clears hidden selections", () => {
    const q1 = runningStateQuestions[0]!;
    const q4 = runningStateQuestions[3]!;

    // No requested question & default selection -> all rows compact
    expect(
      resolveActiveAccordionQuestionId({
        visibleQuestions: runningStateQuestions,
        requestedQuestionId: null,
        selection: DEFAULT_DRAWER_ACCORDION_SELECTION,
      }),
    ).toBeNull();

    // Requested question from Today/search is auto-selected
    expect(
      resolveActiveAccordionQuestionId({
        visibleQuestions: runningStateQuestions,
        requestedQuestionId: q4.id,
        selection: DEFAULT_DRAWER_ACCORDION_SELECTION,
      }),
    ).toBe(q4.id);

    // Explicit user collapse overrides requested question
    expect(
      resolveActiveAccordionQuestionId({
        visibleQuestions: runningStateQuestions,
        requestedQuestionId: q4.id,
        selection: { kind: "collapsed" },
      }),
    ).toBeNull();

    // Explicit user selection takes precedence when visible
    expect(
      resolveActiveAccordionQuestionId({
        visibleQuestions: runningStateQuestions,
        requestedQuestionId: q4.id,
        selection: { kind: "selected", questionId: q1.id },
      }),
    ).toBe(q1.id);

    // Selection disappears cleanly if filtered out
    expect(
      resolveActiveAccordionQuestionId({
        visibleQuestions: [q4],
        requestedQuestionId: q4.id,
        selection: { kind: "selected", questionId: q1.id },
      }),
    ).toBeNull();

    // Toggle switches cleanly between single active item and collapsed
    expect(toggleAccordionSelection(null, q1.id)).toEqual({
      kind: "selected",
      questionId: q1.id,
    });
    expect(toggleAccordionSelection(q1.id, q4.id)).toEqual({
      kind: "selected",
      questionId: q4.id,
    });
    expect(toggleAccordionSelection(q4.id, q4.id)).toEqual({
      kind: "collapsed",
    });
  });
});
