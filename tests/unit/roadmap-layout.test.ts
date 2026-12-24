import { Position } from "@xyflow/react";
import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import {
  getPrerequisiteEdgeId,
  PREREQUISITE_EDGES,
  ROADMAP_REGIONS,
} from "@/lib/curriculum/roadmap-graph";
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
  type RegionFlowNode,
  type StudyStepFlowNode,
  type TopicFlowNode,
} from "@/lib/roadmap/layout";

interface Rect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

describe("roadmap ELK dependency layout", () => {
  it("lays out all 25 topics inside the six agreed regions with rounded orthogonal connectors and zero overlaps", async () => {
    const curriculum = loadPracticeCurriculum();
    const layout = await layoutDependencyRoadmap(
      curriculum.topics,
      PREREQUISITE_EDGES,
      curriculum.topics[0]?.id,
    );

    const regionNodes = layout.nodes.filter(
      (node): node is RegionFlowNode => node.type === "region",
    );
    const topicNodes = layout.nodes.filter(
      (node): node is TopicFlowNode => node.type === "topic",
    );

    expect(regionNodes).toHaveLength(6);
    expect(regionNodes.map((node) => node.data.region)).toEqual([...ROADMAP_REGIONS]);
    for (const regionNode of regionNodes) {
      expect(regionNode.selectable).toBe(false);
      expect(regionNode.focusable).toBe(false);
      expect(regionNode.draggable).toBe(false);
      expect(Number.isFinite(regionNode.position.x)).toBe(true);
      expect(Number.isFinite(regionNode.position.y)).toBe(true);
      expect(regionNode.data.width).toBeGreaterThan(TOPIC_NODE_WIDTH);
      expect(regionNode.data.height).toBeGreaterThan(TOPIC_NODE_HEIGHT);
    }

    expect(topicNodes).toHaveLength(25);
    expect(topicNodes.filter((node) => node.data.isRecommended).map((node) => node.id)).toEqual([
      "topic-1",
    ]);
    expect(topicNodes.find((node) => node.id === "topic-1")?.ariaLabel).toContain(
      "recommended next",
    );
    expect(topicNodes.find((node) => node.id === "topic-2")?.ariaLabel).not.toContain(
      "recommended next",
    );

    const topicById = new Map<string, TopicFlowNode>();
    for (const topicNode of topicNodes) {
      topicById.set(topicNode.id, topicNode);
      expect(Number.isFinite(topicNode.position.x)).toBe(true);
      expect(Number.isFinite(topicNode.position.y)).toBe(true);
      expect(topicNode.sourcePosition).toBe(Position.Right);
      expect(topicNode.targetPosition).toBe(Position.Left);
      expect(topicNode.data.traceState).toBe("idle");
    }

    // Zero overlaps between any two region containers
    const regionRects: Rect[] = regionNodes.map((node) => ({
      id: node.id,
      x: node.position.x,
      y: node.position.y,
      width: node.data.width,
      height: node.data.height,
    }));
    for (let i = 0; i < regionRects.length; i += 1) {
      for (let j = i + 1; j < regionRects.length; j += 1) {
        expect(rectsOverlap(regionRects[i], regionRects[j])).toBe(false);
      }
    }

    // Zero overlaps between any two topic nodes, and every topic sits inside its owning region
    const regionByName = new Map(regionNodes.map((node) => [node.data.region, node]));
    const topicRects: Rect[] = topicNodes.map((node) => ({
      id: node.id,
      x: node.position.x,
      y: node.position.y,
      width: TOPIC_NODE_WIDTH,
      height: TOPIC_NODE_HEIGHT,
    }));
    for (let i = 0; i < topicRects.length; i += 1) {
      for (let j = i + 1; j < topicRects.length; j += 1) {
        expect(rectsOverlap(topicRects[i], topicRects[j])).toBe(false);
      }
    }
    for (const topicNode of topicNodes) {
      const region = regionByName.get(topicNode.data.topic.region);
      expect(region).toBeDefined();
      expect(topicNode.position.x).toBeGreaterThanOrEqual(region!.position.x);
      expect(topicNode.position.y).toBeGreaterThanOrEqual(region!.position.y);
      expect(topicNode.position.x + TOPIC_NODE_WIDTH).toBeLessThanOrEqual(
        region!.position.x + region!.data.width,
      );
      expect(topicNode.position.y + TOPIC_NODE_HEIGHT).toBeLessThanOrEqual(
        region!.position.y + region!.data.height,
      );
    }

    // All 28 prerequisite edges are rounded orthogonal smoothstep connectors flowing left-to-right
    expect(layout.edges).toHaveLength(PREREQUISITE_EDGES.length);
    const expectedEdgeIds = new Set(PREREQUISITE_EDGES.map(getPrerequisiteEdgeId));
    for (const edge of layout.edges) {
      expect(expectedEdgeIds.has(edge.id)).toBe(true);
      expect(edge.type).toBe("smoothstep");
      expect(edge.pathOptions?.borderRadius).toBeGreaterThan(0);

      const sourceNode = topicById.get(edge.source);
      const targetNode = topicById.get(edge.target);
      expect(sourceNode).toBeDefined();
      expect(targetNode).toBeDefined();
      expect(sourceNode!.position.x + TOPIC_NODE_WIDTH).toBeLessThanOrEqual(
        targetNode!.position.x,
      );
    }
  });

  it("produces deterministic positions across repeated runs", async () => {
    const curriculum = loadPracticeCurriculum();
    const first = await layoutDependencyRoadmap(
      curriculum.topics,
      PREREQUISITE_EDGES,
      curriculum.topics[0]?.id,
    );
    const second = await layoutDependencyRoadmap(
      curriculum.topics,
      PREREQUISITE_EDGES,
      curriculum.topics[0]?.id,
    );

    expect(second.nodes.map((node) => ({ id: node.id, position: node.position }))).toEqual(
      first.nodes.map((node) => ({ id: node.id, position: node.position })),
    );
  });
});

describe("roadmap study path layout", () => {
  it("lays out all 26 curated study path steps in deterministic non-overlapping serpentine order with rounded orthogonal connectors", () => {
    const curriculum = loadPracticeCurriculum();
    const studyPath = buildStudyPath(curriculum);
    const recommended = getNextRecommendedStudyTarget(studyPath);
    const layout = layoutStudyPathRoadmap(studyPath, recommended?.stepId);

    const stepNodes = layout.nodes.filter(
      (node): node is StudyStepFlowNode => node.type === "studyStep",
    );

    expect(stepNodes).toHaveLength(26);
    expect(layout.edges).toHaveLength(25);

    // Only the initial recommended step (Arrays, step 1) is highlighted
    expect(stepNodes.filter((node) => node.data.isRecommended).map((node) => node.id)).toEqual([
      "study-step-1",
    ]);
    expect(stepNodes.find((node) => node.id === "study-step-1")?.ariaLabel).toContain(
      "recommended next",
    );
    expect(stepNodes.find((node) => node.id === "study-step-2")?.ariaLabel).not.toContain(
      "recommended next",
    );

    // Step 9 (return to Strings #101) carries its Binary search dependency label
    const returnStepNode = stepNodes.find((node) => node.id === "study-step-9");
    expect(returnStepNode?.data.step.topicId).toBe("topic-2");
    expect(returnStepNode?.data.step.isReturnVisit).toBe(true);
    expect(returnStepNode?.data.dependencyLabels).toEqual(["Binary search"]);

    // Zero overlaps between any two study path step nodes
    const stepRects: Rect[] = stepNodes.map((node) => ({
      id: node.id,
      x: node.position.x,
      y: node.position.y,
      width: STUDY_STEP_NODE_WIDTH,
      height: STUDY_STEP_NODE_HEIGHT,
    }));
    for (let i = 0; i < stepRects.length; i += 1) {
      expect(Number.isFinite(stepRects[i].x)).toBe(true);
      expect(Number.isFinite(stepRects[i].y)).toBe(true);
      for (let j = i + 1; j < stepRects.length; j += 1) {
        expect(rectsOverlap(stepRects[i], stepRects[j])).toBe(false);
      }
    }

    // Every edge connects consecutive study steps using rounded orthogonal connectors
    // and aligns horizontally on row runs and vertically on serpentine row turns
    const nodeById = new Map(stepNodes.map((node) => [node.id, node]));
    for (let index = 0; index < layout.edges.length; index += 1) {
      const edge = layout.edges[index];
      const source = nodeById.get(edge.source);
      const target = nodeById.get(edge.target);
      expect(source).toBeDefined();
      expect(target).toBeDefined();
      expect(edge.type).toBe("smoothstep");
      expect(edge.pathOptions?.borderRadius).toBeGreaterThan(0);

      const sameRow = source!.position.y === target!.position.y;
      const sameCol = source!.position.x === target!.position.x;
      expect(sameRow || sameCol).toBe(true);

      if (sameCol) {
        expect(source!.sourcePosition).toBe(Position.Bottom);
        expect(target!.targetPosition).toBe(Position.Top);
        expect(target!.position.y).toBeGreaterThan(source!.position.y);
      } else if (target!.position.x > source!.position.x) {
        expect(source!.sourcePosition).toBe(Position.Right);
        expect(target!.targetPosition).toBe(Position.Left);
      } else {
        expect(source!.sourcePosition).toBe(Position.Left);
        expect(target!.targetPosition).toBe(Position.Right);
      }
    }
  });
});
