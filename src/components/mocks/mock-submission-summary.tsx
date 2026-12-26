"use client";

import { CheckCircle2, Clock, Lock } from "lucide-react";
import { formatMockDurationMs, type MockSubmission } from "@/lib/mocks/mock-session";
import { Button } from "@/components/ui/button";

interface MockSubmissionSummaryProps {
  submission: MockSubmission;
  onClose?: () => void;
}

export function MockSubmissionSummary({
  submission,
  onClose,
}: MockSubmissionSummaryProps) {
  return (
    <section
      data-testid="mock-submission-summary"
      aria-label={`Submission summary for ${submission.label}`}
      className="space-y-4 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink-primary">
              {submission.label} ·{" "}
              {submission.outcome === "expired" ? "Ended at deadline" : "Submitted"}
            </h2>
          </div>
          <p className="text-xs text-ink-secondary tabular-nums">
            Frozen submission ({submission.submissionId}). Cannot be resumed or restarted.
          </p>
        </div>
        {onClose && (
          <Button size="sm" variant="secondary" onClick={onClose}>
            Close
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-control border border-border bg-surface-subtle px-3 py-2">
          <div className="text-[11px] text-ink-muted">Outcome</div>
          <div
            data-testid="mock-submission-outcome"
            className="mt-0.5 text-xs font-semibold capitalize text-ink-primary"
          >
            {submission.outcome}
          </div>
        </div>
        <div className="rounded-control border border-border bg-surface-subtle px-3 py-2">
          <div className="text-[11px] text-ink-muted">Active time</div>
          <div
            data-testid="mock-submission-elapsed"
            className="mt-0.5 text-xs font-semibold text-ink-primary tabular-nums"
          >
            {formatMockDurationMs(submission.elapsedActiveMs)}
          </div>
        </div>
        <div className="rounded-control border border-border bg-surface-subtle px-3 py-2">
          <div className="text-[11px] text-ink-muted">Question time sum</div>
          <div
            data-testid="mock-submission-question-sum"
            className="mt-0.5 text-xs font-semibold text-ink-primary tabular-nums"
          >
            {formatMockDurationMs(submission.totalQuestionActiveMs)}
          </div>
        </div>
        <div className="rounded-control border border-border bg-surface-subtle px-3 py-2">
          <div className="text-[11px] text-ink-muted">Paused time</div>
          <div className="mt-0.5 text-xs font-semibold text-ink-primary tabular-nums">
            {formatMockDurationMs(submission.totalPausedMs)}
          </div>
        </div>
      </div>

      <ul className="divide-y divide-border rounded-control border border-border">
        {submission.questions.map((q, idx) => (
          <li
            key={q.itemId}
            data-testid={`mock-submission-q-${idx + 1}`}
            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
          >
            <div className="flex items-center gap-2">
              <span className="font-medium text-ink-primary">{q.label}</span>
              <span
                className={`rounded-control px-1.5 py-0.5 text-[10px] font-medium ${
                  q.markedDone
                    ? "bg-success/15 text-success"
                    : q.attempted
                      ? "bg-accent/15 text-accent"
                      : "bg-surface-subtle text-ink-muted"
                }`}
              >
                {q.markedDone
                  ? "Marked complete"
                  : q.attempted
                    ? "Attempted"
                    : "Untouched"}
              </span>
            </div>
            <div className="flex items-center gap-3 text-ink-secondary tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                {formatMockDurationMs(q.activeMs)}
              </span>
              {q.markedDone && (
                <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
