import { describe, expect, it } from "vitest";
import {
  getPrerequisiteEdgeId,
  PREREQUISITE_EDGES,
  ROADMAP_REGIONS,
  traceTopicPrerequisites,
} from "@/lib/curriculum/roadmap-graph";
import type { PrerequisiteEdge } from "@/lib/curriculum/types";

describe("roadmap prerequisite tracing", () => {
  it("lists the six agreed regions in canonical roadmap order", () => {
    expect(ROADMAP_REGIONS).toEqual([
      "Foundations",
      "Array techniques",
      "Mathematical foundations",
      "Linear structures",
      "Recursive and hierarchical structures",
      "Advanced algorithms",
    ]);
  });

  it("returns an empty trace when no topic is active", () => {
    const trace = traceTopicPrerequisites(null, PREREQUISITE_EDGES);

    expect(trace.activeTopicId).toBeNull();
    expect([...trace.directPrerequisiteIds]).toEqual([]);
    expect([...trace.prerequisiteTopicIds]).toEqual([]);
    expect([...trace.tracedEdgeIds]).toEqual([]);
  });

  it("returns no prerequisite nodes or edges for root topics", () => {
    for (const rootId of ["topic-1", "topic-11", "topic-13"]) {
      const trace = traceTopicPrerequisites(rootId, PREREQUISITE_EDGES);

      expect(trace.activeTopicId).toBe(rootId);
      expect([...trace.directPrerequisiteIds]).toEqual([]);
      expect([...trace.prerequisiteTopicIds]).toEqual([]);
      expect([...trace.tracedEdgeIds]).toEqual([]);
    }
  });

  it("traces diamond prerequisite chains with direct and transitive ancestors", () => {
    // 6 Sliding window <- 3 Hashing, 5 Two pointers; 3 <- 1; 5 <- 4 <- 1
    const trace = traceTopicPrerequisites("topic-6", PREREQUISITE_EDGES);

    expect(trace.activeTopicId).toBe("topic-6");
    expect([...trace.directPrerequisiteIds].sort()).toEqual(["topic-3", "topic-5"]);
    expect([...trace.prerequisiteTopicIds].sort()).toEqual([
      "topic-1",
      "topic-3",
      "topic-4",
      "topic-5",
    ]);
    expect([...trace.tracedEdgeIds].sort()).toEqual(
      [
        getPrerequisiteEdgeId({ prerequisiteTopicId: "topic-1", topicId: "topic-3" }),
        getPrerequisiteEdgeId({ prerequisiteTopicId: "topic-1", topicId: "topic-4" }),
        getPrerequisiteEdgeId({ prerequisiteTopicId: "topic-3", topicId: "topic-6" }),
        getPrerequisiteEdgeId({ prerequisiteTopicId: "topic-4", topicId: "topic-5" }),
        getPrerequisiteEdgeId({ prerequisiteTopicId: "topic-5", topicId: "topic-6" }),
      ].sort(),
    );
  });

  it("traces multi-region transitive prerequisites for Binary search trees", () => {
    // 21 BST <- 8 Binary search, 20 Binary trees
    // 8 <- 4 <- 1; 20 <- 13, 17; 17 <- 1
    const trace = traceTopicPrerequisites("topic-21", PREREQUISITE_EDGES);

    expect(trace.activeTopicId).toBe("topic-21");
    expect([...trace.directPrerequisiteIds].sort()).toEqual(["topic-20", "topic-8"]);
    expect([...trace.prerequisiteTopicIds].sort()).toEqual([
      "topic-1",
      "topic-13",
      "topic-17",
      "topic-20",
      "topic-4",
      "topic-8",
    ]);
    expect([...trace.tracedEdgeIds].sort()).toEqual(
      [
        getPrerequisiteEdgeId({ prerequisiteTopicId: "topic-1", topicId: "topic-4" }),
        getPrerequisiteEdgeId({ prerequisiteTopicId: "topic-4", topicId: "topic-8" }),
        getPrerequisiteEdgeId({ prerequisiteTopicId: "topic-8", topicId: "topic-21" }),
        getPrerequisiteEdgeId({ prerequisiteTopicId: "topic-1", topicId: "topic-17" }),
        getPrerequisiteEdgeId({ prerequisiteTopicId: "topic-13", topicId: "topic-20" }),
        getPrerequisiteEdgeId({ prerequisiteTopicId: "topic-17", topicId: "topic-20" }),
        getPrerequisiteEdgeId({ prerequisiteTopicId: "topic-20", topicId: "topic-21" }),
      ].sort(),
    );
  });

  it("terminates cleanly if synthetic edges contain a cycle", () => {
    const cyclicEdges: PrerequisiteEdge[] = [
      { topicId: "a", prerequisiteTopicId: "b" },
      { topicId: "b", prerequisiteTopicId: "a" },
    ];

    const trace = traceTopicPrerequisites("a", cyclicEdges);

    expect(trace.activeTopicId).toBe("a");
    expect([...trace.directPrerequisiteIds]).toEqual(["b"]);
    expect([...trace.prerequisiteTopicIds]).toEqual(["b"]);
    expect(trace.tracedEdgeIds.size).toBe(2);
  });
});
