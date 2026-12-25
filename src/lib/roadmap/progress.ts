import { getSubtopicNodeId } from "@/lib/curriculum/internal-paths";
import {
  getNextRecommendedStudyTarget,
  type RecommendedStudyTarget,
  type StudyPath,
} from "@/lib/curriculum/study-path";
import type { CurriculumProgress } from "@/lib/learning/attempts";
import type { DerivedLearningState } from "@/lib/learning/spaced-repetition";

export interface NodeCounts {
  totalCount: number;
  coveredCount: number;
  independentCount: number;
  dueCount?: number;
  masteredCount?: number;
  weakenedCount?: number;
}

export interface RoadmapProgress {
  byNode: ReadonlyMap<string, NodeCounts>;
  next: RecommendedStudyTarget | null;
}

export interface RoadmapProgressTransitions {
  enteredCoverageNodeIds: ReadonlySet<string>;
  completedNodeIds: ReadonlySet<string>;
}

export const EMPTY_ROADMAP_PROGRESS_TRANSITIONS: RoadmapProgressTransitions = {
  enteredCoverageNodeIds: new Set<string>(),
  completedNodeIds: new Set<string>(),
};

export function deriveRoadmapProgress(
  path: StudyPath,
  progress: CurriculumProgress,
  learning?: DerivedLearningState,
): RoadmapProgress {
  const byNode = new Map<string, NodeCounts>();

  for (const [topicId, counts] of progress.byTopic) {
    const lCounts = learning?.byTopic.get(topicId);
    byNode.set(topicId, {
      totalCount: counts.totalCount,
      coveredCount: counts.coveredCount,
      independentCount: counts.independentCount,
      ...(lCounts
        ? {
            dueCount: lCounts.dueCount,
            masteredCount: lCounts.masteredCount,
            weakenedCount: lCounts.weakenedCount,
          }
        : {}),
    });
  }

  for (const [subtopicId, counts] of progress.bySubtopic) {
    const lCounts = learning?.bySubtopic.get(subtopicId);
    byNode.set(subtopicId, {
      totalCount: counts.totalCount,
      coveredCount: counts.coveredCount,
      independentCount: counts.independentCount,
      ...(lCounts
        ? {
            dueCount: lCounts.dueCount,
            masteredCount: lCounts.masteredCount,
            weakenedCount: lCounts.weakenedCount,
          }
        : {}),
    });
  }

  const covered = new Set<string>();

  // A study visit can contain only part of a topic or subtopic (e.g. Strings at #101).
  for (const step of path.steps) {
    for (const question of step.questions) {
      const result = progress.byQuestion.get(question.id);
      const qLearning = learning?.byQuestion.get(question.id);
      if (result?.covered) {
        covered.add(question.id);
      }
      for (const id of [step.id, getSubtopicNodeId(step.id, question.subtopicId)]) {
        const counts = byNode.get(id) ?? {
          totalCount: 0,
          coveredCount: 0,
          independentCount: 0,
          ...(learning ? { dueCount: 0, masteredCount: 0, weakenedCount: 0 } : {}),
        };
        counts.totalCount += 1;
        if (result?.covered) {
          counts.coveredCount += 1;
        }
        if (result?.independent) {
          counts.independentCount += 1;
        }
        if (learning) {
          if (qLearning?.isDue) {
            counts.dueCount = (counts.dueCount ?? 0) + 1;
          }
          if (qLearning?.masteryState === "mastered") {
            counts.masteredCount = (counts.masteredCount ?? 0) + 1;
          }
          if (qLearning?.masteryState === "weakened") {
            counts.weakenedCount = (counts.weakenedCount ?? 0) + 1;
          }
        }
        byNode.set(id, counts);
      }
    }
  }

  return {
    byNode,
    next: getNextRecommendedStudyTarget(path, covered),
  };
}

export function diffRoadmapProgressTransitions(
  previous: RoadmapProgress,
  next: RoadmapProgress,
): RoadmapProgressTransitions {
  const enteredCoverageNodeIds = new Set<string>();
  const completedNodeIds = new Set<string>();

  for (const [nodeId, nextCounts] of next.byNode) {
    const prevCovered = previous.byNode.get(nodeId)?.coveredCount ?? 0;
    if (prevCovered === 0 && nextCounts.coveredCount > 0) {
      enteredCoverageNodeIds.add(nodeId);
    }
    if (
      nextCounts.totalCount > 0 &&
      prevCovered < nextCounts.totalCount &&
      nextCounts.coveredCount >= nextCounts.totalCount
    ) {
      completedNodeIds.add(nodeId);
    }
  }

  return {
    enteredCoverageNodeIds,
    completedNodeIds,
  };
}
