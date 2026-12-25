import { formatPracticeRanges } from "@/lib/curriculum/internal-paths";
import type {
  PracticeCurriculum,
  SubtopicDetail,
  TopicDetail,
} from "@/lib/curriculum/types";

export type FocusQuestionSource = "today" | "search" | "problems";

export type ContextPanel =
  | { kind: "today" }
  | { kind: "topic"; topicId: string }
  | {
      kind: "subtopic";
      topicId: string;
      subtopicId: string;
      focusQuestionId?: string;
      focusQuestionSource?: FocusQuestionSource;
    };

export type TodayFocusReturnTarget =
  | { kind: "today-open-question"; scrollTop?: number }
  | {
      kind: "today-queue-item";
      questionId: string;
      queueIndex?: number;
      scrollTop?: number;
    };

export type TopicPanelFocusReturnTarget = {
  kind: "topic-panel-subtopic";
  subtopicId: string;
  scrollTop?: number;
};

export type ProblemsFocusReturnTarget =
  | { kind: "problems-row"; questionId: string; scrollTop?: number }
  | { kind: "problems-row-topic"; questionId: string; scrollTop?: number };

export type FocusReturnTarget =
  | { kind: "roadmap-node"; nodeId: string; fallbackTopicId?: string }
  | TopicPanelFocusReturnTarget
  | { kind: "curriculum-subtopic"; subtopicId: string }
  | { kind: "curriculum-topic"; topicId: string }
  | ProblemsFocusReturnTarget
  | { kind: "command-palette-trigger" }
  | TodayFocusReturnTarget
  | { kind: "element"; element: HTMLElement };

export function getProblemsFocusReturnSelectors(
  target: ProblemsFocusReturnTarget,
  escapeAttrValue: (value: string) => string = (value) => value,
): readonly string[] {
  const escapedId = escapeAttrValue(target.questionId);
  if (target.kind === "problems-row-topic") {
    return [
      `[data-problems-row-topic-trigger="${escapedId}"]`,
      `[data-problems-row-trigger="${escapedId}"]`,
      "[data-problems-row-trigger]",
      '[data-testid="empty-clear-all-filters"]',
    ];
  }
  return [
    `[data-problems-row-trigger="${escapedId}"]`,
    "[data-problems-row-trigger]",
    '[data-testid="empty-clear-all-filters"]',
  ];
}

export interface ContextPanelState {
  current: ContextPanel;
  previous: ContextPanel | null;
  returnFocusTo: FocusReturnTarget | null;
  previousReturnFocusTo: FocusReturnTarget | null;
}

export interface CloseContextPanelResult {
  nextState: ContextPanelState;
  restoredFocus: FocusReturnTarget | null;
}

export interface ResolvedSubtopicDrawerData {
  topic: TopicDetail;
  subtopic: SubtopicDetail;
  subtopicOrder: number;
  subtopicTotal: number;
  practiceRangeLabel: string;
  priorReviewCount: number;
}

export const INITIAL_CONTEXT_PANEL_STATE: ContextPanelState = {
  current: { kind: "today" },
  previous: null,
  returnFocusTo: null,
  previousReturnFocusTo: null,
};

export function getActiveTopicId(panel: ContextPanel): string | null {
  return panel.kind === "today" ? null : panel.topicId;
}

export function getActiveSubtopicId(panel: ContextPanel): string | null {
  return panel.kind === "subtopic" ? panel.subtopicId : null;
}

export function getActiveQuestionId(panel: ContextPanel): string | null {
  return panel.kind === "subtopic" ? (panel.focusQuestionId ?? null) : null;
}

export function getActiveQuestionSource(
  panel: ContextPanel,
): FocusQuestionSource | null {
  return panel.kind === "subtopic" ? (panel.focusQuestionSource ?? null) : null;
}

export function openTopicPanel(
  state: ContextPanelState,
  topicId: string,
  returnFocusTo?: FocusReturnTarget | null,
): ContextPanelState {
  const nextFocus =
    returnFocusTo !== undefined
      ? returnFocusTo
      : state.current.kind === "topic" && state.current.topicId === topicId
        ? state.returnFocusTo
        : null;

  return {
    current: { kind: "topic", topicId },
    previous: { kind: "today" },
    returnFocusTo: nextFocus,
    previousReturnFocusTo: null,
  };
}

export function openSubtopicDrawer(
  state: ContextPanelState,
  topicId: string,
  subtopicId: string,
  returnFocusTo?: FocusReturnTarget | null,
  focusQuestionId?: string,
  focusQuestionSource?: FocusQuestionSource,
): ContextPanelState {
  const previous =
    state.current.kind === "subtopic"
      ? (state.previous ?? { kind: "today" })
      : state.current;
  const previousReturnFocusTo =
    state.current.kind === "subtopic"
      ? state.previousReturnFocusTo
      : state.returnFocusTo;

  const nextFocus =
    returnFocusTo !== undefined
      ? returnFocusTo
      : state.current.kind === "subtopic" && state.current.subtopicId === subtopicId
        ? state.returnFocusTo
        : null;

  return {
    current: {
      kind: "subtopic",
      topicId,
      subtopicId,
      ...(focusQuestionId ? { focusQuestionId } : {}),
      ...(focusQuestionId && focusQuestionSource ? { focusQuestionSource } : {}),
    },
    previous,
    returnFocusTo: nextFocus,
    previousReturnFocusTo,
  };
}

export function closeTopContextPanel(state: ContextPanelState): CloseContextPanelResult {
  if (state.current.kind === "today") {
    return {
      nextState: state,
      restoredFocus: null,
    };
  }

  const nextPanel = state.previous ?? { kind: "today" };
  if (nextPanel.kind === "topic") {
    return {
      nextState: {
        current: nextPanel,
        previous: { kind: "today" },
        returnFocusTo: state.previousReturnFocusTo,
        previousReturnFocusTo: null,
      },
      restoredFocus: state.returnFocusTo,
    };
  }

  return {
    nextState: INITIAL_CONTEXT_PANEL_STATE,
    restoredFocus: state.returnFocusTo,
  };
}

export function clearContextPanel(): ContextPanelState {
  return INITIAL_CONTEXT_PANEL_STATE;
}

export function resolveSubtopicDrawerData(
  curriculum: PracticeCurriculum,
  topicId: string,
  subtopicId: string,
): ResolvedSubtopicDrawerData | null {
  const topic = curriculum.topics.find((candidate) => candidate.id === topicId);
  if (!topic) {
    return null;
  }

  const subtopicIndex = topic.subtopics.findIndex(
    (candidate) => candidate.id === subtopicId,
  );
  if (subtopicIndex === -1) {
    return null;
  }

  const subtopic = topic.subtopics[subtopicIndex];
  const priorReviewCount = subtopic.questions.filter(
    (question) => question.priorReview,
  ).length;

  return {
    topic,
    subtopic,
    subtopicOrder: subtopicIndex + 1,
    subtopicTotal: topic.subtopics.length,
    practiceRangeLabel: formatPracticeRanges(
      subtopic.questions.map((question) => question.practiceNumber),
    ),
    priorReviewCount,
  };
}
