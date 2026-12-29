import type { PracticeCurriculum } from "@/lib/curriculum/types";
import {
  deriveCurriculumProgress,
  type AttemptRecord,
} from "@/lib/learning/attempts";
import type { SolveSession } from "@/lib/learning/solve-session";

export const COVERAGE_MILESTONE_DURATION_MS = 460;

export interface CoverageMilestone {
  kind: "topic" | "subtopic";
  id: string;
  title: string;
  topicTitle: string;
  coveredCount: number;
  totalCount: number;
  masteredCount: number;
  nextLabel: string | null;
}

export interface DetectSessionCoverageMilestonesInput {
  session: SolveSession;
  curriculum: PracticeCurriculum;
  canonicalAttempts: readonly AttemptRecord[];
  masteredByTopic: ReadonlyMap<string, number>;
  masteredBySubtopic: ReadonlyMap<string, number>;
  nextRecommendation: { title: string; topicTitle?: string } | null;
}

export function detectSessionCoverageMilestones({
  session,
  curriculum,
  canonicalAttempts,
  masteredByTopic,
  masteredBySubtopic,
  nextRecommendation,
}: DetectSessionCoverageMilestonesInput): CoverageMilestone[] {
  const sessionAttemptIds = new Set(session.attempts.map((a) => a.id));
  if (sessionAttemptIds.size === 0) return [];

  const canonicalById = new Map(canonicalAttempts.map((a) => [a.id, a]));
  const effectiveSessionAttempts = session.attempts
    .map((a) => canonicalById.get(a.id) ?? a)
    .filter((a) => !a.deletedAt);

  if (effectiveSessionAttempts.length === 0) return [];

  // Progress strictly before this session's attempts vs after including them.
  const beforeAttempts = canonicalAttempts.filter(
    (a) => !sessionAttemptIds.has(a.id) && !a.deletedAt,
  );
  const afterAttempts = [
    ...beforeAttempts,
    ...effectiveSessionAttempts,
  ];

  const beforeProgress = deriveCurriculumProgress(curriculum, beforeAttempts);
  const afterProgress = deriveCurriculumProgress(curriculum, afterAttempts);

  const nextLabel = nextRecommendation?.title ?? null;
  const completedTopicIds = new Set<string>();
  const milestones: CoverageMilestone[] = [];

  for (const topic of curriculum.topics) {
    const before = beforeProgress.byTopic.get(topic.id);
    const after = afterProgress.byTopic.get(topic.id);
    if (
      after &&
      after.totalCount > 0 &&
      (before?.coveredCount ?? 0) < after.totalCount &&
      after.coveredCount >= after.totalCount
    ) {
      completedTopicIds.add(topic.id);
      milestones.push({
        kind: "topic",
        id: topic.id,
        title: topic.title,
        topicTitle: topic.title,
        coveredCount: after.coveredCount,
        totalCount: after.totalCount,
        masteredCount: masteredByTopic.get(topic.id) ?? 0,
        nextLabel,
      });
    }
  }

  for (const topic of curriculum.topics) {
    if (completedTopicIds.has(topic.id)) continue;
    for (const subtopic of topic.subtopics) {
      const before = beforeProgress.bySubtopic.get(subtopic.id);
      const after = afterProgress.bySubtopic.get(subtopic.id);
      if (
        after &&
        after.totalCount > 0 &&
        (before?.coveredCount ?? 0) < after.totalCount &&
        after.coveredCount >= after.totalCount
      ) {
        milestones.push({
          kind: "subtopic",
          id: subtopic.id,
          title: subtopic.title,
          topicTitle: topic.title,
          coveredCount: after.coveredCount,
          totalCount: after.totalCount,
          masteredCount: masteredBySubtopic.get(subtopic.id) ?? 0,
          nextLabel,
        });
      }
    }
  }

  return milestones;
}

export interface ShouldPlayMilestoneAnimationInput {
  sessionId: string;
  liveEndedSessionId: string | null;
  playedSessionIds: ReadonlySet<string>;
  prefersReducedMotion: boolean;
  hasMilestones: boolean;
}

export function shouldPlayMilestoneAnimation({
  sessionId,
  liveEndedSessionId,
  playedSessionIds,
  prefersReducedMotion,
  hasMilestones,
}: ShouldPlayMilestoneAnimationInput): boolean {
  if (!hasMilestones) return false;
  if (prefersReducedMotion) return false;
  if (liveEndedSessionId !== sessionId) return false;
  if (playedSessionIds.has(sessionId)) return false;
  return true;
}
