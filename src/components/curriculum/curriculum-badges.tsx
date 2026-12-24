"use client";

import { GitBranch, RotateCcw } from "lucide-react";
import { getQuestionRecommendation } from "@/lib/curriculum/roadmap-graph";
import type { Difficulty, TopicDetail } from "@/lib/curriculum/types";
import { Badge, type BadgeProps } from "@/components/ui/badge";

const DIFFICULTY_BADGE_VARIANT: Record<Difficulty, NonNullable<BadgeProps["variant"]>> = {
  Easy: "muted",
  Medium: "default",
  Hard: "dashed",
};

export function formatTopicNumber(num: number): string {
  return String(num).padStart(2, "0");
}

export function formatCount(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  return <Badge variant={DIFFICULTY_BADGE_VARIANT[difficulty]}>{difficulty}</Badge>;
}

export function PriorReviewBadge() {
  return (
    <Badge
      variant="dashed"
      title="Previously solved — awaiting assessment (not credited to this pass)"
    >
      <RotateCcw className="h-2.5 w-2.5" />
      Review
    </Badge>
  );
}

export function QuestionDependencyCue({
  leetcodeId,
  topicById,
}: {
  leetcodeId: number;
  topicById: ReadonlyMap<string, TopicDetail>;
}) {
  const recommendation = getQuestionRecommendation(leetcodeId);
  if (!recommendation) {
    return null;
  }

  const dependencyTitles = recommendation.prerequisiteTopicIds
    .map((id) => topicById.get(id)?.title)
    .filter((title): title is string => Boolean(title));
  const dependencySuffix =
    dependencyTitles.length > 0 ? ` · ${dependencyTitles.join(", ")}` : "";

  return (
    <Badge
      variant="dashed"
      title={recommendation.studyNote}
      className="font-mono text-[10px]"
    >
      <GitBranch className="h-2.5 w-2.5 text-ink-secondary" />
      After #{recommendation.recommendedAfterPracticeNumber}
      {dependencySuffix}
    </Badge>
  );
}
