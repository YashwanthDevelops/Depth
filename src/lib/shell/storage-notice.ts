import type { AttemptStorageStatus } from "@/lib/storage/use-attempt-progress";
import type { RoadmapViewportPersistence } from "@/lib/storage/use-roadmap-viewport-persistence";

export type StorageNoticeKind =
  | "memory-only"
  | "attempt-read-failed"
  | "attempt-write-failed"
  | "viewport-read-failed"
  | "viewport-write-failed"
  | "empty";

export type StorageRecoveryActionKind =
  | "retry-attempts-read"
  | "retry-attempts-write"
  | "retry-viewport-read"
  | "retry-viewport-write";

export interface StorageRecoveryAction {
  kind: StorageRecoveryActionKind;
  label: string;
}

export interface StorageNotice {
  kind: StorageNoticeKind;
  tone: "warning" | "neutral";
  message: string;
  action: StorageRecoveryAction | null;
}

export interface StorageNoticeInput {
  attemptsHydrated: boolean;
  attemptStorageStatus: AttemptStorageStatus;
  viewportStorageStatus: RoadmapViewportPersistence["storageStatus"];
}

export function deriveStorageNotice({
  attemptsHydrated,
  attemptStorageStatus,
  viewportStorageStatus,
}: StorageNoticeInput): StorageNotice | null {
  if (!attemptsHydrated) {
    return null;
  }

  if (attemptStorageStatus === "memory-only") {
    return {
      kind: "memory-only",
      tone: "warning",
      message:
        "Session only: reloading loses progress. Enable browser storage before reloading.",
      action: null,
    };
  }

  if (attemptStorageStatus === "read-failed") {
    return {
      kind: "attempt-read-failed",
      tone: "warning",
      message:
        "Saved progress unreadable: keep this tab open; retry or reload when browser storage is available.",
      action: {
        kind: "retry-attempts-read",
        label: "Retry load",
      },
    };
  }

  if (attemptStorageStatus === "write-failed") {
    return {
      kind: "attempt-write-failed",
      tone: "warning",
      message:
        "Progress save failed: keep this tab open and click Retry to save.",
      action: {
        kind: "retry-attempts-write",
        label: "Retry save",
      },
    };
  }

  if (viewportStorageStatus === "read-failed") {
    return {
      kind: "viewport-read-failed",
      tone: "warning",
      message:
        "Roadmap preference unreadable: keep this tab open and retry.",
      action: {
        kind: "retry-viewport-read",
        label: "Retry",
      },
    };
  }

  if (viewportStorageStatus === "write-failed") {
    return {
      kind: "viewport-write-failed",
      tone: "warning",
      message:
        "Roadmap preference save failed: keep this tab open and retry.",
      action: {
        kind: "retry-viewport-write",
        label: "Retry save",
      },
    };
  }

  if (attemptStorageStatus === "empty") {
    return {
      kind: "empty",
      tone: "neutral",
      message: "No attempts saved yet: record an outcome to start your history.",
      action: null,
    };
  }

  return null;
}
