import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import {
  buildTopicInternalPath,
  formatPracticeRanges,
  getInternalStudyPathEdgeId,
  getSubtopicBranchEdgeId,
} from "@/lib/curriculum/internal-paths";
import { buildStudyPath } from "@/lib/curriculum/study-path";

describe("topic internal learning paths", () => {
  it("formats contiguous, single, and split practice number ranges accurately", () => {
    expect(formatPracticeRanges([1, 2, 3, 4])).toBe("#1–#4");
    expect(formatPracticeRanges([101])).toBe("#101");
    expect(formatPracticeRanges([22, 23, 24, 25, 26, 101])).toBe("#22–#26, #101");
    expect(formatPracticeRanges([])).toBe("");
  });

  it("exposes all 46 ordered subtopics across the 25 topics with non-blocking internal study paths only for multi-step topics", () => {
    const curriculum = loadPracticeCurriculum();
    let totalSubtopics = 0;
    const multiStepTopicIds: string[] = [];

    for (const topic of curriculum.topics) {
      const path = buildTopicInternalPath(topic);
      totalSubtopics += path.steps.length;

      expect(path.topicId).toBe(topic.id);
      expect(path.steps.map((step) => step.title)).toEqual(
        topic.subtopics.map((subtopic) => subtopic.title),
      );
      expect(path.steps.map((step) => step.order)).toEqual(
        topic.subtopics.map((_, index) => index + 1),
      );

      // Every subtopic connects directly to the parent topic as a non-blocking branch
      expect(path.branchEdges).toHaveLength(topic.subtopics.length);
      for (const step of path.steps) {
        expect(
          path.branchEdges.some(
            (edge) =>
              edge.id === getSubtopicBranchEdgeId(topic.id, step.id) &&
              edge.sourceId === topic.id &&
              edge.targetId === step.id &&
              edge.kind === "subtopic-branch",
          ),
        ).toBe(true);
      }

      if (topic.subtopics.length > 1) {
        multiStepTopicIds.push(topic.id);
        expect(path.isMultiStep).toBe(true);
        expect(path.studyPathEdges).toHaveLength(topic.subtopics.length - 1);
        for (let index = 1; index < path.steps.length; index += 1) {
          const prev = path.steps[index - 1];
          const curr = path.steps[index];
          expect(path.studyPathEdges[index - 1]).toEqual({
            id: getInternalStudyPathEdgeId(prev.id, curr.id),
            sourceId: prev.id,
            targetId: curr.id,
            kind: "internal-study-path",
            nonBlocking: true,
          });
        }
      } else {
        expect(path.isMultiStep).toBe(false);
        expect(path.studyPathEdges).toEqual([]);
      }
    }

    expect(totalSubtopics).toBe(46);
    expect(multiStepTopicIds).toHaveLength(13);
  });

  it("exposes all seven Dynamic Programming groups in exact library order with six non-blocking internal study path links", () => {
    const curriculum = loadPracticeCurriculum();
    const dpTopic = curriculum.topics.find((topic) => topic.id === "topic-25");
    expect(dpTopic).toBeDefined();

    const dpPath = buildTopicInternalPath(dpTopic!);
    expect(dpPath.isMultiStep).toBe(true);
    expect(dpPath.steps).toHaveLength(7);
    expect(dpPath.branchEdges).toHaveLength(7);
    expect(dpPath.studyPathEdges).toHaveLength(6);

    expect(
      dpPath.steps.map((step) => ({
        order: step.order,
        title: step.title,
        questionCount: step.questionCount,
        practiceRangeLabel: step.practiceRangeLabel,
      })),
    ).toEqual([
      { order: 1, title: "Linear states", questionCount: 7, practiceRangeLabel: "#247–#253" },
      { order: 2, title: "Grid paths", questionCount: 5, practiceRangeLabel: "#254–#258" },
      { order: 3, title: "Knapsack and subsets", questionCount: 7, practiceRangeLabel: "#259–#265" },
      { order: 4, title: "Sequences and strings", questionCount: 9, practiceRangeLabel: "#266–#274" },
      { order: 5, title: "Trading states", questionCount: 4, practiceRangeLabel: "#275–#278" },
      { order: 6, title: "Interval decisions", questionCount: 4, practiceRangeLabel: "#279–#282" },
      {
        order: 7,
        title: "Tree, graph and subset states",
        questionCount: 6,
        practiceRangeLabel: "#283–#288",
      },
    ]);

    for (const edge of dpPath.studyPathEdges) {
      expect(edge.kind).toBe("internal-study-path");
      expect(edge.nonBlocking).toBe(true);
    }
  });

  it("handles split practice ranges in Strings and scopes subtopics accurately for study path visits", () => {
    const curriculum = loadPracticeCurriculum();
    const stringsTopic = curriculum.topics.find((topic) => topic.id === "topic-2")!;
    const fullStringsPath = buildTopicInternalPath(stringsTopic);

    expect(fullStringsPath.steps.map((step) => step.practiceRangeLabel)).toEqual([
      "#13–#19",
      "#20–#21",
      "#22–#26, #101",
    ]);

    const studyPath = buildStudyPath(curriculum);
    const initialStringsStep = studyPath.steps[1]; // Step 2: #13-#26
    const returnStringsStep = studyPath.steps[8]; // Step 9: #101

    const initialScoped = buildTopicInternalPath(
      initialStringsStep.topic,
      initialStringsStep.questions,
      initialStringsStep.id,
    );
    expect(initialScoped.isMultiStep).toBe(true);
    expect(initialScoped.steps.map((s) => ({ title: s.title, count: s.questionCount, range: s.practiceRangeLabel }))).toEqual([
      { title: "Scanning and parsing", count: 7, range: "#13–#19" },
      { title: "Palindrome centers", count: 2, range: "#20–#21" },
      { title: "Exact matching", count: 5, range: "#22–#26" },
    ]);

    const returnScoped = buildTopicInternalPath(
      returnStringsStep.topic,
      returnStringsStep.questions,
      returnStringsStep.id,
    );
    expect(returnScoped.isMultiStep).toBe(false);
    expect(returnScoped.studyPathEdges).toEqual([]);
    expect(returnScoped.steps.map((s) => ({ title: s.title, count: s.questionCount, range: s.practiceRangeLabel }))).toEqual([
      { title: "Exact matching", count: 1, range: "#101" },
    ]);
  });
});
