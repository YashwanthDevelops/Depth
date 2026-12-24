"use client";

import type { NodeProps } from "@xyflow/react";
import { formatCount, formatTopicNumber } from "@/components/curriculum/curriculum-badges";
import {
  TOPIC_NODE_HEIGHT,
  TOPIC_NODE_WIDTH,
  type TopicFlowNode,
} from "@/lib/roadmap/layout";
import { cn } from "@/lib/utils";
import {
  PriorSolvesBadge,
  RecommendedNextCue,
  RoadmapNodeHalo,
  RoadmapNodeHandles,
  RoadmapProgressRing,
} from "./roadmap-node-primitives";

export function TopicNode({ data, selected }: NodeProps<TopicFlowNode>) {
  const { topic, isRecommended, traceState, prerequisiteDepth } = data;
  const completedCount = 0;
  const formattedNumber = formatTopicNumber(topic.number);
  const isTraceActive = traceState === "active";
  const isPrerequisite = traceState === "prerequisite";
  const isDimmed = traceState === "dimmed";
  const isSelectedIdle = selected && traceState === "idle";
  const isActiveHighlight = isTraceActive || isSelectedIdle;
  const isHighlightedHandle = isActiveHighlight || isPrerequisite;

  return (
    <div className="relative">
      <RoadmapNodeHandles isHighlighted={isHighlightedHandle} isDimmed={isDimmed} />
      <RoadmapNodeHalo
        isActive={isActiveHighlight}
        isRecommended={isRecommended}
        isDimmed={isDimmed}
      />

      <div
        data-testid={`topic-node-${topic.id}`}
        data-recommended={isRecommended ? "true" : "false"}
        data-selected={selected ? "true" : "false"}
        data-trace-state={traceState}
        data-prerequisite-depth={prerequisiteDepth ?? undefined}
        data-region={topic.region}
        style={{ width: TOPIC_NODE_WIDTH, minHeight: TOPIC_NODE_HEIGHT }}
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

        <div className="mt-3 flex items-center justify-between border-t border-neutral-800/80 pt-2.5 text-xs text-ink-secondary">
          <span className="font-mono">
            {formatCount(topic.questionCount, "problem")} ·{" "}
            {formatCount(topic.subtopics.length, "subtopic")}
          </span>
          <PriorSolvesBadge count={topic.priorReviewCount} />
        </div>
      </div>
    </div>
  );
}
