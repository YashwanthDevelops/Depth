"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Check } from "lucide-react";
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
  const isCompleted =
    visualState.status === "covered" || visualState.status === "mastered";
  const coveragePct = visualState.coverageRatio * 100;
  const independentPct = visualState.independentRatio * 100;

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
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 flex-1 text-[12px] leading-[1.25] font-medium text-ink-primary">
            {step.title}
          </h3>
          {isRecommended && (
            <TopicNextBadge
              testId={`subtopic-next-badge-${step.id}`}
              className="mt-0.5"
            />
          )}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 font-mono text-[10px] leading-none">
            <span
              data-testid={`subtopic-fraction-${step.id}`}
              className={cn(
                "inline-flex items-center gap-1",
                isCompleted ? "text-success" : "text-ink-secondary",
              )}
            >
              {isCompleted && <Check className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />}
              <span>
                {attemptedCount}/{step.questionCount}
              </span>
            </span>
          </div>

          <div
            data-testid={`subtopic-progress-bars-${step.id}`}
            role="progressbar"
            aria-label={`Progress: ${attemptedCount} of ${step.questionCount} covered, ${independentCount} of ${step.questionCount} independent`}
            aria-valuemin={0}
            aria-valuemax={step.questionCount}
            aria-valuenow={attemptedCount}
            className="relative h-1 w-full overflow-hidden rounded-full bg-border"
          >
            <div
              className={cn(
                "absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-200 ease-out motion-reduce:transition-none",
                isCompleted ? "bg-success" : "bg-accent",
              )}
              style={{ width: `${coveragePct}%` }}
            />
            {!isCompleted && independentCount > 0 && (
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-success transition-[width] duration-200 ease-out motion-reduce:transition-none"
                style={{ width: `${independentPct}%` }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
