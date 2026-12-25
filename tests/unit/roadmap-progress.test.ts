import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { buildStudyPath } from "@/lib/curriculum/study-path";
import { createAttemptRecord, deriveCurriculumProgress } from "@/lib/learning/attempts";
import {
  deriveRoadmapProgress,
  diffRoadmapProgressTransitions,
} from "@/lib/roadmap/progress";

describe("roadmap progress derivation", () => {
  it("starts with zero coverage and zero independent counts despite 30 prior solves", () => {
    const curriculum = loadPracticeCurriculum();
    const path = buildStudyPath(curriculum);
    const curriculumProgress = deriveCurriculumProgress(curriculum, []);
    const roadmap = deriveRoadmapProgress(path, curriculumProgress);

    expect(roadmap.next?.topicId).toBe("topic-1");
    expect(roadmap.next?.stepId).toBe("study-step-1");
    expect(roadmap.next?.question.practiceNumber).toBe(1);
    expect(roadmap.byNode.get("topic-1")).toEqual({
      totalCount: 12,
      coveredCount: 0,
      independentCount: 0,
    });
    expect(roadmap.byNode.get("study-step-1")).toEqual({
      totalCount: 12,
      coveredCount: 0,
      independentCount: 0,
    });
    expect(roadmap.byNode.get("study-step-1--topic-1-running-state")).toEqual({
      totalCount: 7,
      coveredCount: 0,
      independentCount: 0,
    });
  });

  it("keeps the two Strings visits separate, aggregates dependency view, deduplicates retries, and does not mutate input progress", () => {
    const curriculum = loadPracticeCurriculum();
    const path = buildStudyPath(curriculum);
    const attempts = curriculum.orderedQuestions.map((question, index) =>
      createAttemptRecord(question, "could_not_solve", "2026-12-25T00:00:00Z", String(index)),
    );
    const firstHundred = attempts.slice(0, 100);
    const beforeCurriculumProgress = deriveCurriculumProgress(curriculum, firstHundred);
    const beforeTopic2Snapshot = { ...beforeCurriculumProgress.byTopic.get("topic-2")! };

    const before = deriveRoadmapProgress(path, beforeCurriculumProgress);
    expect(before.next?.stepId).toBe("study-step-9");
    expect(before.next?.topicId).toBe("topic-2");
    expect(before.next?.question.practiceNumber).toBe(101);
    expect(beforeCurriculumProgress.byTopic.get("topic-2")).toEqual(beforeTopic2Snapshot);

    const retry = createAttemptRecord(
      before.next!.question,
      "confident_and_optimal",
      "2026-12-26T00:00:00Z",
      "retry",
    );
    const after = deriveRoadmapProgress(
      path,
      deriveCurriculumProgress(curriculum, [...firstHundred, attempts[100], retry]),
    );

    expect(after.next?.question.practiceNumber).toBe(102);
    expect(after.byNode.get("study-step-2")).toEqual({
      totalCount: 14,
      coveredCount: 14,
      independentCount: 0,
    });
    expect(after.byNode.get("study-step-9")).toEqual({
      totalCount: 1,
      coveredCount: 1,
      independentCount: 1,
    });
    expect(after.byNode.get("topic-2")).toEqual({
      totalCount: 15,
      coveredCount: 15,
      independentCount: 1,
    });
    expect(after.byNode.get("topic-2-exact-matching")).toEqual({
      totalCount: 6,
      coveredCount: 6,
      independentCount: 1,
    });
    expect(after.byNode.get("study-step-2--topic-2-exact-matching")).toEqual({
      totalCount: 5,
      coveredCount: 5,
      independentCount: 0,
    });
    expect(after.byNode.get("study-step-9--topic-2-exact-matching")).toEqual({
      totalCount: 1,
      coveredCount: 1,
      independentCount: 1,
    });
    expect(
      deriveRoadmapProgress(path, deriveCurriculumProgress(curriculum, attempts)).next,
    ).toBeNull();
  });

  it("identifies ring-entry and completion transitions only when counts actually cross thresholds", () => {
    const curriculum = loadPracticeCurriculum();
    const path = buildStudyPath(curriculum);
    const q1 = curriculum.orderedQuestions[0];
    const q2 = curriculum.orderedQuestions[1];
    const q101 = curriculum.orderedQuestions[100];

    const empty = deriveRoadmapProgress(path, deriveCurriculumProgress(curriculum, []));
    const afterQ1 = deriveRoadmapProgress(
      path,
      deriveCurriculumProgress(curriculum, [
        createAttemptRecord(q1, "could_not_solve", "2026-12-25T00:00:00Z", "a1"),
      ]),
    );
    const firstTransition = diffRoadmapProgressTransitions(empty, afterQ1);
    expect(firstTransition.enteredCoverageNodeIds.has("topic-1")).toBe(true);
    expect(firstTransition.enteredCoverageNodeIds.has("study-step-1")).toBe(true);
    expect(firstTransition.enteredCoverageNodeIds.has("topic-1-running-state")).toBe(true);
    expect(firstTransition.completedNodeIds.size).toBe(0);

    // Second unique question in Arrays: ring is already mounted so no re-entry, not yet complete
    const afterQ2 = deriveRoadmapProgress(
      path,
      deriveCurriculumProgress(curriculum, [
        createAttemptRecord(q1, "could_not_solve", "2026-12-25T00:00:00Z", "a1"),
        createAttemptRecord(q2, "solved_with_help", "2026-12-25T00:01:00Z", "a2"),
      ]),
    );
    const secondTransition = diffRoadmapProgressTransitions(afterQ1, afterQ2);
    expect(secondTransition.enteredCoverageNodeIds.has("topic-1")).toBe(false);
    expect(secondTransition.completedNodeIds.size).toBe(0);

    // Completing single-question return visit #101 triggers both ring-entry and completion on step 9
    const afterQ101 = deriveRoadmapProgress(
      path,
      deriveCurriculumProgress(curriculum, [
        createAttemptRecord(q101, "confident_and_optimal", "2026-12-25T00:02:00Z", "a3"),
      ]),
    );
    const returnVisitTransition = diffRoadmapProgressTransitions(empty, afterQ101);
    expect(returnVisitTransition.enteredCoverageNodeIds.has("study-step-9")).toBe(true);
    expect(
      returnVisitTransition.enteredCoverageNodeIds.has("study-step-9--topic-2-exact-matching"),
    ).toBe(true);
    expect(returnVisitTransition.completedNodeIds.has("study-step-9")).toBe(true);
    expect(
      returnVisitTransition.completedNodeIds.has("study-step-9--topic-2-exact-matching"),
    ).toBe(true);
    expect(returnVisitTransition.completedNodeIds.has("topic-2")).toBe(false);

    // Repeat attempt on #101 does NOT re-trigger ring-entry or completion
    const afterQ101Repeat = deriveRoadmapProgress(
      path,
      deriveCurriculumProgress(curriculum, [
        createAttemptRecord(q101, "confident_and_optimal", "2026-12-25T00:02:00Z", "a3"),
        createAttemptRecord(q101, "solved_with_help", "2026-12-25T00:03:00Z", "a4"),
      ]),
    );
    const repeatTransition = diffRoadmapProgressTransitions(afterQ101, afterQ101Repeat);
    expect(repeatTransition.enteredCoverageNodeIds.size).toBe(0);
    expect(repeatTransition.completedNodeIds.size).toBe(0);
  });
});
