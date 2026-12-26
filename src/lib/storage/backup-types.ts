import type { CollectionsState } from "@/lib/collections/collections";
import type { CurriculumOverlay } from "@/lib/curriculum/overlay-engine";
import type { ProblemsViewState } from "@/lib/curriculum/problems-filter";
import type {
  EditorPreferences,
  FlashcardReviewEvent,
  FlashcardSchedule,
  JavaTemplateOverride,
  JavaTemplateVersion,
  KnowledgeNote,
  LearningResource,
  MistakeLessonState,
  NoteDraftRecord,
  NoteFolder,
  NoteVersion,
  PatternEntry,
  TheoryTimeRecord,
  TopicTheoryOverride,
} from "@/lib/knowledge/types";
import type { AttemptRecord } from "@/lib/learning/attempts";
import type { SessionState } from "@/lib/learning/session-state";
import type { LearningSettings, QuestionOverride } from "@/lib/learning/spaced-repetition";
import type { PlannerState } from "@/lib/planner/types";
import type { ShellPreferences } from "./shell-preferences";
import type { RoadmapViewportState } from "./viewport";

export interface BackupAttachment {
  id: string;
  noteId?: string | null;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  createdAt: string;
}

export interface BackupMeta {
  lastExportAt: string | null;
  lastExportFormat: "json" | "zip" | null;
  lastRestoreAt: string | null;
  lastSeenDbVersion: number | null;
  dismissedReminderAt: string | null;
  restoreEpoch?: string | null;
}

export const EMPTY_BACKUP_META: BackupMeta = {
  lastExportAt: null,
  lastExportFormat: null,
  lastRestoreAt: null,
  lastSeenDbVersion: null,
  dismissedReminderAt: null,
  restoreEpoch: null,
};

export interface DepthDataSnapshot {
  viewportState: RoadmapViewportState | null;
  shellPreferences: ShellPreferences | null;
  problemsViewState: ProblemsViewState | null;
  learningSettings: LearningSettings | null;
  editorPreferences: EditorPreferences | null;
  sessions: SessionState;
  attempts: AttemptRecord[];
  overrides: QuestionOverride[];
  notes: KnowledgeNote[];
  noteFolders: NoteFolder[];
  noteVersions: NoteVersion[];
  noteDrafts: NoteDraftRecord[];
  mistakeStates: MistakeLessonState[];
  theoryOverrides: TopicTheoryOverride[];
  theoryTimeRecords: TheoryTimeRecord[];
  templateOverrides: JavaTemplateOverride[];
  templateVersions: JavaTemplateVersion[];
  patterns: PatternEntry[];
  resources: LearningResource[];
  flashcardSchedules: FlashcardSchedule[];
  flashcardReviews: FlashcardReviewEvent[];
  plannerState: PlannerState | null;
  curriculumOverlay: CurriculumOverlay | null;
  collectionsState: CollectionsState | null;
  attachments: BackupAttachment[];
  backupMeta: BackupMeta | null;
}

export interface StorageCounts {
  attempts: number;
  sessions: number;
  overrides: number;
  notes: number;
  noteFolders: number;
  noteVersions: number;
  noteDrafts: number;
  mistakeStates: number;
  theoryOverrides: number;
  theoryTimeRecords: number;
  templateOverrides: number;
  templateVersions: number;
  patterns: number;
  resources: number;
  flashcardSchedules: number;
  flashcardReviews: number;
  plannerCycles: number;
  curriculumEdits: number;
  collections: number;
  attachments: number;
}

export type DestructiveActionScope =
  | "workspace-reset"
  | "archive-cycle"
  | "experimental-cleanup"
  | "progress-reset"
  | "full-delete";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function sanitizeBackupAttachment(raw: unknown): BackupAttachment | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== "string" || raw.id.trim().length === 0) return null;
  if (typeof raw.name !== "string" || raw.name.trim().length === 0) return null;
  if (typeof raw.mimeType !== "string" || raw.mimeType.trim().length === 0) return null;
  if (typeof raw.dataUrl !== "string" || raw.dataUrl.trim().length === 0) return null;
  if (typeof raw.size !== "number" || !Number.isFinite(raw.size) || raw.size < 0) return null;
  if (typeof raw.createdAt !== "string" || raw.createdAt.trim().length === 0) return null;

  return {
    id: raw.id.trim(),
    noteId: typeof raw.noteId === "string" && raw.noteId.trim().length > 0 ? raw.noteId.trim() : null,
    name: raw.name.trim(),
    mimeType: raw.mimeType.trim(),
    size: Math.round(raw.size),
    dataUrl: raw.dataUrl,
    createdAt: raw.createdAt,
  };
}

export function sanitizeBackupMeta(raw: unknown): BackupMeta {
  if (!isRecord(raw)) return { ...EMPTY_BACKUP_META };
  const lastExportFormat =
    raw.lastExportFormat === "json" || raw.lastExportFormat === "zip"
      ? raw.lastExportFormat
      : null;
  return {
    lastExportAt: typeof raw.lastExportAt === "string" && raw.lastExportAt ? raw.lastExportAt : null,
    lastExportFormat,
    lastRestoreAt: typeof raw.lastRestoreAt === "string" && raw.lastRestoreAt ? raw.lastRestoreAt : null,
    lastSeenDbVersion:
      typeof raw.lastSeenDbVersion === "number" && Number.isFinite(raw.lastSeenDbVersion)
        ? Math.floor(raw.lastSeenDbVersion)
        : null,
    dismissedReminderAt:
      typeof raw.dismissedReminderAt === "string" && raw.dismissedReminderAt
        ? raw.dismissedReminderAt
        : null,
    restoreEpoch:
      typeof raw.restoreEpoch === "string" && raw.restoreEpoch.trim()
        ? raw.restoreEpoch.trim()
        : null,
  };
}

export interface WorkspaceComparisonSummary {
  attempts: number;
  reviewDates: number;
  sessions: number;
  releasedMocks: number;
  notes: number;
  attachments: number;
}

export function computeWorkspaceComparison(
  snapshot: DepthDataSnapshot,
): WorkspaceComparisonSummary {
  return {
    attempts: snapshot.attempts.length,
    reviewDates: snapshot.overrides.length,
    sessions: snapshot.sessions.history.length + (snapshot.sessions.active ? 1 : 0),
    releasedMocks: snapshot.plannerState?.mockHistory?.length ?? 0,
    notes: snapshot.notes.length,
    attachments: snapshot.attachments.length,
  };
}

export function computeStorageCounts(snapshot: DepthDataSnapshot): StorageCounts {
  const plannerCycles =
    (snapshot.plannerState?.activeCycle ? 1 : 0) +
    (snapshot.plannerState?.archivedCycles.length ?? 0);
  const overlay = snapshot.curriculumOverlay;
  const curriculumEdits = overlay
    ? overlay.customTopics.length +
      overlay.customSubtopics.length +
      Object.keys(overlay.questions).length +
      Object.keys(overlay.topicTitleOverrides).length +
      Object.keys(overlay.topicRegionOverrides).length +
      Object.keys(overlay.subtopicTitleOverrides).length +
      (overlay.prerequisiteEdgesOverride ? 1 : 0)
    : 0;
  return {
    attempts: snapshot.attempts.length,
    sessions: snapshot.sessions.history.length + (snapshot.sessions.active ? 1 : 0),
    overrides: snapshot.overrides.length,
    notes: snapshot.notes.length,
    noteFolders: snapshot.noteFolders.length,
    noteVersions: snapshot.noteVersions.length,
    noteDrafts: snapshot.noteDrafts.length,
    mistakeStates: snapshot.mistakeStates.length,
    theoryOverrides: snapshot.theoryOverrides.length,
    theoryTimeRecords: snapshot.theoryTimeRecords.length,
    templateOverrides: snapshot.templateOverrides.length,
    templateVersions: snapshot.templateVersions.length,
    patterns: snapshot.patterns.length,
    resources: snapshot.resources.length,
    flashcardSchedules: snapshot.flashcardSchedules.length,
    flashcardReviews: snapshot.flashcardReviews.length,
    plannerCycles,
    curriculumEdits,
    collections: snapshot.collectionsState?.collections.length ?? 0,
    attachments: snapshot.attachments.length,
  };
}

export function totalPersonalRecordCount(counts: StorageCounts): number {
  return (
    counts.attempts +
    counts.sessions +
    counts.notes +
    counts.noteFolders +
    counts.templateOverrides +
    counts.patterns +
    counts.resources +
    counts.flashcardSchedules +
    counts.plannerCycles +
    counts.curriculumEdits +
    counts.collections +
    counts.attachments
  );
}
