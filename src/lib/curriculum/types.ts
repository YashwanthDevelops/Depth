export type Difficulty = "Easy" | "Medium" | "Hard";

export type RegionName = "Foundations";

export interface PracticeQuestion {
  id: string;
  leetcodeId: number;
  practiceNumber: number;
  title: string;
  url: string;
  difficulty: Difficulty;
  priorReview: boolean;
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
