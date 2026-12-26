import { sanitizeCollectionsState } from "@/lib/collections/collections";
import { sanitizeCurriculumOverlay } from "@/lib/curriculum/overlay-engine";
import { sanitizeProblemsViewState } from "@/lib/curriculum/problems-filter";
import {
  sanitizeEditorPreferences,
  sanitizeFlashcardReviewEvent,
  sanitizeFlashcardSchedule,
  sanitizeJavaTemplateOverride,
  sanitizeJavaTemplateVersion,
  sanitizeKnowledgeNote,
  sanitizeLearningResource,
  sanitizeMistakeLessonState,
  sanitizeNoteDraft,
  sanitizeNoteFolder,
  sanitizeNoteVersion,
  sanitizePatternEntry,
  sanitizeTheoryTimeRecord,
  sanitizeTopicTheoryOverride,
} from "@/lib/knowledge/types";
import { sanitizeAttemptRecord } from "@/lib/learning/attempts";
import { emptySessions, restoreSessions, type SessionState } from "@/lib/learning/session-state";
import { defaultSettings, type Settings, type SolveSession } from "@/lib/learning/solve-session";
import {
  sanitizeLearningSettings,
  sanitizeQuestionOverride,
} from "@/lib/learning/spaced-repetition";
import { sanitizePlannerState } from "@/lib/planner/types";
import {
  computeStorageCounts,
  sanitizeBackupAttachment,
  sanitizeBackupMeta,
  totalPersonalRecordCount,
  type BackupAttachment,
  type BackupMeta,
  type DepthDataSnapshot,
  type StorageCounts,
} from "./backup-types";
import { sanitizeShellPreferences } from "./shell-preferences";
import { sanitizeRoadmapViewportState } from "./viewport";

export const BACKUP_FORMAT = "depth-backup";
export const BACKUP_SCHEMA_VERSION = 2;
export const BACKUP_REMINDER_DAYS = 7;

export interface DepthBackupEnvelope {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  bundleType: "json" | "zip";
  counts: StorageCounts;
  data: DepthDataSnapshot;
}

export type BackupValidationResult =
  | {
      valid: true;
      migratedFromVersion: number | null;
      exportedAt: string;
      bundleType: "json" | "zip";
      warnings: string[];
      counts: StorageCounts;
      snapshot: DepthDataSnapshot;
    }
  | {
      valid: false;
      errors: string[];
      warnings: string[];
    };

export interface StorageHealthReport {
  durable: boolean;
  locationLabel: string;
  dbName: string;
  usageBytes: number | null;
  quotaBytes: number | null;
  persisted: boolean | null;
  counts: StorageCounts;
  lastExportAt: string | null;
  lastExportFormat: "json" | "zip" | null;
  lastRestoreAt: string | null;
  reminderDue: boolean;
  reminderReason: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function sanitizeArray<T>(
  raw: unknown,
  label: string,
  sanitizer: (item: unknown) => T | null,
  warnings: string[],
  idExtractor?: (item: T) => string,
): T[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    warnings.push(`${label}: expected array, skipped invalid value.`);
    return [];
  }
  const results: T[] = [];
  const seenIds = new Set<string>();
  let dropped = 0;
  let dupes = 0;
  for (const item of raw) {
    const clean = sanitizer(item);
    if (!clean) {
      dropped += 1;
      continue;
    }
    if (idExtractor) {
      const id = idExtractor(clean);
      if (seenIds.has(id)) {
        dupes += 1;
        continue;
      }
      seenIds.add(id);
    }
    results.push(clean);
  }
  if (dropped > 0) warnings.push(`${label}: skipped ${dropped} invalid record(s).`);
  if (dupes > 0) warnings.push(`${label}: skipped ${dupes} duplicate identifier(s).`);
  return results;
}

function safeRestoreSessions(raw: unknown, warnings: string[]): SessionState {
  if (!isRecord(raw)) return emptySessions();
  try {
    const history = Array.isArray(raw.history) ? (raw.history as SolveSession[]) : [];
    const settings = isRecord(raw.settings)
      ? (raw.settings as unknown as Settings)
      : structuredClone(defaultSettings);
    const head: Omit<SessionState, "history"> = {
      revision: typeof raw.revision === "number" ? raw.revision : history.length,
      settings,
      active: (raw.active as SolveSession | null) ?? null,
    };
    return restoreSessions(head, history);
  } catch {
    warnings.push("sessions: could not restore session history; initialized empty.");
    return emptySessions();
  }
}

/**
 * Upgrade a v1 backup payload (flat or partial legacy export) to v2 structure.
 */
function migrateV1ToV2Data(rawData: Record<string, unknown>): Record<string, unknown> {
  return {
    ...rawData,
    attachments: Array.isArray(rawData.attachments) ? rawData.attachments : [],
    backupMeta: isRecord(rawData.backupMeta) ? rawData.backupMeta : null,
    theoryOverrides: Array.isArray(rawData.theoryOverrides) ? rawData.theoryOverrides : [],
    theoryTimeRecords: Array.isArray(rawData.theoryTimeRecords) ? rawData.theoryTimeRecords : [],
    templateOverrides: Array.isArray(rawData.templateOverrides) ? rawData.templateOverrides : [],
    templateVersions: Array.isArray(rawData.templateVersions) ? rawData.templateVersions : [],
    patterns: Array.isArray(rawData.patterns) ? rawData.patterns : [],
    resources: Array.isArray(rawData.resources) ? rawData.resources : [],
    flashcardSchedules: Array.isArray(rawData.flashcardSchedules) ? rawData.flashcardSchedules : [],
    flashcardReviews: Array.isArray(rawData.flashcardReviews) ? rawData.flashcardReviews : [],
    plannerState: rawData.plannerState ?? null,
    curriculumOverlay: rawData.curriculumOverlay ?? null,
    collectionsState: rawData.collectionsState ?? null,
  };
}

export function validateAndPreviewBackup(
  input: unknown,
  externalAttachments?: readonly BackupAttachment[],
): BackupValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  let parsed: unknown = input;
  if (typeof input === "string") {
    try {
      parsed = JSON.parse(input);
    } catch {
      return {
        valid: false,
        errors: ["Invalid JSON file. Could not parse backup contents."],
        warnings: [],
      };
    }
  }

  if (!isRecord(parsed)) {
    return {
      valid: false,
      errors: ["Backup file root must be a JSON object."],
      warnings: [],
    };
  }

  if (parsed.format !== BACKUP_FORMAT) {
    errors.push(
      `Unsupported backup format${typeof parsed.format === "string" ? ` ("${parsed.format}")` : ""}. Expected "${BACKUP_FORMAT}".`,
    );
  }

  const version = parsed.schemaVersion;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    errors.push("Missing or invalid backup schemaVersion.");
  } else if (version > BACKUP_SCHEMA_VERSION) {
    errors.push(
      `Backup schemaVersion ${version} is newer than this version of Depth (supports up to v${BACKUP_SCHEMA_VERSION}).`,
    );
  }

  if (!isRecord(parsed.data)) {
    errors.push("Backup file is missing the required 'data' payload object.");
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings };
  }

  const rawVersion = version as number;
  const migratedFromVersion = rawVersion < BACKUP_SCHEMA_VERSION ? rawVersion : null;
  if (migratedFromVersion !== null) {
    warnings.push(`Backup migrated from schema v${migratedFromVersion} to v${BACKUP_SCHEMA_VERSION}.`);
  }

  const rawData =
    rawVersion === 1
      ? migrateV1ToV2Data(parsed.data as Record<string, unknown>)
      : (parsed.data as Record<string, unknown>);

  const attempts = sanitizeArray(rawData.attempts, "attempts", sanitizeAttemptRecord, warnings, (a) => a.id);
  const overrides = sanitizeArray(
    rawData.overrides,
    "overrides",
    sanitizeQuestionOverride,
    warnings,
    (o) => o.questionId,
  );
  const notes = sanitizeArray(rawData.notes, "notes", sanitizeKnowledgeNote, warnings, (n) => n.id);
  const noteFolders = sanitizeArray(rawData.noteFolders, "noteFolders", sanitizeNoteFolder, warnings, (f) => f.id);
  const noteVersions = sanitizeArray(
    rawData.noteVersions,
    "noteVersions",
    sanitizeNoteVersion,
    warnings,
    (v) => v.id,
  );
  const noteDrafts = sanitizeArray(
    rawData.noteDrafts,
    "noteDrafts",
    sanitizeNoteDraft,
    warnings,
    (d) => d.noteId,
  );
  const mistakeStates = sanitizeArray(
    rawData.mistakeStates,
    "mistakeStates",
    sanitizeMistakeLessonState,
    warnings,
    (m) => m.id,
  );
  const theoryOverrides = sanitizeArray(
    rawData.theoryOverrides,
    "theoryOverrides",
    sanitizeTopicTheoryOverride,
    warnings,
    (t) => t.topicId,
  );
  const theoryTimeRecords = sanitizeArray(
    rawData.theoryTimeRecords,
    "theoryTimeRecords",
    sanitizeTheoryTimeRecord,
    warnings,
    (t) => t.topicId,
  );
  const templateOverrides = sanitizeArray(
    rawData.templateOverrides,
    "templateOverrides",
    sanitizeJavaTemplateOverride,
    warnings,
    (t) => t.id,
  );
  const templateVersions = sanitizeArray(
    rawData.templateVersions,
    "templateVersions",
    sanitizeJavaTemplateVersion,
    warnings,
    (v) => v.id,
  );
  const patterns = sanitizeArray(rawData.patterns, "patterns", sanitizePatternEntry, warnings, (p) => p.id);
  const resources = sanitizeArray(
    rawData.resources,
    "resources",
    sanitizeLearningResource,
    warnings,
    (r) => r.id,
  );
  const flashcardSchedules = sanitizeArray(
    rawData.flashcardSchedules,
    "flashcardSchedules",
    sanitizeFlashcardSchedule,
    warnings,
    (c) => c.id,
  );
  const flashcardReviews = sanitizeArray(
    rawData.flashcardReviews,
    "flashcardReviews",
    sanitizeFlashcardReviewEvent,
    warnings,
    (e) => e.id,
  );

  const inlineAttachments = sanitizeArray(
    rawData.attachments,
    "attachments",
    sanitizeBackupAttachment,
    warnings,
    (a) => a.id,
  );
  const mergedAttachmentsById = new Map<string, BackupAttachment>();
  for (const att of inlineAttachments) mergedAttachmentsById.set(att.id, att);
  if (externalAttachments) {
    for (const att of externalAttachments) mergedAttachmentsById.set(att.id, att);
  }
  const attachments = Array.from(mergedAttachmentsById.values());

  // Cross-reference integrity checks (non-destructive warnings)
  const folderIds = new Set(noteFolders.map((f) => f.id));
  const noteIds = new Set(notes.map((n) => n.id));
  const missingFolderNotes = notes.filter((n) => n.folderId && !folderIds.has(n.folderId)).length;
  if (missingFolderNotes > 0) {
    warnings.push(`${missingFolderNotes} note(s) reference a folder missing from this backup.`);
  }
  const orphanVersions = noteVersions.filter((v) => !noteIds.has(v.noteId)).length;
  if (orphanVersions > 0) {
    warnings.push(`${orphanVersions} note version(s) reference a note missing from this backup.`);
  }
  const orphanAttachments = attachments.filter((a) => a.noteId && !noteIds.has(a.noteId)).length;
  if (orphanAttachments > 0) {
    warnings.push(`${orphanAttachments} attachment(s) reference a note missing from this backup.`);
  }

  for (const att of attachments) {
    const decoded = dataUrlToBytes(att.dataUrl);
    if (!decoded || (att.size > 0 && decoded.bytes.length === 0)) {
      errors.push(
        `Attachment "${att.name}" failed integrity check (corrupted data).`,
      );
    }
  }
  if (errors.length > 0) {
    return { valid: false, errors, warnings };
  }

  const plannerFallbackDate =
    isRecord(rawData.plannerState) &&
    isRecord(rawData.plannerState.preferences) &&
    typeof rawData.plannerState.preferences.defaultStartDate === "string"
      ? rawData.plannerState.preferences.defaultStartDate
      : new Date().toISOString().slice(0, 10);

  const snapshot: DepthDataSnapshot = {
    viewportState: sanitizeRoadmapViewportState(rawData.viewportState),
    shellPreferences: sanitizeShellPreferences(rawData.shellPreferences),
    problemsViewState: sanitizeProblemsViewState(rawData.problemsViewState),
    learningSettings: rawData.learningSettings
      ? sanitizeLearningSettings(rawData.learningSettings)
      : null,
    editorPreferences: rawData.editorPreferences
      ? sanitizeEditorPreferences(rawData.editorPreferences)
      : null,
    sessions: safeRestoreSessions(rawData.sessions, warnings),
    attempts,
    overrides,
    notes,
    noteFolders,
    noteVersions,
    noteDrafts,
    mistakeStates,
    theoryOverrides,
    theoryTimeRecords,
    templateOverrides,
    templateVersions,
    patterns,
    resources,
    flashcardSchedules,
    flashcardReviews,
    plannerState: rawData.plannerState
      ? sanitizePlannerState(rawData.plannerState, plannerFallbackDate)
      : null,
    curriculumOverlay: rawData.curriculumOverlay
      ? sanitizeCurriculumOverlay(rawData.curriculumOverlay)
      : null,
    collectionsState: rawData.collectionsState
      ? sanitizeCollectionsState(rawData.collectionsState)
      : null,
    attachments,
    backupMeta: rawData.backupMeta ? sanitizeBackupMeta(rawData.backupMeta) : null,
  };

  return {
    valid: true,
    migratedFromVersion,
    exportedAt: typeof parsed.exportedAt === "string" ? parsed.exportedAt : new Date().toISOString(),
    bundleType: parsed.bundleType === "zip" ? "zip" : "json",
    warnings,
    counts: computeStorageCounts(snapshot),
    snapshot,
  };
}

function exportableSnapshot(source: DepthDataSnapshot): DepthDataSnapshot {
  const planner = source.plannerState;
  const sessions = planner?.mockSessions;
  if (!planner) return source;
  const isPrivate = (s: NonNullable<typeof sessions>[number]) =>
    s.privateSitting || s.questions.some(q => q.prompt.startsWith("https://leetcode.com/problems/"));
  if (!sessions?.some(isPrivate) && !planner.mockAssessmentDrafts?.length && !planner.mockHistory?.length) return source;
  const privateSessionIds = new Set((sessions ?? []).filter(isPrivate).map((s) => s.id));
  const historyBySession = new Map((planner.mockHistory ?? []).map((h) => [h.sessionId, h]));
  const mockSessions = sessions?.flatMap(session => {
    if (!isPrivate(session)) return [session];
    const entry = historyBySession.get(session.id);
    if (!entry) {
      return [];
    }
    const copy = structuredClone(session);
    for (const question of [
      ...copy.questions,
      ...(copy.submission?.questions ?? []),
    ]) {
      if ("prompt" in question) question.prompt = "";
      if (!entry.questions.some((item) => item.itemId === question.itemId && item.releasedToRevision)) {
        question.label = "Unreleased";
        question.workText = "";
      }
    }
    return [copy];
  });
  const keptSessionIds = new Set(mockSessions?.map((s) => s.id) ?? []);
  const mockHistory = planner.mockHistory
    ?.filter((h) => keptSessionIds.has(h.sessionId))
    .map((h) => {
      if (!privateSessionIds.has(h.sessionId)) return h;
      const redact = (q: (typeof h.questions)[number]) =>
        q.releasedToRevision ? q : { ...q, label: "Unreleased", note: "" };
      return {
        ...h,
        questions: [redact(h.questions[0]), redact(h.questions[1])] as typeof h.questions,
      };
    });
  return {
    ...source,
    plannerState: {
      ...planner,
      mockSessions,
      mockAssessmentDrafts: privateSessionIds.size > 0
        ? []
        : planner.mockAssessmentDrafts?.filter((d) =>
            mockSessions?.some((s) => s.submission?.submissionId === d.submissionId),
          ),
      mockHistory,
    },
  };
}

export function createJsonBackupEnvelope(
  source: DepthDataSnapshot,
  nowIso: string = new Date().toISOString(),
  bundleType: "json" | "zip" = "json",
): DepthBackupEnvelope {
  const snapshot = exportableSnapshot(source);
  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: "0.1.0",
    exportedAt: nowIso,
    bundleType,
    counts: computeStorageCounts(snapshot),
    data: snapshot,
  };
}

export function serializeJsonBackup(
  snapshot: DepthDataSnapshot,
  nowIso: string = new Date().toISOString(),
): string {
  return JSON.stringify(createJsonBackupEnvelope(snapshot, nowIso, "json"), null, 2);
}

// Pure-TS binary ZIP utilities (zero dependencies) for complete backup bundles with attachments.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

interface BinaryZipEntry {
  name: string;
  data: Uint8Array;
}

function encodeBinaryZip(entries: readonly BinaryZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = entry.data;
    const crc = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length + dataBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    local.set(dataBytes, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const out = new Uint8Array(offset + centralSize + eocd.length);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(eocd, pos);
  return out;
}

function decodeBinaryZip(bytes: Uint8Array): { entries: BinaryZipEntry[]; errors: string[] } {
  const decoder = new TextDecoder();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries: BinaryZipEntry[] = [];
  const errors: string[] = [];
  let pos = 0;
  while (pos + 30 <= bytes.length && view.getUint32(pos, true) === 0x04034b50) {
    const expectedCrc = view.getUint32(pos + 14, true);
    const dataLen = view.getUint32(pos + 18, true);
    const nameLen = view.getUint16(pos + 26, true);
    const extraLen = view.getUint16(pos + 28, true);
    const name = decoder.decode(bytes.subarray(pos + 30, pos + 30 + nameLen));
    const start = pos + 30 + nameLen + extraLen;
    if (start + dataLen > bytes.length) {
      errors.push(`ZIP archive entry "${name}" is truncated.`);
      break;
    }
    const data = bytes.subarray(start, start + dataLen);
    if (crc32(data) !== expectedCrc) {
      errors.push(`ZIP archive entry "${name}" failed CRC32 integrity check.`);
    }
    entries.push({ name, data });
    pos = start + dataLen;
  }
  return { entries, errors };
}

function sanitizeZipFilename(name: string): string {
  return name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "file";
}

function dataUrlToBytes(dataUrl: string): { mimeType: string; bytes: Uint8Array } | null {
  const commaIdx = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || commaIdx === -1) return null;
  const header = dataUrl.slice(5, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const isBase64 = header.includes(";base64");
  const mimeType = header.split(";")[0] || "application/octet-stream";
  if (isBase64) {
    try {
      const bin = atob(payload);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { mimeType, bytes };
    } catch {
      return null;
    }
  }
  return { mimeType, bytes: new TextEncoder().encode(decodeURIComponent(payload)) };
}

function bytesToDataUrl(bytes: Uint8Array, mimeType: string): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return `data:${mimeType};base64,${btoa(bin)}`;
}

export function createCompleteBackupBundle(
  snapshot: DepthDataSnapshot,
  nowIso: string = new Date().toISOString(),
): Uint8Array {
  const encoder = new TextEncoder();
  const attachmentManifest: Array<{
    id: string;
    noteId: string | null;
    name: string;
    mimeType: string;
    size: number;
    createdAt: string;
    zipPath: string;
  }> = [];

  const entries: BinaryZipEntry[] = [];

  for (const att of snapshot.attachments) {
    const zipPath = `attachments/${sanitizeZipFilename(att.id)}-${sanitizeZipFilename(att.name)}`;
    const decoded = dataUrlToBytes(att.dataUrl);
    if (decoded) {
      entries.push({ name: zipPath, data: decoded.bytes });
      attachmentManifest.push({
        id: att.id,
        noteId: att.noteId ?? null,
        name: att.name,
        mimeType: att.mimeType,
        size: att.size,
        createdAt: att.createdAt,
        zipPath,
      });
    }
  }

  // Strip duplicated inline dataUrl in backup.json when embedded as binary entries, while keeping metadata.
  const embeddedIds = new Set(attachmentManifest.map((m) => m.id));
  const slimSnapshot: DepthDataSnapshot = {
    ...snapshot,
    attachments: snapshot.attachments.filter((a) => !embeddedIds.has(a.id)),
  };

  const envelope = createJsonBackupEnvelope(slimSnapshot, nowIso, "zip");
  const manifest = {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: nowIso,
    bundleType: "zip",
    counts: computeStorageCounts(snapshot),
    attachments: attachmentManifest,
  };

  entries.unshift(
    { name: "manifest.json", data: encoder.encode(JSON.stringify(manifest, null, 2)) },
    { name: "backup.json", data: encoder.encode(JSON.stringify(envelope, null, 2)) },
  );

  return encodeBinaryZip(entries);
}

export function parseBackupFileBytes(bytes: Uint8Array, filename: string): BackupValidationResult {
  const isZipMagic =
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;

  if (isZipMagic || filename.toLowerCase().endsWith(".zip")) {
    if (!isZipMagic) {
      return {
        valid: false,
        errors: ["File has a .zip extension but is not a valid ZIP archive."],
        warnings: [],
      };
    }
    const { entries, errors: zipErrors } = decodeBinaryZip(bytes);
    if (zipErrors.length > 0) {
      return { valid: false, errors: zipErrors, warnings: [] };
    }
    const byName = new Map(entries.map((e) => [e.name, e.data]));
    const backupJsonBytes = byName.get("backup.json");
    if (!backupJsonBytes) {
      return {
        valid: false,
        errors: ["ZIP bundle is missing required backup.json."],
        warnings: [],
      };
    }

    const decoder = new TextDecoder();
    const externalAttachments: BackupAttachment[] = [];
    const manifestBytes = byName.get("manifest.json");
    if (manifestBytes) {
      try {
        const manifest = JSON.parse(decoder.decode(manifestBytes)) as {
          attachments?: Array<{
            id: string;
            noteId?: string | null;
            name: string;
            mimeType: string;
            size: number;
            createdAt: string;
            zipPath: string;
          }>;
        };
        if (Array.isArray(manifest.attachments)) {
          for (const meta of manifest.attachments) {
            const fileBytes = byName.get(meta.zipPath);
            if (!fileBytes) {
              return {
                valid: false,
                errors: [`ZIP bundle is missing attachment "${meta.name}" (${meta.zipPath}).`],
                warnings: [],
              };
            }
            externalAttachments.push({
              id: meta.id,
              noteId: meta.noteId ?? null,
              name: meta.name,
              mimeType: meta.mimeType,
              size: meta.size,
              dataUrl: bytesToDataUrl(fileBytes, meta.mimeType),
              createdAt: meta.createdAt,
            });
          }
        }
      } catch {
        return {
          valid: false,
          errors: ["ZIP bundle contains an unreadable manifest.json."],
          warnings: [],
        };
      }
    }

    return validateAndPreviewBackup(decoder.decode(backupJsonBytes), externalAttachments);
  }

  return validateAndPreviewBackup(new TextDecoder().decode(bytes));
}

export function evaluateBackupReminder(
  meta: BackupMeta | null,
  counts: StorageCounts,
  nowMs: number = Date.now(),
  pendingMigration: boolean = false,
): { due: boolean; reason: string | null } {
  if (pendingMigration) {
    return {
      due: true,
      reason: "A storage schema update is ready. Export a backup before continuing.",
    };
  }
  const total = totalPersonalRecordCount(counts);
  if (total === 0) {
    return { due: false, reason: null };
  }
  if (!meta?.lastExportAt) {
    return {
      due: true,
      reason: "You have saved learning data with no backup export yet.",
    };
  }
  const lastExportMs = Date.parse(meta.lastExportAt);
  if (!Number.isFinite(lastExportMs)) {
    return { due: true, reason: "Your last backup timestamp could not be verified." };
  }
  const ageDays = (nowMs - lastExportMs) / (1000 * 60 * 60 * 24);
  if (ageDays >= BACKUP_REMINDER_DAYS) {
    return {
      due: true,
      reason: `Last backup was ${Math.floor(ageDays)} days ago. Consider exporting a fresh bundle.`,
    };
  }
  return { due: false, reason: null };
}
