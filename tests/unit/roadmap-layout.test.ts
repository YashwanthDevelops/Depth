import { describe, expect, it } from "vitest";
import { loadArraysTopic } from "@/lib/curriculum/loader";
import { layoutTopicNodes } from "@/lib/roadmap/layout";

describe("roadmap ELK layout (Seam 2)", () => {
  it("computes deterministic ELK node positions and marks Arrays as the recommended starting node", async () => {
    const arrays = loadArraysTopic();
    const nodes = await layoutTopicNodes([arrays]);

    expect(nodes).toHaveLength(1);
    const [arraysNode] = nodes;

    expect(arraysNode.id).toBe("topic-1");
    expect(arraysNode.type).toBe("topic");
    expect(Number.isFinite(arraysNode.position.x)).toBe(true);
    expect(Number.isFinite(arraysNode.position.y)).toBe(true);
    expect(arraysNode.data.topic.title).toBe("Arrays");
    expect(arraysNode.data.topic.questionCount).toBe(12);
    expect(arraysNode.data.isRecommended).toBe(true);
  });
});
