"use client";

import type { KeyboardEvent, MouseEvent } from "react";
import { Handle, Position } from "@xyflow/react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Layers,
  ListTree,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ROADMAP_HANDLE_IDS } from "@/lib/roadmap/layout";
import { cn } from "@/lib/utils";

const RING_RADIUS = 18;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function getRoadmapHandleClassName(
  isHighlighted: boolean,
  isDimmed: boolean,
  size: "sm" | "md" = "md",
): string {
  return cn(
    size === "sm" ? "!h-1.5 !w-1.5" : "!h-2 !w-2",
    "!border !transition-colors !duration-150 motion-reduce:!transition-none",
    isHighlighted
      ? "!border-ink-primary !bg-ink-primary"
      : isDimmed
        ? "!border-neutral-800 !bg-neutral-950"
        : "!border-neutral-600 !bg-neutral-900",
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

export function BranchExpandToggle({
  testId,
  anchorNodeId,
  ariaLabel,
  isExpanded,
  hasInternalStudyPath,
  subtopicCount,
  onToggle,
}: {
  testId: string;
  anchorNodeId: string;
  ariaLabel: string;
  isExpanded: boolean;
  hasInternalStudyPath: boolean;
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
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={cn(
        "nodrag nopan flex h-7 w-full cursor-pointer items-center justify-between rounded-md border px-2.5 text-[11px] font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary",
        isExpanded
          ? "border-neutral-600 bg-neutral-900/90 text-ink-primary hover:border-neutral-400"
          : "border-neutral-800/90 bg-[#0B0B0B] text-ink-secondary hover:border-neutral-600 hover:text-ink-primary",
      )}
    >
      <span className="inline-flex items-center gap-1.5 truncate">
        {hasInternalStudyPath ? (
          <ListTree className="h-3 w-3 shrink-0 text-ink-secondary" aria-hidden="true" />
        ) : (
          <Layers className="h-3 w-3 shrink-0 text-ink-secondary" aria-hidden="true" />
        )}
        <span className="truncate">
          {isExpanded ? (
            hasInternalStudyPath ? (
              "Collapse path"
            ) : (
              "Collapse subtopic"
            )
          ) : hasInternalStudyPath ? (
            <>
              Explore path <span className="font-mono">({subtopicCount})</span>
            </>
          ) : (
            "Inspect subtopic"
          )}
        </span>
      </span>
      {isExpanded ? (
        <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
          ? "bg-[radial-gradient(circle_at_center,rgba(250,250,250,0.16),rgba(250,250,250,0.04)_48%,transparent_72%)] opacity-100"
          : "bg-[radial-gradient(circle_at_center,rgba(250,250,250,0.14),rgba(250,250,250,0.04)_48%,transparent_72%)] opacity-95",
      )}
    />
  );
}

export function RoadmapProgressRing({
  completedCount,
  totalCount,
  ariaLabel,
}: {
  completedCount: number;
  totalCount: number;
  ariaLabel: string;
}) {
  const progressRatio = totalCount > 0 ? completedCount / totalCount : 0;
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progressRatio);

  return (
    <div
      className="relative flex h-11 w-11 shrink-0 items-center justify-center"
      aria-label={ariaLabel}
    >
      <svg className="h-11 w-11 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
        <circle
          cx="22"
          cy="22"
          r={RING_RADIUS}
          fill="none"
          stroke="#262626"
          strokeWidth="2.5"
        />
        {completedCount > 0 && (
          <circle
            cx="22"
            cy="22"
            r={RING_RADIUS}
            fill="none"
            stroke="#4ADE80"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={strokeDashoffset}
          />
        )}
      </svg>
      <span className="absolute font-mono text-[11px] text-ink-primary">
        {completedCount}/{totalCount}
      </span>
    </div>
  );
}

export function RecommendedNextCue() {
  return (
    <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-ink-primary">
      <ArrowRight className="h-3 w-3 text-ink-primary" aria-hidden="true" />
      <span>Recommended next</span>
    </p>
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
      className="font-mono"
    >
      <RotateCcw className="h-3 w-3 text-ink-secondary" />
      {count} prior
    </Badge>
  );
}
