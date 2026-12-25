import { expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { buildStudyPath } from "@/lib/curriculum/study-path";
import { createAttemptRecord, deriveCurriculumProgress } from "@/lib/learning/attempts";
import { deriveRoadmapProgress } from "@/lib/roadmap/progress";

it("keeps the two Strings visits separate and recommends the first uncovered question", () => {
  const curriculum = loadPracticeCurriculum();
  const path = buildStudyPath(curriculum);
  const attempts = curriculum.orderedQuestions.map((question, i) =>
    createAttemptRecord(question, "could_not_solve", "2026-12-25T00:00:00Z", String(i)),
  );
  const firstHundred = attempts.slice(0, 100);
  const before = deriveRoadmapProgress(path, deriveCurriculumProgress(curriculum, firstHundred));
  expect(before.next?.stepId).toBe("study-step-9");
  expect(before.next?.question.practiceNumber).toBe(101);
  const retry = createAttemptRecord(before.next!.question, "confident_and_optimal", "2026-12-26T00:00:00Z", "retry");
  const after = deriveRoadmapProgress(path, deriveCurriculumProgress(curriculum, [
    ...firstHundred, attempts[100], retry,
  ]));
  expect(after.next?.question.practiceNumber).toBe(102);
  expect(after.byNode.get("study-step-2")).toMatchObject({ coveredCount: 14, independentCount: 0 });
  expect(after.byNode.get("study-step-9")).toMatchObject({ coveredCount: 1, independentCount: 1 });
  expect(after.byNode.get("topic-2")).toMatchObject({ coveredCount: 15, independentCount: 1 });
  expect(after.byNode.get("study-step-2--topic-2-exact-matching")).toMatchObject({ coveredCount: 5, independentCount: 0 });
  expect(after.byNode.get("study-step-9--topic-2-exact-matching")).toMatchObject({ coveredCount: 1, independentCount: 1 });
  expect(deriveRoadmapProgress(path, deriveCurriculumProgress(curriculum, attempts)).next).toBeNull();
});
