"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  TOPIC_NODE_HEIGHT,
  TOPIC_NODE_WIDTH,
  type TopicFlowNode,
} from "@/lib/roadmap/layout";
import { cn } from "@/lib/utils";

const RING_RADIUS = 18;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function TopicNode({ data, selected }: NodeProps<TopicFlowNode>) {
  const { topic, isRecommended, traceState, prerequisiteDepth } = data;
  const completedCount = 0;
  const progressRatio = topic.questionCount > 0 ? completedCount / topic.questionCount : 0;
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progressRatio);
  const formattedNumber = String(topic.number).padStart(2, "0");
  const problemLabel = topic.questionCount === 1 ? "problem" : "problems";
  const subtopicLabel = topic.subtopics.length === 1 ? "subtopic" : "subtopics";
  const isTraceActive = traceState === "active";
  const isPrerequisite = traceState === "prerequisite";
  const isDimmed = traceState === "dimmed";
  const isSelectedIdle = selected && traceState === "idle";
  const isActiveHighlight = isTraceActive || isSelectedIdle;
  const isHighlightedHandle = isActiveHighlight || isPrerequisite;
  const handleClassName = cn(
    "!h-2 !w-2 !border !transition-colors !duration-150 motion-reduce:!transition-none",
    isHighlightedHandle
      ? "!border-ink-primary !bg-ink-primary"
      : isDimmed
        ? "!border-neutral-800 !bg-neutral-950"
        : "!border-neutral-600 !bg-neutral-900",
  );

  return (
    <div className="relative">
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={false}
        className={handleClassName}
      />
      <Handle
        type="source"
        position={Position.Right}
        isConnectable={false}
        className={handleClassName}
      />

      {(isActiveHighlight || (isRecommended && !isDimmed)) && (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute -inset-6 rounded-3xl transition-opacity duration-200 motion-reduce:transition-none",
            isActiveHighlight
              ? "bg-[radial-gradient(circle_at_center,rgba(250,250,250,0.16),rgba(250,250,250,0.04)_48%,transparent_72%)] opacity-100"
              : "bg-[radial-gradient(circle_at_center,rgba(250,250,250,0.14),rgba(250,250,250,0.04)_48%,transparent_72%)] opacity-95",
          )}
        />
      )}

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
            {isRecommended && (
              <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-ink-primary">
                <ArrowRight className="h-3 w-3 text-ink-primary" aria-hidden="true" />
                <span>Recommended next</span>
              </p>
            )}
          </div>

          <div
            className="relative flex h-11 w-11 shrink-0 items-center justify-center"
            aria-label={`${completedCount} of ${topic.questionCount} solved`}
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
              {completedCount}/{topic.questionCount}
            </span>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-neutral-800/80 pt-2.5 text-xs text-ink-secondary">
          <span className="font-mono">
            {topic.questionCount} {problemLabel} · {topic.subtopics.length} {subtopicLabel}
          </span>
          {topic.priorReviewCount > 0 && (
            <Badge
              variant="dashed"
              title="Prior solves awaiting assessment"
              aria-label={`${topic.priorReviewCount} prior solves awaiting assessment`}
              className="font-mono"
            >
              <RotateCcw className="h-3 w-3 text-ink-secondary" />
              {topic.priorReviewCount} prior
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
}
