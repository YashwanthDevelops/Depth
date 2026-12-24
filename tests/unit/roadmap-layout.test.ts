import { Position } from "@xyflow/react";
import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import {
  getPrerequisiteEdgeId,
  PREREQUISITE_EDGES,
  ROADMAP_REGIONS,
} from "@/lib/curriculum/roadmap-graph";
import {
  layoutDependencyRoadmap,
  TOPIC_NODE_HEIGHT,
  TOPIC_NODE_WIDTH,
  type RegionFlowNode,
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
