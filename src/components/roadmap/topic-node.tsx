"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { formatCount, formatTopicNumber } from "@/components/curriculum/curriculum-badges";
import {
  TOPIC_NODE_HEIGHT,
  TOPIC_NODE_WIDTH,
  type TopicFlowNode,
} from "@/lib/roadmap/layout";
import { cn } from "@/lib/utils";
import { useRoadmapInteraction } from "./roadmap-interaction-context";
import {
  BranchExpandToggle,
  BranchOutHandle,
  buildRoadmapNodeProgress,
  DueReviewsIndicator,
  formatProgressRingAriaLabel,
  NodeStatusBadge,
  PriorSolvesBadge,
  RecommendedNextCue,
  RoadmapNodeHalo,
  getRoadmapHandleClassName,
  RoadmapProgressBars,
  RoadmapProgressRing,
  useSemanticZoomScale,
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
  const zoomScale = useSemanticZoomScale();
  const isDetailScale = zoomScale === "detail";

  const { attemptedCount, independentCount, visualState } = buildRoadmapNodeProgress(
    topic.questionCount,
    isRecommended,
    data.counts,
  );
  const ringAriaLabel = formatProgressRingAriaLabel(
    attemptedCount,
    topic.questionCount,
    independentCount,
  );

  const formattedNumber = formatTopicNumber(topic.number);
  const isTraceActive = traceState === "active";
  const isPrerequisite = traceState === "prerequisite";
  const isDimmed = traceState === "dimmed";
  const isSelectedIdle = selected && traceState === "idle";
  const isActiveHighlight = isTraceActive || isSelectedIdle;
  const isHighlightedHandle = isActiveHighlight || isPrerequisite;

  return (
    <div className="relative">
      {data.ports.map(port => (
        <Handle
          key={port.id}
          id={port.id}
          type={port.outgoing ? "source" : "target"}
          position={port.outgoing ? Position.Right : Position.Left}
          style={{ top: port.top }}
          isConnectable={false}
          className={getRoadmapHandleClassName(isHighlightedHandle, isDimmed)}
        />
      ))}
      <BranchOutHandle
        isExpanded={isExpanded}
        isHighlighted={isActiveHighlight}
        isDimmed={isDimmed}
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
        data-zoom-scale={zoomScale}
        data-visual-status={visualState.status}
        data-completion-pulse={data.pulseComplete ? "true" : undefined}
        style={{ width: TOPIC_NODE_WIDTH, height: TOPIC_NODE_HEIGHT }}
        className={cn(
          "relative flex cursor-pointer flex-col justify-between rounded-xl border bg-surface text-left transition-[border-color,opacity,box-shadow] duration-150 motion-reduce:transition-none",
          isDetailScale ? "p-3" : "p-4",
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
        {isDetailScale ? (
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-ink-secondary">
                <span className="font-mono text-ink-primary/80">{formattedNumber}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{topic.region}</span>
              </div>
              <h2 className="mt-0.5 line-clamp-2 text-[15px] leading-tight font-semibold tracking-tight text-ink-primary">
                {topic.title}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <NodeStatusBadge
                  testId={`topic-status-badge-${topic.id}`}
                  visualState={visualState}
                />
                <DueReviewsIndicator visualState={visualState} />
              </div>
              {isRecommended && (
                <RecommendedNextCue practiceNumber={data.nextPracticeNumber} />
              )}
            </div>

            <RoadmapProgressRing
              completedCount={attemptedCount}
              totalCount={topic.questionCount}
              visualState={visualState}
              size="detail"
              showCount
              animateEntry={data.animateRingEntry}
              ariaLabel={ringAriaLabel}
            />
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-ink-secondary">
                  {formattedNumber}
                </span>
                <DueReviewsIndicator visualState={visualState} compact />
              </div>
              <h2 className="mt-1.5 line-clamp-2 text-lg leading-tight font-semibold tracking-tight text-ink-primary">
                {topic.title}
              </h2>
            </div>

            <RoadmapProgressRing
              completedCount={attemptedCount}
              totalCount={topic.questionCount}
              visualState={visualState}
              size="overview"
              showCount={false}
              animateEntry={data.animateRingEntry}
              ariaLabel={ringAriaLabel}
            />
          </div>
        )}

        <div
          className={cn(
            isDetailScale ? "space-y-1.5 border-t border-neutral-800/80 pt-1.5" : "pt-2",
          )}
        >
          {isDetailScale && (
            <>
              <RoadmapProgressBars
                testId={`topic-progress-bars-${topic.id}`}
                attemptedCount={attemptedCount}
                independentCount={independentCount}
                totalCount={topic.questionCount}
                visualState={visualState}
              />

              <div
                data-testid={`topic-detail-counts-${topic.id}`}
                className="flex items-center justify-between text-xs text-ink-secondary"
              >
                <span className="font-mono">
                  {formatCount(topic.questionCount, "problem")} ·{" "}
                  {formatCount(topic.subtopics.length, "subtopic")}
                </span>
                <PriorSolvesBadge count={topic.priorReviewCount} />
              </div>
            </>
          )}

          <BranchExpandToggle
            testId={`topic-expand-toggle-${topic.id}`}
            anchorNodeId={topic.id}
            ariaLabel={`${isExpanded ? "Collapse" : "Expand"} ${topic.title} subtopics`}
            isExpanded={isExpanded}
            hasInternalStudyPath={hasInternalStudyPath}
            subtopicCount={topic.subtopics.length}
            compact={!isDetailScale}
            onToggle={() => onToggleExpandTopic(topic.id, topic.id)}
          />
        </div>
      </div>
    </div>
  );
}
