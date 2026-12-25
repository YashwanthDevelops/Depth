"use client";

import type { KeyboardEvent, MouseEvent } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { ChevronDown, ChevronUp, Layers, ListTree } from "lucide-react";
import { formatCount, formatTopicNumber } from "@/components/curriculum/curriculum-badges";
import {
  TOPIC_NODE_HEIGHT,
  TOPIC_NODE_WIDTH,
  type TopicFlowNode,
} from "@/lib/roadmap/layout";
import { cn } from "@/lib/utils";
import { useRoadmapInteraction } from "./roadmap-interaction-context";
import {
  PriorSolvesBadge,
  RecommendedNextCue,
  RoadmapNodeHalo,
  RoadmapNodeHandles,
  RoadmapProgressRing,
} from "./roadmap-node-primitives";

export function TopicNode({ data, selected }: NodeProps<TopicFlowNode>) {
  const {
    topic,
    isRecommended,
    isExpanded,
    hasInternalStudyPath,
    traceState,
    prerequisiteDepth,
  } = data;
  const { onToggleExpandTopic } = useRoadmapInteraction();

  const completedCount = 0;
  const formattedNumber = formatTopicNumber(topic.number);
  const isTraceActive = traceState === "active";
  const isPrerequisite = traceState === "prerequisite";
  const isDimmed = traceState === "dimmed";
  const isSelectedIdle = selected && traceState === "idle";
  const isActiveHighlight = isTraceActive || isSelectedIdle;
  const isHighlightedHandle = isActiveHighlight || isPrerequisite;

  const handleToggleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onToggleExpandTopic(topic.id, topic.id);
  };

  const handleToggleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.stopPropagation();
    }
  };

  const toggleActionLabel = isExpanded
    ? hasInternalStudyPath
      ? "Collapse path"
      : "Collapse subtopic"
    : hasInternalStudyPath
      ? `Explore path (${topic.subtopics.length})`
      : "Inspect subtopic";

  return (
    <div className="relative">
      <RoadmapNodeHandles isHighlighted={isHighlightedHandle} isDimmed={isDimmed} />
      <Handle
        id="branch-out"
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        style={{ left: 12 }}
        className={cn(
          "!h-2 !w-2 !border !transition-colors !duration-150 motion-reduce:!transition-none",
          !isExpanded && "pointer-events-none !opacity-0",
          isActiveHighlight
            ? "!border-ink-primary !bg-ink-primary"
            : isDimmed
              ? "!border-neutral-800 !bg-neutral-950"
              : "!border-neutral-600 !bg-neutral-900",
        )}
      />
      <RoadmapNodeHalo
        isActive={isActiveHighlight}
        isRecommended={isRecommended}
        isDimmed={isDimmed}
      />

      <div
        data-testid={`topic-node-${topic.id}`}
        data-recommended={isRecommended ? "true" : "false"}
        data-expanded={isExpanded ? "true" : "false"}
        data-selected={selected ? "true" : "false"}
        data-trace-state={traceState}
        data-prerequisite-depth={prerequisiteDepth ?? undefined}
        data-region={topic.region}
        style={{ width: TOPIC_NODE_WIDTH, height: TOPIC_NODE_HEIGHT }}
        className={cn(
          "relative flex cursor-pointer flex-col justify-between rounded-xl border bg-surface p-4 text-left transition-[border-color,opacity,box-shadow] duration-150 motion-reduce:transition-none",
          isActiveHighlight
            ? "border-ink-primary/85 shadow-[0_0_0_1px_rgba(250,250,250,0.45),0_12px_32px_rgba(0,0,0,0.65)]"
            : isPrerequisite
              ? prerequisiteDepth === "direct"
                ? "border-ink-primary/75 shadow-[0_0_0_1px_rgba(250,250,250,0.28),0_10px_28px_rgba(0,0,0,0.6)]"
                : "border-neutral-400/80 shadow-[0_0_0_1px_rgba(212,212,212,0.18),0_8px_24px_rgba(0,0,0,0.55)]"
              : isDimmed
                ? selected
                  ? "border-dashed border-neutral-600 opacity-45"
                  : "border-neutral-800/70 opacity-35"
                : isRecommended
                  ? "border-ink-primary/65 shadow-[0_0_0_1px_rgba(250,250,250,0.28),0_0_28px_rgba(250,250,250,0.1),0_10px_28px_rgba(0,0,0,0.55)] hover:border-ink-primary/85"
                  : "border-neutral-800 hover:border-neutral-600",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-ink-secondary">
              <span className="font-mono text-ink-primary/80">{formattedNumber}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{topic.region}</span>
            </div>
            <h2 className="mt-1.5 text-base leading-snug font-semibold tracking-tight text-ink-primary">
              {topic.title}
            </h2>
            {isRecommended && <RecommendedNextCue />}
          </div>

          <RoadmapProgressRing
            completedCount={completedCount}
            totalCount={topic.questionCount}
            ariaLabel={`${completedCount} of ${topic.questionCount} solved`}
          />
        </div>

        <div className="mt-2 space-y-2 border-t border-neutral-800/80 pt-2">
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span className="font-mono">
              {formatCount(topic.questionCount, "problem")} ·{" "}
              {formatCount(topic.subtopics.length, "subtopic")}
            </span>
            <PriorSolvesBadge count={topic.priorReviewCount} />
          </div>

          <button
            type="button"
            data-testid={`topic-expand-toggle-${topic.id}`}
            data-expand-toggle-for={topic.id}
            aria-expanded={isExpanded}
            aria-label={`${isExpanded ? "Collapse" : "Expand"} ${topic.title} subtopics`}
            onClick={handleToggleClick}
            onKeyDown={handleToggleKeyDown}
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
              <span className="truncate">{toggleActionLabel}</span>
            </span>
            {isExpanded ? (
              <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
