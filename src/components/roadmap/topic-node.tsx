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
  getRoadmapCardStateClassName,
  getRoadmapHandleClassName,
  OverviewProgressRing,
  RoadmapNodeHalo,
  RoadmapProgressBars,
  TopicNextBadge,
  useSemanticZoomScale,
} from "./roadmap-node-primitives";

export function TopicNode({ data, selected }: NodeProps<TopicFlowNode>) {
  const {
    topic,
    isRecommended,
    isExpanded,
    traceState,
    prerequisiteDepth,
    expansionRole = null,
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
  const isExpansionMuted = traceState === "idle" && expansionRole === "unrelated";
  const isExpansionPrerequisite =
    traceState === "idle" && expansionRole === "direct-prerequisite";
  const isSelectedIdle = selected && traceState === "idle";
  const isActiveHighlight = isTraceActive || isSelectedIdle || (traceState === "idle" && isExpanded);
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
          className={getRoadmapHandleClassName(isHighlightedHandle, isDimmed || isExpansionMuted)}
        />
      ))}
      <BranchOutHandle
        isExpanded={isExpanded}
        isHighlighted={isActiveHighlight}
        isDimmed={isDimmed}
      />
      <RoadmapNodeHalo
        isActive={isActiveHighlight}
        isRecommended={false}
        isDimmed={isDimmed}
      />

      <div
        data-testid={`topic-node-${topic.id}`}
        data-recommended={isRecommended ? "true" : "false"}
        data-expanded={isExpanded ? "true" : "false"}
        data-selected={selected ? "true" : "false"}
        data-trace-state={traceState}
        data-expansion-role={expansionRole ?? undefined}
        data-expansion-muted={isExpansionMuted ? "true" : "false"}
        data-prerequisite-depth={prerequisiteDepth ?? undefined}
        data-region={topic.region}
        data-zoom-scale={zoomScale}
        data-visual-status={visualState.status}
        data-due-count={data.counts?.dueCount ?? 0}
        data-completion-pulse={data.pulseComplete ? "true" : undefined}
        style={{ width: TOPIC_NODE_WIDTH, minHeight: TOPIC_NODE_HEIGHT }}
        className={cn(
          "relative flex cursor-pointer flex-col justify-between rounded-card border bg-surface px-3 py-2 text-left transition-[background-color,border-color,opacity,box-shadow] duration-200 ease-out motion-reduce:transition-none",
          getRoadmapCardStateClassName({
            selected: Boolean(selected),
            isTraceActive,
            isDirectRelated: isPrerequisite && prerequisiteDepth === "direct",
            isIndirectRelated: isPrerequisite && prerequisiteDepth !== "direct",
            isDimmed,
            isExpansionMuted,
            isExpansionPrerequisite,
          }),
        )}
      >
        <div className="absolute top-2 right-2 z-10">
          <BranchExpandToggle
            testId={`topic-expand-toggle-${topic.id}`}
            anchorNodeId={topic.id}
            ariaLabel={`${isExpanded ? "Collapse" : "Expand"} ${topic.title} subtopics`}
            isExpanded={isExpanded}
            subtopicCount={topic.subtopics.length}
            onToggle={() => onToggleExpandTopic(topic.id, topic.id)}
          />
        </div>

        {isDetailScale ? (
          <>
            <div className="pr-6">
              <div className="flex flex-wrap items-center gap-1">
                {isRecommended && (
                  <TopicNextBadge
                    testId={`topic-next-badge-${topic.id}`}
                    className="mb-1"
                  />
                )}
                {(data.counts?.dueCount ?? 0) > 0 && (
                  <span
                    data-testid={`topic-due-badge-${topic.id}`}
                    className="mb-1 inline-flex items-center rounded border border-ink-primary/50 bg-canvas px-1.5 py-0.5 font-mono text-[9px] font-medium text-ink-primary"
                  >
                    {data.counts?.dueCount} due
                  </span>
                )}
              </div>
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
              <div className="flex flex-wrap items-center gap-1">
                {isRecommended && (
                  <TopicNextBadge
                    testId={`topic-next-badge-${topic.id}`}
                    className="mb-1 self-start"
                  />
                )}
                {(data.counts?.dueCount ?? 0) > 0 && (
                  <span
                    data-testid={`topic-due-badge-${topic.id}`}
                    className="mb-1 inline-flex items-center rounded border border-ink-primary/50 bg-canvas px-1.5 py-0.5 font-mono text-[9px] font-medium text-ink-primary"
                  >
                    {data.counts?.dueCount} due
                  </span>
                )}
              </div>
              <h2 className="text-[14px] leading-[1.2] font-semibold tracking-tight text-ink-primary">
                {topic.title}
              </h2>
            </div>

            <OverviewProgressRing
              completedCount={attemptedCount}
              totalCount={topic.questionCount}
              visualState={visualState}
              animateEntry={data.animateRingEntry}
              ariaLabel={ringAriaLabel}
              labelTestId={`topic-overview-progress-${topic.id}`}
            />
          </div>
        )}
      </div>
    </div>
  );
}
