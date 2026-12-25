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
  isSubtopicFlowNode,
  layoutDependencyRoadmap,
  layoutStudyPathRoadmap,
  STUDY_STEP_NODE_HEIGHT,
  STUDY_STEP_NODE_WIDTH,
  SUBTOPIC_NODE_HEIGHT,
  SUBTOPIC_NODE_WIDTH,
  TOPIC_NODE_HEIGHT,
  TOPIC_NODE_WIDTH,
  type RegionFlowNode,
  type StudyStepFlowNode,
  type SubtopicFlowNode,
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
  it("uses 200x100 starting topic cards and fits all incident ports inside card height", async () => {
    expect(TOPIC_NODE_WIDTH).toBe(200);
    expect(TOPIC_NODE_HEIGHT).toBe(100);

    const curriculum = loadPracticeCurriculum();
    const layout = await layoutDependencyRoadmap(
      curriculum.topics,
      PREREQUISITE_EDGES,
      curriculum.topics[0]?.id,
    );
    const topicNodes = layout.nodes.filter(
      (node): node is TopicFlowNode => node.type === "topic",
    );

    for (const topicNode of topicNodes) {
      expect(topicNode.initialWidth).toBe(200);
      expect(topicNode.initialHeight).toBe(100);
      for (const side of [true, false]) {
        const tops = topicNode.data.ports
          .filter((port) => port.outgoing === side)
          .map((port) => port.top);
        expect(new Set(tops).size).toBe(tops.length);
        for (const top of tops) {
          expect(top).toBeGreaterThanOrEqual(8);
          expect(top).toBeLessThanOrEqual(TOPIC_NODE_HEIGHT - 8);
        }
      }
    }
  });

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

  it("expands Dynamic programming and multi-step topics in dependency view with ordered subtopics, non-blocking internal paths, zero overlap, and exact reflow on collapse", async () => {
    const curriculum = loadPracticeCurriculum();
    const baseline = await layoutDependencyRoadmap(
      curriculum.topics,
      PREREQUISITE_EDGES,
      curriculum.topics[0]?.id,
    );

    // Expand Dynamic programming (7 subtopics) + Arrays (3 subtopics) + Sorting (1 subtopic) simultaneously
    const expanded = await layoutDependencyRoadmap(
      curriculum.topics,
      PREREQUISITE_EDGES,
      curriculum.topics[0]?.id,
      new Set(["topic-25", "topic-1", "topic-4"]),
    );

    const regionNodes = expanded.nodes.filter(
      (node): node is RegionFlowNode => node.type === "region",
    );
    const topicNodes = expanded.nodes.filter(
      (node): node is TopicFlowNode => node.type === "topic",
    );
    const subtopicNodes = expanded.nodes.filter(isSubtopicFlowNode);

    expect(regionNodes).toHaveLength(6);
    expect(topicNodes).toHaveLength(25);
    expect(subtopicNodes).toHaveLength(7 + 3 + 1);

    // Dynamic programming exposes all 7 groups in exact vertical top-to-bottom order
    // and interleaved immediately after topic-25 for natural keyboard Tab order
    const dpTopicIndex = expanded.nodes.findIndex((node) => node.id === "topic-25");
    expect(dpTopicIndex).toBeGreaterThanOrEqual(0);
    const followingSeven = expanded.nodes.slice(dpTopicIndex + 1, dpTopicIndex + 8);
    expect(followingSeven.every(isSubtopicFlowNode)).toBe(true);

    const dpSubtopics = subtopicNodes
      .filter((node) => node.data.step.topicId === "topic-25")
      .sort((a, b) => a.position.y - b.position.y);
    expect(dpSubtopics.map((node) => node.id)).toEqual(followingSeven.map((node) => node.id));
    expect(dpSubtopics.map((node) => node.data.step.title)).toEqual([
      "Linear states",
      "Grid paths",
      "Knapsack and subsets",
      "Sequences and strings",
      "Trading states",
      "Interval decisions",
      "Tree, graph and subset states",
    ]);

    // Edges preserve all 28 prerequisites + 11 subtopic branches + (6 DP + 2 Arrays + 0 Sorting) internal study paths
    const prerequisiteEdges = expanded.edges.filter(
      (edge) => edge.data?.edgeKind === "prerequisite",
    );
    const branchEdges = expanded.edges.filter(
      (edge) => edge.data?.edgeKind === "subtopic-branch",
    );
    const internalPathEdges = expanded.edges.filter(
      (edge) => edge.data?.edgeKind === "internal-study-path",
    );
    expect(prerequisiteEdges).toHaveLength(28);
    expect(branchEdges).toHaveLength(11);
    expect(internalPathEdges).toHaveLength(8);
    expect(
      internalPathEdges.filter((edge) => edge.source.startsWith("topic-25-")),
    ).toHaveLength(6);
    expect(
      internalPathEdges.filter((edge) => edge.source.startsWith("topic-4-")),
    ).toHaveLength(0);

    // Zero overlaps across all regions, and zero overlaps across all topics + subtopics combined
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

    const cardRects: Rect[] = [
      ...topicNodes.map((node) => ({
        id: node.id,
        x: node.position.x,
        y: node.position.y,
        width: TOPIC_NODE_WIDTH,
        height: TOPIC_NODE_HEIGHT,
      })),
      ...subtopicNodes.map((node) => ({
        id: node.id,
        x: node.position.x,
        y: node.position.y,
        width: SUBTOPIC_NODE_WIDTH,
        height: SUBTOPIC_NODE_HEIGHT,
      })),
    ];
    for (let i = 0; i < cardRects.length; i += 1) {
      for (let j = i + 1; j < cardRects.length; j += 1) {
        expect(rectsOverlap(cardRects[i], cardRects[j])).toBe(false);
      }
    }

    // Every subtopic sits strictly inside its parent topic's region container
    const regionByName = new Map(regionNodes.map((node) => [node.data.region, node]));
    const topicById = new Map(topicNodes.map((node) => [node.id, node]));
    for (const subtopicNode of subtopicNodes) {
      const parentTopic = topicById.get(subtopicNode.data.step.topicId)!;
      const region = regionByName.get(parentTopic.data.topic.region)!;
      expect(subtopicNode.position.x).toBeGreaterThanOrEqual(region.position.x);
      expect(subtopicNode.position.y).toBeGreaterThan(parentTopic.position.y + TOPIC_NODE_HEIGHT);
      expect(subtopicNode.position.x + SUBTOPIC_NODE_WIDTH).toBeLessThanOrEqual(
        region.position.x + region.data.width,
      );
      expect(subtopicNode.position.y + SUBTOPIC_NODE_HEIGHT).toBeLessThanOrEqual(
        region.position.y + region.data.height,
      );
    }

    // Advanced algorithms region grows taller to accommodate all 7 DP groups
    const baselineAdvRegion = baseline.nodes.find(
      (node): node is RegionFlowNode =>
        node.type === "region" && node.data.region === "Advanced algorithms",
    )!;
    const expandedAdvRegion = regionByName.get("Advanced algorithms")!;
    expect(expandedAdvRegion.data.height).toBeGreaterThan(baselineAdvRegion.data.height + 500);

    // Collapsing restores the exact deterministic baseline layout
    const collapsed = await layoutDependencyRoadmap(
      curriculum.topics,
      PREREQUISITE_EDGES,
      curriculum.topics[0]?.id,
      new Set(),
    );
    expect(collapsed.nodes.map((n) => ({ id: n.id, position: n.position }))).toEqual(
      baseline.nodes.map((n) => ({ id: n.id, position: n.position })),
    );
  });

  it("expands topics in study path view and reflows subsequent serpentine rows without overlap", () => {
    const curriculum = loadPracticeCurriculum();
    const studyPath = buildStudyPath(curriculum);
    const recommended = getNextRecommendedStudyTarget(studyPath);

    // Expand Arrays (row 0), Strings (row 0 & row 1 return), and Dynamic programming (row 4)
    const expanded = layoutStudyPathRoadmap(
      studyPath,
      recommended?.stepId,
      curriculum.topics,
      new Set(["topic-1", "topic-2", "topic-25"]),
    );

    const stepNodes = expanded.nodes.filter(
      (node): node is StudyStepFlowNode => node.type === "studyStep",
    );
    const subtopicNodes = expanded.nodes.filter(
      (node): node is SubtopicFlowNode => node.type === "subtopic",
    );

    // Arrays (3) + Strings step 2 (3) + Strings return step 9 (1) + DP step 26 (7) = 14 subtopic nodes
    expect(subtopicNodes).toHaveLength(14);

    // Zero overlaps across all 26 steps + 14 subtopics
    const allRects: Rect[] = [
      ...stepNodes.map((node) => ({
        id: node.id,
        x: node.position.x,
        y: node.position.y,
        width: STUDY_STEP_NODE_WIDTH,
        height: STUDY_STEP_NODE_HEIGHT,
      })),
      ...subtopicNodes.map((node) => ({
        id: node.id,
        x: node.position.x,
        y: node.position.y,
        width: SUBTOPIC_NODE_WIDTH,
        height: SUBTOPIC_NODE_HEIGHT,
      })),
    ];
    for (let i = 0; i < allRects.length; i += 1) {
      for (let j = i + 1; j < allRects.length; j += 1) {
        expect(rectsOverlap(allRects[i], allRects[j])).toBe(false);
      }
    }

    // Row 1 steps shift down below Row 0's expanded subtopics
    const row0SubtopicsMaxY = Math.max(
      ...subtopicNodes
        .filter((n) => n.data.parentNodeId === "study-step-1" || n.data.parentNodeId === "study-step-2")
        .map((n) => n.position.y + SUBTOPIC_NODE_HEIGHT),
    );
    const row1Step = stepNodes.find((n) => n.id === "study-step-7")!;
    expect(row1Step.position.y).toBeGreaterThan(row0SubtopicsMaxY);

    // Expanding serpentine turn-around steps (Step 6 on right edge, Step 12 on left edge)
    // routes their outgoing connectors laterally around subtopics instead of through them
    const turnExpanded = layoutStudyPathRoadmap(
      studyPath,
      recommended?.stepId,
      curriculum.topics,
      new Set(["topic-6", "topic-11"]),
    );
    const turnSteps = turnExpanded.nodes.filter(
      (node): node is StudyStepFlowNode => node.type === "studyStep",
    );
    const step6 = turnSteps.find((n) => n.id === "study-step-6")!;
    const step12 = turnSteps.find((n) => n.id === "study-step-12")!;
    expect(step6.data.step.topicId).toBe("topic-6");
    expect(step12.data.step.topicId).toBe("topic-11");
    expect(step6.sourcePosition).toBe(Position.Right);
    expect(step12.sourcePosition).toBe(Position.Left);
    for (const step of [step6, step12]) {
      const turn = turnExpanded.edges.find(edge =>
        edge.source === step.id && edge.data?.edgeKind === "study-path")!;
      const route = turn.data?.route;
      expect(route).toBeDefined();
      const children = turnExpanded.nodes.filter(isSubtopicFlowNode)
        .filter(child => child.data.parentNodeId === step.id);
      for (const child of children) {
        const outside = step === step6
          ? route![1].x - child.position.x - SUBTOPIC_NODE_WIDTH
          : child.position.x - route![1].x;
        expect(outside).toBeGreaterThanOrEqual(20);
        expect(route!.at(-2)!.y).toBeGreaterThan(child.position.y + SUBTOPIC_NODE_HEIGHT);
      }
    }
  });
});

it("keeps prerequisite lanes separate and clear of cards and region headings", async () => {
  const { topics } = loadPracticeCurriculum();
  for (const expanded of [[], ["topic-1", "topic-4"], topics.map(t => t.id)]) {
    const { nodes, edges } = await layoutDependencyRoadmap(
      topics, PREREQUISITE_EDGES, undefined, new Set(expanded),
    );
    const ports = new Set<string>();
    const lanes = new Map<string, [number, number][]>();
    for (const edge of edges.filter(e => e.data?.edgeKind === "prerequisite")) {
      const route = edge.data?.route;
      expect(route?.length).toBeGreaterThanOrEqual(2);
      for (const point of [route![0], route!.at(-1)!]) {
        const key = JSON.stringify(point);
        expect(ports.has(key)).toBe(false);
        ports.add(key);
      }
      for (const [i, end] of route!.entries()) {
        if (!i) continue;
        const start = route![i - 1];
        expect(start.x === end.x || start.y === end.y).toBe(true);
        const vertical = start.x === end.x;
        const lane = vertical ? `x=${start.x}` : `y=${start.y}`;
        const [low, high] = (vertical ? [start.y, end.y] : [start.x, end.x]).sort((a,b) => a-b);
        const occupied = lanes.get(lane) ?? [];
        for (const [from, to] of occupied) {
          expect(Math.min(high, to) - Math.max(low, from), lane).toBeLessThanOrEqual(0);
        }
        occupied.push([low, high]);
        lanes.set(lane, occupied);
        for (const node of nodes) {
          if (node.id === edge.source || node.id === edge.target) continue;
          const { x, y } = node.position;
          const height = node.type === "region" ? 34 : node.initialHeight!;
          const clear = Math.max(start.x, end.x) <= x - 10 ||
            Math.min(start.x, end.x) >= x + node.initialWidth! + 10 ||
            Math.max(start.y, end.y) <= y - 10 ||
            Math.min(start.y, end.y) >= y + height + 10;
          if (!clear) throw new Error(JSON.stringify({edge:edge.id,start,end,node:node.id,x,y,height}));
        }
      }
    }
  }
});
