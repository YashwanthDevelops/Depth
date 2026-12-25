"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { formatCount, formatTopicNumber } from "@/components/curriculum/curriculum-badges";
import {
  ROADMAP_HANDLE_IDS,
  SUBTOPIC_NODE_HEIGHT,
  SUBTOPIC_NODE_WIDTH,
  type SubtopicFlowNode,
} from "@/lib/roadmap/layout";
import { cn } from "@/lib/utils";
import {
  buildRoadmapNodeProgress,
  DueReviewsIndicator,
  formatProgressRingAriaLabel,
  getRoadmapHandleClassName,
  NodeStatusBadge,
  PriorSolvesBadge,
  RoadmapNodeHalo,
  RoadmapProgressBars,
  RoadmapProgressRing,
  useSemanticZoomScale,
} from "./roadmap-node-primitives";

export function SubtopicNode({ data, selected }: NodeProps<SubtopicFlowNode>) {
  const { step, parentNodeId, isMultiStep, traceState } = data;
  const zoomScale = useSemanticZoomScale();
  const isDetailScale = zoomScale === "detail";

  const { attemptedCount, independentCount, visualState } = buildRoadmapNodeProgress(
    step.questionCount,
    false,
    data.counts,
  );
  const ringAriaLabel = formatProgressRingAriaLabel(
    attemptedCount,
    step.questionCount,
    independentCount,
  );

  const formattedOrder = formatTopicNumber(step.order);

  const isActive = traceState === "active";
  const isSibling = traceState === "sibling";
  const isDimmed = traceState === "dimmed";
  const isSelectedIdle = selected && traceState === "idle";
  const isHighlighted = isActive || isSelectedIdle;

  const hasIncomingInternalEdge = isMultiStep && step.order > 1;
  const hasOutgoingInternalEdge = isMultiStep && step.order < step.totalSteps;

  const branchHandleClassName = getRoadmapHandleClassName(
    isHighlighted || isSibling,
    isDimmed,
    "md",
  );
  const internalHandleClassName = getRoadmapHandleClassName(
    isHighlighted || isSibling,
    isDimmed,
    "sm",
  );

  return (
    <div className="relative">
      {isMultiStep && step.order === 1 && (
        <div
          data-testid={`internal-path-label-${parentNodeId}`}
          aria-hidden="true"
          style={{ maxWidth: SUBTOPIC_NODE_WIDTH }}
          className={cn(
            "pointer-events-none absolute -top-6 left-0 flex items-center gap-1.5 truncate text-[10px] font-medium uppercase tracking-[0.11em] transition-opacity duration-200 motion-reduce:transition-none",
            isDimmed ? "text-ink-secondary/45 opacity-50" : "text-ink-secondary",
          )}
        >
          <span>Study path</span>
          <span aria-hidden="true">·</span>
          <span className="truncate normal-case tracking-normal text-ink-secondary/80">
            Non-blocking order
          </span>
        </div>
      )}

      <Handle
        id={ROADMAP_HANDLE_IDS.branchIn}
        type="target"
        position={Position.Left}
        isConnectable={false}
        className={branchHandleClassName}
      />
      <Handle
        id={ROADMAP_HANDLE_IDS.studyIn}
        type="target"
        position={Position.Top}
        isConnectable={false}
        className={cn(
          internalHandleClassName,
          !hasIncomingInternalEdge && "pointer-events-none !opacity-0",
        )}
      />
      <Handle
        id={ROADMAP_HANDLE_IDS.studyOut}
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className={cn(
          internalHandleClassName,
          !hasOutgoingInternalEdge && "pointer-events-none !opacity-0",
        )}
      />
      <RoadmapNodeHalo
        isActive={isHighlighted}
        isRecommended={false}
        isDimmed={isDimmed}
      />

      <div
        data-testid={`subtopic-node-${step.id}`}
        data-subtopic-id={step.subtopicId}
        data-topic-id={step.topicId}
        data-parent-node-id={parentNodeId}
        data-subtopic-order={step.order}
        data-subtopic-total={step.totalSteps}
        data-multi-step={isMultiStep ? "true" : "false"}
        data-selected={selected ? "true" : "false"}
        data-trace-state={traceState}
        data-zoom-scale={zoomScale}
        data-visual-status={visualState.status}
        data-completion-pulse={data.pulseComplete ? "true" : undefined}
        style={{ width: SUBTOPIC_NODE_WIDTH, height: SUBTOPIC_NODE_HEIGHT }}
        className={cn(
          "relative flex cursor-pointer flex-col justify-between rounded-card border bg-surface px-3 py-2 text-left transition-[background-color,border-color,opacity,box-shadow] duration-200 ease-out motion-reduce:transition-none",
          isHighlighted
            ? "border-accent shadow-[0_0_0_1px_rgba(127,162,214,0.42),0_10px_24px_rgba(0,0,0,0.48)]"
            : isSibling
              ? "border-[#4B586E] shadow-[0_6px_18px_rgba(0,0,0,0.42)]"
              : isDimmed
                ? "border-border/60 opacity-35"
                : "border-border hover:border-[#3A4556] hover:bg-surface-elevated",
        )}
      >
        {isDetailScale ? (
          <>
            <div className="flex items-center justify-between gap-2 text-[11px] text-ink-secondary">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="inline-flex h-4 min-w-5 shrink-0 items-center justify-center rounded-[4px] border border-border bg-sidebar px-1 font-mono text-[10px] text-ink-primary">
                  {formattedOrder}
                </span>
                <span className="truncate font-mono text-ink-secondary">
                  {step.practiceRangeLabel}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <NodeStatusBadge
                  testId={`subtopic-status-badge-${step.id}`}
                  visualState={visualState}
                  compact
                />
                <DueReviewsIndicator visualState={visualState} compact />
              </div>
            </div>

            <h3 className="mt-0.5 line-clamp-2 text-[13px] leading-snug font-medium text-ink-primary">
              {step.title}
            </h3>

            <div className="space-y-1.5">
              <RoadmapProgressBars
                testId={`subtopic-progress-bars-${step.id}`}
                attemptedCount={attemptedCount}
                independentCount={independentCount}
                totalCount={step.questionCount}
                visualState={visualState}
                compact
              />

              <div className="flex items-center justify-between gap-1.5 text-[11px] text-ink-secondary">
                <span className="min-w-0 truncate whitespace-nowrap font-mono text-[10px]">
                  {formatCount(step.questionCount, "problem")} · Cov {attemptedCount} · Ind {independentCount}
                </span>
                {step.priorReviewCount > 0 ? (
                  <PriorSolvesBadge count={step.priorReviewCount} />
                ) : isMultiStep ? (
                  <span className="shrink-0 font-mono text-[10px] text-ink-secondary/80">
                    {step.order}/{step.totalSteps}
                  </span>
                ) : null}
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-[4px] border border-border bg-sidebar px-1 font-mono text-[10px] text-ink-primary">
                  {formattedOrder}
                </span>
                <DueReviewsIndicator visualState={visualState} compact />
              </div>
              <h3 className="mt-1.5 line-clamp-2 text-sm leading-snug font-semibold text-ink-primary">
                {step.title}
              </h3>
            </div>

            <RoadmapProgressRing
              completedCount={attemptedCount}
              totalCount={step.questionCount}
              visualState={visualState}
              size="mini"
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
