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
  title: string;
  url: string;
  difficulty: Difficulty;
  priorReview: boolean;
  isPremium: boolean;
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
  prerequisiteTopicIds: string[];
  questionCount: number;
  priorReviewCount: number;
  subtopics: SubtopicDetail[];
}
