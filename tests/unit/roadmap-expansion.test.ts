import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import {
  getPrerequisiteEdgeId,
  PREREQUISITE_EDGES,
} from "@/lib/curriculum/roadmap-graph";
import { buildStudyPath } from "@/lib/curriculum/study-path";
import { layoutStudyPathRoadmap } from "@/lib/roadmap/layout";
import {
  computeBranchRevealViewport,
  deriveDependencyExpansionContext,
  deriveStudyPathExpansionContext,
  normalizeExpandedTopicIds,
  toggleExpandedTopic,
} from "@/lib/roadmap/expansion";

describe("single-branch topic expansion state", () => {
  it("opens a topic when none is expanded, folds the previous branch when opening another, and folds when toggling the same topic", () => {
    const empty = new Set<string>();

    const openedDp = toggleExpandedTopic(empty, "topic-25");
    expect([...openedDp]).toEqual(["topic-25"]);

    const switchedToArrays = toggleExpandedTopic(openedDp, "topic-1");
    expect([...switchedToArrays]).toEqual(["topic-1"]);

    const folded = toggleExpandedTopic(switchedToArrays, "topic-1");
    expect([...folded]).toEqual([]);
  });

  it("normalizes restored expanded topic IDs to at most one valid topic", () => {
    const valid = new Set(["topic-1", "topic-2", "topic-25"]);

    expect([...normalizeExpandedTopicIds(undefined, valid)]).toEqual([]);
    expect([...normalizeExpandedTopicIds(["unknown"], valid)]).toEqual([]);
    expect([...normalizeExpandedTopicIds(["topic-1", "topic-25"], valid)]).toEqual([
      "topic-25",
    ]);
    expect([...normalizeExpandedTopicIds(["topic-1", "unknown"], valid)]).toEqual([
      "topic-1",
    ]);
  });
});

describe("expansion focus context for fading unrelated borders and edges", () => {
  it("identifies only direct prerequisites and direct edges for an expanded topic in dependency view", () => {
    const idle = deriveDependencyExpansionContext(null, PREREQUISITE_EDGES);
    expect(idle.activeTopicId).toBeNull();
    expect([...idle.directPrerequisiteIds]).toEqual([]);
    expect([...idle.directPrerequisiteEdgeIds]).toEqual([]);

    // Binary search trees (topic-21) directly depends on Binary search (topic-8) and Binary trees (topic-20),
    // NOT transitively on Arrays (topic-1) or Sorting (topic-4).
    const bst = deriveDependencyExpansionContext("topic-21", PREREQUISITE_EDGES);
    expect(bst.activeTopicId).toBe("topic-21");
    expect([...bst.directPrerequisiteIds].sort()).toEqual(["topic-20", "topic-8"]);
    expect([...bst.directPrerequisiteEdgeIds].sort()).toEqual(
      [
        getPrerequisiteEdgeId({ prerequisiteTopicId: "topic-8", topicId: "topic-21" }),
        getPrerequisiteEdgeId({ prerequisiteTopicId: "topic-20", topicId: "topic-21" }),
      ].sort(),
    );
  });

  it("identifies active step(s) and direct neighbor steps/edges in study path view", () => {
    const curriculum = loadPracticeCurriculum();
    const studyPath = buildStudyPath(curriculum);
    const layout = layoutStudyPathRoadmap(
      studyPath,
      undefined,
      curriculum.topics,
      new Set(["topic-25"]),
    );

    const dp = deriveStudyPathExpansionContext(
      "topic-25",
      layout.nodes,
      studyPath.edges,
    );
    expect([...dp.activeStepIds]).toEqual(["study-step-26"]);
    expect([...dp.directNeighborStepIds]).toEqual(["study-step-25"]);
    expect([...dp.directEdgeIds]).toEqual(["edge-study-step-25-to-study-step-26"]);
  });
});

describe("computeBranchRevealViewport", () => {
  it("preserves zoom and parent screen position with zero pan when the expanded branch fits in the canvas", () => {
    const result = computeBranchRevealViewport({
      viewport: { x: 100, y: 80, zoom: 0.75 },
      previousParentPosition: { x: 200, y: 120 },
      nextParentPosition: { x: 200, y: 120 },
      branchBounds: { minX: 200, minY: 120, maxX: 420, maxY: 420 },
      canvasSize: { width: 1000, height: 700 },
    });

    expect(result).toEqual({
      viewport: { x: 100, y: 80, zoom: 0.75 },
      didPan: false,
    });
  });

  it("compensates for ELK reflow shift so the parent stays at the exact same screen coordinates when unclipped", () => {
    // Before reflow: screenX = 200 * 0.5 + 40 = 140, screenY = 100 * 0.5 + 30 = 80
    // After reflow: parent moved to (260, 140) in graph space
    const result = computeBranchRevealViewport({
      viewport: { x: 40, y: 30, zoom: 0.5 },
      previousParentPosition: { x: 200, y: 100 },
      nextParentPosition: { x: 260, y: 140 },
      branchBounds: { minX: 260, minY: 140, maxX: 480, maxY: 500 },
      canvasSize: { width: 1000, height: 700 },
    });

    expect(result.didPan).toBe(false);
    expect(result.viewport.zoom).toBe(0.5);
    expect(260 * result.viewport.zoom + result.viewport.x).toBeCloseTo(140, 5);
    expect(140 * result.viewport.zoom + result.viewport.y).toBeCloseTo(80, 5);
  });

  it("pans minimally without changing zoom when expanded subtopics clip past the bottom or right edge", () => {
    // Zoom = 1.0, parent at screen (820, 450), branch extends to screen (1040, 810) inside 1000x700 canvas (padding 24)
    const result = computeBranchRevealViewport({
      viewport: { x: 0, y: 0, zoom: 1 },
      previousParentPosition: { x: 820, y: 450 },
      nextParentPosition: { x: 820, y: 450 },
      branchBounds: { minX: 820, minY: 450, maxX: 1040, maxY: 810 },
      canvasSize: { width: 1000, height: 700 },
      padding: 24,
    });

    expect(result.didPan).toBe(true);
    expect(result.viewport.zoom).toBe(1);
    // Right edge brought to 1000 - 24 = 976 => dx = -64
    expect(result.viewport.x).toBe(-64);
    // Bottom edge brought to 700 - 24 = 676 => dy = -134
    expect(result.viewport.y).toBe(-134);
    // Entire branch now fits inside [24, 976] x [24, 676]
    expect(1040 * result.viewport.zoom + result.viewport.x).toBe(976);
    expect(810 * result.viewport.zoom + result.viewport.y).toBe(676);
  });

  it("keeps the parent visible at the top margin when a tall expanded branch exceeds canvas height", () => {
    // Tall DP branch (height 660) at zoom 1.0 in a 600px tall canvas:
    // panning bottom into view would push parent off top, so parent top anchors at padding (24).
    const result = computeBranchRevealViewport({
      viewport: { x: 0, y: 0, zoom: 1 },
      previousParentPosition: { x: 100, y: 200 },
      nextParentPosition: { x: 100, y: 200 },
      branchBounds: { minX: 100, minY: 200, maxX: 320, maxY: 860 },
      canvasSize: { width: 1000, height: 600 },
      padding: 24,
    });

    expect(result.didPan).toBe(true);
    expect(result.viewport.zoom).toBe(1);
    expect(result.viewport.x).toBe(0);
    // Parent top screen Y is pinned at padding (24), not pushed negative
    expect(200 * result.viewport.zoom + result.viewport.y).toBe(24);
  });
});
