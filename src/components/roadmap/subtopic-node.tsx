"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { formatCount, formatTopicNumber } from "@/components/curriculum/curriculum-badges";
import {
  SUBTOPIC_NODE_HEIGHT,
  SUBTOPIC_NODE_WIDTH,
  type SubtopicFlowNode,
} from "@/lib/roadmap/layout";
import { cn } from "@/lib/utils";
import { PriorSolvesBadge } from "./roadmap-node-primitives";

export function SubtopicNode({ data, selected }: NodeProps<SubtopicFlowNode>) {
  const { step, parentNodeId, isMultiStep, traceState } = data;
  const completedCount = 0;
  const formattedOrder = formatTopicNumber(step.order);

  const isActive = traceState === "active";
  const isSibling = traceState === "sibling";
  const isDimmed = traceState === "dimmed";
  const isSelectedIdle = selected && traceState === "idle";
  const isHighlighted = isActive || isSelectedIdle;

  const hasIncomingInternalEdge = isMultiStep && step.order > 1;
  const hasOutgoingInternalEdge = isMultiStep && step.order < step.totalSteps;

  const branchHandleClassName = cn(
    "!h-2 !w-2 !border !transition-colors !duration-150 motion-reduce:!transition-none",
    isHighlighted || isSibling
      ? "!border-ink-primary !bg-ink-primary"
      : isDimmed
        ? "!border-neutral-800 !bg-neutral-950"
        : "!border-neutral-600 !bg-neutral-900",
  );

  const internalHandleClassName = cn(
    "!h-1.5 !w-1.5 !border !transition-colors !duration-150 motion-reduce:!transition-none",
    isHighlighted || isSibling
      ? "!border-ink-primary !bg-ink-primary"
      : isDimmed
        ? "!border-neutral-800 !bg-neutral-950"
        : "!border-neutral-500 !bg-neutral-900",
  );

  return (
    <div className="relative">
      {isMultiStep && step.order === 1 && (
        <div
          data-testid={`internal-path-label-${parentNodeId}`}
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute -top-6 left-0 flex items-center gap-1.5 whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.12em] transition-opacity duration-150 motion-reduce:transition-none",
            isDimmed ? "text-neutral-600 opacity-50" : "text-ink-secondary",
          )}
        >
          <span>Internal study path</span>
          <span aria-hidden="true">·</span>
          <span className="normal-case tracking-normal text-neutral-500">
            Suggested order, non-blocking
          </span>
        </div>
      )}

      <Handle
        id="branch-in"
        type="target"
        position={Position.Left}
        isConnectable={false}
        className={branchHandleClassName}
      />
      <Handle
        id="study-in"
        type="target"
        position={Position.Top}
        isConnectable={false}
        className={cn(
          internalHandleClassName,
          !hasIncomingInternalEdge && "pointer-events-none !opacity-0",
        )}
      />
      <Handle
        id="study-out"
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className={cn(
          internalHandleClassName,
          !hasOutgoingInternalEdge && "pointer-events-none !opacity-0",
        )}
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
        style={{ width: SUBTOPIC_NODE_WIDTH, height: SUBTOPIC_NODE_HEIGHT }}
        className={cn(
          "relative flex cursor-pointer flex-col justify-between rounded-lg border bg-[#0E0E0E] px-3 py-2.5 text-left transition-[border-color,opacity,box-shadow] duration-150 motion-reduce:transition-none",
          isHighlighted
            ? "border-ink-primary/85 shadow-[0_0_0_1px_rgba(250,250,250,0.4),0_10px_24px_rgba(0,0,0,0.6)]"
            : isSibling
              ? "border-neutral-500/90 shadow-[0_6px_18px_rgba(0,0,0,0.5)]"
              : isDimmed
                ? "border-neutral-800/60 opacity-35"
                : "border-neutral-800 hover:border-neutral-600",
        )}
      >
        <div className="flex items-center justify-between gap-2 text-[11px] text-ink-secondary">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="inline-flex h-4 min-w-5 shrink-0 items-center justify-center rounded border border-neutral-700/90 bg-canvas px-1 font-mono text-[10px] text-ink-primary">
              {formattedOrder}
            </span>
            <span className="truncate font-mono text-ink-secondary">
              {step.practiceRangeLabel}
            </span>
          </div>
          <span className="shrink-0 font-mono text-[11px] text-ink-primary/90">
            {completedCount}/{step.questionCount}
          </span>
        </div>

        <h3 className="mt-1 line-clamp-2 text-[13px] leading-snug font-medium text-ink-primary">
          {step.title}
        </h3>

        <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-neutral-800/70 pt-1.5 text-[11px] text-ink-secondary">
          <span className="font-mono">{formatCount(step.questionCount, "problem")}</span>
          {step.priorReviewCount > 0 ? (
            <PriorSolvesBadge count={step.priorReviewCount} />
          ) : isMultiStep ? (
            <span className="font-mono text-[10px] text-neutral-500">
              {step.order}/{step.totalSteps}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
