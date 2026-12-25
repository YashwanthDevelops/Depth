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
  buildRoadmapNodeProgress,
  DueReviewsIndicator,
  formatProgressRingAriaLabel,
  NodeStatusBadge,
  PriorSolvesBadge,
  RecommendedNextCue,
  RoadmapNodeHalo,
  RoadmapNodeHandles,
  RoadmapProgressBars,
  RoadmapProgressRing,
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
        data-zoom-scale={zoomScale}
        data-visual-status={visualState.status}
        data-completion-pulse={data.pulseComplete ? "true" : undefined}
        style={{ width: STUDY_STEP_NODE_WIDTH, height: STUDY_STEP_NODE_HEIGHT }}
        className={cn(
          "relative flex cursor-pointer flex-col justify-between rounded-card border bg-surface text-left transition-[background-color,border-color,opacity,box-shadow] duration-200 ease-out motion-reduce:transition-none",
          isDetailScale ? "p-3" : "p-4",
          isActiveHighlight
            ? "border-accent shadow-[0_0_0_1px_rgba(127,162,214,0.45),0_12px_28px_rgba(0,0,0,0.5)]"
            : isNeighbor
              ? "border-accent/65 shadow-[0_0_0_1px_rgba(127,162,214,0.24),0_10px_24px_rgba(0,0,0,0.45)]"
              : isDimmed
                ? selected
                  ? "border-dashed border-accent/45 opacity-45"
                  : "border-border/70 opacity-40"
                : isRecommended
                  ? "border-accent/55 shadow-[0_0_0_1px_rgba(127,162,214,0.22),0_0_24px_rgba(127,162,214,0.1),0_10px_24px_rgba(0,0,0,0.45)] hover:border-accent hover:bg-surface-elevated"
                  : step.isReturnVisit
                    ? "border-dashed border-[#3A4556] hover:border-accent/60 hover:bg-surface-elevated"
                    : "border-border hover:border-[#3A4556] hover:bg-surface-elevated",
        )}
      >
        {isDetailScale ? (
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-ink-secondary">
                <span className="font-mono text-ink-primary/90">Step {formattedStep}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-ink-primary/80">{rangeLabel}</span>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <h2 className="text-[15px] leading-snug font-semibold tracking-tight text-ink-primary">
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

              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <NodeStatusBadge
                  testId={`study-step-status-badge-${step.stepNumber}`}
                  visualState={visualState}
                />
                <DueReviewsIndicator visualState={visualState} />
              </div>

              {isRecommended && (
                <RecommendedNextCue practiceNumber={data.nextPracticeNumber} />
              )}

              {step.isReturnVisit && step.returnRecommendation && (
                <div className="mt-1">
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
              completedCount={attemptedCount}
              totalCount={step.questionCount}
              visualState={visualState}
              size="detail"
              showCount
              animateEntry={data.animateRingEntry}
              ariaLabel={ringAriaLabel}
            />
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-ink-secondary">
                <span className="font-mono text-ink-primary/85">Step {formattedStep}</span>
                {step.isReturnVisit && (
                  <CornerUpLeft
                    className="h-3.5 w-3.5 text-ink-secondary"
                    aria-hidden="true"
                  />
                )}
                <DueReviewsIndicator visualState={visualState} compact />
              </div>

              <h2 className="mt-1.5 text-lg leading-tight font-semibold tracking-tight text-ink-primary">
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

        <div
          className={cn(
            isDetailScale ? "space-y-1.5 border-t border-border pt-1.5" : "pt-2",
          )}
        >
          {isDetailScale && (
            <>
              <RoadmapProgressBars
                testId={`study-step-progress-bars-${step.stepNumber}`}
                attemptedCount={attemptedCount}
                independentCount={independentCount}
                totalCount={step.questionCount}
                visualState={visualState}
              />

              <div
                data-testid={`study-step-detail-counts-${step.stepNumber}`}
                className="flex items-center justify-between text-xs text-ink-secondary"
              >
                <span className="font-mono">{formatCount(step.questionCount, "problem")}</span>
                <PriorSolvesBadge count={step.priorReviewCount} />
              </div>
            </>
          )}

          <BranchExpandToggle
            testId={`study-step-expand-toggle-${step.stepNumber}`}
            anchorNodeId={step.id}
            ariaLabel={`${isExpanded ? "Collapse" : "Expand"} ${stepDescriptor} subtopics`}
            isExpanded={isExpanded}
            hasInternalStudyPath={hasInternalStudyPath}
            subtopicCount={subtopicCount}
            compact={!isDetailScale}
            onToggle={() => onToggleExpandTopic(step.topicId, step.id)}
          />
        </div>
      </div>
    </div>
  );
}
