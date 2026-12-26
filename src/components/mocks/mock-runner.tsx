"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  Send,
  ShieldCheck,
} from "lucide-react";
import {
  formatMockDurationMs,
  getLiveMockSessionSnapshot,
  type MockSession,
} from "@/lib/mocks/mock-session";
import { Button } from "@/components/ui/button";

interface MockRunnerProps {
  accountAction?: React.ReactNode;
  session: MockSession;
  saveError: string | null;
  onRetrySave: () => void;
  onReconcile: (nowMs?: number) => void;
  onSwitchQuestion: (itemId: string, nowMs?: number) => void;
  onUpdateWork: (itemId: string, workText: string, nowMs?: number) => void;
  onSetAttempted: (itemId: string, attempted: boolean, nowMs?: number) => void;
  onSetMarkedDone: (itemId: string, markedDone: boolean, nowMs?: number) => void;
  onPause: (nowMs?: number) => void;
  onResume: (nowMs?: number) => void;
  onSubmit: (nowMs?: number) => void;
}

export function MockRunner({
  accountAction,
  session,
  saveError,
  onRetrySave,
  onReconcile,
  onSwitchQuestion,
  onUpdateWork,
  onSetAttempted,
  onSetMarkedDone,
  onPause,
  onResume,
  onSubmit,
}: MockRunnerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmingSubmit, setConfirmingSubmit] = useState(false);

  // Tick every 500ms and reconcile on expiry / tab visibility / window focus.
  useEffect(() => {
    const tick = () => {
      const current = Date.now();
      setNowMs(current);
      if (session.status === "active" && current >= session.deadlineAtMs) {
        onReconcile(current);
      }
    };

    tick();
    const timer = window.setInterval(tick, 500);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        const current = Date.now();
        setNowMs(current);
        onReconcile(current);
      }
    };
    const handleFocus = () => {
      const current = Date.now();
      setNowMs(current);
      onReconcile(current);
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
  }, [onReconcile, session.deadlineAtMs, session.status]);

  // Suppress Escape from closing or navigating away to companion views during a live mock.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && confirmingSubmit) {
        event.preventDefault();
        event.stopPropagation();
        setConfirmingSubmit(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [confirmingSubmit]);

  const snapshot = getLiveMockSessionSnapshot(session, nowMs);
  const activeQuestion =
    session.questions.find((q) => q.itemId === session.activeQuestionId) ??
    session.questions[0];
  const isPaused = session.status === "paused";
  const isLowTime = snapshot.remainingMs <= 5 * 60_000;
  const deadlineLabel = new Date(session.deadlineAtMs).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div
      data-testid="mock-runner"
      role="region"
      aria-label={`Timed mock session: ${session.label}`}
      className="fixed inset-0 z-50 flex flex-col bg-background text-ink-primary"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 rounded-control bg-accent/10 px-2 py-1 text-xs font-medium text-accent">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Isolated Mock</span>
          </div>
          <div>
            <h1 className="text-sm font-semibold text-ink-primary">{session.label}</h1>
            <p className="text-[11px] text-ink-muted tabular-nums">
              {session.durationMinutes}m · Deadline {deadlineLabel} ·{" "}
              {session.pauseAllowed ? "Pause allowed" : "Pause disabled"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            data-testid="mock-shared-countdown"
            aria-live="off"
            aria-label={`Shared time remaining: ${formatMockDurationMs(snapshot.remainingMs)}`}
            className={`flex items-center gap-1.5 rounded-control border px-3 py-1.5 text-sm font-semibold tabular-nums ${
              isPaused
                ? "border-border bg-surface-subtle text-ink-secondary"
                : isLowTime
                  ? "border-warning/50 bg-warning/10 text-warning"
                  : "border-border bg-surface-subtle text-ink-primary"
            }`}
          >
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>{formatMockDurationMs(snapshot.remainingMs)}</span>
            {isPaused && (
              <span className="ml-1 text-[10px] font-medium uppercase tracking-wide text-ink-muted">
                Paused
              </span>
            )}
          </div>

          {session.pauseAllowed ? (
            isPaused ? (
              <Button
                size="sm"
                variant="secondary"
                data-testid="mock-resume-button"
                onClick={() => onResume(Date.now())}
              >
                <Play className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Resume
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                data-testid="mock-pause-button"
                onClick={() => onPause(Date.now())}
              >
                <Pause className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Pause
              </Button>
            )
          ) : (
            <Button
              size="sm"
              variant="secondary"
              disabled
              data-testid="mock-pause-button"
              title="Pause is disabled for this mock"
            >
              <Pause className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Pause disabled
            </Button>
          )}

          {accountAction}
          {!confirmingSubmit ? (
            <Button
              size="sm"
              data-testid="mock-submit-button"
              onClick={() => setConfirmingSubmit(true)}
            >
              <Send className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Submit mock
            </Button>
          ) : (
            <div className="flex items-center gap-1.5 rounded-control border border-warning/50 bg-warning/10 px-2 py-1">
              <span className="text-[11px] font-medium text-ink-primary">
                End &amp; submit now?
              </span>
              <Button
                size="sm"
                data-testid="mock-submit-confirm"
                onClick={() => onSubmit(Date.now())}
                className="h-6 px-2 text-[11px]"
              >
                Confirm
              </Button>
              <Button
                size="sm"
                variant="secondary"
                data-testid="mock-submit-cancel"
                onClick={() => setConfirmingSubmit(false)}
                className="h-6 px-2 text-[11px]"
              >
                Cancel
              </Button>
            </div>
          )}
        </div>
      </header>

      {saveError && (
        <div
          role="alert"
          data-testid="mock-runner-save-error"
          className="flex items-center justify-between gap-2 border-b border-warning/40 bg-warning/10 px-5 py-2 text-xs text-ink-primary"
        >
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
            {saveError}
          </span>
          <Button size="sm" variant="secondary" onClick={onRetrySave}>
            Retry save
          </Button>
        </div>
      )}

      <nav
        role="tablist"
        aria-label="Mock questions"
        className="flex items-center gap-2 border-b border-border bg-surface-subtle px-5 py-2"
      >
        {session.questions.map((question, idx) => {
          const isSelected = question.itemId === activeQuestion.itemId;
          const qActiveMs = snapshot.questionActiveMs[question.itemId] ?? question.activeMs;
          return (
            <button
              key={question.itemId}
              type="button"
              role="tab"
              aria-selected={isSelected}
              data-testid={`mock-question-tab-${idx + 1}`}
              onClick={() => onSwitchQuestion(question.itemId, Date.now())}
              className={`flex cursor-pointer items-center gap-2 rounded-control border px-3 py-1.5 text-xs font-medium transition-colors duration-[180ms] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                isSelected
                  ? "border-accent bg-surface text-ink-primary"
                  : "border-transparent bg-transparent text-ink-secondary hover:bg-surface/70 hover:text-ink-primary"
              }`}
            >
              <span>Question {idx + 1}</span>
              <span
                data-testid={`mock-question-time-${idx + 1}`}
                className="font-normal text-ink-muted tabular-nums"
              >
                {formatMockDurationMs(qActiveMs)}
              </span>
              <span
                data-testid={`mock-question-status-${idx + 1}`}
                className={`rounded-control px-1.5 py-0.5 text-[10px] font-medium ${
                  question.markedDone
                    ? "bg-success/15 text-success"
                    : question.attempted
                      ? "bg-accent/15 text-accent"
                      : "bg-surface text-ink-muted"
                }`}
              >
                {question.markedDone
                  ? "Done"
                  : question.attempted
                    ? "Attempted"
                    : "Untouched"}
              </span>
            </button>
          );
        })}
      </nav>

      <main className="flex-1 overflow-auto p-6">
        <div className="mx-auto grid max-w-4xl gap-5">
          <section
            aria-label={activeQuestion.label}
            className="rounded-card border border-border bg-surface p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                data-testid="mock-active-question-title"
                className="text-base font-semibold text-ink-primary"
              >
                {activeQuestion.label}
              </h2>
              <span className="text-xs text-ink-muted tabular-nums">
                Active on this question:{" "}
                <strong className="text-ink-primary">
                  {formatMockDurationMs(
                    snapshot.questionActiveMs[activeQuestion.itemId] ??
                      activeQuestion.activeMs,
                  )}
                </strong>
              </span>
            </div>
            <p
              data-testid="mock-active-question-prompt"
              className="mt-3 text-sm leading-relaxed text-ink-secondary"
            >
              {activeQuestion.prompt.startsWith("https://leetcode.com/problems/") ? (
                <a href={activeQuestion.prompt} target="_blank" rel="noopener noreferrer" className="underline break-all">
                  {activeQuestion.prompt}
                </a>
              ) : activeQuestion.prompt}
            </p>
          </section>

          <section className="space-y-3 rounded-card border border-border bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={`mock-work-${activeQuestion.itemId}`}
                className="text-xs font-semibold uppercase tracking-wide text-ink-secondary"
              >
                Attempt workspace
              </label>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink-secondary">
                  <input
                    type="checkbox"
                    data-testid="mock-active-attempted-toggle"
                    checked={activeQuestion.attempted}
                    onChange={(e) =>
                      onSetAttempted(activeQuestion.itemId, e.target.checked, Date.now())
                    }
                    className="rounded border-border accent-accent"
                  />
                  <span>Mark attempted</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink-secondary">
                  <input
                    type="checkbox"
                    data-testid="mock-active-done-toggle"
                    checked={activeQuestion.markedDone}
                    onChange={(e) =>
                      onSetMarkedDone(activeQuestion.itemId, e.target.checked, Date.now())
                    }
                    className="rounded border-border accent-accent"
                  />
                  <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  <span>Mark complete</span>
                </label>
              </div>
            </div>

            <textarea
              id={`mock-work-${activeQuestion.itemId}`}
              data-testid="mock-active-work-input"
              disabled={isPaused}
              value={activeQuestion.workText}
              onChange={(e) =>
                onUpdateWork(activeQuestion.itemId, e.target.value, Date.now())
              }
              placeholder={
                isPaused
                  ? "Resume the mock to continue editing your attempt."
                  : "Record your approach, pseudocode, or solution here. Typing marks this question as attempted."
              }
              rows={10}
              className="w-full resize-y rounded-control border border-border bg-surface-subtle p-3 font-mono text-xs leading-relaxed text-ink-primary placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
            />
          </section>

          <p className="text-center text-[11px] text-ink-muted">
            Hints, difficulty, patterns, notes, templates, prior history and companion views are
            hidden during a timed mock. Timing and deadline persist automatically across reloads.
          </p>
        </div>
      </main>
    </div>
  );
}
