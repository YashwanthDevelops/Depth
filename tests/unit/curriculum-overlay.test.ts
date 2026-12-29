import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { PREREQUISITE_EDGES } from "@/lib/curriculum/roadmap-graph";
import {
  applyCurriculumOverlay,
  createEmptyCurriculumOverlay,
  createDraftHistory,
  moveItemInArray,
  previewIncrementalWorkload,
  pushDraft,
  redoDraft,
  sanitizeCurriculumOverlay,
  undoDraft,
  validateCurriculumDraft,
} from "@/lib/curriculum/overlay-engine";

describe("curriculum overlay engine", () => {
  const baseCurriculum = loadPracticeCurriculum();

  it("returns baseline curriculum unchanged when overlay is empty", () => {
    const overlay = createEmptyCurriculumOverlay();
    const result = applyCurriculumOverlay(baseCurriculum, PREREQUISITE_EDGES, overlay);

    expect(result.curriculum.topicCount).toBe(baseCurriculum.topicCount);
    expect(result.curriculum.questionCount).toBe(baseCurriculum.questionCount);
    expect(result.archivedQuestions).toHaveLength(0);
    expect(result.prerequisiteEdges).toEqual([...PREREQUISITE_EDGES]);
    expect(result.excludedQuestionIds.size).toBe(0);
  });

  it("moves a question to another subtopic while preserving identity, original numbering, and counting once", () => {
    const firstQuestion = baseCurriculum.orderedQuestions[0];
    const targetTopic = baseCurriculum.topics[1];
    const targetSubtopic = targetTopic.subtopics[0];

    const overlay = createEmptyCurriculumOverlay();
    overlay.questions[firstQuestion.id] = {
      id: firstQuestion.id,
      primaryTopicId: targetTopic.id,
      primarySubtopicId: targetSubtopic.id,
      secondaryTopicIds: [baseCurriculum.topics[2].id, baseCurriculum.topics[3].id],
      patternIds: ["pat-sliding-window"],
      tags: ["must-review"],
      bookmarked: true,
      extraPracticePriority: "high",
    };

    const result = applyCurriculumOverlay(baseCurriculum, PREREQUISITE_EDGES, overlay);

    // Still counted exactly once across the entire active curriculum
    expect(result.curriculum.questionCount).toBe(baseCurriculum.questionCount);
    const occurrences = result.curriculum.orderedQuestions.filter((q) => q.id === firstQuestion.id);
    expect(occurrences).toHaveLength(1);

    const moved = occurrences[0];
    expect(moved.id).toBe(firstQuestion.id);
    expect(moved.practiceNumber).toBe(firstQuestion.practiceNumber);
    expect(moved.topicId).toBe(targetTopic.id);
    expect(moved.subtopicId).toBe(targetSubtopic.id);

    // Secondary topics do not duplicate the question
    const thirdTopic = result.curriculum.topics.find((t) => t.id === baseCurriculum.topics[2].id)!;
    const inThirdTopic = thirdTopic.subtopics.some((s) =>
      s.questions.some((q) => q.id === firstQuestion.id),
    );
    expect(inThirdTopic).toBe(false);

    // Metadata preserved separately
    const meta = result.questionMetadataById.get(firstQuestion.id);
    expect(meta?.secondaryTopicIds).toEqual([baseCurriculum.topics[2].id, baseCurriculum.topics[3].id]);
    expect(meta?.patternIds).toEqual(["pat-sliding-window"]);
    expect(meta?.tags).toEqual(["must-review"]);
    expect(meta?.bookmarked).toBe(true);
    expect(meta?.extraPracticePriority).toBe("high");
    expect(meta?.originalPracticeNumber).toBe(firstQuestion.practiceNumber);
  });

  it("archives and restores a question, excluding archived work from active counts while keeping lookup intact", () => {
    const q = baseCurriculum.orderedQuestions[0];
    const overlay = createEmptyCurriculumOverlay();
    overlay.questions[q.id] = { id: q.id, archived: true };

    const archivedResult = applyCurriculumOverlay(baseCurriculum, PREREQUISITE_EDGES, overlay);
    expect(archivedResult.curriculum.questionCount).toBe(baseCurriculum.questionCount - 1);
    expect(archivedResult.archivedQuestions.map((x) => x.id)).toContain(q.id);
    expect(archivedResult.allQuestionsById.has(q.id)).toBe(true);

    // Restore
    overlay.questions[q.id] = { id: q.id, archived: false };
    const restoredResult = applyCurriculumOverlay(baseCurriculum, PREREQUISITE_EDGES, overlay);
    expect(restoredResult.curriculum.questionCount).toBe(baseCurriculum.questionCount);
    expect(restoredResult.archivedQuestions).toHaveLength(0);
  });

  it("adds custom external questions and supports excluding them from the plan", () => {
    const topic = baseCurriculum.topics[0];
    const subtopic = topic.subtopics[0];
    const overlay = createEmptyCurriculumOverlay();
    overlay.questions["ext-custom-1"] = {
      id: "ext-custom-1",
      isCustom: true,
      platform: "other",
      externalId: "CF-123A",
      title: "Custom Graph Drill",
      url: "https://codeforces.com/problemset/problem/123/A",
      difficulty: "Medium",
      primaryTopicId: topic.id,
      primarySubtopicId: subtopic.id,
      excludedFromPlan: true,
    };

    const result = applyCurriculumOverlay(baseCurriculum, PREREQUISITE_EDGES, overlay);
    expect(result.curriculum.questionCount).toBe(baseCurriculum.questionCount + 1);
    expect(result.excludedQuestionIds.has("ext-custom-1")).toBe(true);
    const added = result.allQuestionsById.get("ext-custom-1");
    expect(added?.title).toBe("Custom Graph Drill");
    expect(added?.topicId).toBe(topic.id);
    expect(added?.subtopicId).toBe(subtopic.id);
  });

  it("validates prerequisite cycles, self-loops, unknown topics, and empty titles", () => {
    const valid = validateCurriculumDraft(baseCurriculum, PREREQUISITE_EDGES, createEmptyCurriculumOverlay());
    expect(valid.valid).toBe(true);
    expect(valid.errors).toHaveLength(0);

    // Self-loop
    const selfLoopOverlay = createEmptyCurriculumOverlay();
    selfLoopOverlay.prerequisiteEdgesOverride = [
      { topicId: "topic-1", prerequisiteTopicId: "topic-1" },
    ];
    const selfLoopRes = validateCurriculumDraft(baseCurriculum, PREREQUISITE_EDGES, selfLoopOverlay);
    expect(selfLoopRes.valid).toBe(false);
    expect(selfLoopRes.errors.some((e) => e.kind === "self_loop")).toBe(true);

    // Cycle: topic-1 -> topic-2 -> topic-1
    const cycleOverlay = createEmptyCurriculumOverlay();
    cycleOverlay.prerequisiteEdgesOverride = [
      { topicId: "topic-2", prerequisiteTopicId: "topic-1" },
      { topicId: "topic-1", prerequisiteTopicId: "topic-2" },
    ];
    const cycleRes = validateCurriculumDraft(baseCurriculum, PREREQUISITE_EDGES, cycleOverlay);
    expect(cycleRes.valid).toBe(false);
    expect(cycleRes.errors.some((e) => e.kind === "cycle")).toBe(true);

    // Empty topic title & unknown prerequisite topic
    const badMetaOverlay = createEmptyCurriculumOverlay();
    badMetaOverlay.customTopics.push({ id: "topic-custom-1", title: "   ", region: "Foundations" });
    badMetaOverlay.prerequisiteEdgesOverride = [
      { topicId: "topic-2", prerequisiteTopicId: "topic-missing" },
    ];
    const badMetaRes = validateCurriculumDraft(baseCurriculum, PREREQUISITE_EDGES, badMetaOverlay);
    expect(badMetaRes.valid).toBe(false);
    expect(badMetaRes.errors.some((e) => e.kind === "empty_title")).toBe(true);
    expect(badMetaRes.errors.some((e) => e.kind === "unknown_topic")).toBe(true);
  });

  it("previews incremental workload and preserves deadline budget estimate", () => {
    const preview = previewIncrementalWorkload(
      [
        { difficulty: "Easy", excludedFromPlan: false },
        { difficulty: "Medium", excludedFromPlan: false },
        { difficulty: "Hard", excludedFromPlan: true },
      ],
      60,
    );
    // Easy = 15+5=20, Medium = 30+10=40, Hard excluded
    expect(preview.includedCount).toBe(2);
    expect(preview.excludedCount).toBe(1);
    expect(preview.solveMinutes).toBe(45);
    expect(preview.reflectionMinutes).toBe(15);
    expect(preview.totalMinutes).toBe(60);
    expect(preview.extraDaysEstimate).toBe(1);
  });

  it("supports undo/redo draft history and keyboard array reordering", () => {
    let history = createDraftHistory(["a", "b", "c"]);
    history = pushDraft(history, moveItemInArray(history.present, 0, 2));
    expect(history.present).toEqual(["b", "c", "a"]);

    history = undoDraft(history);
    expect(history.present).toEqual(["a", "b", "c"]);

    history = redoDraft(history);
    expect(history.present).toEqual(["b", "c", "a"]);
  });

  it("sanitizes corrupted overlay payloads safely", () => {
    const clean = sanitizeCurriculumOverlay({
      version: 99,
      customTopics: [{ id: "topic-x", title: "Extra", region: "InvalidRegion" }],
      questions: {
        "lc-1": { id: "lc-1", tags: ["dp", "  ", 42], extraPracticePriority: "invalid" },
        "": { id: "" },
      },
    });
    expect(clean.customTopics[0].region).toBe("Foundations");
    expect(clean.questions["lc-1"].tags).toEqual(["dp"]);
    expect(clean.questions["lc-1"].extraPracticePriority).toBeUndefined();
    expect(clean.questions[""]).toBeUndefined();
  });

  it("reorders problems within a subtopic while preserving stable IDs and original practice numbers", () => {
    const baseSubtopic = baseCurriculum.topics[0].subtopics[0];
    const originalIds = baseSubtopic.questions.map((q) => q.id);
    const reorderedIds = moveItemInArray(originalIds, 0, 1);

    const overlay = createEmptyCurriculumOverlay();
    overlay.questionOrderBySubtopic[baseSubtopic.id] = reorderedIds;

    const effective = applyCurriculumOverlay(baseCurriculum, PREREQUISITE_EDGES, overlay);
    const updatedSubtopic = effective.curriculum.topics[0].subtopics[0];
    expect(updatedSubtopic.questions.map((q) => q.id)).toEqual(reorderedIds);
    expect(updatedSubtopic.questions[0].practiceNumber).toBe(baseSubtopic.questions[1].practiceNumber);
    expect(updatedSubtopic.questions[1].practiceNumber).toBe(baseSubtopic.questions[0].practiceNumber);
  });
});
