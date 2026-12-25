import { describe, expect, it } from "vitest";
import { createAttemptRecord } from "@/lib/learning/attempts";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import { upsertViewportForMode } from "@/lib/storage/viewport";

describe("attempt progress repository storage", () => {
  it("persists and restores attempts in chronological order through the DepthRepository seam", async () => {
    const repository = new MemoryDepthRepository();
    expect(await repository.getAttempts()).toEqual([]);

    const second = createAttemptRecord(
      { id: "lc-485", leetcodeId: 485 },
      "independent_with_difficulty",
      "2026-12-25T10:20:00.000Z",
      "attempt-2",
    );
    const first = createAttemptRecord(
      { id: "lc-485", leetcodeId: 485 },
      "could_not_solve",
      "2026-12-25T10:10:00.000Z",
      "attempt-1",
    );
    const third = createAttemptRecord(
      { id: "lc-41", leetcodeId: 41 },
      "confident_and_optimal",
      "2026-12-25T10:30:00.000Z",
      "attempt-3",
    );

    await repository.saveAttempt(second);
    await repository.saveAttempt(first);
    await repository.saveAttempt(third);

    expect(await repository.getAttempts()).toEqual([first, second, third]);
  });

  it("keeps attempt records and viewport state isolated on the same repository", async () => {
    const repository = new MemoryDepthRepository();
    const viewport = upsertViewportForMode(
      null,
      "dependency",
      { x: -120, y: 40, zoom: 0.9 },
      "2026-12-25T10:00:00.000Z",
    );
    const attempt = createAttemptRecord(
      { id: "lc-448", leetcodeId: 448 },
      "solved_with_help",
      "2026-12-25T10:05:00.000Z",
      "attempt-448",
    );

    await repository.saveViewportState(viewport);
    await repository.saveAttempt(attempt);

    expect(await repository.getViewportState()).toEqual(viewport);
    expect(await repository.getAttempts()).toEqual([attempt]);
  });

  it("ignores duplicate or malformed attempt writes without losing existing records", async () => {
    const repository = new MemoryDepthRepository();
    const valid = createAttemptRecord(
      { id: "lc-485", leetcodeId: 485 },
      "solved_with_help",
      "2026-12-25T11:00:00.000Z",
      "attempt-valid",
    );

    await repository.saveAttempt(valid);
    await repository.saveAttempt({
      ...valid,
      leetcodeId: -5,
    });
    await repository.saveAttempt(valid);

    expect(await repository.getAttempts()).toEqual([valid]);
  });

  it("deletes a specific attempt by id without disturbing existing saved history", async () => {
    const repository = new MemoryDepthRepository();
    const existing = createAttemptRecord(
      { id: "lc-485", leetcodeId: 485 },
      "could_not_solve",
      "2026-12-25T10:00:00.000Z",
      "attempt-existing",
    );
    const added = createAttemptRecord(
      { id: "lc-485", leetcodeId: 485 },
      "confident_and_optimal",
      "2026-12-25T10:05:00.000Z",
      "attempt-added",
    );
    const otherQuestion = createAttemptRecord(
      { id: "lc-53", leetcodeId: 53 },
      "solved_with_help",
      "2026-12-25T10:10:00.000Z",
      "attempt-other",
    );

    await repository.saveAttempt(existing);
    await repository.saveAttempt(added);
    await repository.saveAttempt(otherQuestion);

    await repository.deleteAttempt(added.id);

    expect(await repository.getAttempts()).toEqual([existing, otherQuestion]);

    // Deleting a non-existent id is a safe no-op
    await repository.deleteAttempt("attempt-missing");
    expect(await repository.getAttempts()).toEqual([existing, otherQuestion]);
  });
});
