import { describe, expect, it } from "vitest";
import { deriveStorageNotice } from "@/lib/shell/storage-notice";

describe("deriveStorageNotice", () => {
  it("returns null while attempts have not hydrated yet", () => {
    expect(
      deriveStorageNotice({
        attemptsHydrated: false,
        attemptStorageStatus: "loading",
        viewportStorageStatus: "loading",
      }),
    ).toBeNull();
  });

  it("prioritizes session-only notice when browser storage is unavailable", () => {
    const notice = deriveStorageNotice({
      attemptsHydrated: true,
      attemptStorageStatus: "memory-only",
      viewportStorageStatus: "write-failed",
    });

    expect(notice).toEqual({
      kind: "memory-only",
      tone: "warning",
      message:
        "Session only: reloading loses progress. Enable browser storage before reloading.",
      action: null,
    });
  });

  it("returns an actionable retry-load recovery notice when saved attempts cannot be read", () => {
    const notice = deriveStorageNotice({
      attemptsHydrated: true,
      attemptStorageStatus: "read-failed",
      viewportStorageStatus: "ready",
    });

    expect(notice).toEqual({
      kind: "attempt-read-failed",
      tone: "warning",
      message:
        "Saved progress unreadable: keep this tab open; retry or reload when browser storage is available.",
      action: {
        kind: "retry-attempts-read",
        label: "Retry load",
      },
    });
  });

  it("returns an actionable retry-save recovery notice when an attempt write fails", () => {
    const notice = deriveStorageNotice({
      attemptsHydrated: true,
      attemptStorageStatus: "write-failed",
      viewportStorageStatus: "ready",
    });

    expect(notice).toEqual({
      kind: "attempt-write-failed",
      tone: "warning",
      message:
        "Progress save failed: keep this tab open and click Retry to save.",
      action: {
        kind: "retry-attempts-write",
        label: "Retry save",
      },
    });
  });

  it("returns actionable recovery notices for roadmap viewport read and write failures", () => {
    expect(
      deriveStorageNotice({
        attemptsHydrated: true,
        attemptStorageStatus: "ready",
        viewportStorageStatus: "read-failed",
      }),
    ).toEqual({
      kind: "viewport-read-failed",
      tone: "warning",
      message:
        "Roadmap preference unreadable: keep this tab open and retry.",
      action: {
        kind: "retry-viewport-read",
        label: "Retry",
      },
    });

    expect(
      deriveStorageNotice({
        attemptsHydrated: true,
        attemptStorageStatus: "ready",
        viewportStorageStatus: "write-failed",
      }),
    ).toEqual({
      kind: "viewport-write-failed",
      tone: "warning",
      message:
        "Roadmap preference save failed: keep this tab open and retry.",
      action: {
        kind: "retry-viewport-write",
        label: "Retry save",
      },
    });
  });

  it("returns a neutral empty-history notice when durable storage has no saved attempts yet", () => {
    expect(
      deriveStorageNotice({
        attemptsHydrated: true,
        attemptStorageStatus: "empty",
        viewportStorageStatus: "ready",
      }),
    ).toEqual({
      kind: "empty",
      tone: "neutral",
      message: "No attempts saved yet: record an outcome to start your history.",
      action: null,
    });
  });

  it("returns null when both attempt and viewport storage are healthy", () => {
    expect(
      deriveStorageNotice({
        attemptsHydrated: true,
        attemptStorageStatus: "ready",
        viewportStorageStatus: "ready",
      }),
    ).toBeNull();
  });
});
