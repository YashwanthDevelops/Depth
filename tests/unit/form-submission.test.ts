import { describe, expect, it } from "vitest";
import {
  createInitialSubmissionState,
  submissionReducer,
  validateQuickCapture,
} from "@/lib/forms/submission";

describe("form submission state machine", () => {
  it("transitions idle -> pending -> success and blocks double submission while pending", () => {
    const s0 = createInitialSubmissionState();
    expect(s0.status).toBe("idle");

    const s1 = submissionReducer(s0, { type: "submit_start" });
    expect(s1.status).toBe("pending");
    expect(s1.attempts).toBe(1);

    // Double submit while pending is ignored
    const sDouble = submissionReducer(s1, { type: "submit_start" });
    expect(sDouble).toBe(s1);
    expect(sDouble.attempts).toBe(1);

    const s2 = submissionReducer(s1, { type: "submit_success", message: "Saved note." });
    expect(s2.status).toBe("success");
    expect(s2.message).toBe("Saved note.");
    expect(s2.error).toBeNull();
  });

  it("records accessible error on failure and allows retry", () => {
    const s0 = createInitialSubmissionState();
    const s1 = submissionReducer(s0, { type: "submit_start" });
    const s2 = submissionReducer(s1, {
      type: "submit_error",
      error: "Could not save note. Check storage and retry.",
    });

    expect(s2.status).toBe("error");
    expect(s2.error).toBe("Could not save note. Check storage and retry.");
    expect(s2.canRetry).toBe(true);

    // Retry starts a new pending attempt
    const s3 = submissionReducer(s2, { type: "submit_start" });
    expect(s3.status).toBe("pending");
    expect(s3.attempts).toBe(2);
    expect(s3.error).toBeNull();
  });

  it("clears error or success message when user edits the field", () => {
    const errState = submissionReducer(createInitialSubmissionState(), {
      type: "validation_error",
      error: "Enter a note title or thought before saving.",
    });
    expect(errState.status).toBe("error");
    expect(errState.canRetry).toBe(false);

    const edited = submissionReducer(errState, { type: "input_change" });
    expect(edited.status).toBe("idle");
    expect(edited.error).toBeNull();
  });

  it("validates quick capture input cleanly", () => {
    expect(validateQuickCapture("")).toBe("Enter a note title or thought before saving.");
    expect(validateQuickCapture("   ")).toBe("Enter a note title or thought before saving.");
    expect(validateQuickCapture("Sliding window invariant")).toBeNull();
  });
});
