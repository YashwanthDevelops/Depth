"use client";

import { Position, type NodeProps } from "@xyflow/react";
import { CornerUpLeft } from "lucide-react";
import { formatTopicNumber } from "@/components/curriculum/curriculum-badges";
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
  buildRoadmapNodeProgress,
  formatProgressRingAriaLabel,
  RoadmapNodeHalo,
  RoadmapNodeHandles,
  RoadmapProgressBars,
  RoadmapProgressRing,
  TopicNextBadge,
  useSemanticZoomScale,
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
  const zoomScale = useSemanticZoomScale();
  const isDetailScale = zoomScale === "detail";

  const { attemptedCount, independentCount, visualState } = buildRoadmapNodeProgress(
    step.questionCount,
    isRecommended,
    data.counts,
  );
  const ringAriaLabel = formatProgressRingAriaLabel(
    attemptedCount,
    step.questionCount,
    independentCount,
    `in step ${step.stepNumber}`,
  );

  const formattedStep = formatTopicNumber(step.stepNumber);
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
        data-zoom-scale={zoomScale}
        data-visual-status={visualState.status}
        data-completion-pulse={data.pulseComplete ? "true" : undefined}
        style={{ width: STUDY_STEP_NODE_WIDTH, minHeight: STUDY_STEP_NODE_HEIGHT }}
        className={cn(
          "relative flex cursor-pointer flex-col justify-between rounded-card border bg-surface px-3 py-2 text-left transition-[background-color,border-color,opacity,box-shadow] duration-200 ease-out motion-reduce:transition-none",
          selected && !isDimmed
            ? "border-accent shadow-[0_0_0_1px_#7FA2D6,0_10px_24px_rgba(0,0,0,0.48)]"
            : isTraceActive
              ? "border-accent shadow-[0_0_0_1px_rgba(127,162,214,0.45),0_10px_24px_rgba(0,0,0,0.48)]"
              : isNeighbor
                ? "border-accent/65 shadow-[0_0_0_1px_rgba(127,162,214,0.24),0_8px_20px_rgba(0,0,0,0.42)]"
                : isDimmed
                  ? selected
                    ? "border-dashed border-accent/45 opacity-45"
                    : "border-border/70 opacity-40"
                  : isRecommended
                    ? "border-accent/45 shadow-[0_0_18px_rgba(127,162,214,0.08)] hover:border-accent hover:bg-surface-elevated"
                    : step.isReturnVisit
                      ? "border-dashed border-[#3A4556] hover:border-accent/60 hover:bg-surface-elevated"
                      : "border-border hover:border-[#3A4556] hover:bg-surface-elevated",
        )}
      >
        <div className="absolute top-2 right-2 z-10">
          <BranchExpandToggle
            testId={`study-step-expand-toggle-${step.stepNumber}`}
            anchorNodeId={step.id}
            ariaLabel={`${isExpanded ? "Collapse" : "Expand"} ${stepDescriptor} subtopics`}
            isExpanded={isExpanded}
            hasInternalStudyPath={hasInternalStudyPath}
            subtopicCount={subtopicCount}
            iconOnly
            onToggle={() => onToggleExpandTopic(step.topicId, step.id)}
          />
        </div>

        {isDetailScale ? (
          <>
            <div className="pr-6">
              <div className="flex items-center gap-1.5">
                <div className="flex min-w-0 items-center gap-1 font-mono text-[10px] text-ink-secondary">
                  <span className="shrink-0 text-ink-primary/85">Step {formattedStep}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{rangeLabel}</span>
                </div>
                {isRecommended && (
                  <TopicNextBadge testId={`study-step-next-badge-${step.stepNumber}`} />
                )}
              </div>

              <div className="mt-1 flex items-baseline gap-1.5">
                <h2 className="min-w-0 flex-1 text-[13px] leading-[1.25] font-semibold tracking-tight text-ink-primary">
                  {step.topic.title}
                </h2>
                {step.isReturnVisit && (
                  <span
                    className="inline-flex shrink-0 items-center gap-0.5 rounded border border-dashed border-border px-1 py-0.5 font-mono text-[9px] leading-none text-ink-secondary"
                    title="Return visit in curated study order"
                  >
                    <CornerUpLeft className="h-2.5 w-2.5" aria-hidden="true" />
                    Return
                  </span>
                )}
              </div>

              {step.isReturnVisit && step.returnRecommendation && (
                <p
                  title={step.returnRecommendation.studyNote}
                  className="mt-0.5 truncate font-mono text-[10px] text-ink-secondary"
                >
                  After #{step.returnRecommendation.recommendedAfterPracticeNumber}
                  {dependencySuffix}
                </p>
              )}
            </div>

            <div className="mt-2">
              <RoadmapProgressBars
                variant="topic"
                testId={`study-step-progress-bars-${step.stepNumber}`}
                attemptedCount={attemptedCount}
                independentCount={independentCount}
                totalCount={step.questionCount}
                visualState={visualState}
              />
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-between gap-2 pt-3">
            <div className="flex min-w-0 flex-1 flex-col justify-center">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[10px] text-ink-secondary">
                  Step {formattedStep}
                </span>
                {step.isReturnVisit && (
                  <CornerUpLeft
                    className="h-3 w-3 shrink-0 text-ink-secondary"
                    aria-hidden="true"
                  />
                )}
                {isRecommended && (
                  <TopicNextBadge testId={`study-step-next-badge-${step.stepNumber}`} />
                )}
              </div>
              <h2 className="mt-1 text-[13px] leading-[1.25] font-semibold tracking-tight text-ink-primary">
                {step.topic.title}
              </h2>
            </div>

            <RoadmapProgressRing
              completedCount={attemptedCount}
              totalCount={step.questionCount}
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
