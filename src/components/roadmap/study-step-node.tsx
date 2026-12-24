"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { ArrowRight, CornerUpLeft, GitBranch, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  STUDY_STEP_NODE_HEIGHT,
  STUDY_STEP_NODE_WIDTH,
  type StudyStepFlowNode,
} from "@/lib/roadmap/layout";
import { cn } from "@/lib/utils";

const RING_RADIUS = 18;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function StudyStepNode({
  data,
  selected,
  sourcePosition = Position.Right,
  targetPosition = Position.Left,
}: NodeProps<StudyStepFlowNode>) {
  const { step, isRecommended, traceState, dependencyLabels } = data;
  const completedCount = 0;
  const progressRatio = step.questionCount > 0 ? completedCount / step.questionCount : 0;
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progressRatio);

  const formattedStep = String(step.stepNumber).padStart(2, "0");
  const formattedTopic = String(step.topic.number).padStart(2, "0");
  const rangeLabel =
    step.startPracticeNumber === step.endPracticeNumber
      ? `#${step.startPracticeNumber}`
      : `#${step.startPracticeNumber}–#${step.endPracticeNumber}`;
  const problemLabel = step.questionCount === 1 ? "problem" : "problems";

  const isTraceActive = traceState === "active";
  const isNeighbor = traceState === "neighbor";
  const isDimmed = traceState === "dimmed";
  const isSelectedIdle = selected && traceState === "idle";
  const isActiveHighlight = isTraceActive || isSelectedIdle;
  const isHighlightedHandle = isActiveHighlight || isNeighbor;

  const handleClassName = cn(
    "!h-2 !w-2 !border !transition-colors !duration-150 motion-reduce:!transition-none",
    isHighlightedHandle
      ? "!border-ink-primary !bg-ink-primary"
      : isDimmed
        ? "!border-neutral-800 !bg-neutral-950"
        : "!border-neutral-600 !bg-neutral-900",
  );

  const dependencySuffix =
    dependencyLabels.length > 0 ? ` · ${dependencyLabels.join(", ")}` : "";

  return (
    <div className="relative">
      <Handle
        type="target"
        position={targetPosition}
        isConnectable={false}
        className={handleClassName}
      />
      <Handle
        type="source"
        position={sourcePosition}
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
        data-testid={`study-step-node-${step.stepNumber}`}
        data-step-id={step.id}
        data-topic-id={step.topicId}
        data-step-number={step.stepNumber}
        data-practice-range={`${step.startPracticeNumber}-${step.endPracticeNumber}`}
        data-return-visit={step.isReturnVisit ? "true" : "false"}
        data-recommended={isRecommended ? "true" : "false"}
        data-selected={selected ? "true" : "false"}
        data-trace-state={traceState}
        data-region={step.topic.region}
        style={{ width: STUDY_STEP_NODE_WIDTH, minHeight: STUDY_STEP_NODE_HEIGHT }}
        className={cn(
          "relative flex cursor-pointer flex-col justify-between rounded-xl border bg-surface p-4 text-left transition-[border-color,opacity,box-shadow] duration-150 motion-reduce:transition-none",
          isActiveHighlight
            ? "border-ink-primary/85 shadow-[0_0_0_1px_rgba(250,250,250,0.45),0_12px_32px_rgba(0,0,0,0.65)]"
            : isNeighbor
              ? "border-ink-primary/65 shadow-[0_0_0_1px_rgba(250,250,250,0.24),0_10px_28px_rgba(0,0,0,0.6)]"
              : isDimmed
                ? selected
                  ? "border-dashed border-neutral-600 opacity-45"
                  : "border-neutral-800/70 opacity-40"
                : isRecommended
                  ? "border-ink-primary/65 shadow-[0_0_0_1px_rgba(250,250,250,0.28),0_0_28px_rgba(250,250,250,0.1),0_10px_28px_rgba(0,0,0,0.55)] hover:border-ink-primary/85"
                  : step.isReturnVisit
                    ? "border-dashed border-neutral-600 hover:border-neutral-400"
                    : "border-neutral-800 hover:border-neutral-600",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-ink-secondary">
              <span className="font-mono text-ink-primary/90">Step {formattedStep}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-ink-primary/80">{rangeLabel}</span>
            </div>

            <div className="mt-1.5 flex items-center gap-2">
              <h2 className="truncate text-base leading-snug font-semibold tracking-tight text-ink-primary">
                {step.topic.title}
              </h2>
              {step.isReturnVisit && (
                <Badge
                  variant="dashed"
                  className="shrink-0 font-mono text-[10px]"
                  title="Return visit in curated study order"
                >
                  <CornerUpLeft className="h-2.5 w-2.5 text-ink-secondary" />
                  Return
                </Badge>
              )}
            </div>

            <p className="mt-0.5 truncate text-[11px] text-ink-secondary">
              Topic {formattedTopic} · {step.topic.region}
            </p>

            {isRecommended && (
              <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-ink-primary">
                <ArrowRight className="h-3 w-3 text-ink-primary" aria-hidden="true" />
                <span>Recommended next</span>
              </p>
            )}

            {step.isReturnVisit && step.returnRecommendation && (
              <div className="mt-1.5">
                <Badge
                  variant="dashed"
                  title={step.returnRecommendation.studyNote}
                  className="font-mono text-[10px]"
                >
                  <GitBranch className="h-2.5 w-2.5 text-ink-secondary" />
                  After #{step.returnRecommendation.recommendedAfterPracticeNumber}
                  {dependencySuffix}
                </Badge>
              </div>
            )}
          </div>

          <div
            className="relative flex h-11 w-11 shrink-0 items-center justify-center"
            aria-label={`${completedCount} of ${step.questionCount} solved in step ${step.stepNumber}`}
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
              {completedCount}/{step.questionCount}
            </span>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-neutral-800/80 pt-2.5 text-xs text-ink-secondary">
          <span className="font-mono">
            {step.questionCount} {problemLabel}
          </span>
          {step.priorReviewCount > 0 && (
            <Badge
              variant="dashed"
              title="Prior solves awaiting assessment"
              aria-label={`${step.priorReviewCount} prior solves awaiting assessment`}
              className="font-mono"
            >
              <RotateCcw className="h-3 w-3 text-ink-secondary" />
              {step.priorReviewCount} prior
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
}
