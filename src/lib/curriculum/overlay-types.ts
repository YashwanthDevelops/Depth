import type {
  Difficulty,
  PracticeCurriculum,
  PracticeQuestion,
  PrerequisiteEdge,
  RegionName,
} from "@/lib/curriculum/types";

export type QuestionPlatform = "leetcode" | "other";
export type ExtraPracticePriority = "none" | "low" | "medium" | "high";

export type PlacementKind =
  | "end_of_subtopic"
  | "after_item"
  | "end_of_curriculum"
  | "excluded_from_plan";

export interface PlacementOption {
  kind: PlacementKind;
  targetSubtopicId?: string;
  afterQuestionId?: string;
}

export interface CustomTopicDef {
  id: string;
  title: string;
  region: RegionName;
  order?: number;
}

export interface CustomSubtopicDef {
  id: string;
  topicId: string;
  title: string;
  order: number;
}

export interface QuestionOverlayItem {
  id: string;
  isCustom?: boolean;
  platform?: QuestionPlatform;
  externalId?: string;
  leetcodeId?: number;
  title?: string;
  url?: string;
  difficulty?: Difficulty;
  primaryTopicId?: string;
  primarySubtopicId?: string;
  order?: number;
  afterQuestionId?: string;
  secondaryTopicIds?: string[];
  patternIds?: string[];
  tags?: string[];
  bookmarked?: boolean;
  extraPracticePriority?: ExtraPracticePriority;
  archived?: boolean;
  excludedFromPlan?: boolean;
  priorReview?: boolean;
  originalPracticeNumber?: number;
  addedAt?: string;
}

export interface QuestionMetadata {
  id: string;
  isCustom: boolean;
  platform: QuestionPlatform;
  externalId: string;
  originalPracticeNumber: number;
  primaryTopicId: string;
  primarySubtopicId: string;
  secondaryTopicIds: string[];
  patternIds: string[];
  tags: string[];
  bookmarked: boolean;
  extraPracticePriority: ExtraPracticePriority;
  archived: boolean;
  excludedFromPlan: boolean;
}

export interface CurriculumOverlay {
  version: number;
  revision: number;
  updatedAt: string;
  customTopics: CustomTopicDef[];
  topicTitleOverrides: Record<string, string>;
  topicRegionOverrides: Record<string, RegionName>;
  topicOrder: string[];
  customSubtopics: CustomSubtopicDef[];
  subtopicTitleOverrides: Record<string, string>;
  subtopicOrderByTopic: Record<string, string[]>;
  prerequisiteEdgesOverride: PrerequisiteEdge[] | null;
  questionOrderBySubtopic: Record<string, string[]>;
  questions: Record<string, QuestionOverlayItem>;
}

export interface EffectiveCurriculumResult {
  curriculum: PracticeCurriculum;
  archivedQuestions: PracticeQuestion[];
  allQuestionsById: ReadonlyMap<string, PracticeQuestion>;
  prerequisiteEdges: PrerequisiteEdge[];
  excludedQuestionIds: ReadonlySet<string>;
  questionMetadataById: ReadonlyMap<string, QuestionMetadata>;
}

export type DraftValidationErrorKind =
  | "self_loop"
  | "cycle"
  | "unknown_topic"
  | "empty_title"
  | "duplicate_id";

export interface DraftValidationError {
  kind: DraftValidationErrorKind;
  message: string;
  topicId?: string;
  prerequisiteTopicId?: string;
}

export interface DraftValidationResult {
  valid: boolean;
  errors: DraftValidationError[];
}

export interface WorkloadPreviewResult {
  includedCount: number;
  excludedCount: number;
  solveMinutes: number;
  reflectionMinutes: number;
  totalMinutes: number;
  extraDaysEstimate: number;
}

export interface DraftHistory<T> {
  past: T[];
  present: T;
  future: T[];
}

export const CURRICULUM_OVERLAY_VERSION = 1;
