"use client";

import { Position, type NodeProps } from "@xyflow/react";
import { CornerUpLeft, GitBranch } from "lucide-react";
import { formatCount, formatTopicNumber } from "@/components/curriculum/curriculum-badges";
import { Badge } from "@/components/ui/badge";
import {
  STUDY_STEP_NODE_HEIGHT,
  STUDY_STEP_NODE_WIDTH,
  type StudyStepFlowNode,
} from "@/lib/roadmap/layout";
import { cn } from "@/lib/utils";
import { useRoadmapInteraction } from "./roadmap-interaction-context";
import {
  BranchExpandToggle,
  BranchOutHandle,
  PriorSolvesBadge,
  RecommendedNextCue,
  RoadmapNodeHalo,
  RoadmapNodeHandles,
  RoadmapProgressRing,
} from "./roadmap-node-primitives";

export function StudyStepNode({
  data,
  selected,
  sourcePosition = Position.Right,
  targetPosition = Position.Left,
}: NodeProps<StudyStepFlowNode>) {
  const {
    step,
    isRecommended,
    isExpanded,
    subtopicCount,
    hasInternalStudyPath,
    traceState,
    dependencyLabels,
  } = data;
  const { onToggleExpandTopic } = useRoadmapInteraction();

  const completedCount = 0;

  const formattedStep = formatTopicNumber(step.stepNumber);
  const formattedTopic = formatTopicNumber(step.topic.number);
  const rangeLabel =
    step.startPracticeNumber === step.endPracticeNumber
      ? `#${step.startPracticeNumber}`
      : `#${step.startPracticeNumber}–#${step.endPracticeNumber}`;

  const isTraceActive = traceState === "active";
  const isNeighbor = traceState === "neighbor";
  const isDimmed = traceState === "dimmed";
  const isSelectedIdle = selected && traceState === "idle";
  const isActiveHighlight = isTraceActive || isSelectedIdle;
  const isHighlightedHandle = isActiveHighlight || isNeighbor;

  const dependencySuffix =
    dependencyLabels.length > 0 ? ` · ${dependencyLabels.join(", ")}` : "";
  const stepDescriptor = step.isReturnVisit
    ? `Step ${formattedStep} return to ${step.topic.title}`
    : `Step ${formattedStep} ${step.topic.title}`;

  return (
    <div className="relative">
      <RoadmapNodeHandles
        targetPosition={targetPosition}
        sourcePosition={sourcePosition}
        isHighlighted={isHighlightedHandle}
        isDimmed={isDimmed}
      />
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
        data-testid={`study-step-node-${step.stepNumber}`}
        data-step-id={step.id}
        data-topic-id={step.topicId}
        data-step-number={step.stepNumber}
        data-practice-range={`${step.startPracticeNumber}-${step.endPracticeNumber}`}
        data-return-visit={step.isReturnVisit ? "true" : "false"}
        data-recommended={isRecommended ? "true" : "false"}
        data-expanded={isExpanded ? "true" : "false"}
        data-selected={selected ? "true" : "false"}
        data-trace-state={traceState}
        data-region={step.topic.region}
        style={{ width: STUDY_STEP_NODE_WIDTH, height: STUDY_STEP_NODE_HEIGHT }}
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

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <h2 className="text-base leading-snug font-semibold tracking-tight text-ink-primary">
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
              <span className="font-mono">Topic {formattedTopic}</span> · {step.topic.region}
            </p>

            {isRecommended && <RecommendedNextCue />}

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

          <RoadmapProgressRing
            completedCount={completedCount}
            totalCount={step.questionCount}
            ariaLabel={`${completedCount} of ${step.questionCount} solved in step ${step.stepNumber}`}
          />
        </div>

        <div className="mt-2 space-y-2 border-t border-neutral-800/80 pt-2">
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span className="font-mono">{formatCount(step.questionCount, "problem")}</span>
            <PriorSolvesBadge count={step.priorReviewCount} />
          </div>

          <BranchExpandToggle
            testId={`study-step-expand-toggle-${step.stepNumber}`}
            anchorNodeId={step.id}
            ariaLabel={`${isExpanded ? "Collapse" : "Expand"} ${stepDescriptor} subtopics`}
            isExpanded={isExpanded}
            hasInternalStudyPath={hasInternalStudyPath}
            subtopicCount={subtopicCount}
            onToggle={() => onToggleExpandTopic(step.topicId, step.id)}
          />
        </div>
      </div>
    </div>
  );
}
