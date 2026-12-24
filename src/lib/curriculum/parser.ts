import type {
  Difficulty,
  PracticeQuestion,
  RegionName,
  SubtopicDetail,
  TopicDetail,
} from "./types";

interface TopicRoadmapMeta {
  region: RegionName;
  prerequisiteTopicIds: string[];
}

const TOPIC_ROADMAP_META: Record<number, TopicRoadmapMeta> = {
  1: {
    region: "Foundations",
    prerequisiteTopicIds: [],
  },
};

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

export function parsePracticeTopic(markdown: string, topicNumber: number): TopicDetail {
  const safePracticeMarkdown = stripBlindAssessments(markdown);
  const lines = safePracticeMarkdown.split(/\r?\n/);

  let inTargetTopic = false;
  let topicTitle: string | null = null;
  let currentSubtopic: SubtopicDetail | null = null;
  const subtopics: SubtopicDetail[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();

    const topicMatch = TOPIC_HEADING_PATTERN.exec(line);
    if (topicMatch) {
      const parsedNumber = Number(topicMatch[1]);
      if (parsedNumber === topicNumber) {
        inTargetTopic = true;
        topicTitle = topicMatch[2];
        continue;
      }
      if (inTargetTopic) {
        break;
      }
      continue;
    }

    if (!inTargetTopic) {
      continue;
    }

    if (line.startsWith("## ")) {
      break;
    }

    const subtopicMatch = SUBTOPIC_HEADING_PATTERN.exec(line);
    if (subtopicMatch) {
      const subtopicTitle = subtopicMatch[1];
      const topicId = `topic-${topicNumber}`;
      currentSubtopic = {
        id: `${topicId}-${slugify(subtopicTitle)}`,
        topicId,
        title: subtopicTitle,
        order: subtopics.length + 1,
        questions: [],
      };
      subtopics.push(currentSubtopic);
      continue;
    }

    const questionMatch = QUESTION_LINE_PATTERN.exec(line);
    if (questionMatch && currentSubtopic) {
      const practiceNumber = Number(questionMatch[1]);
      const leetcodeId = Number(questionMatch[2]);
      const title = questionMatch[3].trim();
      const url = questionMatch[4].trim();
      const difficulty = questionMatch[5] as Difficulty;
      const metadataTail = questionMatch[6] ?? "";

      const question: PracticeQuestion = {
        id: `lc-${leetcodeId}`,
        leetcodeId,
        practiceNumber,
        title,
        url,
        difficulty,
        priorReview: /\*\*Review\*\*/i.test(metadataTail),
        isPremium: /\bPremium\b/i.test(metadataTail),
      };

      currentSubtopic.questions.push(question);
    }
  }

  if (!topicTitle) {
    throw new Error(`Topic #${topicNumber} was not found in practice curriculum.`);
  }

  const meta = TOPIC_ROADMAP_META[topicNumber];
  if (!meta) {
    throw new Error(`Missing roadmap metadata for topic #${topicNumber}.`);
  }

  const allQuestions = subtopics.flatMap((subtopic) => subtopic.questions);

  return {
    id: `topic-${topicNumber}`,
    number: topicNumber,
    title: topicTitle,
    region: meta.region,
    prerequisiteTopicIds: meta.prerequisiteTopicIds,
    questionCount: allQuestions.length,
    priorReviewCount: allQuestions.filter((question) => question.priorReview).length,
    subtopics,
  };
}
