import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { PREREQUISITE_EDGES } from "@/lib/curriculum/roadmap-graph";
import {
  buildStudyPath,
  getNextRecommendedStudyTarget,
} from "@/lib/curriculum/study-path";
import {
  layoutDependencyRoadmap,
  layoutStudyPathRoadmap,
  STUDY_STEP_NODE_HEIGHT,
  STUDY_STEP_NODE_WIDTH,
  TOPIC_NODE_HEIGHT,
  TOPIC_NODE_WIDTH,
} from "@/lib/roadmap/layout";
import {
  areViewportsEqual,
  clampRoadmapZoom,
  computePannedViewport,
  computeSteppedZoom,
  deriveNodeVisualState,
  DETAIL_FOCUS_ZOOM,
  formatZoomPercent,
  getSemanticZoomScale,
  MAX_ROADMAP_ZOOM,
  MIN_ROADMAP_ZOOM,
  resolveCurrentTopicTargetNode,
  SEMANTIC_ZOOM_DETAIL_THRESHOLD,
} from "@/lib/roadmap/semantic-zoom";

describe("semantic zoom scale and navigation math", () => {
  it("classifies overview vs detail scale around the semantic zoom threshold", () => {
    expect(getSemanticZoomScale(0.25)).toBe("overview");
    expect(getSemanticZoomScale(SEMANTIC_ZOOM_DETAIL_THRESHOLD - 0.01)).toBe("overview");
    expect(getSemanticZoomScale(SEMANTIC_ZOOM_DETAIL_THRESHOLD)).toBe("detail");
    expect(getSemanticZoomScale(DETAIL_FOCUS_ZOOM)).toBe("detail");
    expect(getSemanticZoomScale(1.4)).toBe("detail");
  });

  it("clamps zoom values and computes stepped zoom in and out within bounds", () => {
    expect(clampRoadmapZoom(0.01)).toBe(MIN_ROADMAP_ZOOM);
    expect(clampRoadmapZoom(5)).toBe(MAX_ROADMAP_ZOOM);
    expect(clampRoadmapZoom(0.85)).toBe(0.85);
    expect(formatZoomPercent(0.954)).toBe("95%");

    const zoomedIn = computeSteppedZoom(0.5, "in");
    expect(zoomedIn).toBeGreaterThan(0.5);
    expect(zoomedIn).toBeLessThanOrEqual(MAX_ROADMAP_ZOOM);

    const zoomedOut = computeSteppedZoom(0.95, "out");
    expect(zoomedOut).toBeLessThan(0.95);
    expect(zoomedOut).toBeGreaterThanOrEqual(MIN_ROADMAP_ZOOM);

    expect(computeSteppedZoom(MAX_ROADMAP_ZOOM, "in")).toBe(MAX_ROADMAP_ZOOM);
    expect(computeSteppedZoom(MIN_ROADMAP_ZOOM, "out")).toBe(MIN_ROADMAP_ZOOM);
  });

  it("computes directional pan shifts without altering zoom", () => {
    const start = { x: 100, y: 200, zoom: 0.9 };

    // Panning the camera right shifts viewport x left (negative) so content to the right moves into view
    expect(computePannedViewport(start, "right", 160)).toEqual({
      x: -60,
      y: 200,
      zoom: 0.9,
    });
    expect(computePannedViewport(start, "left", 160)).toEqual({
      x: 260,
      y: 200,
      zoom: 0.9,
    });
    expect(computePannedViewport(start, "down", 160)).toEqual({
      x: 100,
      y: 40,
      zoom: 0.9,
    });
    expect(computePannedViewport(start, "up", 160)).toEqual({
      x: 100,
      y: 360,
      zoom: 0.9,
    });
  });

  it("derives unvisited, recommended, active, covered, and mastered states with independent due reviews", () => {
    expect(
      deriveNodeVisualState({
        totalCount: 12,
        attemptedCount: 0,
        independentCount: 0,
        masteredCount: 0,
        dueReviewCount: 0,
        isRecommended: false,
      }),
    ).toEqual({
      status: "unvisited",
      label: "Unvisited",
      coverageRatio: 0,
      independentRatio: 0,
      masteredRatio: 0,
      dueReviewCount: 0,
      hasDueReviews: false,
    });

    expect(
      deriveNodeVisualState({
        totalCount: 12,
        attemptedCount: 0,
        independentCount: 0,
        masteredCount: 0,
        dueReviewCount: 0,
        isRecommended: true,
      }),
    ).toMatchObject({
      status: "recommended",
      label: "Recommended",
      coverageRatio: 0,
      independentRatio: 0,
      hasDueReviews: false,
    });

    expect(
      deriveNodeVisualState({
        totalCount: 12,
        attemptedCount: 6,
        independentCount: 3,
        masteredCount: 1,
        dueReviewCount: 2,
        isRecommended: true,
      }),
    ).toEqual({
      status: "active",
      label: "Active",
      coverageRatio: 0.5,
      independentRatio: 0.25,
      masteredRatio: 1 / 12,
      dueReviewCount: 2,
      hasDueReviews: true,
    });

    expect(
      deriveNodeVisualState({
        totalCount: 6,
        attemptedCount: 6,
        independentCount: 4,
        masteredCount: 2,
        dueReviewCount: 1,
        isRecommended: false,
      }),
    ).toMatchObject({
      status: "covered",
      label: "Covered",
      coverageRatio: 1,
      independentRatio: 4 / 6,
      dueReviewCount: 1,
      hasDueReviews: true,
    });

    expect(
      deriveNodeVisualState({
        totalCount: 6,
        attemptedCount: 6,
        independentCount: 6,
        masteredCount: 6,
        dueReviewCount: 2,
        isRecommended: false,
      }),
    ).toMatchObject({
      status: "mastered",
      label: "Mastered",
      coverageRatio: 1,
      independentRatio: 1,
      masteredRatio: 1,
      dueReviewCount: 2,
      hasDueReviews: true,
    });
  });

  it("resolves the current topic target for centering in both dependency and study path views", async () => {
    const curriculum = loadPracticeCurriculum();
    const studyPath = buildStudyPath(curriculum);
    const recommended = getNextRecommendedStudyTarget(studyPath);

    const depLayout = await layoutDependencyRoadmap(
      curriculum.topics,
      PREREQUISITE_EDGES,
      recommended?.topicId,
    );
    const studyLayout = layoutStudyPathRoadmap(
      studyPath,
      recommended?.stepId,
      curriculum.topics,
    );

    // Defaults to recommended topic (Arrays) when nothing is selected
    const defaultDepTarget = resolveCurrentTopicTargetNode(depLayout.nodes, {
      viewMode: "dependency",
      selectedTopicId: null,
      recommendedTopicId: recommended?.topicId ?? null,
      recommendedStepId: recommended?.stepId ?? null,
    });
    expect(defaultDepTarget?.id).toBe("topic-1");
    expect(defaultDepTarget?.title).toBe("Arrays");
    expect(defaultDepTarget?.width).toBe(TOPIC_NODE_WIDTH);
    expect(defaultDepTarget?.height).toBe(TOPIC_NODE_HEIGHT);

    // Prefers selected topic when one is active
    const selectedDepTarget = resolveCurrentTopicTargetNode(depLayout.nodes, {
      viewMode: "dependency",
      selectedTopicId: "topic-25",
      recommendedTopicId: recommended?.topicId ?? null,
      recommendedStepId: recommended?.stepId ?? null,
    });
    expect(selectedDepTarget?.id).toBe("topic-25");
    expect(selectedDepTarget?.title).toBe("Dynamic programming");

    // In study path view, defaults to recommended step (Step 1) and resolves selected topics to their step
    const defaultStudyTarget = resolveCurrentTopicTargetNode(studyLayout.nodes, {
      viewMode: "study-path",
      selectedTopicId: null,
      recommendedTopicId: recommended?.topicId ?? null,
      recommendedStepId: recommended?.stepId ?? null,
    });
    expect(defaultStudyTarget?.id).toBe("study-step-1");
    expect(defaultStudyTarget?.width).toBe(STUDY_STEP_NODE_WIDTH);
    expect(defaultStudyTarget?.height).toBe(STUDY_STEP_NODE_HEIGHT);

    const selectedStudyTarget = resolveCurrentTopicTargetNode(studyLayout.nodes, {
      viewMode: "study-path",
      selectedTopicId: "topic-8",
      recommendedTopicId: recommended?.topicId ?? null,
      recommendedStepId: recommended?.stepId ?? null,
    });
    expect(selectedStudyTarget?.id).toBe("study-step-8");
    expect(selectedStudyTarget?.title).toBe("Binary search");

    // Return-visit step (Step 9: Return to Strings) is preserved when selectedStepId is provided
    const returnVisitTarget = resolveCurrentTopicTargetNode(studyLayout.nodes, {
      viewMode: "study-path",
      selectedTopicId: "topic-2",
      selectedStepId: "study-step-9",
      recommendedTopicId: recommended?.topicId ?? null,
      recommendedStepId: recommended?.stepId ?? null,
    });
    expect(returnVisitTarget?.id).toBe("study-step-9");
    expect(returnVisitTarget?.title).toBe("Strings");

    // Viewport equality ignores sub-pixel noise while detecting meaningful camera changes
    expect(
      areViewportsEqual({ x: -120.01, y: 40.02, zoom: 0.9501 }, { x: -120, y: 40, zoom: 0.95 }),
    ).toBe(true);
    expect(
      areViewportsEqual({ x: -120, y: 40, zoom: 0.95 }, { x: -125, y: 40, zoom: 0.95 }),
    ).toBe(false);
  });
});
