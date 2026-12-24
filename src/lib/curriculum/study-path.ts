import { getQuestionRecommendation } from "./roadmap-graph";
import type {
  PracticeCurriculum,
  PracticeQuestion,
  QuestionRecommendation,
  TopicDetail,
} from "./types";

export interface StudyPathStep {
  id: string;
  stepNumber: number;
  topicId: string;
  topic: TopicDetail;
  startPracticeNumber: number;
  endPracticeNumber: number;
  questionCount: number;
  priorReviewCount: number;
  questions: PracticeQuestion[];
  visitNumber: number;
  isReturnVisit: boolean;
  returnRecommendation: QuestionRecommendation | null;
}

export interface StudyPathEdge {
  id: string;
  fromStepId: string;
  toStepId: string;
}

export interface StudyPath {
  steps: StudyPathStep[];
  edges: StudyPathEdge[];
}

export interface RecommendedStudyTarget {
  topicId: string;
  stepId: string;
  question: PracticeQuestion;
}

export interface StudyPathTrace {
  activeStepId: string | null;
  neighborStepIds: ReadonlySet<string>;
  tracedEdgeIds: ReadonlySet<string>;
}

export function getStudyPathEdgeId(fromStepId: string, toStepId: string): string {
  return `edge-${fromStepId}-to-${toStepId}`;
}

export function buildStudyPath(curriculum: PracticeCurriculum): StudyPath {
  const topicById = new Map(curriculum.topics.map((topic) => [topic.id, topic]));
  const visitCounts = new Map<string, number>();
  const orderedQuestions = [...curriculum.orderedQuestions].sort(
    (a, b) => a.practiceNumber - b.practiceNumber,
  );

  const rawGroups: Array<{ topicId: string; questions: PracticeQuestion[] }> = [];
  for (const question of orderedQuestions) {
    const currentGroup = rawGroups[rawGroups.length - 1];
    if (currentGroup && currentGroup.topicId === question.topicId) {
      currentGroup.questions.push(question);
    } else {
      rawGroups.push({
        topicId: question.topicId,
        questions: [question],
      });
    }
  }

  const steps: StudyPathStep[] = [];
  for (const group of rawGroups) {
    const topic = topicById.get(group.topicId);
    if (!topic || group.questions.length === 0) {
      continue;
    }

    const stepNumber = steps.length + 1;
    const visitNumber = (visitCounts.get(topic.id) ?? 0) + 1;
    visitCounts.set(topic.id, visitNumber);

    const isReturnVisit = visitNumber > 1;
    const returnRecommendation = isReturnVisit
      ? (group.questions
          .map((question) => getQuestionRecommendation(question.leetcodeId))
          .find((rec): rec is QuestionRecommendation => rec !== null) ?? null)
      : null;

    steps.push({
      id: `study-step-${stepNumber}`,
      stepNumber,
      topicId: topic.id,
      topic,
      startPracticeNumber: group.questions[0].practiceNumber,
      endPracticeNumber: group.questions[group.questions.length - 1].practiceNumber,
      questionCount: group.questions.length,
      priorReviewCount: group.questions.filter((question) => question.priorReview).length,
      questions: group.questions,
      visitNumber,
      isReturnVisit,
      returnRecommendation,
    });
  }

  const edges: StudyPathEdge[] = [];
  for (let index = 1; index < steps.length; index += 1) {
    const fromStepId = steps[index - 1].id;
    const toStepId = steps[index].id;
    edges.push({
      id: getStudyPathEdgeId(fromStepId, toStepId),
      fromStepId,
      toStepId,
    });
  }

  return { steps, edges };
}

export function getNextRecommendedStudyTarget(
  studyPath: StudyPath,
  completedQuestionIds: ReadonlySet<string> = new Set(),
): RecommendedStudyTarget | null {
  for (const step of studyPath.steps) {
    for (const question of step.questions) {
      if (!completedQuestionIds.has(question.id)) {
        return {
          topicId: step.topicId,
          stepId: step.id,
          question,
        };
      }
    }
  }
  return null;
}

export function traceStudyPathStep(
  activeStepId: string | null,
  edges: readonly StudyPathEdge[],
): StudyPathTrace {
  const neighborStepIds = new Set<string>();
  const tracedEdgeIds = new Set<string>();

  if (!activeStepId) {
    return {
      activeStepId: null,
      neighborStepIds,
      tracedEdgeIds,
    };
  }

  for (const edge of edges) {
    if (edge.fromStepId === activeStepId) {
      tracedEdgeIds.add(edge.id);
      neighborStepIds.add(edge.toStepId);
    } else if (edge.toStepId === activeStepId) {
      tracedEdgeIds.add(edge.id);
      neighborStepIds.add(edge.fromStepId);
    }
  }

  return {
    activeStepId,
    neighborStepIds,
    tracedEdgeIds,
  };
}
