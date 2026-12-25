import { describe, expect, it } from "vitest";
import { createAttemptRecord, type AttemptRecord } from "@/lib/learning/attempts";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import {
  createAttemptProgressController,
  type AttemptProgressRepositoryPort,
} from "@/lib/storage/use-attempt-progress";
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

  it("marks a failed attempt as saving while another question triggers its automatic retry", async () => {
    const repository = new MemoryDepthRepository();
    let firstWrite = true;
    let retryStatus: string | undefined;
    const controller = createAttemptProgressController({
      durable: true,
      getAttempts: () => repository.getAttempts(),
      deleteAttempt: (id) => repository.deleteAttempt(id),
      async saveAttempt(attempt) {
        if (firstWrite) {
          firstWrite = false;
          throw new Error("Transient save failure");
        }
        if (attempt.questionId === "lc-485") {
          retryStatus = controller.getSnapshot().feedbackByQuestion.get("lc-485")?.status;
        }
        await repository.saveAttempt(attempt);
      },
    });
    controller.mount();
    await controller.whenIdle();
    controller.recordAttempt({ id: "lc-485", leetcodeId: 485 }, "solved_with_help");
    await controller.whenIdle();
    controller.recordAttempt({ id: "lc-41", leetcodeId: 41 }, "could_not_solve");
    await controller.whenIdle();
    expect(retryStatus).toBe("saving");
    controller.undoAttempt("lc-485");
    await controller.whenIdle();
    expect(await repository.getAttempts()).toEqual(controller.getSnapshot().attempts);
    expect(controller.getSnapshot().attempts).toHaveLength(1);
  });

  it("keeps in-memory attempts, feedback, and repository consistent when retryAllFailed retries an orphaned failed undo", async () => {
    const stored = new Map<string, AttemptRecord>();
    let failDelete = false;
    let failSave = false;

    const repository: AttemptProgressRepositoryPort = {
      durable: true,
      async getAttempts() {
        return Array.from(stored.values());
      },
      async saveAttempt(attempt) {
        if (failSave) throw new Error("IndexedDB save failed");
        stored.set(attempt.id, attempt);
      },
      async deleteAttempt(attemptId) {
        if (failDelete) {
          throw new Error("IndexedDB delete failed");
        }
        stored.delete(attemptId);
      },
    };

    const controller = createAttemptProgressController(repository);
    controller.mount();
    await controller.whenIdle();

    const question = { id: "lc-485", leetcodeId: 485 };

    // 1. Save A1 cleanly
    const attemptA1 = controller.recordAttempt(question, "solved_with_help");
    await controller.whenIdle();
    expect(controller.getSnapshot().attempts).toEqual([attemptA1]);
    expect(Array.from(stored.values())).toEqual([attemptA1]);
    expect(controller.getSnapshot().storageStatus).toBe("ready");

    // 2. Undo A1 fails -> A1 restored in memory and stays in repository
    failDelete = true;
    controller.undoAttempt("lc-485");
    await controller.whenIdle();
    expect(controller.getSnapshot().attempts).toEqual([attemptA1]);
    expect(Array.from(stored.values())).toEqual([attemptA1]);
    expect(controller.getSnapshot().storageStatus).toBe("write-failed");
    expect(controller.getSnapshot().isAttemptsPersisted).toBe(false);

    // 3. Record newer attempt A2 which saves cleanly -> feedback points to A2, A1 delete is orphaned
    const attemptA2 = controller.recordAttempt(question, "confident_and_optimal");
    await controller.whenIdle();
    expect(controller.getSnapshot().attempts).toEqual([attemptA1, attemptA2]);
    expect(Array.from(stored.values())).toEqual([attemptA1, attemptA2]);
    expect(controller.getSnapshot().feedbackByQuestion.get("lc-485")).toEqual({
      status: "saved",
      attempt: attemptA2,
      durable: true,
    });
    expect(controller.getSnapshot().storageStatus).toBe("write-failed");
    expect(controller.getSnapshot().isAttemptsPersisted).toBe(false);

    // 4. Header "Retry save" fails again -> A1 stays once in memory & DB, A2 feedback preserved
    controller.retryAllFailed();
    await controller.whenIdle();
    expect(controller.getSnapshot().attempts).toEqual([attemptA1, attemptA2]);
    expect(Array.from(stored.values())).toEqual([attemptA1, attemptA2]);
    expect(controller.getSnapshot().feedbackByQuestion.get("lc-485")).toEqual({
      status: "saved",
      attempt: attemptA2,
      durable: true,
    });
    expect(controller.getSnapshot().storageStatus).toBe("write-failed");
    expect(controller.getSnapshot().isAttemptsPersisted).toBe(false);

    // A second failure must keep Retry targeted at the newest attempt.
    failSave = true;
    const attemptA3 = controller.recordAttempt(question, "could_not_solve");
    await controller.whenIdle();
    controller.retryAllFailed();
    await controller.whenIdle();
    expect(controller.getSnapshot().feedbackByQuestion.get(question.id)).toMatchObject({
      status: "failed",
      operation: "save",
      attempt: attemptA3,
    });
    controller.undoAttempt(question.id);
    failSave = false;

    // Retry the remaining delete after discarding the unsaved attempt.
    failDelete = false;
    controller.retryAllFailed();
    await controller.whenIdle();
    expect(controller.getSnapshot().attempts).toEqual([attemptA2]);
    expect(Array.from(stored.values())).toEqual([attemptA2]);
    expect(controller.getSnapshot().feedbackByQuestion.get("lc-485")).toEqual({
      status: "undone",
      attempt: attemptA3,
      durable: true,
    });
    expect(controller.getSnapshot().storageStatus).toBe("ready");
    expect(controller.getSnapshot().isAttemptsPersisted).toBe(true);
  });
});
