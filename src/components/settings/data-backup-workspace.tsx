"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FileArchive,
  FileJson,
  HardDrive,
  Paperclip,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
  Wrench,
} from "lucide-react";
import { triggerDownload } from "@/lib/knowledge/io";
import {
  createCompleteBackupBundle,
  evaluateBackupReminder,
  parseBackupFileBytes,
  serializeJsonBackup,
  type BackupValidationResult,
  type StorageHealthReport,
} from "@/lib/storage/backup";
import {
  computeWorkspaceComparison,
  EMPTY_BACKUP_META,
  type BackupAttachment,
  type BackupMeta,
  type DestructiveActionScope,
  type StorageCounts,
  type WorkspaceComparisonSummary,
} from "@/lib/storage/backup-types";
import { getCrossTabSyncClient } from "@/lib/storage/cross-tab-sync";
import { DB_NAME, DB_VERSION, IndexedDbDepthRepository } from "@/lib/storage/indexeddb-repository";
import { prepareMigration, sameContent } from "@/lib/storage/migration";
import { getDepthRepository } from "@/lib/storage/repository";
import { restoreCloudWorkspace, type Checkpoint } from "@/lib/storage/workspace-sync";
import { syncTransportRequest } from "@/components/shell/sync-control";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { OfflineStatus } from "./offline-manager";

interface DataBackupWorkspaceProps {
  offlineStatus: OfflineStatus;
  onDataReplaced: () => void;
  onWorkspaceReset: () => void;
}

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

const COUNT_LABELS: Array<{ key: keyof StorageCounts; label: string }> = [
  { key: "attempts", label: "Attempts" },
  { key: "sessions", label: "Sessions" },
  { key: "overrides", label: "Question Overrides" },
  { key: "notes", label: "Notes" },
  { key: "noteFolders", label: "Folders" },
  { key: "noteVersions", label: "Note Versions" },
  { key: "noteDrafts", label: "Drafts" },
  { key: "mistakeStates", label: "Mistake States" },
  { key: "theoryOverrides", label: "Theory Notes" },
  { key: "theoryTimeRecords", label: "Theory Timers" },
  { key: "templateOverrides", label: "Java Templates" },
  { key: "templateVersions", label: "Template Versions" },
  { key: "patterns", label: "Patterns" },
  { key: "resources", label: "Resources" },
  { key: "flashcardSchedules", label: "Flashcards" },
  { key: "flashcardReviews", label: "Card Reviews" },
  { key: "plannerCycles", label: "Planner Cycles" },
  { key: "curriculumEdits", label: "Curriculum Edits" },
  { key: "collections", label: "Collections" },
  { key: "attachments", label: "Attachments" },
];

const DESTRUCTIVE_ACTIONS: Array<{
  scope: DestructiveActionScope;
  title: string;
  description: string;
  consequence: string;
  buttonLabel: string;
  icon: typeof RotateCcw;
  tone: "neutral" | "warn" | "danger";
}> = [
  {
    scope: "workspace-reset",
    title: "Reset workspace layout",
    description:
      "Restores roadmap viewport, rail width, minimap, problem filters, and editor display preferences.",
    consequence: "Keeps all attempts, sessions, notes, templates, planner cycles, and curriculum edits.",
    buttonLabel: "Reset workspace",
    icon: RotateCcw,
    tone: "neutral",
  },
  {
    scope: "archive-cycle",
    title: "Archive active cycle",
    description: "Moves the current preparation cycle into archived cycles so you can start fresh.",
    consequence: "Preserves every attempt, note, flashcard, and historical cycle record.",
    buttonLabel: "Archive cycle",
    icon: Archive,
    tone: "neutral",
  },
  {
    scope: "experimental-cleanup",
    title: "Clean up experimental data",
    description: "Removes unsaved temporary note drafts and orphaned note version entries.",
    consequence: "Leaves published notes, attempts, sessions, and templates untouched.",
    buttonLabel: "Clean up drafts",
    icon: Wrench,
    tone: "neutral",
  },
  {
    scope: "progress-reset",
    title: "Reset learning progress",
    description:
      "Clears attempts, solve sessions, question overrides, flashcard schedules, reviews, and theory timers.",
    consequence: "Preserves notes, folders, Java templates, patterns, collections, and curriculum edits.",
    buttonLabel: "Reset progress",
    icon: AlertTriangle,
    tone: "warn",
  },
  {
    scope: "full-delete",
    title: "Delete all personal data",
    description:
      "Permanently clears every local IndexedDB store including attempts, notes, attachments, backups metadata, and preferences.",
    consequence: "Cannot be undone unless you have exported a backup file first.",
    buttonLabel: "Delete everything",
    icon: Trash2,
    tone: "danger",
  },
];

function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return "Unavailable";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

const RESTORE_VERIFICATION_KEY = "depth-last-restore-verification";

interface RestoreVerificationRecord {
  restoredAt: string;
  cloudRevision: number | null;
  source: WorkspaceComparisonSummary;
  restored: WorkspaceComparisonSummary;
}

const COMPARISON_LABELS: Array<{ key: keyof WorkspaceComparisonSummary; label: string }> = [
  { key: "attempts", label: "Attempts" },
  { key: "reviewDates", label: "Review dates" },
  { key: "sessions", label: "Session history" },
  { key: "releasedMocks", label: "Released mocks" },
  { key: "notes", label: "Notes" },
  { key: "attachments", label: "Attachments" },
];

export function DataBackupWorkspace({
  offlineStatus,
  onDataReplaced,
  onWorkspaceReset,
}: DataBackupWorkspaceProps) {
  const repository = getDepthRepository();
  const [health, setHealth] = useState<StorageHealthReport | null>(null);
  const [attachments, setAttachments] = useState<BackupAttachment[]>([]);
  const [cloudStatus, setCloudStatus] = useState<{
    isCloud: boolean;
    checkpoint: Checkpoint | null;
    hasPendingChanges: boolean;
  }>({ isCloud: false, checkpoint: null, hasPendingChanges: false });
  const [currentComparison, setCurrentComparison] = useState<WorkspaceComparisonSummary | null>(null);
  const [restoreVerification, setRestoreVerification] = useState<RestoreVerificationRecord | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.sessionStorage.getItem(RESTORE_VERIFICATION_KEY);
      return raw ? (JSON.parse(raw) as RestoreVerificationRecord) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [restoreFileName, setRestoreFileName] = useState<string | null>(null);
  const [validation, setValidation] = useState<BackupValidationResult | null>(null);
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);

  const [pendingScope, setPendingScope] = useState<DestructiveActionScope | null>(null);
  const [destructiveConfirmText, setDestructiveConfirmText] = useState("");

  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);

  const refreshHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [counts, meta, attList, snapshot] = await Promise.all([
        repository.getStorageCounts(),
        repository.getBackupMeta(),
        repository.getAttachments(),
        repository.exportAllData(),
      ]);
      setCurrentComparison(computeWorkspaceComparison(snapshot));

      if (repository instanceof IndexedDbDepthRepository) {
        const checkpoint = await repository.syncCheckpoint();
        if (checkpoint) {
          let hasPendingChanges = false;
          try {
            const source = await repository.readMigrationSource();
            const local = prepareMigration(source).data;
            hasPendingChanges = !sameContent(
              { ...local, backupMeta: checkpoint.data.backupMeta },
              checkpoint.data,
            );
          } catch {
            hasPendingChanges = true;
          }
          setCloudStatus({ isCloud: true, checkpoint, hasPendingChanges });
        } else {
          setCloudStatus({ isCloud: false, checkpoint: null, hasPendingChanges: false });
        }
      } else {
        setCloudStatus({ isCloud: false, checkpoint: null, hasPendingChanges: false });
      }

      let usageBytes: number | null = null;
      let quotaBytes: number | null = null;
      let persisted: boolean | null = null;
      try {
        if (typeof navigator !== "undefined" && navigator.storage) {
          if (typeof navigator.storage.estimate === "function") {
            const est = await navigator.storage.estimate();
            usageBytes = typeof est.usage === "number" ? est.usage : null;
            quotaBytes = typeof est.quota === "number" ? est.quota : null;
          }
          if (typeof navigator.storage.persisted === "function") {
            persisted = await navigator.storage.persisted();
          }
        }
      } catch {
        // Storage Manager API optional
      }

      const pendingMigration = Boolean(
        meta?.lastSeenDbVersion && meta.lastSeenDbVersion < DB_VERSION,
      );
      const reminder = evaluateBackupReminder(meta, counts, Date.now(), pendingMigration);
      setAttachments(attList);
      setHealth({
        durable: repository.durable,
        locationLabel: repository.durable
          ? "IndexedDB (local browser storage)"
          : "In-memory fallback (session only)",
        dbName: repository.durable ? DB_NAME : "memory",
        usageBytes,
        quotaBytes,
        persisted,
        counts,
        lastExportAt: meta?.lastExportAt ?? null,
        lastExportFormat: meta?.lastExportFormat ?? null,
        lastRestoreAt: meta?.lastRestoreAt ?? null,
        reminderDue: reminder.due,
        reminderReason: reminder.reason,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to inspect local storage.");
    } finally {
      setLoading(false);
    }
  }, [repository]);

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  const runExport = useCallback(
    async (format: "json" | "zip") => {
      setBusyAction(`export-${format}`);
      setNotice(null);
      try {
        const nowIso = new Date().toISOString();
        const snapshot = await repository.exportAllData();
        const stamp = nowIso.slice(0, 10);
        if (format === "json") {
          const json = serializeJsonBackup(snapshot, nowIso);
          triggerDownload(`depth-backup-${stamp}.json`, json, "application/json");
        } else {
          const zipBytes = createCompleteBackupBundle(snapshot, nowIso);
          triggerDownload(`depth-bundle-${stamp}.zip`, zipBytes, "application/zip");
        }
        const nextMeta: BackupMeta = {
          ...(snapshot.backupMeta ?? EMPTY_BACKUP_META),
          lastExportAt: nowIso,
          lastExportFormat: format,
          lastSeenDbVersion: DB_VERSION,
        };
        await repository.saveBackupMeta(nextMeta);
        getCrossTabSyncClient().broadcast("data-changed", `backup-exported-${format}`);
        setNotice({
          kind: "success",
          text:
            format === "json"
              ? `Exported versioned JSON backup (depth-backup-${stamp}.json).`
              : `Exported complete bundle with ${snapshot.attachments.length} attachment(s) (depth-bundle-${stamp}.zip).`,
        });
        await refreshHealth();
      } catch (err) {
        setNotice({
          kind: "error",
          text:
            err instanceof Error
              ? err.message
              : `Failed to export ${format === "json" ? "JSON backup" : "complete backup bundle"}.`,
        });
      } finally {
        setBusyAction(null);
      }
    },
    [repository, refreshHealth],
  );

  const handleExportJson = useCallback(() => runExport("json"), [runExport]);
  const handleExportZip = useCallback(() => runExport("zip"), [runExport]);

  const handleAttachmentUpload = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setNotice({
          kind: "error",
          text: "Attachment exceeds 5 MB limit for local offline storage.",
        });
        return;
      }
      setBusyAction("attachment-upload");
      setNotice(null);
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const attachment: BackupAttachment = {
          id: `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          noteId: null,
          name: file.name,
          mimeType: file.type || "application/octet-stream",
          size: file.size,
          dataUrl,
          createdAt: new Date().toISOString(),
        };
        await repository.saveAttachment(attachment);
        getCrossTabSyncClient().broadcast("data-changed", "attachment-added");
        setNotice({ kind: "success", text: `Saved local attachment "${file.name}".` });
        await refreshHealth();
      } catch (err) {
        setNotice({
          kind: "error",
          text: err instanceof Error ? err.message : "Failed to store attachment.",
        });
      } finally {
        setBusyAction(null);
      }
    },
    [repository, refreshHealth],
  );

  const handleDeleteAttachment = useCallback(
    async (id: string, name: string) => {
      await repository.deleteAttachment(id);
      getCrossTabSyncClient().broadcast("data-changed", "attachment-deleted");
      setNotice({ kind: "success", text: `Removed attachment "${name}".` });
      await refreshHealth();
    },
    [repository, refreshHealth],
  );

  const handleSelectRestoreFile = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setRestoreFileName(file.name);
    setReplaceConfirmed(false);
    setNotice(null);
    try {
      const buffer = await file.arrayBuffer();
      const result = parseBackupFileBytes(new Uint8Array(buffer), file.name);
      setValidation(result);
    } catch (err) {
      setValidation({
        valid: false,
        errors: [err instanceof Error ? err.message : "Failed to read selected backup file."],
        warnings: [],
      });
    }
  }, []);

  const handleConfirmRestore = useCallback(async () => {
    if (!validation || !validation.valid || !replaceConfirmed) return;
    setBusyAction("restore");
    setNotice(null);
    try {
      const sourceSummary = computeWorkspaceComparison(validation.snapshot);
      let cloudRevision: number | null = null;
      let restoredSnapshot = validation.snapshot;

      if (cloudStatus.isCloud && cloudStatus.checkpoint && repository instanceof IndexedDbDepthRepository) {
        const cloudResult = await restoreCloudWorkspace(
          cloudStatus.checkpoint,
          validation.snapshot,
          { read: () => syncTransportRequest(), write: syncTransportRequest },
        );
        await repository.restoreWithCheckpoint(
          cloudResult.checkpoint.data,
          cloudResult.checkpoint,
        );
        cloudRevision = cloudResult.checkpoint.revision;
        restoredSnapshot = cloudResult.checkpoint.data;
      } else {
        await repository.replaceAllData(validation.snapshot);
      }

      const restoredSummary = computeWorkspaceComparison(restoredSnapshot);
      const verification: RestoreVerificationRecord = {
        restoredAt: new Date().toISOString(),
        cloudRevision,
        source: sourceSummary,
        restored: restoredSummary,
      };
      try {
        window.sessionStorage.setItem(RESTORE_VERIFICATION_KEY, JSON.stringify(verification));
      } catch {
        // sessionStorage optional
      }
      setRestoreVerification(verification);

      getCrossTabSyncClient().broadcast("backup-restored", restoreFileName ?? "backup");
      setValidation(null);
      setRestoreFileName(null);
      setReplaceConfirmed(false);
      setNotice({
        kind: "success",
        text:
          cloudRevision !== null
            ? `Cloud workspace restored atomically at revision ${cloudRevision}. Reloading workspace state.`
            : "Backup restored atomically. Reloading workspace state.",
      });
      await refreshHealth();
      onDataReplaced();
    } catch (err) {
      setNotice({
        kind: "error",
        text: `Restore failed and existing data was preserved: ${err instanceof Error ? err.message : "unknown error"}`,
      });
    } finally {
      setBusyAction(null);
    }
  }, [validation, replaceConfirmed, cloudStatus, repository, restoreFileName, refreshHealth, onDataReplaced]);

  const handleExecuteDestructive = useCallback(async () => {
    if (!pendingScope) return;
    if (pendingScope === "full-delete" && destructiveConfirmText.trim().toUpperCase() !== "DELETE") {
      return;
    }
    const scope = pendingScope;
    setBusyAction(`destructive-${scope}`);
    setNotice(null);
    try {
      await repository.clearStores(scope);
      getCrossTabSyncClient().broadcast("destructive-action", scope);
      setPendingScope(null);
      setDestructiveConfirmText("");
      await refreshHealth();
      if (scope === "workspace-reset") {
        setNotice({ kind: "success", text: "Workspace layout preferences reset." });
        onWorkspaceReset();
      } else if (scope === "archive-cycle") {
        setNotice({ kind: "success", text: "Active planner cycle archived. All attempts and notes preserved." });
        onDataReplaced();
      } else if (scope === "experimental-cleanup") {
        setNotice({ kind: "success", text: "Temporary drafts and orphaned versions cleaned up." });
        onDataReplaced();
      } else if (scope === "progress-reset") {
        setNotice({ kind: "success", text: "Learning progress reset. Notes, templates, and curriculum edits preserved." });
        onDataReplaced();
      } else {
        setNotice({ kind: "success", text: "All personal data deleted from this browser." });
        onDataReplaced();
      }
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Action failed. Existing data was preserved.",
      });
    } finally {
      setBusyAction(null);
    }
  }, [pendingScope, destructiveConfirmText, repository, refreshHealth, onDataReplaced, onWorkspaceReset]);

  const activeDestructive = pendingScope
    ? DESTRUCTIVE_ACTIONS.find((a) => a.scope === pendingScope) ?? null
    : null;

  const usageRatio =
    health?.usageBytes !== null &&
    health?.quotaBytes !== null &&
    health &&
    health.quotaBytes &&
    health.quotaBytes > 0
      ? Math.min(100, Math.round(((health.usageBytes ?? 0) / health.quotaBytes) * 100))
      : null;

  return (
    <div
      data-testid="data-backup-workspace"
      className="h-full overflow-y-auto bg-canvas px-6 py-6 text-ink-primary"
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div className="space-y-1">
            <h1 className="text-lg font-semibold tracking-tight text-ink-primary">
              Data, Backups &amp; Offline
            </h1>
            <p className="text-xs text-ink-secondary">
              Inspect local storage health, export versioned backups or complete bundles, restore safely, and manage offline availability.
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void refreshHealth()}
            disabled={loading}
            className="gap-1.5"
          >
            <RefreshCw className={cn("size-3.5", loading && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
            Refresh
          </Button>
        </header>

        {notice && (
          <div
            role={notice.kind === "error" ? "alert" : "status"}
            aria-live="polite"
            data-testid="backup-notice"
            className={cn(
              "flex items-start gap-2.5 rounded-card border px-3.5 py-2.5 text-xs",
              notice.kind === "success"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                : "border-red-500/40 bg-red-500/10 text-red-200",
            )}
          >
            {notice.kind === "success" ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {health?.reminderDue && (
          <section
            role="status"
            data-testid="backup-reminder-banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-100"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden="true" />
              <div>
                <p className="font-medium text-amber-200">Backup reminder</p>
                <p className="text-amber-100/80">{health.reminderReason}</p>
              </div>
            </div>
            <Button size="sm" variant="secondary" onClick={() => void handleExportZip()}>
              <Download className="size-3.5" aria-hidden="true" />
              Back up now
            </Button>
          </section>
        )}

        {error && (
          <div role="alert" className="rounded-card border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-200">
            {error}
          </div>
        )}

        {/* Offline & App Status */}
        <section
          aria-labelledby="offline-status-heading"
          className="rounded-card border border-border bg-surface p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {offlineStatus.online ? (
                <Wifi className="size-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <WifiOff className="size-4 text-amber-400" aria-hidden="true" />
              )}
              <h2 id="offline-status-heading" className="text-sm font-medium text-ink-primary">
                Offline &amp; Installable App
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <span
                data-testid="connection-status"
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                  offlineStatus.online
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-300",
                )}
              >
                {offlineStatus.online ? "Online" : "Offline mode"}
              </span>
              {offlineStatus.canInstall && (
                <Button size="sm" variant="secondary" onClick={() => void offlineStatus.promptInstall()}>
                  Install Depth
                </Button>
              )}
            </div>
          </div>
          <p className="text-xs leading-relaxed text-ink-secondary">
            After initial setup, Depth supports offline cold starts for local notes, Java templates,
            flashcards, revision queues, and solve session tracking. Service worker status:{" "}
            <span className="font-mono text-ink-primary" data-testid="sw-status">
              {offlineStatus.swStatus}
            </span>
            {offlineStatus.installed ? " · Installed as standalone app." : "."}
          </p>
          <div className="flex items-start gap-2 rounded-control border border-border bg-canvas/60 px-3 py-2 text-[11px] text-ink-secondary">
            <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
            <span>
              External resources (LeetCode problem links, external articles, videos) require an
              active internet connection. All local study workflows remain available offline.
            </span>
          </div>
        </section>

        {/* Storage Health & Counts */}
        <section
          aria-labelledby="storage-health-heading"
          className="rounded-card border border-border bg-surface p-4 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDrive className="size-4 text-accent" aria-hidden="true" />
              <h2 id="storage-health-heading" className="text-sm font-medium text-ink-primary">
                Storage Health &amp; Inventory
              </h2>
            </div>
            {health && (
              <span
                data-testid="storage-durability-badge"
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                  health.durable
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-300",
                )}
              >
                {health.durable ? "Durable" : "Session-only fallback"}
              </span>
            )}
          </div>

          {health ? (
            <>
              <div className="grid gap-3 text-xs sm:grid-cols-3">
                <div className="rounded-control border border-border bg-canvas/50 p-3">
                  <p className="text-[11px] text-ink-muted">Location</p>
                  <p className="mt-1 font-medium text-ink-primary" data-testid="storage-location">
                    {health.locationLabel}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-ink-muted">{health.dbName}</p>
                </div>
                <div className="rounded-control border border-border bg-canvas/50 p-3">
                  <p className="text-[11px] text-ink-muted">Usage / Quota</p>
                  <p className="mt-1 font-medium text-ink-primary">
                    {formatBytes(health.usageBytes)} / {formatBytes(health.quotaBytes)}
                  </p>
                  {usageRatio !== null && (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-border">
                      <div
                        className="h-full bg-accent transition-[width] motion-reduce:transition-none"
                        style={{ width: `${usageRatio}%` }}
                      />
                    </div>
                  )}
                </div>
                <div className="rounded-control border border-border bg-canvas/50 p-3">
                  <p className="text-[11px] text-ink-muted">Last Export</p>
                  <p className="mt-1 font-medium text-ink-primary" data-testid="last-export-value">
                    {formatTimestamp(health.lastExportAt)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-ink-muted">
                    {health.lastExportFormat ? `Format: ${health.lastExportFormat.toUpperCase()}` : "No export recorded"}
                    {health.lastRestoreAt ? ` · Restored ${formatTimestamp(health.lastRestoreAt)}` : ""}
                  </p>
                </div>
              </div>

              <div
                data-testid="backup-scope-card"
                className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-canvas/60 px-3 py-2.5 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-medium text-ink-primary">
                    Backup scope:{" "}
                    {cloudStatus.isCloud
                      ? `Cloud workspace (revision ${cloudStatus.checkpoint?.revision ?? 0})`
                      : "Local browser workspace"}
                  </p>
                  <p className="text-[11px] text-ink-secondary">
                    Includes progress, review dates, session history, released mock results, notes, and attachments. Excludes privileged credentials and unreleased mock material.
                  </p>
                </div>
                {cloudStatus.isCloud && (
                  <span
                    data-testid="cloud-pending-status"
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                      cloudStatus.hasPendingChanges
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
                    )}
                  >
                    {cloudStatus.hasPendingChanges ? "Pending local changes" : "Synced with cloud"}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="storage-counts-grid">
                {COUNT_LABELS.map(({ key, label }) => (
                  <div
                    key={key}
                    className="flex items-center justify-between rounded-control border border-border bg-canvas/40 px-3 py-2 text-xs"
                  >
                    <span className="text-ink-secondary">{label}</span>
                    <span className="font-mono font-medium tabular-nums text-ink-primary">
                      {health.counts[key]}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-xs text-ink-muted">Loading storage health…</p>
          )}
        </section>

        {/* Export & Attachments */}
        <section
          aria-labelledby="export-heading"
          className="rounded-card border border-border bg-surface p-4 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Database className="size-4 text-accent" aria-hidden="true" />
            <h2 id="export-heading" className="text-sm font-medium text-ink-primary">
              Export Backups &amp; Attachments
            </h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col justify-between gap-3 rounded-control border border-border bg-canvas/50 p-3.5">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-medium text-ink-primary">
                  <FileJson className="size-4 text-ink-secondary" aria-hidden="true" />
                  <span>Versioned JSON Backup</span>
                </div>
                <p className="text-[11px] leading-relaxed text-ink-secondary">
                  Portable single-file snapshot with schema versioning, attempts, sessions, notes, templates, flashcards, planner, and curriculum edits.
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                data-testid="export-json-btn"
                disabled={busyAction !== null}
                onClick={() => void handleExportJson()}
                className="w-full"
              >
                <Download className="size-3.5" aria-hidden="true" />
                {busyAction === "export-json" ? "Exporting…" : "Export JSON backup"}
              </Button>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-control border border-border bg-canvas/50 p-3.5">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-medium text-ink-primary">
                  <FileArchive className="size-4 text-ink-secondary" aria-hidden="true" />
                  <span>Complete Bundle (.zip)</span>
                </div>
                <p className="text-[11px] leading-relaxed text-ink-secondary">
                  Full archive containing <span className="font-mono">backup.json</span>,{" "}
                  <span className="font-mono">manifest.json</span>, and all stored local attachments.
                </p>
              </div>
              <Button
                size="sm"
                data-testid="export-zip-btn"
                disabled={busyAction !== null}
                onClick={() => void handleExportZip()}
                className="w-full"
              >
                <Download className="size-3.5" aria-hidden="true" />
                {busyAction === "export-zip" ? "Bundling…" : "Export complete bundle"}
              </Button>
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-ink-primary">
                <Paperclip className="size-3.5 text-ink-secondary" aria-hidden="true" />
                <span>Local Attachments ({attachments.length})</span>
              </div>
              <div>
                <input
                  ref={attachmentInputRef}
                  type="file"
                  className="hidden"
                  data-testid="attachment-file-input"
                  onChange={(e) => void handleAttachmentUpload(e)}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busyAction !== null}
                  onClick={() => attachmentInputRef.current?.click()}
                >
                  <Upload className="size-3.5" aria-hidden="true" />
                  Add attachment
                </Button>
              </div>
            </div>
            {attachments.length === 0 ? (
              <p className="text-[11px] text-ink-muted">
                No local attachments yet. Uploaded files are saved offline and included inside complete backup bundles.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-control border border-border bg-canvas/40">
                {attachments.map((att) => (
                  <li key={att.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink-primary">{att.name}</p>
                      <p className="text-[10px] text-ink-muted">
                        {att.mimeType} · {formatBytes(att.size)} · {formatTimestamp(att.createdAt)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove attachment ${att.name}`}
                      onClick={() => void handleDeleteAttachment(att.id, att.name)}
                    >
                      <Trash2 className="size-3.5 text-ink-muted" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Restore Backup */}
        <section
          aria-labelledby="restore-heading"
          className="rounded-card border border-border bg-surface p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Upload className="size-4 text-accent" aria-hidden="true" />
              <h2 id="restore-heading" className="text-sm font-medium text-ink-primary">
                Restore Backup
              </h2>
            </div>
            <div>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,.zip,application/json,application/zip"
                className="hidden"
                data-testid="restore-file-input"
                onChange={(e) => void handleSelectRestoreFile(e)}
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={busyAction !== null}
                onClick={() => restoreInputRef.current?.click()}
              >
                <Upload className="size-3.5" aria-hidden="true" />
                Select backup file
              </Button>
            </div>
          </div>
          <p className="text-xs text-ink-secondary">
            Depth validates compatibility, identifiers, references, and contents before previewing counts.
            Existing data is untouched if a file is invalid or the restore is interrupted.
          </p>

          {restoreVerification && (
            <div
              data-testid="restore-verification"
              className="space-y-2.5 rounded-control border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-emerald-200">
                  Last restore verified ({formatTimestamp(restoreVerification.restoredAt)})
                  {restoreVerification.cloudRevision !== null
                    ? ` · Cloud revision ${restoreVerification.cloudRevision}`
                    : ""}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      window.sessionStorage.removeItem(RESTORE_VERIFICATION_KEY);
                    } catch {}
                    setRestoreVerification(null);
                  }}
                  className="text-[11px] text-emerald-200/80 underline-offset-2 hover:underline"
                >
                  Dismiss
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {COMPARISON_LABELS.map(({ key, label }) => (
                  <div
                    key={key}
                    className="flex items-center justify-between rounded-control border border-emerald-500/30 bg-canvas/60 px-2.5 py-1.5"
                  >
                    <span className="text-[11px] text-ink-secondary">{label}</span>
                    <span className="font-mono text-[11px] font-medium tabular-nums text-emerald-200">
                      {restoreVerification.restored[key]} / {restoreVerification.source[key]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {validation && (
            <div
              data-testid="restore-preview"
              className={cn(
                "space-y-3 rounded-control border p-3.5 text-xs",
                validation.valid
                  ? "border-accent/40 bg-accent/5"
                  : "border-red-500/40 bg-red-500/10",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-ink-primary">
                  {restoreFileName ?? "Selected file"} —{" "}
                  {validation.valid ? "Valid backup ready to preview" : "Validation failed"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setValidation(null);
                    setRestoreFileName(null);
                    setReplaceConfirmed(false);
                  }}
                  className="text-[11px] text-ink-muted underline-offset-2 hover:text-ink-primary hover:underline focus-visible:outline-2 focus-visible:outline-ink-primary"
                >
                  Clear
                </button>
              </div>

              {!validation.valid && (
                <ul className="list-disc space-y-1 pl-4 text-red-200" data-testid="restore-errors">
                  {validation.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}

              {validation.valid && (
                <>
                  <p className="text-[11px] text-ink-secondary">
                    Exported: {formatTimestamp(validation.exportedAt)} · Bundle:{" "}
                    {validation.bundleType.toUpperCase()}
                    {validation.migratedFromVersion !== null
                      ? ` · Migrated from v${validation.migratedFromVersion}`
                      : ""}
                  </p>
                  {validation.warnings.length > 0 && (
                    <ul className="list-disc space-y-1 pl-4 text-[11px] text-amber-200">
                      {validation.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {COUNT_LABELS.filter(({ key }) => validation.counts[key] > 0).map(({ key, label }) => (
                      <div
                        key={key}
                        className="flex items-center justify-between rounded-control border border-border bg-canvas/60 px-2.5 py-1.5"
                      >
                        <span className="text-[11px] text-ink-secondary">{label}</span>
                        <span className="font-mono text-[11px] font-medium tabular-nums text-ink-primary">
                          {validation.counts[key]}
                        </span>
                      </div>
                    ))}
                  </div>
                  {currentComparison && (() => {
                    const backupComparison = computeWorkspaceComparison(validation.snapshot);
                    return (
                      <div
                        data-testid="restore-impact"
                        className="space-y-2 rounded-control border border-border bg-canvas/60 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-ink-primary">
                            Replacement impact (Current → Backup)
                          </span>
                          <Button
                            size="sm"
                            variant="ghost"
                            data-testid="pre-restore-backup-btn"
                            disabled={busyAction !== null}
                            onClick={() => void handleExportZip()}
                          >
                            <Download className="size-3.5" aria-hidden="true" />
                            Export pre-restore backup
                          </Button>
                        </div>
                        {cloudStatus.hasPendingChanges && (
                          <p className="text-[11px] text-amber-200">
                            This device has unsynced local changes that will be replaced by the restored workspace.
                          </p>
                        )}
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                          {COMPARISON_LABELS.map(({ key, label }) => (
                            <div
                              key={key}
                              className="flex items-center justify-between rounded-control border border-border bg-surface/50 px-2.5 py-1 text-[11px]"
                            >
                              <span className="text-ink-secondary">{label}</span>
                              <span className="font-mono tabular-nums text-ink-primary">
                                {currentComparison[key]} → {backupComparison[key]}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                  <label className="flex cursor-pointer items-start gap-2 rounded-control border border-border bg-canvas/60 p-2.5">
                    <input
                      type="checkbox"
                      checked={replaceConfirmed}
                      data-testid="restore-confirm-checkbox"
                      onChange={(e) => setReplaceConfirmed(e.target.checked)}
                      className="mt-0.5 accent-accent"
                    />
                    <span className="text-[11px] text-ink-secondary">
                      I understand restoring will replace all current local data in this browser with the previewed backup.
                    </span>
                  </label>
                  <div className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      data-testid="restore-confirm-btn"
                      disabled={!replaceConfirmed || busyAction !== null}
                      onClick={() => void handleConfirmRestore()}
                    >
                      {busyAction === "restore" ? "Restoring…" : "Replace data & restore"}
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
        </section>

        {/* Separated Destructive Operations */}
        <section
          aria-labelledby="data-management-heading"
          className="rounded-card border border-border bg-surface p-4 space-y-3"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="size-4 text-amber-400" aria-hidden="true" />
            <h2 id="data-management-heading" className="text-sm font-medium text-ink-primary">
              Data Management &amp; Destructive Actions
            </h2>
          </div>
          <p className="text-xs text-ink-secondary">
            Each operation is scoped separately and requires confirmation. Export a backup before resetting progress or deleting data.
          </p>

          <div className="divide-y divide-border rounded-control border border-border">
            {DESTRUCTIVE_ACTIONS.map((action) => {
              const Icon = action.icon;
              return (
                <div
                  key={action.scope}
                  className="flex flex-wrap items-center justify-between gap-3 bg-canvas/40 px-3.5 py-3"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2 text-xs font-medium text-ink-primary">
                      <Icon
                        className={cn(
                          "size-3.5 shrink-0",
                          action.tone === "danger"
                            ? "text-red-400"
                            : action.tone === "warn"
                              ? "text-amber-400"
                              : "text-ink-secondary",
                        )}
                        aria-hidden="true"
                      />
                      <span>{action.title}</span>
                    </div>
                    <p className="text-[11px] text-ink-secondary">{action.description}</p>
                    <p className="text-[10px] text-ink-muted">{action.consequence}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    data-testid={`action-${action.scope}`}
                    disabled={busyAction !== null}
                    onClick={() => {
                      setPendingScope(action.scope);
                      setDestructiveConfirmText("");
                    }}
                    className={cn(
                      action.tone === "danger" &&
                        "border-red-500/40 text-red-300 hover:bg-red-500/15 hover:text-red-200",
                      action.tone === "warn" &&
                        "border-amber-500/40 text-amber-200 hover:bg-amber-500/15",
                    )}
                  >
                    {action.buttonLabel}
                  </Button>
                </div>
              );
            })}
          </div>
        </section>

        {activeDestructive && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-destructive-title"
            data-testid="destructive-confirm-dialog"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          >
            <div className="w-full max-w-md space-y-4 rounded-card border border-border bg-surface p-5 shadow-2xl">
              <div className="space-y-1">
                <h3
                  id="confirm-destructive-title"
                  className="text-sm font-semibold text-ink-primary"
                >
                  Confirm: {activeDestructive.title}
                </h3>
                <p className="text-xs text-ink-secondary">{activeDestructive.description}</p>
                <p className="text-[11px] text-ink-muted">{activeDestructive.consequence}</p>
              </div>

              <div className="flex items-center justify-between rounded-control border border-border bg-canvas/60 px-3 py-2 text-[11px]">
                <span className="text-ink-secondary">Recommended before proceeding:</span>
                <button
                  type="button"
                  onClick={() => void handleExportZip()}
                  className="font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-ink-primary"
                >
                  Export backup
                </button>
              </div>

              {activeDestructive.scope === "full-delete" && (
                <label className="block space-y-1 text-xs">
                  <span className="text-ink-secondary">
                    Type <span className="font-mono font-semibold text-red-300">DELETE</span> to confirm permanent removal:
                  </span>
                  <input
                    type="text"
                    value={destructiveConfirmText}
                    data-testid="full-delete-confirm-input"
                    onChange={(e) => setDestructiveConfirmText(e.target.value)}
                    placeholder="DELETE"
                    className="h-9 w-full rounded-control border border-border bg-canvas px-3 text-xs text-ink-primary focus-visible:outline-2 focus-visible:outline-accent"
                  />
                </label>
              )}

              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setPendingScope(null);
                    setDestructiveConfirmText("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  data-testid="confirm-destructive-btn"
                  disabled={
                    busyAction !== null ||
                    (activeDestructive.scope === "full-delete" &&
                      destructiveConfirmText.trim().toUpperCase() !== "DELETE")
                  }
                  onClick={() => void handleExecuteDestructive()}
                  className={cn(
                    activeDestructive.tone === "danger" &&
                      "bg-red-600 text-white hover:bg-red-500",
                  )}
                >
                  {activeDestructive.buttonLabel}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
