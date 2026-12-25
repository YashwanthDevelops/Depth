import { getSubtopicNodeId } from "@/lib/curriculum/internal-paths";
import { getNextRecommendedStudyTarget, type StudyPath } from "@/lib/curriculum/study-path";
import type { CurriculumProgress, ProgressCounts } from "@/lib/learning/attempts";

export type NodeCounts = Pick<ProgressCounts, "coveredCount" | "independentCount">;

export type RoadmapProgress = ReturnType<typeof deriveRoadmapProgress>;

export function deriveRoadmapProgress(path: StudyPath, progress: CurriculumProgress) {
  const byNode = new Map<string, NodeCounts>([...progress.byTopic, ...progress.bySubtopic]);
  const covered = new Set<string>();

  // A study visit can contain only part of a topic or subtopic (e.g. Strings at #101).
  for (const step of path.steps) {
    for (const question of step.questions) {
      const result = progress.byQuestion.get(question.id);
      if (result?.covered) covered.add(question.id);
      for (const id of [step.id, getSubtopicNodeId(step.id, question.subtopicId)]) {
        const counts = byNode.get(id) ?? { coveredCount: 0, independentCount: 0 };
        if (result?.covered) counts.coveredCount++;
        if (result?.independent) counts.independentCount++;
        byNode.set(id, counts);
      }
    }
  }
  return { byNode, next: getNextRecommendedStudyTarget(path, covered) };
}
