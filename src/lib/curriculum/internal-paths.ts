import type {
  PracticeQuestion,
  SubtopicDetail,
  TopicDetail,
} from "./types";

export type InternalPathEdgeKind = "subtopic-branch" | "internal-study-path";

export interface InternalPathStep {
  id: string;
  subtopicId: string;
  topicId: string;
  order: number;
  totalSteps: number;
  title: string;
  questionCount: number;
  priorReviewCount: number;
  practiceRangeLabel: string;
}

export interface InternalPathEdge {
  id: string;
  sourceId: string;
  targetId: string;
  kind: InternalPathEdgeKind;
  nonBlocking: true;
}

export interface TopicInternalPath {
  topicId: string;
  parentNodeId: string;
  isMultiStep: boolean;
  steps: InternalPathStep[];
  branchEdges: InternalPathEdge[];
  studyPathEdges: InternalPathEdge[];
}

export function formatPracticeRanges(practiceNumbers: readonly number[]): string {
  if (practiceNumbers.length === 0) {
    return "";
  }

  const sorted = [...new Set(practiceNumbers)].sort((a, b) => a - b);
  const runs: Array<{ start: number; end: number }> = [];

  for (const num of sorted) {
    const current = runs[runs.length - 1];
    if (current && num === current.end + 1) {
      current.end = num;
    } else {
      runs.push({ start: num, end: num });
    }
  }

  return runs
    .map((run) => (run.start === run.end ? `#${run.start}` : `#${run.start}–#${run.end}`))
    .join(", ");
}

export function getSubtopicBranchEdgeId(parentNodeId: string, stepNodeId: string): string {
  return `edge-branch-${parentNodeId}-to-${stepNodeId}`;
}

export function getInternalStudyPathEdgeId(fromStepNodeId: string, toStepNodeId: string): string {
  return `edge-internal-${fromStepNodeId}-to-${toStepNodeId}`;
}

export function getSubtopicNodeId(parentNodeId: string, subtopicId: string): string {
  return `${parentNodeId}--${subtopicId}`;
}

export function buildTopicInternalPath(
  topic: TopicDetail,
  scopedQuestions?: readonly PracticeQuestion[],
  parentNodeId: string = topic.id,
): TopicInternalPath {
  const allowedQuestionIds = scopedQuestions
    ? new Set(scopedQuestions.map((question) => question.id))
    : null;

  const orderedSubtopics: Array<{ subtopic: SubtopicDetail; questions: PracticeQuestion[] }> = [];
  for (const subtopic of [...topic.subtopics].sort((a, b) => a.order - b.order)) {
    const questions = allowedQuestionIds
      ? subtopic.questions.filter((question) => allowedQuestionIds.has(question.id))
      : subtopic.questions;
    if (questions.length > 0) {
      orderedSubtopics.push({ subtopic, questions });
    }
  }

  const totalSteps = orderedSubtopics.length;
  const useScopedNodeId = parentNodeId !== topic.id;

  const steps: InternalPathStep[] = orderedSubtopics.map(({ subtopic, questions }, index) => {
    const nodeId = useScopedNodeId ? getSubtopicNodeId(parentNodeId, subtopic.id) : subtopic.id;
    return {
      id: nodeId,
      subtopicId: subtopic.id,
      topicId: topic.id,
      order: index + 1,
      totalSteps,
      title: subtopic.title,
      questionCount: questions.length,
      priorReviewCount: questions.filter((question) => question.priorReview).length,
      practiceRangeLabel: formatPracticeRanges(
        questions.map((question) => question.practiceNumber),
      ),
    };
  });

  const branchEdges: InternalPathEdge[] = steps.map((step) => ({
    id: getSubtopicBranchEdgeId(parentNodeId, step.id),
    sourceId: parentNodeId,
    targetId: step.id,
    kind: "subtopic-branch",
    nonBlocking: true,
  }));

  const studyPathEdges: InternalPathEdge[] = [];
  if (steps.length > 1) {
    for (let index = 1; index < steps.length; index += 1) {
      const prev = steps[index - 1];
      const curr = steps[index];
      studyPathEdges.push({
        id: getInternalStudyPathEdgeId(prev.id, curr.id),
        sourceId: prev.id,
        targetId: curr.id,
        kind: "internal-study-path",
        nonBlocking: true,
      });
    }
  }

  return {
    topicId: topic.id,
    parentNodeId,
    isMultiStep: steps.length > 1,
    steps,
    branchEdges,
    studyPathEdges,
  };
}
