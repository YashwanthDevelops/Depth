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

export function parsePracticeCurriculum(
  markdown: string,
  allowedLeetcodeIds: ReadonlySet<number> = PRACTICE_LEETCODE_ID_ALLOWLIST,
): PracticeCurriculum {
  const safePracticeMarkdown = stripBlindAssessments(markdown);
  const lines = safePracticeMarkdown.split(/\r?\n/);

  const topics: TopicDetail[] = [];
  const seenLeetcodeIds = new Set<number>();

  let currentTopic: TopicDetail | null = null;
  let currentSubtopic: SubtopicDetail | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();

    const topicMatch = TOPIC_HEADING_PATTERN.exec(line);
    if (topicMatch) {
      const topicNumber = Number(topicMatch[1]);
      const topicTitle = topicMatch[2];
      currentTopic = {
        id: `topic-${topicNumber}`,
        number: topicNumber,
        title: topicTitle,
        region: getTopicRegion(topicNumber),
        questionCount: 0,
        priorReviewCount: 0,
        subtopics: [],
      };
      topics.push(currentTopic);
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

    const questionMatch = QUESTION_LINE_PATTERN.exec(line);
    if (questionMatch && currentSubtopic) {
      const practiceNumber = Number(questionMatch[1]);
      const leetcodeId = Number(questionMatch[2]);

      if (!isAllowedPracticeLeetcodeId(leetcodeId, allowedLeetcodeIds)) {
        continue;
      }

      if (seenLeetcodeIds.has(leetcodeId)) {
        continue;
      }
      seenLeetcodeIds.add(leetcodeId);

      const title = questionMatch[3].trim();
      const url = questionMatch[4].trim();
      const difficulty = questionMatch[5] as Difficulty;
      const metadataTail = questionMatch[6] ?? "";
      const isDelayedBinarySearchItem =
        /Return after binary search/i.test(metadataTail) ||
        (leetcodeId === 1044 && practiceNumber === 101);

      const question: PracticeQuestion = {
        id: `lc-${leetcodeId}`,
        leetcodeId,
        practiceNumber,
        topicId: currentTopic.id,
        topicNumber: currentTopic.number,
        topicTitle: currentTopic.title,
        subtopicId: currentSubtopic.id,
        subtopicTitle: currentSubtopic.title,
        title,
        url,
        difficulty,
        priorReview: /\*\*Review\*\*/i.test(metadataTail),
        premium: /\bPremium\b/i.test(metadataTail),
        prerequisiteTopicIds: isDelayedBinarySearchItem ? ["topic-8"] : [],
        recommendedAfterPracticeNumber: isDelayedBinarySearchItem ? 100 : null,
        studyNote: isDelayedBinarySearchItem ? "Return after binary search" : null,
      };

      currentSubtopic.questions.push(question);
      currentTopic.questionCount += 1;
      if (question.priorReview) {
        currentTopic.priorReviewCount += 1;
      }
    }
  }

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
    completedThisPassCount: 0,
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
