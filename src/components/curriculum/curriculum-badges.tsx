"use client";

import {
  CheckCheck,
  CheckCircle2,
  GitBranch,
  LifeBuoy,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { getQuestionRecommendation } from "@/lib/curriculum/roadmap-graph";
import type { Difficulty, TopicDetail } from "@/lib/curriculum/types";
import {
  getAttemptOutcomeMeta,
  type AttemptOutcome,
} from "@/lib/learning/attempts";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const DIFFICULTY_BADGE_VARIANT: Record<Difficulty, NonNullable<BadgeProps["variant"]>> = {
  Easy: "muted",
  Medium: "default",
  Hard: "dashed",
};

const OUTCOME_BADGE_VARIANT: Record<AttemptOutcome, NonNullable<BadgeProps["variant"]>> = {
  could_not_solve: "dashed",
  solved_with_help: "default",
  independent_with_difficulty: "success",
  confident_and_optimal: "success",
};

export function AttemptOutcomeIcon({
  outcome,
  className,
}: {
  outcome: AttemptOutcome;
  className?: string;
}) {
  const iconClassName = cn("h-3 w-3 shrink-0", className);
  switch (outcome) {
    case "could_not_solve":
      return <XCircle aria-hidden="true" className={iconClassName} />;
    case "solved_with_help":
      return <LifeBuoy aria-hidden="true" className={iconClassName} />;
    case "independent_with_difficulty":
      return <CheckCircle2 aria-hidden="true" className={iconClassName} />;
    case "confident_and_optimal":
      return <CheckCheck aria-hidden="true" className={iconClassName} />;
  }
}

export function AttemptOutcomeBadge({
  outcome,
  compact = false,
}: {
  outcome: AttemptOutcome;
  compact?: boolean;
}) {
  const meta = getAttemptOutcomeMeta(outcome);
  return (
    <Badge
      variant={OUTCOME_BADGE_VARIANT[outcome]}
      data-attempt-outcome={outcome}
      title={meta.label}
      className={cn(
        outcome === "could_not_solve" && "text-ink-secondary",
        outcome === "confident_and_optimal" && "border-success/60 bg-success/15",
      )}
    >
      <AttemptOutcomeIcon outcome={outcome} className="h-2.5 w-2.5" />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </Badge>
  );
}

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
