import { describe, expect, it } from "vitest";
import {
  deriveEdgeProgressState,
  styleRoadmapEdge,
} from "@/components/roadmap/roadmap-edge-styles";
import type { RoadmapFlowEdge } from "@/lib/roadmap/layout";

function makeEdge(
  id: string,
  source: string,
  target: string,
  edgeKind: "prerequisite" | "study-path" | "subtopic-branch" | "internal-study-path" = "prerequisite",
): RoadmapFlowEdge {
  return {
    id,
    type: "smoothstep",
    source,
    target,
    data: {
      traceState: "idle",
      edgeKind,
    },
  };
}

describe("deriveEdgeProgressState", () => {
  it("returns unvisited when neither endpoint has any covered attempts", () => {
    expect(
      deriveEdgeProgressState(
        "prerequisite",
        { totalCount: 12, coveredCount: 0, independentCount: 0 },
        { totalCount: 15, coveredCount: 0, independentCount: 0 },
      ),
    ).toBe("unvisited");

    expect(deriveEdgeProgressState("prerequisite", undefined, undefined)).toBe("unvisited");
  });

  it("returns in-progress when either endpoint has partial progress or only one endpoint is completed", () => {
    expect(
      deriveEdgeProgressState(
        "prerequisite",
        { totalCount: 12, coveredCount: 1, independentCount: 0 },
        { totalCount: 15, coveredCount: 0, independentCount: 0 },
      ),
    ).toBe("in-progress");

    expect(
      deriveEdgeProgressState(
        "prerequisite",
        { totalCount: 12, coveredCount: 12, independentCount: 4 },
        { totalCount: 15, coveredCount: 0, independentCount: 0 },
      ),
    ).toBe("in-progress");

    expect(
      deriveEdgeProgressState(
        "study-path",
        { totalCount: 12, coveredCount: 0, independentCount: 0 },
        { totalCount: 14, coveredCount: 2, independentCount: 1 },
      ),
    ).toBe("in-progress");
  });

  it("returns completed when both endpoints of a topic, study-path, or internal-study-path edge are covered", () => {
    expect(
      deriveEdgeProgressState(
        "prerequisite",
        { totalCount: 12, coveredCount: 12, independentCount: 3 },
        { totalCount: 15, coveredCount: 15, independentCount: 6 },
      ),
    ).toBe("completed");

    expect(
      deriveEdgeProgressState(
        "study-path",
        { totalCount: 14, coveredCount: 14, independentCount: 14 },
        { totalCount: 1, coveredCount: 1, independentCount: 1 },
      ),
    ).toBe("completed");

    expect(
      deriveEdgeProgressState(
        "internal-study-path",
        { totalCount: 7, coveredCount: 7, independentCount: 2 },
        { totalCount: 3, coveredCount: 3, independentCount: 1 },
      ),
    ).toBe("completed");
  });

  it("derives subtopic-branch progress solely from the target subtopic", () => {
    const parentInProgress = { totalCount: 12, coveredCount: 5, independentCount: 2 };

    expect(
      deriveEdgeProgressState(
        "subtopic-branch",
        parentInProgress,
        { totalCount: 4, coveredCount: 0, independentCount: 0 },
      ),
    ).toBe("unvisited");

    expect(
      deriveEdgeProgressState(
        "subtopic-branch",
        parentInProgress,
        { totalCount: 4, coveredCount: 2, independentCount: 1 },
      ),
    ).toBe("in-progress");

    expect(
      deriveEdgeProgressState(
        "subtopic-branch",
        parentInProgress,
        { totalCount: 4, coveredCount: 4, independentCount: 2 },
      ),
    ).toBe("completed");
  });
});

describe("styleRoadmapEdge", () => {
  it("uses neutral, muted blue, and subdued green strokes according to progress when idle", () => {
    const edge = makeEdge("edge-topic-1-to-topic-2", "topic-1", "topic-2");

    const unvisited = styleRoadmapEdge(edge, "prerequisite", "idle", "unvisited", false);
    const inProgress = styleRoadmapEdge(edge, "prerequisite", "idle", "in-progress", false);
    const completed = styleRoadmapEdge(edge, "prerequisite", "idle", "completed", false);

    expect(unvisited.style?.stroke).toBe("#364050");
    expect(unvisited.data?.progressState).toBe("unvisited");
    expect(unvisited.data?.isSelectedPath).toBe(false);

    expect(inProgress.style?.stroke).toBe("#5E7CA8");
    expect(inProgress.data?.progressState).toBe("in-progress");

    expect(completed.style?.stroke).toBe("#4E8A6A");
    expect(completed.data?.progressState).toBe("completed");
  });

  it("highlights selected paths in stronger blue with elevated zIndex while preserving progress metadata", () => {
    const edge = makeEdge("edge-topic-1-to-topic-2", "topic-1", "topic-2");

    const selected = styleRoadmapEdge(edge, "prerequisite", "idle", "completed", true);
    expect(selected.style?.stroke).toBe("#7FA2D6");
    expect(selected.style?.strokeWidth).toBe(2.25);
    expect(selected.zIndex).toBeGreaterThan(0);
    expect(selected.data?.progressState).toBe("completed");
    expect(selected.data?.isSelectedPath).toBe(true);
  });

  it("lets hover/focus trace states (traced and dimmed) take precedence over idle and selected styling", () => {
    const edge = makeEdge("edge-topic-1-to-topic-2", "topic-1", "topic-2");

    const traced = styleRoadmapEdge(edge, "prerequisite", "traced", "unvisited", false);
    expect(traced.style?.stroke).toBe("#7FA2D6");
    expect(traced.zIndex).toBe(2);

    const dimmed = styleRoadmapEdge(edge, "prerequisite", "dimmed", "completed", true);
    expect(dimmed.style?.stroke).toBe("#1C222D");
    expect(dimmed.style?.opacity).toBe(0.45);
  });

  it("fades unrelated idle edges when expansion-muted without overriding traced or selected paths", () => {
    const edge = makeEdge("edge-topic-1-to-topic-2", "topic-1", "topic-2");

    const muted = styleRoadmapEdge(edge, "prerequisite", "idle", "unvisited", false, true);
    expect(muted.style?.stroke).toBe("#1C222D");
    expect(muted.style?.opacity).toBe(0.45);
    expect(muted.data?.expansionMuted).toBe(true);

    const traced = styleRoadmapEdge(edge, "prerequisite", "traced", "unvisited", false, true);
    expect(traced.style?.stroke).toBe("#7FA2D6");
    expect(traced.style?.opacity).toBe(1);
  });
});
