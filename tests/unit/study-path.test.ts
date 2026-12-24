import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import {
  buildStudyPath,
  getNextRecommendedStudyTarget,
  getStudyPathEdgeId,
  traceStudyPathStep,
} from "@/lib/curriculum/study-path";

describe("curated study path model", () => {
  it("builds 26 sequential steps in exact numeric practice order including the return to Strings at position 101 without double counting", () => {
    const curriculum = loadPracticeCurriculum();
    const studyPath = buildStudyPath(curriculum);

    expect(studyPath.steps).toHaveLength(26);
    expect(studyPath.edges).toHaveLength(25);

    // Every step connects sequentially 1 -> 2 -> ... -> 26
    for (let index = 0; index < studyPath.steps.length; index += 1) {
      const step = studyPath.steps[index];
      expect(step.stepNumber).toBe(index + 1);
      expect(step.id).toBe(`study-step-${index + 1}`);
      if (index > 0) {
        const previous = studyPath.steps[index - 1];
        expect(step.startPracticeNumber).toBe(previous.endPracticeNumber + 1);
        const edge = studyPath.edges[index - 1];
        expect(edge.fromStepId).toBe(previous.id);
        expect(edge.toStepId).toBe(step.id);
        expect(edge.id).toBe(getStudyPathEdgeId(previous.id, step.id));
      }
    }

    // Practice #1 starts in Arrays and #288 ends in Dynamic programming
    expect(studyPath.steps[0]).toMatchObject({
      id: "study-step-1",
      topicId: "topic-1",
      startPracticeNumber: 1,
      endPracticeNumber: 12,
      questionCount: 12,
      visitNumber: 1,
      isReturnVisit: false,
    });
    expect(studyPath.steps[25]).toMatchObject({
      id: "study-step-26",
      topicId: "topic-25",
      startPracticeNumber: 247,
      endPracticeNumber: 288,
      questionCount: 42,
      visitNumber: 1,
      isReturnVisit: false,
    });

    // Strings is split across its initial run (#13-#26) and its delayed return (#101)
    const stringsInitial = studyPath.steps[1];
    expect(stringsInitial).toMatchObject({
      id: "study-step-2",
      topicId: "topic-2",
      startPracticeNumber: 13,
      endPracticeNumber: 26,
      questionCount: 14,
      visitNumber: 1,
      isReturnVisit: false,
      returnRecommendation: null,
    });

    const binarySearchStep = studyPath.steps[7];
    expect(binarySearchStep).toMatchObject({
      id: "study-step-8",
      topicId: "topic-8",
      startPracticeNumber: 86,
      endPracticeNumber: 100,
      questionCount: 15,
    });

    const stringsReturn = studyPath.steps[8];
    expect(stringsReturn).toMatchObject({
      id: "study-step-9",
      topicId: "topic-2",
      startPracticeNumber: 101,
      endPracticeNumber: 101,
      questionCount: 1,
      visitNumber: 2,
      isReturnVisit: true,
    });
    expect(stringsReturn.questions.map((q) => q.leetcodeId)).toEqual([1044]);
    expect(stringsReturn.returnRecommendation).toMatchObject({
      leetcodeId: 1044,
      recommendedAfterPracticeNumber: 100,
      prerequisiteTopicIds: ["topic-8"],
    });

    const matricesStep = studyPath.steps[9];
    expect(matricesStep).toMatchObject({
      id: "study-step-10",
      topicId: "topic-9",
      startPracticeNumber: 102,
      endPracticeNumber: 110,
      questionCount: 9,
    });

    // Exact totals across all steps: 288 unique questions and 30 prior solves, zero double counting
    const totalQuestions = studyPath.steps.reduce((sum, step) => sum + step.questionCount, 0);
    const totalPriorSolves = studyPath.steps.reduce((sum, step) => sum + step.priorReviewCount, 0);
    const uniqueQuestionIds = new Set(
      studyPath.steps.flatMap((step) => step.questions.map((question) => question.id)),
    );
    expect(totalQuestions).toBe(288);
    expect(uniqueQuestionIds.size).toBe(288);
    expect(totalPriorSolves).toBe(30);
  });

  it("recommends Arrays step 1 (#1) for the initial practice state and Strings return step 9 (#101) once #1..#100 are done", () => {
    const curriculum = loadPracticeCurriculum();
    const studyPath = buildStudyPath(curriculum);

    // Initial practice state: 0 completed this pass (30 prior Review items do not count)
    const initialTarget = getNextRecommendedStudyTarget(studyPath);
    expect(initialTarget).not.toBeNull();
    expect(initialTarget?.topicId).toBe("topic-1");
    expect(initialTarget?.stepId).toBe("study-step-1");
    expect(initialTarget?.question.practiceNumber).toBe(1);
    expect(initialTarget?.question.leetcodeId).toBe(485);

    // Completing #1..#100 recommends the return to Strings (#101) on study-step-9
    const firstHundredIds = new Set(
      curriculum.orderedQuestions
        .filter((question) => question.practiceNumber <= 100)
        .map((question) => question.id),
    );
    const returnTarget = getNextRecommendedStudyTarget(studyPath, firstHundredIds);
    expect(returnTarget).not.toBeNull();
    expect(returnTarget?.topicId).toBe("topic-2");
    expect(returnTarget?.stepId).toBe("study-step-9");
    expect(returnTarget?.question.practiceNumber).toBe(101);
    expect(returnTarget?.question.leetcodeId).toBe(1044);

    // Completing every question yields null
    const allIds = new Set(curriculum.orderedQuestions.map((question) => question.id));
    expect(getNextRecommendedStudyTarget(studyPath, allIds)).toBeNull();
  });

  it("traces immediate study sequence neighbors without implying prerequisite chains", () => {
    const curriculum = loadPracticeCurriculum();
    const studyPath = buildStudyPath(curriculum);

    const idleTrace = traceStudyPathStep(null, studyPath.edges);
    expect(idleTrace.activeStepId).toBeNull();
    expect([...idleTrace.neighborStepIds]).toEqual([]);
    expect([...idleTrace.tracedEdgeIds]).toEqual([]);

    // Middle step (return to Strings #101): connects Binary search (step 8) and Matrices (step 10)
    const returnTrace = traceStudyPathStep("study-step-9", studyPath.edges);
    expect(returnTrace.activeStepId).toBe("study-step-9");
    expect([...returnTrace.neighborStepIds].sort()).toEqual(["study-step-10", "study-step-8"]);
    expect([...returnTrace.tracedEdgeIds].sort()).toEqual(
      [
        getStudyPathEdgeId("study-step-8", "study-step-9"),
        getStudyPathEdgeId("study-step-9", "study-step-10"),
      ].sort(),
    );

    // First step has only a successor edge
    const firstTrace = traceStudyPathStep("study-step-1", studyPath.edges);
    expect([...firstTrace.neighborStepIds]).toEqual(["study-step-2"]);
    expect([...firstTrace.tracedEdgeIds]).toEqual([
      getStudyPathEdgeId("study-step-1", "study-step-2"),
    ]);

    // Last step has only a predecessor edge
    const lastTrace = traceStudyPathStep("study-step-26", studyPath.edges);
    expect([...lastTrace.neighborStepIds]).toEqual(["study-step-25"]);
    expect([...lastTrace.tracedEdgeIds]).toEqual([
      getStudyPathEdgeId("study-step-25", "study-step-26"),
    ]);
  });
});
