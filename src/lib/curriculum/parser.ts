import {
  isAllowedPracticeLeetcodeId,
  PRACTICE_LEETCODE_ID_ALLOWLIST,
} from "./allowlist";
import { getTopicRegion } from "./roadmap-graph";
import type {
  Difficulty,
  PracticeCurriculum,
  PracticeQuestion,
  SubtopicDetail,
  TopicDetail,
} from "./types";

const BLIND_SECTION_BOUNDARY = /(?:<a\s+id=["']mocks["'][^>]*>|^\s*##\s+Blind assessments\b)/im;
const TOPIC_HEADING_PATTERN = /^##\s+(\d+)\.\s+(.+?)\s*$/;
const SUBTOPIC_HEADING_PATTERN = /^###\s+(.+?)\s*$/;
const QUESTION_LINE_PATTERN =
  /^-\s+\[\s*[xX ]?\s*\]\s+(\d+)\.\s+\[(\d+)\s+·\s+([^\]]+)\]\((https?:\/\/[^)]+)\)\s+·\s+(Easy|Medium|Hard)(?:\s+·\s+(.+))?\s*$/;

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function stripBlindAssessments(markdown: string): string {
  const boundaryMatch = BLIND_SECTION_BOUNDARY.exec(markdown);
  if (!boundaryMatch) {
    return markdown;
  }
  return markdown.slice(0, boundaryMatch.index);
}

function parseQuestionLine(
  line: string,
  topic: TopicDetail,
  subtopic: SubtopicDetail,
): PracticeQuestion | null {
  const questionMatch = QUESTION_LINE_PATTERN.exec(line);
  if (!questionMatch) {
    return null;
  }

  const practiceNumber = Number(questionMatch[1]);
  const leetcodeId = Number(questionMatch[2]);
  const title = questionMatch[3].trim();
  const url = questionMatch[4].trim();
  const difficulty = questionMatch[5] as Difficulty;
  const metadataTail = questionMatch[6] ?? "";

  return {
    id: `lc-${leetcodeId}`,
    leetcodeId,
    practiceNumber,
    topicId: topic.id,
    topicNumber: topic.number,
    topicTitle: topic.title,
    subtopicId: subtopic.id,
    subtopicTitle: subtopic.title,
    title,
    url,
    difficulty,
    priorReview: /\*\*Review\*\*/i.test(metadataTail),
  };
}

function pruneEmptyTopics(rawTopics: TopicDetail[]): TopicDetail[] {
  const prunedTopics: TopicDetail[] = [];

  for (const topic of rawTopics) {
    const nonEmptySubtopics = topic.subtopics
      .filter((subtopic) => subtopic.questions.length > 0)
      .map((subtopic, index) => ({
        ...subtopic,
        order: index + 1,
      }));

    if (nonEmptySubtopics.length === 0) {
      continue;
    }

    const topicQuestions = nonEmptySubtopics.flatMap((subtopic) => subtopic.questions);
    prunedTopics.push({
      ...topic,
      questionCount: topicQuestions.length,
      priorReviewCount: topicQuestions.filter((question) => question.priorReview).length,
      subtopics: nonEmptySubtopics,
    });
  }

  return prunedTopics;
}

export function parsePracticeCurriculum(
  markdown: string,
  allowedLeetcodeIds: ReadonlySet<number> = PRACTICE_LEETCODE_ID_ALLOWLIST,
): PracticeCurriculum {
  const safePracticeMarkdown = stripBlindAssessments(markdown);
  const lines = safePracticeMarkdown.split(/\r?\n/);

  const rawTopics: TopicDetail[] = [];
  const seenLeetcodeIds = new Set<number>();

  let currentTopic: TopicDetail | null = null;
  let currentSubtopic: SubtopicDetail | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();

    const topicMatch = TOPIC_HEADING_PATTERN.exec(line);
    if (topicMatch) {
      const topicNumber = Number(topicMatch[1]);
      currentTopic = {
        id: `topic-${topicNumber}`,
        number: topicNumber,
        title: topicMatch[2],
        region: getTopicRegion(topicNumber),
        questionCount: 0,
        priorReviewCount: 0,
        subtopics: [],
      };
      rawTopics.push(currentTopic);
      currentSubtopic = null;
      continue;
    }

    if (line.startsWith("## ")) {
      currentTopic = null;
      currentSubtopic = null;
      continue;
    }

    if (!currentTopic) {
      continue;
    }

    const subtopicMatch = SUBTOPIC_HEADING_PATTERN.exec(line);
    if (subtopicMatch) {
      const subtopicTitle = subtopicMatch[1];
      currentSubtopic = {
        id: `${currentTopic.id}-${slugify(subtopicTitle)}`,
        topicId: currentTopic.id,
        title: subtopicTitle,
        order: currentTopic.subtopics.length + 1,
        questions: [],
      };
      currentTopic.subtopics.push(currentSubtopic);
      continue;
    }

    if (!currentSubtopic) {
      continue;
    }

    const question = parseQuestionLine(line, currentTopic, currentSubtopic);
    if (!question) {
      continue;
    }

    if (!isAllowedPracticeLeetcodeId(question.leetcodeId, allowedLeetcodeIds)) {
      continue;
    }

    if (seenLeetcodeIds.has(question.leetcodeId)) {
      continue;
    }
    seenLeetcodeIds.add(question.leetcodeId);
    currentSubtopic.questions.push(question);
  }

  const topics = pruneEmptyTopics(rawTopics);
  const orderedQuestions = topics
    .flatMap((topic) => topic.subtopics.flatMap((subtopic) => subtopic.questions))
    .sort((a, b) => a.practiceNumber - b.practiceNumber);

  const subtopicCount = topics.reduce((sum, topic) => sum + topic.subtopics.length, 0);
  const priorReviewCount = orderedQuestions.filter((question) => question.priorReview).length;

  return {
    topics,
    orderedQuestions,
    topicCount: topics.length,
    subtopicCount,
    questionCount: orderedQuestions.length,
    priorReviewCount,
  };
}

export function parsePracticeTopic(
  markdown: string,
  topicNumber: number,
  allowedLeetcodeIds: ReadonlySet<number> = PRACTICE_LEETCODE_ID_ALLOWLIST,
): TopicDetail {
  const curriculum = parsePracticeCurriculum(markdown, allowedLeetcodeIds);
  const topic = curriculum.topics.find((candidate) => candidate.number === topicNumber);
  if (!topic) {
    throw new Error(`Topic #${topicNumber} was not found in practice curriculum.`);
  }
  return topic;
}
