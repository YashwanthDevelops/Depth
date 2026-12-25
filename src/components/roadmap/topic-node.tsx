"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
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
  formatProgressRingAriaLabel,
  getRoadmapHandleClassName,
  RoadmapNodeHalo,
  RoadmapProgressBars,
  RoadmapProgressRing,
  TopicNextBadge,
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

  const isTraceActive = traceState === "active";
  const isPrerequisite = traceState === "prerequisite";
  const isDimmed = traceState === "dimmed";
  const isSelectedIdle = selected && traceState === "idle";
  const isActiveHighlight = isTraceActive || isSelectedIdle;
  const isHighlightedHandle = isActiveHighlight || isPrerequisite;

  return (
    <div className="relative">
      {data.ports.map((port) => (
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
        style={{ width: TOPIC_NODE_WIDTH, minHeight: TOPIC_NODE_HEIGHT }}
        className={cn(
          "relative flex cursor-pointer flex-col justify-between rounded-card border bg-surface px-3 py-2 text-left transition-[background-color,border-color,opacity,box-shadow] duration-200 ease-out motion-reduce:transition-none",
          selected && !isDimmed
            ? "border-accent shadow-[0_0_0_1px_#7FA2D6,0_10px_24px_rgba(0,0,0,0.48)]"
            : isTraceActive
              ? "border-accent shadow-[0_0_0_1px_rgba(127,162,214,0.45),0_10px_24px_rgba(0,0,0,0.48)]"
              : isPrerequisite
                ? prerequisiteDepth === "direct"
                  ? "border-accent/70 shadow-[0_0_0_1px_rgba(127,162,214,0.28),0_8px_20px_rgba(0,0,0,0.42)]"
                  : "border-[#4B586E] shadow-[0_0_0_1px_rgba(146,156,171,0.18),0_8px_18px_rgba(0,0,0,0.38)]"
                : isDimmed
                  ? selected
                    ? "border-dashed border-accent/45 opacity-45"
                    : "border-border/70 opacity-35"
                  : isRecommended
                    ? "border-accent/45 shadow-[0_0_18px_rgba(127,162,214,0.08)] hover:border-accent hover:bg-surface-elevated"
                    : "border-border hover:border-[#3A4556] hover:bg-surface-elevated",
        )}
      >
        <div className="absolute top-2 right-2 z-10">
          <BranchExpandToggle
            testId={`topic-expand-toggle-${topic.id}`}
            anchorNodeId={topic.id}
            ariaLabel={`${isExpanded ? "Collapse" : "Expand"} ${topic.title} subtopics`}
            isExpanded={isExpanded}
            hasInternalStudyPath={hasInternalStudyPath}
            subtopicCount={topic.subtopics.length}
            iconOnly
            onToggle={() => onToggleExpandTopic(topic.id, topic.id)}
          />
        </div>

        {isDetailScale ? (
          <>
            <div className="pr-6">
              {isRecommended && (
                <TopicNextBadge
                  testId={`topic-next-badge-${topic.id}`}
                  className="mb-1"
                />
              )}
              <h2 className="text-[13px] leading-[1.25] font-semibold tracking-tight text-ink-primary">
                {topic.title}
              </h2>
            </div>

            <div className="mt-2">
              <RoadmapProgressBars
                variant="topic"
                testId={`topic-progress-bars-${topic.id}`}
                attemptedCount={attemptedCount}
                independentCount={independentCount}
                totalCount={topic.questionCount}
                visualState={visualState}
              />
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-between gap-2 pt-3">
            <div className="flex min-w-0 flex-1 flex-col justify-center">
              {isRecommended && (
                <TopicNextBadge
                  testId={`topic-next-badge-${topic.id}`}
                  className="mb-1 self-start"
                />
              )}
              <h2 className="text-[13px] leading-[1.25] font-semibold tracking-tight text-ink-primary">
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
      </div>
    </div>
  );
}
