import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { PREREQUISITE_EDGES } from "@/lib/curriculum/roadmap-graph";
import {
  buildStudyPath,
  getNextRecommendedStudyTarget,
} from "@/lib/curriculum/study-path";
import { computeBranchRevealViewport } from "@/lib/roadmap/expansion";
import {
  isSubtopicFlowNode,
  isTopicFlowNode,
  layoutDependencyRoadmap,
  layoutStudyPathRoadmap,
  STUDY_STEP_NODE_HEIGHT,
  STUDY_STEP_NODE_WIDTH,
  SUBTOPIC_NODE_HEIGHT,
  SUBTOPIC_NODE_WIDTH,
  TOPIC_NODE_HEIGHT,
  TOPIC_NODE_WIDTH,
} from "@/lib/roadmap/layout";
import {
  areViewportsEqual,
  clampRoadmapZoom,
  computeCenteredNodeViewport,
  computePannedViewport,
  computeSteppedZoom,
  deriveNodeVisualState,
  DETAIL_FOCUS_ZOOM,
  formatZoomPercent,
  getSemanticZoomScale,
  isInitialCameraFramingReady,
  MAX_ROADMAP_ZOOM,
  MIN_ROADMAP_ZOOM,
  resolveBranchCameraStep,
  resolveCurrentTopicTargetNode,
  resolveEffectiveExpandedTopicIds,
  resolveInitialViewportAction,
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

  it("allows both full layouts to fit a phone viewport with padding", async () => {
    const { topics } = loadPracticeCurriculum();
    const layouts = [
      await layoutDependencyRoadmap(topics, PREREQUISITE_EDGES),
      layoutStudyPathRoadmap(buildStudyPath(loadPracticeCurriculum()), undefined, topics),
    ];
    for (const { nodes } of layouts) {
      const right = Math.max(...nodes.map(n => n.position.x + (n.initialWidth ?? 0)));
      const bottom = Math.max(...nodes.map(n => n.position.y + (n.initialHeight ?? 0)));
      expect(right * MIN_ROADMAP_ZOOM).toBeLessThan(320);
      expect(bottom * MIN_ROADMAP_ZOOM).toBeLessThan(560);
    }
  });

  it("suppresses expanded children at overview scale and restores them at detail scale", () => {
    const expanded = new Set(["topic-25"]);
    expect([...resolveEffectiveExpandedTopicIds(expanded, "overview")]).toEqual([]);
    expect([...resolveEffectiveExpandedTopicIds(expanded, "detail")]).toEqual(["topic-25"]);
  });

  it("gates initial camera framing on viewport, attempt hydration, and non-zero pane size", () => {
    // Viewport hydrated before attempts finish loading -> must wait so we don't lock onto topic-1
    expect(
      isInitialCameraFramingReady({
        viewportHydrated: true,
        attemptsHydrated: false,
        hasSavedViewport: false,
        nodesInitialized: true,
        canvasWidth: 334,
        canvasHeight: 792,
      }),
    ).toBe(false);

    // Saved viewport also waits until both hydration sources settle
    expect(
      isInitialCameraFramingReady({
        viewportHydrated: true,
        attemptsHydrated: false,
        hasSavedViewport: true,
        nodesInitialized: true,
        canvasWidth: 334,
        canvasHeight: 792,
      }),
    ).toBe(false);

    // Attempts hydrated before viewport finishes loading -> must wait
    expect(
      isInitialCameraFramingReady({
        viewportHydrated: false,
        attemptsHydrated: true,
        hasSavedViewport: false,
        nodesInitialized: true,
        canvasWidth: 334,
        canvasHeight: 792,
      }),
    ).toBe(false);

    // First visit (no saved viewport) still waits for nodesInitialized once both hydrated
    expect(
      isInitialCameraFramingReady({
        viewportHydrated: true,
        attemptsHydrated: true,
        hasSavedViewport: false,
        nodesInitialized: false,
        canvasWidth: 334,
        canvasHeight: 792,
      }),
    ).toBe(false);

    // Zero pane dimensions must never trigger fitView (clamps to minZoom and clips cards)
    expect(
      isInitialCameraFramingReady({
        viewportHydrated: true,
        attemptsHydrated: true,
        hasSavedViewport: false,
        nodesInitialized: true,
        canvasWidth: 0,
        canvasHeight: 792,
      }),
    ).toBe(false);
    expect(
      isInitialCameraFramingReady({
        viewportHydrated: true,
        attemptsHydrated: true,
        hasSavedViewport: true,
        nodesInitialized: true,
        canvasWidth: 334,
        canvasHeight: 0,
      }),
    ).toBe(false);

    // First visit ready once viewport, attempts, pane size, and nodes are all ready
    expect(
      isInitialCameraFramingReady({
        viewportHydrated: true,
        attemptsHydrated: true,
        hasSavedViewport: false,
        nodesInitialized: true,
        canvasWidth: 334,
        canvasHeight: 792,
      }),
    ).toBe(true);

    // Saved viewport ready once both hydrated and pane size non-zero even before nodesInitialized
    expect(
      isInitialCameraFramingReady({
        viewportHydrated: true,
        attemptsHydrated: true,
        hasSavedViewport: true,
        nodesInitialized: false,
        canvasWidth: 334,
        canvasHeight: 792,
      }),
    ).toBe(true);
  });

  it("sequences overview-to-detail expansion into zoom-in then post-expansion reveal without looping or acting on stale collapses", () => {
    // Step 1: Expand request arrives at overview zoom -> zoom in once without consuming reveal
    expect(
      resolveBranchCameraStep({
        action: "expand",
        seq: 5,
        handledSeq: 4,
        zoomedInForSeq: 0,
        ensureDetailZoom: true,
        scale: "overview",
        isTopicExpanded: true,
        branchSubtopicCount: 0,
      }),
    ).toEqual({ kind: "zoom-in-for-expand", targetZoom: DETAIL_FOCUS_ZOOM });

    // Step 2: Still in overview after zoom-in was triggered for seq 5 -> wait (never loop)
    expect(
      resolveBranchCameraStep({
        action: "expand",
        seq: 5,
        handledSeq: 4,
        zoomedInForSeq: 5,
        ensureDetailZoom: true,
        scale: "overview",
        isTopicExpanded: true,
        branchSubtopicCount: 0,
      }),
    ).toEqual({ kind: "wait-for-layout" });

    // Step 3: Zoom crossed threshold into detail, but expanded ELK subtopics haven't mounted yet -> wait
    expect(
      resolveBranchCameraStep({
        action: "expand",
        seq: 5,
        handledSeq: 4,
        zoomedInForSeq: 5,
        ensureDetailZoom: true,
        scale: "detail",
        isTopicExpanded: true,
        branchSubtopicCount: 0,
      }),
    ).toEqual({ kind: "wait-for-layout" });

    // Step 4: Expanded layout mounted subtopics -> apply reveal on post-expansion coordinates
    expect(
      resolveBranchCameraStep({
        action: "expand",
        seq: 5,
        handledSeq: 4,
        zoomedInForSeq: 5,
        ensureDetailZoom: true,
        scale: "detail",
        isTopicExpanded: true,
        branchSubtopicCount: 7,
      }),
    ).toEqual({ kind: "apply-reveal", fromOverviewZoomIn: true });

    // After handledSeq advances to 5 -> ignore
    expect(
      resolveBranchCameraStep({
        action: "expand",
        seq: 5,
        handledSeq: 5,
        zoomedInForSeq: 5,
        ensureDetailZoom: true,
        scale: "detail",
        isTopicExpanded: true,
        branchSubtopicCount: 7,
      }),
    ).toEqual({ kind: "ignore" });

    // If topic was collapsed/changed before detail layout arrived -> bail cleanly and consume seq
    expect(
      resolveBranchCameraStep({
        action: "expand",
        seq: 6,
        handledSeq: 5,
        zoomedInForSeq: 6,
        ensureDetailZoom: true,
        scale: "detail",
        isTopicExpanded: false,
        branchSubtopicCount: 0,
      }),
    ).toEqual({ kind: "cancel-stale" });

    // Normal detail-scale expand runs apply-reveal directly with fromOverviewZoomIn: false
    expect(
      resolveBranchCameraStep({
        action: "expand",
        seq: 7,
        handledSeq: 6,
        zoomedInForSeq: 6,
        ensureDetailZoom: false,
        scale: "detail",
        isTopicExpanded: true,
        branchSubtopicCount: 4,
      }),
    ).toEqual({ kind: "apply-reveal", fromOverviewZoomIn: false });

    // Collapse waits until subtopics unmount, then applies reveal
    expect(
      resolveBranchCameraStep({
        action: "collapse",
        seq: 8,
        handledSeq: 7,
        zoomedInForSeq: 6,
        ensureDetailZoom: false,
        scale: "detail",
        isTopicExpanded: false,
        branchSubtopicCount: 4,
      }),
    ).toEqual({ kind: "wait-for-layout" });
    expect(
      resolveBranchCameraStep({
        action: "collapse",
        seq: 8,
        handledSeq: 7,
        zoomedInForSeq: 6,
        ensureDetailZoom: false,
        scale: "detail",
        isTopicExpanded: false,
        branchSubtopicCount: 0,
      }),
    ).toEqual({ kind: "apply-reveal", fromOverviewZoomIn: false });
  });

  it("frames post-expansion coordinates and reveals clipped subtopics when expanding from overview zoom", async () => {
    const curriculum = loadPracticeCurriculum();
    const expandedDepLayout = await layoutDependencyRoadmap(
      curriculum.topics,
      PREREQUISITE_EDGES,
      undefined,
      new Set(["topic-25"]),
    );

    const dpParent = expandedDepLayout.nodes.find(
      (node) => isTopicFlowNode(node) && node.id === "topic-25",
    );
    const dpSubtopics = expandedDepLayout.nodes.filter(
      (node) => isSubtopicFlowNode(node) && node.data.parentNodeId === "topic-25",
    );
    expect(dpParent).toBeDefined();
    expect(dpSubtopics.length).toBeGreaterThan(0);

    const parentWidth = dpParent!.initialWidth ?? TOPIC_NODE_WIDTH;
    const parentHeight = dpParent!.initialHeight ?? TOPIC_NODE_HEIGHT;
    const canvasSize = { width: 1000, height: 700 };

    const centeredBase = computeCenteredNodeViewport({
      nodePosition: dpParent!.position,
      nodeWidth: parentWidth,
      nodeHeight: parentHeight,
      zoom: DETAIL_FOCUS_ZOOM,
      canvasSize,
    });
    expect(centeredBase.zoom).toBe(DETAIL_FOCUS_ZOOM);
    expect(
      (dpParent!.position.x + parentWidth / 2) * centeredBase.zoom + centeredBase.x,
    ).toBeCloseTo(canvasSize.width / 2, 1);
    expect(
      (dpParent!.position.y + parentHeight / 2) * centeredBase.zoom + centeredBase.y,
    ).toBeCloseTo(canvasSize.height / 2, 1);

    const branchBounds = {
      minX: dpParent!.position.x,
      minY: dpParent!.position.y,
      maxX: dpParent!.position.x + parentWidth,
      maxY: dpParent!.position.y + parentHeight,
    };
    for (const subtopic of dpSubtopics) {
      const w = subtopic.initialWidth ?? SUBTOPIC_NODE_WIDTH;
      const h = subtopic.initialHeight ?? SUBTOPIC_NODE_HEIGHT;
      branchBounds.minX = Math.min(branchBounds.minX, subtopic.position.x);
      branchBounds.minY = Math.min(branchBounds.minY, subtopic.position.y);
      branchBounds.maxX = Math.max(branchBounds.maxX, subtopic.position.x + w);
      branchBounds.maxY = Math.max(branchBounds.maxY, subtopic.position.y + h);
    }

    const revealed = computeBranchRevealViewport({
      viewport: centeredBase,
      previousParentPosition: dpParent!.position,
      nextParentPosition: dpParent!.position,
      branchBounds,
      canvasSize,
    });

    expect(revealed.viewport.zoom).toBe(DETAIL_FOCUS_ZOOM);
    // Parent stays visibly inside the canvas (never pushed off-screen)
    const parentTopScreen = dpParent!.position.y * revealed.viewport.zoom + revealed.viewport.y;
    const parentLeftScreen = dpParent!.position.x * revealed.viewport.zoom + revealed.viewport.x;
    expect(parentTopScreen).toBeGreaterThanOrEqual(23.5);
    expect(parentLeftScreen).toBeGreaterThanOrEqual(23.5);
    // First subtopic is visible inside the canvas
    const firstSubtopic = dpSubtopics[0];
    const firstBottomScreen =
      (firstSubtopic.position.y + (firstSubtopic.initialHeight ?? SUBTOPIC_NODE_HEIGHT)) *
        revealed.viewport.zoom +
      revealed.viewport.y;
    expect(firstBottomScreen).toBeLessThanOrEqual(canvasSize.height);
  });

  it("fits the whole curriculum on first entry and restores saved viewport on return", () => {
    expect(resolveInitialViewportAction(undefined)).toEqual({
      kind: "fit-curriculum",
    });

    const saved = { x: -140, y: -80, zoom: 0.92 };
    expect(resolveInitialViewportAction(saved)).toEqual({
      kind: "restore",
      viewport: saved,
    });
  });
});
