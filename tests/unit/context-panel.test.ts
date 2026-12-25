import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import {
  clearContextPanel,
  closeTopContextPanel,
  getActiveQuestionId,
  getActiveQuestionSource,
  getActiveSubtopicId,
  getActiveTopicId,
  getProblemsFocusReturnSelectors,
  INITIAL_CONTEXT_PANEL_STATE,
  openSubtopicDrawer,
  openTopicPanel,
  resolveSubtopicDrawerData,
} from "@/lib/shell/context-panel";

describe("context panel and subtopic drawer state machine", () => {
  it("opens a subtopic drawer from Today and restores Today and focus on close", () => {
    const focusTarget = {
      kind: "roadmap-node" as const,
      nodeId: "topic-1-index-placement",
      fallbackTopicId: "topic-1",
    };

    const opened = openSubtopicDrawer(
      INITIAL_CONTEXT_PANEL_STATE,
      "topic-1",
      "topic-1-index-placement",
      focusTarget,
    );

    expect(opened.current).toEqual({
      kind: "subtopic",
      topicId: "topic-1",
      subtopicId: "topic-1-index-placement",
    });
    expect(opened.previous).toEqual({ kind: "today" });
    expect(getActiveTopicId(opened.current)).toBe("topic-1");
    expect(getActiveSubtopicId(opened.current)).toBe("topic-1-index-placement");

    const { nextState, restoredFocus } = closeTopContextPanel(opened);
    expect(nextState.current).toEqual({ kind: "today" });
    expect(nextState.previous).toBeNull();
    expect(restoredFocus).toEqual(focusTarget);
    expect(getActiveTopicId(nextState.current)).toBeNull();
    expect(getActiveSubtopicId(nextState.current)).toBeNull();
  });

  it("restores the previous TopicDetailPanel and focus when closing a subtopic opened from a topic, then restores Today on a second close", () => {
    const topicFocus = {
      kind: "roadmap-node" as const,
      nodeId: "topic-1",
    };
    const subtopicFocus = {
      kind: "topic-panel-subtopic" as const,
      subtopicId: "topic-1-index-placement",
    };

    const withTopic = openTopicPanel(INITIAL_CONTEXT_PANEL_STATE, "topic-1", topicFocus);
    expect(withTopic.current).toEqual({ kind: "topic", topicId: "topic-1" });
    expect(withTopic.previous).toEqual({ kind: "today" });

    const withSubtopic = openSubtopicDrawer(
      withTopic,
      "topic-1",
      "topic-1-index-placement",
      subtopicFocus,
    );
    expect(withSubtopic.current).toEqual({
      kind: "subtopic",
      topicId: "topic-1",
      subtopicId: "topic-1-index-placement",
    });
    expect(withSubtopic.previous).toEqual({ kind: "topic", topicId: "topic-1" });

    const firstClose = closeTopContextPanel(withSubtopic);
    expect(firstClose.nextState.current).toEqual({ kind: "topic", topicId: "topic-1" });
    expect(firstClose.nextState.previous).toEqual({ kind: "today" });
    expect(firstClose.restoredFocus).toEqual(subtopicFocus);

    const secondClose = closeTopContextPanel(firstClose.nextState);
    expect(secondClose.nextState.current).toEqual({ kind: "today" });
    expect(secondClose.nextState.previous).toBeNull();
    expect(secondClose.restoredFocus).toEqual(topicFocus);
  });

  it("preserves the pre-drawer previous panel when switching directly between subtopics", () => {
    const withTopic = openTopicPanel(INITIAL_CONTEXT_PANEL_STATE, "topic-1", {
      kind: "roadmap-node",
      nodeId: "topic-1",
    });
    const firstSubtopic = openSubtopicDrawer(
      withTopic,
      "topic-1",
      "topic-1-running-state",
      { kind: "roadmap-node", nodeId: "topic-1-running-state", fallbackTopicId: "topic-1" },
    );
    const secondSubtopicFocus = {
      kind: "roadmap-node" as const,
      nodeId: "topic-1-index-placement",
      fallbackTopicId: "topic-1",
    };
    const secondSubtopic = openSubtopicDrawer(
      firstSubtopic,
      "topic-1",
      "topic-1-index-placement",
      secondSubtopicFocus,
    );

    expect(secondSubtopic.current).toEqual({
      kind: "subtopic",
      topicId: "topic-1",
      subtopicId: "topic-1-index-placement",
    });
    expect(secondSubtopic.previous).toEqual({ kind: "topic", topicId: "topic-1" });

    const closed = closeTopContextPanel(secondSubtopic);
    expect(closed.nextState.current).toEqual({ kind: "topic", topicId: "topic-1" });
    expect(closed.restoredFocus).toEqual(secondSubtopicFocus);
  });

  it("clears all selection back to Today when requested explicitly", () => {
    const opened = openSubtopicDrawer(
      INITIAL_CONTEXT_PANEL_STATE,
      "topic-1",
      "topic-1-running-state",
    );
    expect(clearContextPanel()).toEqual(INITIAL_CONTEXT_PANEL_STATE);
    expect(closeTopContextPanel(INITIAL_CONTEXT_PANEL_STATE)).toEqual({
      nextState: INITIAL_CONTEXT_PANEL_STATE,
      restoredFocus: null,
    });
    expect(getActiveSubtopicId(opened.current)).toBe("topic-1-running-state");
  });

  it("resolves only the selected subtopic's questions with numbers, titles, difficulty, URLs, and prior experience", () => {
    const curriculum = loadPracticeCurriculum();
    const resolved = resolveSubtopicDrawerData(
      curriculum,
      "topic-1",
      "topic-1-index-placement",
    );

    expect(resolved).not.toBeNull();
    expect(resolved!.topic.id).toBe("topic-1");
    expect(resolved!.topic.title).toBe("Arrays");
    expect(resolved!.subtopic.id).toBe("topic-1-index-placement");
    expect(resolved!.subtopic.title).toBe("Index placement");
    expect(resolved!.subtopicOrder).toBe(2);
    expect(resolved!.subtopicTotal).toBe(3);
    expect(resolved!.practiceRangeLabel).toBe("#8–#10");
    expect(resolved!.subtopic.questions).toHaveLength(3);
    expect(resolved!.subtopic.questions.every((q) => q.subtopicId === "topic-1-index-placement")).toBe(
      true,
    );
    expect(resolved!.subtopic.questions.map((q) => q.leetcodeId)).toEqual([448, 442, 41]);
    expect(resolved!.subtopic.questions.map((q) => q.practiceNumber)).toEqual([8, 9, 10]);
    expect(resolved!.subtopic.questions.map((q) => q.difficulty)).toEqual([
      "Easy",
      "Medium",
      "Hard",
    ]);
    expect(resolved!.subtopic.questions[2]).toMatchObject({
      title: "First Missing Positive",
      url: "https://leetcode.com/problems/first-missing-positive/",
      difficulty: "Hard",
    });

    // Running state includes prior-experience items (Review)
    const runningState = resolveSubtopicDrawerData(
      curriculum,
      "topic-1",
      "topic-1-running-state",
    );
    expect(runningState).not.toBeNull();
    expect(runningState!.subtopic.questions).toHaveLength(7);
    expect(runningState!.priorReviewCount).toBeGreaterThan(0);
    expect(runningState!.subtopic.questions[0]).toMatchObject({
      practiceNumber: 1,
      leetcodeId: 485,
      title: "Max Consecutive Ones",
      difficulty: "Easy",
      priorReview: true,
    });

    // Returns null for unknown topic or mismatched subtopic
    expect(resolveSubtopicDrawerData(curriculum, "topic-1", "topic-2-exact-matching")).toBeNull();
    expect(resolveSubtopicDrawerData(curriculum, "topic-999", "topic-1-running-state")).toBeNull();
  });

  it("tracks an active question opened from Today and restores Today and focus target on close", () => {
    const fromQueue = openSubtopicDrawer(
      INITIAL_CONTEXT_PANEL_STATE,
      "topic-1",
      "topic-1-index-placement",
      { kind: "today-queue-item", questionId: "lc-448", queueIndex: 6, scrollTop: 180 },
      "lc-448",
    );

    expect(fromQueue.current).toEqual({
      kind: "subtopic",
      topicId: "topic-1",
      subtopicId: "topic-1-index-placement",
      focusQuestionId: "lc-448",
    });
    expect(fromQueue.previous).toEqual({ kind: "today" });
    expect(getActiveQuestionId(fromQueue.current)).toBe("lc-448");

    const closed = closeTopContextPanel(fromQueue);
    expect(closed.nextState.current).toEqual({ kind: "today" });
    expect(closed.restoredFocus).toEqual({
      kind: "today-queue-item",
      questionId: "lc-448",
      queueIndex: 6,
      scrollTop: 180,
    });
    expect(getActiveQuestionId(closed.nextState.current)).toBeNull();

    const fromOpenQuestion = openSubtopicDrawer(
      INITIAL_CONTEXT_PANEL_STATE,
      "topic-1",
      "topic-1-running-state",
      { kind: "today-open-question", scrollTop: 0 },
      "lc-485",
      "today",
    );
    expect(getActiveQuestionId(fromOpenQuestion.current)).toBe("lc-485");
    expect(getActiveQuestionSource(fromOpenQuestion.current)).toBe("today");
    expect(closeTopContextPanel(fromOpenQuestion).restoredFocus).toEqual({
      kind: "today-open-question",
      scrollTop: 0,
    });
  });

  it("tracks search-targeted questions separately from Today and restores command-palette-trigger focus on close", () => {
    const fromSearch = openSubtopicDrawer(
      INITIAL_CONTEXT_PANEL_STATE,
      "topic-8",
      "topic-8-bounds-and-rotated-order",
      { kind: "command-palette-trigger" },
      "lc-33",
      "search",
    );

    expect(fromSearch.current).toEqual({
      kind: "subtopic",
      topicId: "topic-8",
      subtopicId: "topic-8-bounds-and-rotated-order",
      focusQuestionId: "lc-33",
      focusQuestionSource: "search",
    });
    expect(getActiveQuestionId(fromSearch.current)).toBe("lc-33");
    expect(getActiveQuestionSource(fromSearch.current)).toBe("search");

    const closed = closeTopContextPanel(fromSearch);
    expect(closed.nextState.current).toEqual({ kind: "today" });
    expect(closed.restoredFocus).toEqual({ kind: "command-palette-trigger" });
    expect(getActiveQuestionSource(closed.nextState.current)).toBeNull();
  });

  it("preserves TopicDetailPanel scrollTop and All Problems sequence row topic return focus across nested closes", () => {
    const problemsTopicFocus = {
      kind: "problems-row-topic" as const,
      questionId: "lc-1044",
      scrollTop: 420,
    };
    const topicPanelSubtopicFocus = {
      kind: "topic-panel-subtopic" as const,
      subtopicId: "topic-2-exact-matching",
      scrollTop: 185,
    };

    const withTopic = openTopicPanel(
      INITIAL_CONTEXT_PANEL_STATE,
      "topic-2",
      problemsTopicFocus,
    );
    const withSubtopic = openSubtopicDrawer(
      withTopic,
      "topic-2",
      "topic-2-exact-matching",
      topicPanelSubtopicFocus,
    );

    const firstClose = closeTopContextPanel(withSubtopic);
    expect(firstClose.nextState.current).toEqual({ kind: "topic", topicId: "topic-2" });
    expect(firstClose.restoredFocus).toEqual(topicPanelSubtopicFocus);

    const secondClose = closeTopContextPanel(firstClose.nextState);
    expect(secondClose.nextState.current).toEqual({ kind: "today" });
    expect(secondClose.restoredFocus).toEqual(problemsTopicFocus);

    expect(
      getProblemsFocusReturnSelectors(problemsTopicFocus),
    ).toEqual([
      '[data-problems-row-topic-trigger="lc-1044"]',
      '[data-problems-row-trigger="lc-1044"]',
      "[data-problems-row-trigger]",
      '[data-testid="empty-clear-all-filters"]',
    ]);
    expect(
      getProblemsFocusReturnSelectors({
        kind: "problems-row",
        questionId: "lc-1044",
        scrollTop: 420,
      }),
    ).toEqual([
      '[data-problems-row-trigger="lc-1044"]',
      "[data-problems-row-trigger]",
      '[data-testid="empty-clear-all-filters"]',
    ]);
  });
});
