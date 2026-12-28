"use client";

import type { KeyboardEvent, MouseEvent } from "react";
import { Handle, Position, useStore } from "@xyflow/react";
import {
  ArrowRight,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  CircleDashed,
  CircleDot,
  Clock,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import type { NodeCounts } from "@/lib/roadmap/progress";
import { Badge } from "@/components/ui/badge";
import { ROADMAP_HANDLE_IDS } from "@/lib/roadmap/layout";
import {
  deriveNodeVisualState,
  getSemanticZoomScale,
  type NodeVisualState,
  type NodeVisualStatus,
  type SemanticZoomScale,
} from "@/lib/roadmap/semantic-zoom";
import { cn } from "@/lib/utils";

type RingSize = "mini" | "overview" | "detail";

interface RingDimensions {
  boxClass: string;
  viewBox: string;
  center: number;
  radius: number;
  strokeWidth: number;
}

const RING_DIMENSIONS: Record<RingSize, RingDimensions> = {
  mini: {
    boxClass: "h-7 w-7",
    viewBox: "0 0 28 28",
    center: 14,
    radius: 11,
    strokeWidth: 2.5,
  },
  overview: {
    boxClass: "h-9 w-9",
    viewBox: "0 0 36 36",
    center: 18,
    radius: 15,
    strokeWidth: 2.5,
  },
  detail: {
    boxClass: "h-11 w-11",
    viewBox: "0 0 44 44",
    center: 22,
    radius: 18,
    strokeWidth: 2.5,
  },
};

const STATUS_BADGE_CONFIG: Record<
  NodeVisualStatus,
  { Icon: LucideIcon; iconClassName: string; badgeClassName: string }
> = {
  unvisited: {
    Icon: CircleDashed,
    iconClassName: "text-ink-secondary",
    badgeClassName: "border-border bg-sidebar text-ink-secondary",
  },
  recommended: {
    Icon: ArrowRight,
    iconClassName: "text-accent",
    badgeClassName: "border-accent/60 bg-accent/15 text-accent",
  },
  active: {
    Icon: CircleDot,
    iconClassName: "text-accent",
    badgeClassName: "border-accent/45 bg-surface-elevated text-ink-primary",
  },
  covered: {
    Icon: Check,
    iconClassName: "text-success",
    badgeClassName: "border-success/50 bg-success/12 text-success",
  },
  mastered: {
    Icon: Award,
    iconClassName: "text-success",
    badgeClassName: "border-success/50 bg-success/12 text-success",
  },
};

export interface RoadmapNodeProgressSnapshot {
  attemptedCount: number;
  independentCount: number;
  visualState: NodeVisualState;
}

export function formatProgressRingAriaLabel(
  attemptedCount: number,
  totalCount: number,
  independentCount: number,
  suffix?: string,
): string {
  const base = `${attemptedCount} of ${totalCount} covered, ${independentCount} independent`;
  return suffix ? `${base} ${suffix}` : base;
}

export function buildRoadmapNodeProgress(
  totalCount: number,
  isRecommended: boolean,
  counts?: NodeCounts,
): RoadmapNodeProgressSnapshot {
  const attemptedCount = counts?.coveredCount ?? 0;
  const independentCount = counts?.independentCount ?? 0;
  const visualState = deriveNodeVisualState({
    totalCount,
    attemptedCount,
    independentCount,
    masteredCount: counts?.masteredCount ?? 0,
    dueReviewCount: counts?.dueCount ?? 0,
    isRecommended,
  });

  return { attemptedCount, independentCount, visualState };
}

export function useSemanticZoomScale(): SemanticZoomScale {
  return useStore((state) => getSemanticZoomScale(state.transform[2]));
}

export function getRoadmapHandleClassName(
  isHighlighted: boolean,
  isDimmed: boolean,
  size: "sm" | "md" = "md",
): string {
  return cn(
    size === "sm" ? "!h-1.5 !w-1.5" : "!h-2 !w-2",
    "!border !transition-colors !duration-200 motion-reduce:!transition-none",
    isHighlighted
      ? "!border-accent !bg-accent"
      : isDimmed
        ? "!border-border/50 !bg-sidebar"
        : "!border-[#3A4556] !bg-surface",
  );
}

export function RoadmapNodeHandles({
  targetPosition = Position.Left,
  sourcePosition = Position.Right,
  isHighlighted,
  isDimmed,
}: {
  targetPosition?: Position;
  sourcePosition?: Position;
  isHighlighted: boolean;
  isDimmed: boolean;
}) {
  const handleClassName = getRoadmapHandleClassName(isHighlighted, isDimmed);

  return (
    <>
      <Handle
        type="target"
        position={targetPosition}
        isConnectable={false}
        className={handleClassName}
      />
      <Handle
        type="source"
        position={sourcePosition}
        isConnectable={false}
        className={handleClassName}
      />
    </>
  );
}

export function BranchOutHandle({
  isExpanded,
  isHighlighted,
  isDimmed,
}: {
  isExpanded: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
}) {
  return (
    <Handle
      id={ROADMAP_HANDLE_IDS.branchOut}
      type="source"
      position={Position.Bottom}
      isConnectable={false}
      style={{ left: 12 }}
      className={cn(
        getRoadmapHandleClassName(isHighlighted, isDimmed),
        !isExpanded && "pointer-events-none !opacity-0",
      )}
    />
  );
}

export function formatCoveragePercent(attemptedCount: number, totalCount: number): number {
  if (totalCount <= 0) {
    return 0;
  }
  return Math.round((Math.min(attemptedCount, totalCount) / totalCount) * 100);
}

export function TopicNextBadge({
  testId,
  className,
}: {
  testId?: string;
  className?: string;
}) {
  return (
    <span
      data-testid={testId}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border border-accent/60 bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none tracking-wide text-accent",
        className,
      )}
    >
      Next
    </span>
  );
}

export function getRoadmapCardStateClassName({
  selected,
  isTraceActive,
  isDirectRelated,
  isIndirectRelated,
  isDimmed,
  isExpansionMuted = false,
  isExpansionPrerequisite = false,
  isDashedIdle = false,
}: {
  selected: boolean;
  isTraceActive: boolean;
  isDirectRelated: boolean;
  isIndirectRelated: boolean;
  isDimmed: boolean;
  isExpansionMuted?: boolean;
  isExpansionPrerequisite?: boolean;
  isDashedIdle?: boolean;
}): string {
  if (selected && !isDimmed) {
    return "border-accent shadow-[0_0_0_1px_#7FA2D6,0_10px_24px_rgba(0,0,0,0.48)]";
  }
  if (isTraceActive) {
    return "border-accent shadow-[0_0_0_1px_rgba(127,162,214,0.45),0_10px_24px_rgba(0,0,0,0.48)]";
  }
  if (isDirectRelated) {
    return "border-accent/70 shadow-[0_0_0_1px_rgba(127,162,214,0.28),0_8px_20px_rgba(0,0,0,0.42)]";
  }
  if (isIndirectRelated) {
    return "border-[#4B586E] shadow-[0_0_0_1px_rgba(146,156,171,0.18),0_8px_18px_rgba(0,0,0,0.38)]";
  }
  if (isDimmed) {
    return selected
      ? "border-dashed border-accent/45 opacity-45"
      : "border-border/70 opacity-35";
  }
  if (isExpansionPrerequisite) {
    return isDashedIdle
      ? "border-dashed border-[#4B586E] hover:border-accent/60 hover:bg-surface-elevated"
      : "border-[#4B586E] hover:border-accent/60 hover:bg-surface-elevated";
  }
  if (isExpansionMuted) {
    return isDashedIdle
      ? "border-dashed border-border/35 bg-surface/85 hover:border-[#3A4556] hover:bg-surface-elevated"
      : "border-border/35 bg-surface/85 hover:border-[#3A4556] hover:bg-surface-elevated";
  }
  if (isDashedIdle) {
    return "border-dashed border-[#3A4556] hover:border-accent/60 hover:bg-surface-elevated";
  }
  return "border-border hover:border-[#3A4556] hover:bg-surface-elevated";
}

export function BranchExpandToggle({
  testId,
  anchorNodeId,
  ariaLabel,
  isExpanded,
  subtopicCount,
  onToggle,
}: {
  testId: string;
  anchorNodeId: string;
  ariaLabel: string;
  isExpanded: boolean;
  subtopicCount: number;
  onToggle: () => void;
}) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onToggle();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.stopPropagation();
    }
  };

  return (
    <button
      type="button"
      data-testid={testId}
      data-expand-toggle-for={anchorNodeId}
      aria-expanded={isExpanded}
      aria-label={ariaLabel}
      title={
        isExpanded
          ? "Collapse subtopics"
          : `Expand ${subtopicCount} ${subtopicCount === 1 ? "subtopic" : "subtopics"}`
      }
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={cn(
        "nodrag nopan flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-control border transition-[background-color,border-color,color,transform] duration-[180ms] ease-out active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
        isExpanded
          ? "border-accent/60 bg-accent/15 text-ink-primary hover:border-accent"
          : "border-transparent text-ink-secondary hover:border-border hover:bg-surface-elevated hover:text-ink-primary",
      )}
    >
      {isExpanded ? (
        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      )}
    </button>
  );
}

export function RoadmapNodeHalo({
  isActive,
  isRecommended,
  isDimmed,
}: {
  isActive: boolean;
  isRecommended: boolean;
  isDimmed: boolean;
}) {
  if (!isActive && !(isRecommended && !isDimmed)) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute -inset-6 rounded-3xl transition-opacity duration-200 motion-reduce:transition-none",
        isActive
          ? "bg-[radial-gradient(circle_at_center,rgba(127,162,214,0.18),rgba(127,162,214,0.05)_48%,transparent_72%)] opacity-100"
          : "bg-[radial-gradient(circle_at_center,rgba(127,162,214,0.14),rgba(127,162,214,0.04)_48%,transparent_72%)] opacity-95",
      )}
    />
  );
}

export function RoadmapProgressRing({
  completedCount,
  totalCount,
  visualState,
  ariaLabel,
  size = "detail",
  showCount = true,
  animateEntry = false,
}: {
  completedCount: number;
  totalCount: number;
  visualState: NodeVisualState;
  ariaLabel: string;
  size?: RingSize;
  showCount?: boolean;
  animateEntry?: boolean;
}) {
  const dimensions = RING_DIMENSIONS[size];
  const coverageDashoffset = 100 * (1 - visualState.coverageRatio);
  const masteryDashoffset = 100 * (1 - visualState.independentRatio);
  const trackStroke = visualState.status === "recommended" ? "#384354" : "#262D38";
  const iconSizeClass = size === "mini" ? "h-3.5 w-3.5" : "h-4 w-4";

  return (
    <div
      data-testid="progress-ring"
      data-visual-status={visualState.status}
      role="img"
      className={cn(
        "relative flex shrink-0 items-center justify-center",
        dimensions.boxClass,
      )}
      aria-label={ariaLabel}
    >
      <svg
        className={cn(dimensions.boxClass, "-rotate-90")}
        viewBox={dimensions.viewBox}
        aria-hidden="true"
      >
        <circle
          cx={dimensions.center}
          cy={dimensions.center}
          r={dimensions.radius}
          fill="none"
          stroke={trackStroke}
          strokeWidth={dimensions.strokeWidth}
        />
        {completedCount > 0 && (
          <circle
            data-testid="progress-ring-coverage-arc"
            cx={dimensions.center}
            cy={dimensions.center}
            r={dimensions.radius}
            fill="none"
            stroke="#7FA2D6"
            strokeWidth={dimensions.strokeWidth}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={100}
            strokeDashoffset={coverageDashoffset}
            className={cn(
              "roadmap-coverage transition-[stroke-dashoffset] duration-200 motion-reduce:transition-none",
              animateEntry && "roadmap-coverage-enter",
            )}
          />
        )}
        {visualState.independentRatio > 0 && (
          <circle
            data-testid="progress-ring-mastery-arc"
            cx={dimensions.center}
            cy={dimensions.center}
            r={dimensions.radius - 3.5}
            fill="none"
            stroke="#67B58B"
            strokeWidth={dimensions.strokeWidth}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={100}
            strokeDashoffset={masteryDashoffset}
            className="transition-[stroke-dashoffset] duration-200 motion-reduce:transition-none"
          />
        )}
      </svg>

      {visualState.status === "mastered" ? (
        <Award
          data-testid="progress-ring-mastered-icon"
          className={cn("absolute text-success", iconSizeClass)}
          aria-hidden="true"
        />
      ) : visualState.status === "covered" ? (
        <Check
          data-testid="progress-ring-covered-icon"
          className={cn("absolute text-accent", iconSizeClass)}
          aria-hidden="true"
        />
      ) : showCount ? (
        <span className="absolute font-mono text-[11px] text-ink-primary">
          {completedCount}/{totalCount}
        </span>
      ) : null}
    </div>
  );
}

export function OverviewProgressRing({
  completedCount,
  totalCount,
  visualState,
  ariaLabel,
  labelTestId,
  animateEntry = false,
}: {
  completedCount: number;
  totalCount: number;
  visualState: NodeVisualState;
  ariaLabel: string;
  labelTestId: string;
  animateEntry?: boolean;
}) {
  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <RoadmapProgressRing
        completedCount={completedCount}
        totalCount={totalCount}
        visualState={visualState}
        size="overview"
        showCount={false}
        animateEntry={animateEntry}
        ariaLabel={ariaLabel}
      />
      <span
        data-testid={labelTestId}
        className="font-mono text-[10px] leading-none text-ink-secondary"
      >
        {formatCoveragePercent(completedCount, totalCount)}%
      </span>
    </div>
  );
}

export function NodeStatusBadge({
  visualState,
  testId,
  compact = false,
}: {
  visualState: NodeVisualState;
  testId?: string;
  compact?: boolean;
}) {
  const { status, label } = visualState;
  const { Icon, iconClassName, badgeClassName } = STATUS_BADGE_CONFIG[status];

  return (
    <span
      data-testid={testId}
      data-status={status}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border font-medium",
        compact ? "px-1.5 py-0 text-[9px] leading-4" : "px-2 py-0.5 text-[10px]",
        badgeClassName,
      )}
    >
      <Icon className={cn(compact ? "h-2.5 w-2.5" : "h-3 w-3", iconClassName)} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function DueReviewsIndicator({
  visualState,
  compact = false,
}: {
  visualState: NodeVisualState;
  compact?: boolean;
}) {
  if (!visualState.hasDueReviews) {
    return null;
  }

  const count = visualState.dueReviewCount;
  return (
    <Badge
      variant="dashed"
      title={`${count} due ${count === 1 ? "review" : "reviews"}`}
      aria-label={`${count} due ${count === 1 ? "review" : "reviews"}`}
      className="font-mono text-[10px] text-ink-primary"
    >
      <Clock className="h-2.5 w-2.5 text-ink-primary" aria-hidden="true" />
      {compact ? count : `${count} due`}
    </Badge>
  );
}

export function RoadmapProgressBars({
  testId,
  attemptedCount,
  independentCount,
  totalCount,
  visualState,
  compact = false,
  variant = "detailed",
  fractionTestId,
}: {
  testId: string;
  attemptedCount: number;
  independentCount: number;
  totalCount: number;
  visualState: NodeVisualState;
  compact?: boolean;
  variant?: "detailed" | "topic" | "subtopic";
  fractionTestId?: string;
}) {
  const coveragePct = visualState.coverageRatio * 100;
  const independentPct = visualState.independentRatio * 100;
  const isTopic = variant === "topic";
  const isSubtopic = variant === "subtopic";
  const isSlim = isTopic || isSubtopic;
  const mastered = visualState.status === "mastered";
  const covered = visualState.status === "covered";
  const completionColor = mastered ? "text-success" : covered ? "text-accent" : "text-ink-secondary";
  const CompletionIcon = mastered ? Award : Check;

  return (
    <div data-testid={testId} className={isTopic ? "space-y-1.5" : "space-y-1"}>
      {isTopic ? (
        <div className="flex items-center justify-between gap-2 font-mono text-[11px] leading-none">
          <span className="text-ink-secondary">
            {attemptedCount}/{totalCount}
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1",
              completionColor,
            )}
          >
            {(mastered || covered) && (
              <CompletionIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
            )}
            <span>{formatCoveragePercent(attemptedCount, totalCount)}%</span>
          </span>
        </div>
      ) : isSubtopic ? (
        <div className="flex items-center justify-between gap-2 font-mono text-[10px] leading-none">
          <span
            data-testid={fractionTestId}
            className={cn(
              "inline-flex items-center gap-1",
              completionColor,
            )}
          >
            {(mastered || covered) && (
              <CompletionIcon className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {attemptedCount}/{totalCount}
            </span>
          </span>
        </div>
      ) : !compact ? (
        <div className="flex items-center justify-between font-mono text-[10px] text-ink-secondary">
          <span>
            Cov {attemptedCount}/{totalCount}
          </span>
          <span>
            Ind {independentCount}/{totalCount}
          </span>
        </div>
      ) : null}

      <div
        role="progressbar"
        aria-label={`Progress: ${attemptedCount} of ${totalCount} covered, ${independentCount} of ${totalCount} independent`}
        aria-valuemin={0}
        aria-valuemax={totalCount}
        aria-valuenow={attemptedCount}
        className={cn(
          "relative w-full overflow-hidden rounded-full bg-border",
          isSlim ? "h-1" : "h-1.5",
        )}
      >
        <div
          className={cn(
            "absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-200 ease-out motion-reduce:transition-none",
            isSlim && mastered ? "bg-success" : "bg-accent",
          )}
          style={{ width: `${coveragePct}%` }}
        />
        {(!isSlim || !mastered) && independentCount > 0 && (
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-success transition-[width] duration-200 ease-out motion-reduce:transition-none"
            style={{ width: `${independentPct}%` }}
          />
        )}
      </div>
    </div>
  );
}

export function PriorSolvesBadge({ count }: { count: number }) {
  if (count <= 0) {
    return null;
  }

  return (
    <Badge
      variant="dashed"
      title="Prior solves awaiting assessment"
      aria-label={`${count} prior solves awaiting assessment`}
      className="shrink-0 whitespace-nowrap font-mono"
    >
      <RotateCcw className="h-3 w-3 text-ink-secondary" />
      {count} prior
    </Badge>
  );
}
