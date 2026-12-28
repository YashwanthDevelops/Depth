"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  ROADMAP_HANDLE_IDS,
  SUBTOPIC_NODE_HEIGHT,
  SUBTOPIC_NODE_WIDTH,
  type SubtopicFlowNode,
} from "@/lib/roadmap/layout";
import { cn } from "@/lib/utils";
import {
  buildRoadmapNodeProgress,
  getRoadmapHandleClassName,
  RoadmapNodeHalo,
  RoadmapProgressBars,
  TopicNextBadge,
  useSemanticZoomScale,
} from "./roadmap-node-primitives";

export function SubtopicNode({ data, selected }: NodeProps<SubtopicFlowNode>) {
  const { step, parentNodeId, isMultiStep, isRecommended = false, traceState } = data;
  const zoomScale = useSemanticZoomScale();

  const { attemptedCount, independentCount, visualState } = buildRoadmapNodeProgress(
    step.questionCount,
    isRecommended,
    data.counts,
  );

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
            "pointer-events-none absolute -top-5 left-0 flex items-center gap-1 truncate text-[10px] font-medium uppercase tracking-[0.1em] transition-opacity duration-200 motion-reduce:transition-none",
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
        data-recommended={isRecommended ? "true" : "false"}
        data-selected={selected ? "true" : "false"}
        data-trace-state={traceState}
        data-zoom-scale={zoomScale}
        data-visual-status={visualState.status}
        data-due-count={data.counts?.dueCount ?? 0}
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
        <div className="flex min-w-0 items-center justify-between gap-2">
          <h3
            title={step.title}
            className="min-w-0 flex-1 truncate text-[12px] leading-[1.25] font-medium text-ink-primary"
          >
            {step.title}
          </h3>
          {(data.counts?.dueCount ?? 0) > 0 && (
            <span
              data-testid={`subtopic-due-badge-${step.id}`}
              className="shrink-0 rounded border border-ink-primary/50 bg-canvas px-1 py-0.5 font-mono text-[9px] font-medium text-ink-primary"
            >
              {data.counts?.dueCount} due
            </span>
          )}
          {isRecommended && (
            <TopicNextBadge
              testId={`subtopic-next-badge-${step.id}`}
            />
          )}
        </div>

        <RoadmapProgressBars
          variant="subtopic"
          testId={`subtopic-progress-bars-${step.id}`}
          fractionTestId={`subtopic-fraction-${step.id}`}
          attemptedCount={attemptedCount}
          independentCount={independentCount}
          totalCount={step.questionCount}
          visualState={visualState}
        />
      </div>
    </div>
  );
}
