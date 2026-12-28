"use client";

import {
  Check,
  Circle,
  GitBranch,
  History,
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

const DIFFICULTY_BAR_COUNT: Record<Difficulty, 1 | 2 | 3> = {
  Easy: 1,
  Medium: 2,
  Hard: 3,
};

const DIFFICULTY_TONE: Record<Difficulty, { badge: string; bar: string }> = {
  Easy: {
    badge: "border-status-optimal/35 bg-status-optimal/10 text-status-optimal",
    bar: "bg-status-optimal",
  },
  Medium: {
    badge: "border-status-assisted/35 bg-status-assisted/10 text-status-assisted",
    bar: "bg-status-assisted",
  },
  Hard: {
    badge: "border-status-critical/35 bg-status-critical/10 text-status-critical",
    bar: "bg-status-critical",
  },
};

const OUTCOME_BADGE_VARIANT: Record<AttemptOutcome, NonNullable<BadgeProps["variant"]>> = {
  could_not_solve: "dashed",
  solved_with_help: "default",
  independent_with_difficulty: "success",
  confident_and_optimal: "success",
};

function HalfFilledCircleIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor" />
    </svg>
  );
}

function FilledCheckCircleIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="9.5" fill="currentColor" />
      <path
        d="M8.4 12.2l2.4 2.4 4.8-5"
        className="stroke-canvas"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function getQuestionStatusLabel(outcome: AttemptOutcome | null): string {
  if (!outcome) {
    return "Unattempted";
  }
  return getAttemptOutcomeMeta(outcome).label;
}

export function QuestionStatusIcon({
  outcome,
  className,
  labelled = false,
}: {
  outcome: AttemptOutcome | null;
  className?: string;
  labelled?: boolean;
}) {
  const statusKey = outcome ?? "unattempted";
  const label = getQuestionStatusLabel(outcome);
  const baseClass = cn("h-3.5 w-3.5 shrink-0", className);

  const icon = (() => {
    switch (outcome) {
      case null:
        return (
          <Circle
            aria-hidden="true"
            className={cn(baseClass, "text-ink-secondary/70")}
          />
        );
      case "could_not_solve":
        return (
          <XCircle
            aria-hidden="true"
            className={cn(baseClass, "text-ink-secondary")}
          />
        );
      case "solved_with_help":
        return (
          <HalfFilledCircleIcon
            className={cn(baseClass, "text-ink-primary/85")}
          />
        );
      case "independent_with_difficulty":
        return (
          <Check
            aria-hidden="true"
            strokeWidth={2.5}
            className={cn(baseClass, "text-success")}
          />
        );
      case "confident_and_optimal":
        return (
          <FilledCheckCircleIcon
            className={cn(baseClass, "text-success")}
          />
        );
    }
  })();

  return (
    <span
      data-status-symbol={statusKey}
      role={labelled ? "img" : undefined}
      aria-label={labelled ? label : undefined}
      title={label}
      className="inline-flex shrink-0 items-center justify-center"
    >
      {icon}
    </span>
  );
}

export function AttemptOutcomeIcon({
  outcome,
  className,
}: {
  outcome: AttemptOutcome;
  className?: string;
}) {
  return (
    <QuestionStatusIcon
      outcome={outcome}
      className={cn("h-3 w-3", className)}
    />
  );
}

const OUTCOME_BADGE_TONE: Record<AttemptOutcome, string> = {
  could_not_solve: "border-status-critical/35 bg-status-critical/10 text-status-critical",
  solved_with_help: "border-status-assisted/35 bg-status-assisted/10 text-status-assisted",
  independent_with_difficulty: "border-status-optimal/35 bg-status-optimal/10 text-status-optimal",
  confident_and_optimal: "border-status-optimal/50 bg-status-optimal/15 text-status-optimal",
};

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
      className={cn(OUTCOME_BADGE_TONE[outcome])}
    >
      <AttemptOutcomeIcon outcome={outcome} className="h-3 w-3" />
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

export function DifficultyBadge({
  difficulty,
  className,
}: {
  difficulty: Difficulty;
  className?: string;
}) {
  const activeBars = DIFFICULTY_BAR_COUNT[difficulty];
  const tone = DIFFICULTY_TONE[difficulty];
  return (
    <span
      data-testid={`difficulty-indicator-${difficulty.toLowerCase()}`}
      data-difficulty={difficulty}
      data-difficulty-bars={activeBars}
      title={`Difficulty: ${difficulty}`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-control border px-1.5 py-0.5 text-[11px] font-medium leading-none",
        tone.badge,
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="inline-flex items-end gap-[1.5px]"
      >
        {[1, 2, 3].map((level) => (
          <span
            key={level}
            className={cn(
              "w-[2.5px] rounded-[1px]",
              level === 1 && "h-[5px]",
              level === 2 && "h-[7px]",
              level === 3 && "h-[9px]",
              level <= activeBars ? tone.bar : "bg-border",
            )}
          />
        ))}
      </span>
      <span>{difficulty}</span>
    </span>
  );
}

export function PriorReviewBadge({
  compact = false,
  attempted = false,
}: {
  compact?: boolean;
  attempted?: boolean;
}) {
  const description = attempted
    ? "Previously solved — kept separate from this pass"
    : "Previously solved — awaiting assessment (not credited to this pass)";

  return (
    <Badge
      variant="dashed"
      data-prior-experience="true"
      title={description}
      className={cn(
        "border-status-due/45 bg-status-due/10 text-status-due",
        compact && "px-1.5 py-0.5 text-[10px]",
      )}
    >
      <History className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
      <span>Review</span>
      <span className="sr-only"> ({description})</span>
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
