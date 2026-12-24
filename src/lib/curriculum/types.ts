export type Difficulty = "Easy" | "Medium" | "Hard";

export type RegionName =
  | "Foundations"
  | "Array techniques"
  | "Mathematical foundations"
  | "Linear structures"
  | "Recursive and hierarchical structures"
  | "Advanced algorithms";

export interface PracticeQuestion {
  id: string;
  leetcodeId: number;
  practiceNumber: number;
  topicId: string;
  topicNumber: number;
  topicTitle: string;
  subtopicId: string;
  subtopicTitle: string;
  title: string;
  url: string;
  difficulty: Difficulty;
  priorReview: boolean;
  premium: boolean;
  prerequisiteTopicIds: string[];
  recommendedAfterPracticeNumber: number | null;
  studyNote: string | null;
}

export interface SubtopicDetail {
  id: string;
  topicId: string;
  title: string;
  order: number;
  questions: PracticeQuestion[];
}

export interface TopicDetail {
  id: string;
  number: number;
  title: string;
  region: RegionName;
  questionCount: number;
  priorReviewCount: number;
  subtopics: SubtopicDetail[];
}

export interface PrerequisiteEdge {
  topicId: string;
  prerequisiteTopicId: string;
}

export interface PracticeCurriculum {
  topics: TopicDetail[];
  orderedQuestions: PracticeQuestion[];
  topicCount: number;
  subtopicCount: number;
  questionCount: number;
  priorReviewCount: number;
  completedThisPassCount: number;
}
