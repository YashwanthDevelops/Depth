"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Eye,
  Pin,
  PinOff,
  Play,
  RefreshCw,
  RotateCcw,
  Timer,
} from "lucide-react";
import { getMockScheduleReport } from "@/lib/planner/mock-scheduler";
import {
  getActiveMockSession,
  getMockSessionForSlot,
  type MockStartResult,
} from "@/lib/mocks/mock-session";
import type { SaveMockAssessmentResult } from "@/lib/mocks/mock-assessment";
import type { AttemptOutcome } from "@/lib/learning/attempts";
import {
  MAX_MOCK_DURATION_MINUTES,
  MIN_MOCK_DURATION_MINUTES,
  type MockSlot,
  type PlannerState,
} from "@/lib/planner/types";
import { Button } from "@/components/ui/button";
import { MockSubmissionSummary } from "./mock-submission-summary";
import { MockHistoryList, MockSelfAssessmentPanel } from "./mock-self-assessment";

interface MocksWorkspaceProps {
  todayKey: string;
  plannerState: PlannerState;
  hydrated: boolean;
  loadError: string | null;
  saveError: string | null;
  onRetryLoad: () => void;
  onRetrySave: () => void;
  onOpenPlanner: () => void;
  onUpdateMockDuration: (durationMinutes: number) => void;
  onUpdateMockPausePolicy?: (pauseAllowed: boolean) => void;
  onMoveMockSlot: (slotId: string, targetDate: string, options?: { pin?: boolean }) => void;
  onToggleMockPin: (slotId: string, pinned?: boolean) => void;
  onToggleMockComplete: (slotId: string) => void;
  onReconcileMocks: () => void;
  onRegenerateMocks: () => void;
  onStartMock?: (slotId: string) => Promise<MockStartResult>;
  onStartOrResumeAssessment?: (slotId: string) => void;
  onUpdateAssessmentQuestion?: (
    slotId: string,
    itemId: string,
    patch: { outcome?: AttemptOutcome | null; note?: string },
  ) => void;
  onUpdateAssessmentPairNote?: (slotId: string, note: string) => void;
  onSaveAssessment?: (slotId: string) => SaveMockAssessmentResult;
  hasActiveSolveSession?: boolean;
}

const STATUS_BADGE_CLASSES: Record<MockSlot["status"], string> = {
  scheduled: "bg-surface-subtle text-ink-secondary",
  unscheduled: "bg-warning/15 text-warning border border-warning/40",
  missed: "bg-warning/15 text-warning border border-warning/40",
  completed: "bg-success/15 text-success",
  skipped: "bg-surface-subtle text-ink-muted",
};

export function MocksWorkspace({
  todayKey,
  plannerState,
  hydrated,
  loadError,
  saveError,
  onRetryLoad,
  onRetrySave,
  onOpenPlanner,
  onUpdateMockDuration,
  onUpdateMockPausePolicy,
  onMoveMockSlot,
  onToggleMockPin,
  onToggleMockComplete,
  onReconcileMocks,
  onRegenerateMocks,
  onStartMock,
  onStartOrResumeAssessment,
  onUpdateAssessmentQuestion,
  onUpdateAssessmentPairNote,
  onSaveAssessment,
  hasActiveSolveSession = false,
}: MocksWorkspaceProps) {
  const cycle = plannerState.activeCycle;
  const mockSessions = plannerState.mockSessions ?? [];
  const mockDrafts = plannerState.mockAssessmentDrafts ?? [];
  const mockHistory = plannerState.mockHistory ?? [];
  const activeMockSession = getActiveMockSession(mockSessions);
  const pauseAllowed = Boolean(onUpdateMockPausePolicy && plannerState.preferences.mockPauseAllowed);
  const [durationDraft, setDurationDraft] = useState(
    String(cycle?.mockDurationMinutes ?? plannerState.preferences.mockDurationMinutes ?? 60),
  );
  const [moveTargets, setMoveTargets] = useState<Record<string, string>>({});
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [viewedSubmissionSlotId, setViewedSubmissionSlotId] = useState<string | null>(null);
  const [assessmentCollapsedSlotId, setAssessmentCollapsedSlotId] = useState<string | null>(null);

  useEffect(() => {
    if (cycle) {
      setDurationDraft(String(cycle.mockDurationMinutes));
    }
  }, [cycle]);

  const latestCompletedSession = useMemo(() => {
    const completed = mockSessions.filter((s) => s.submission !== null);
    if (completed.length === 0) return null;
    if (viewedSubmissionSlotId) {
      const matched = completed.find((s) => s.slotId === viewedSubmissionSlotId);
      if (matched) return matched;
    }
    return completed
      .slice()
      .sort((a, b) => (b.submission!.endedAtMs ?? 0) - (a.submission!.endedAtMs ?? 0))[0] ?? null;
  }, [mockSessions, viewedSubmissionSlotId]);
  const latestSubmission = latestCompletedSession?.submission ?? null;
  const activeAssessmentDraft = latestSubmission
    ? mockDrafts.find((d) => d.submissionId === latestSubmission.submissionId)
    : undefined;
  const activeSavedEntry = latestSubmission
    ? mockHistory.find((h) => h.submissionId === latestSubmission.submissionId)
    : undefined;

  const report = useMemo(() => (cycle ? getMockScheduleReport(cycle) : null), [cycle]);

  if (!hydrated) {
    return (
      <div
        data-testid="mocks-loading"
        className="flex h-full items-center justify-center p-8 text-sm text-ink-secondary"
      >
        Loading mock schedule...
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        data-testid="mocks-error"
        className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center"
      >
        <AlertTriangle className="h-6 w-6 text-warning" aria-hidden="true" />
        <p className="text-sm font-medium text-ink-primary">{loadError}</p>
        <Button size="sm" variant="secondary" onClick={onRetryLoad}>
          Retry
        </Button>
      </div>
    );
  }

  if (!cycle || !report) {
    return (
      <div
        data-testid="mocks-empty"
        className="mx-auto flex h-full max-w-lg flex-col items-center justify-center gap-3 p-6 text-center"
      >
        <Timer className="h-7 w-7 text-accent" aria-hidden="true" />
        <h1 className="text-lg font-semibold text-ink-primary">Timed Mocks</h1>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Start a preparation cycle in Planner to reserve 27 anonymous mock pairs:
          0 in days 1–30, 10 in days 31–60, and 17 in days 61–90.
        </p>
        <Button size="sm" onClick={onOpenPlanner} data-testid="mocks-open-planner">
          <CalendarRange className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Open Planner
        </Button>
      </div>
    );
  }

  const slots = [...(cycle.mockSlots ?? [])].sort((a, b) => a.pairOrder - b.pairOrder);
  const block2Slots = slots.filter((s) => s.phase === 2);
  const block3Slots = slots.filter((s) => s.phase === 3);

  const mockDuration = cycle.mockDurationMinutes;
  const standardNewAfterMock = Math.max(0, cycle.budget.newSolvingMinutes - mockDuration);
  const standardShortfall = Math.max(0, mockDuration - cycle.budget.newSolvingMinutes);

  const applyDuration = () => {
    const parsed = Number(durationDraft);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(
      MIN_MOCK_DURATION_MINUTES,
      Math.min(MAX_MOCK_DURATION_MINUTES, Math.round(parsed)),
    );
    setDurationDraft(String(clamped));
    onUpdateMockDuration(clamped);
  };

  const renderSlotGroup = (title: string, subtitle: string, groupSlots: MockSlot[]) => (
    <section className="space-y-2" aria-label={title}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
          {title}
        </h2>
        <span className="text-[11px] text-ink-muted tabular-nums">{subtitle}</span>
      </div>
      <div className="overflow-hidden rounded-card border border-border bg-surface">
        {groupSlots.length === 0 ? (
          <p className="px-4 py-3 text-xs text-ink-muted">No mock slots in this block.</p>
        ) : (
          <ul className="divide-y divide-border">
            {groupSlots.map((slot) => {
              const targetDate = moveTargets[slot.id] ?? slot.scheduledDate ?? todayKey;
              const isPast =
                slot.status !== "completed" &&
                slot.scheduledDate !== null &&
                slot.scheduledDate < todayKey;
              return (
                <li
                  key={slot.id}
                  data-testid={`mock-slot-${String(slot.pairOrder).padStart(2, "0")}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
                >
                  <div className="flex min-w-[200px] items-center gap-2.5">
                    <span className="w-16 shrink-0 font-semibold text-ink-primary tabular-nums">
                      {slot.label}
                    </span>
                    <span className="text-[11px] text-ink-muted">2 questions</span>
                    <span
                      className={`rounded-control px-1.5 py-0.5 text-[10px] font-medium capitalize ${
                        STATUS_BADGE_CLASSES[slot.status]
                      }`}
                    >
                      {slot.status}
                    </span>
                    {slot.pinned && slot.status !== "completed" && (
                      <span className="rounded-control bg-accent/10 px-1.5 py-0.5 text-[10px] font-medium text-accent">
                        Pinned
                      </span>
                    )}
                    {isPast && slot.status === "scheduled" && (
                      <span className="rounded-control bg-warning/15 px-1.5 py-0.5 text-[10px] font-medium text-warning">
                        Past due
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 tabular-nums">
                    <span
                      data-testid={`mock-slot-date-${String(slot.pairOrder).padStart(2, "0")}`}
                      className="min-w-[84px] text-right font-medium text-ink-primary"
                    >
                      {slot.scheduledDate ?? "Unscheduled"}
                    </span>
                    <span className="min-w-[36px] text-right text-ink-muted">
                      {slot.durationMinutes}m
                    </span>
                    <span className="rounded-control bg-surface-subtle px-1.5 py-0.5 text-[10px] text-ink-muted">
                      {pauseAllowed ? "Pause allowed" : "Pause disabled"}
                    </span>

                    {(() => {
                      const slotSession = getMockSessionForSlot(mockSessions, slot.id);
                      const hasSubmission = Boolean(slotSession?.submission);
                      const paddedOrder = String(slot.pairOrder).padStart(2, "0");
                      if (hasSubmission && slotSession?.submission) {
                        const subId = slotSession.submission.submissionId;
                        const hasDraft = mockDrafts.some((d) => d.submissionId === subId);
                        const isSaved = mockHistory.some((h) => h.submissionId === subId);
                        return (
                          <Button
                            size="sm"
                            variant="secondary"
                            data-testid={
                              hasDraft
                                ? `mock-resume-assessment-${paddedOrder}`
                                : `mock-view-result-${paddedOrder}`
                            }
                            onClick={() => {
                              setViewedSubmissionSlotId(slot.id);
                              setAssessmentCollapsedSlotId(null);
                            }}
                            className="h-6 px-2 text-[10px]"
                          >
                            <Eye className="mr-1 h-3 w-3" aria-hidden="true" />
                            {isSaved
                              ? "View result"
                              : hasDraft
                                ? "Resume assessment"
                                : "Assess"}
                          </Button>
                        );
                      }
                      if (onStartMock && slot.status !== "completed" && slot.status !== "skipped") {
                        return (
                          <Button
                            size="sm"
                            data-testid={`mock-start-${paddedOrder}`}
                            disabled={starting || Boolean(activeMockSession) || hasActiveSolveSession}
                            onClick={async () => {
                              setStartError(null);
                              setStarting(true);
                              try {
                                const res = await onStartMock(slot.id);
                                if (!res.ok) setStartError(res.message);
                              } finally {
                                setStarting(false);
                              }
                            }}
                            className="h-6 px-2 text-[10px]"
                          >
                            <Play className="mr-1 h-3 w-3" aria-hidden="true" />
                            Start
                          </Button>
                        );
                      }
                      return null;
                    })()}

                    {slot.status !== "completed" && (
                      <div className="flex items-center gap-1">
                        <input
                          type="date"
                          aria-label={`Target date for ${slot.label}`}
                          value={targetDate}
                          onChange={(e) =>
                            setMoveTargets((prev) => ({ ...prev, [slot.id]: e.target.value }))
                          }
                          className="rounded-control border border-border bg-surface-subtle px-1.5 py-0.5 text-[11px] text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        />
                        <Button
                          size="sm"
                          variant="secondary"
                          data-testid={`mock-move-${String(slot.pairOrder).padStart(2, "0")}`}
                          onClick={() => onMoveMockSlot(slot.id, targetDate, { pin: true })}
                          className="h-6 px-2 text-[10px]"
                        >
                          Move
                        </Button>
                        <button
                          type="button"
                          aria-label={slot.pinned ? `Unpin ${slot.label}` : `Pin ${slot.label}`}
                          data-testid={`mock-pin-${String(slot.pairOrder).padStart(2, "0")}`}
                          onClick={() => onToggleMockPin(slot.id)}
                          className="rounded-control p-1 text-ink-muted hover:bg-surface-hover hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          {slot.pinned ? (
                            <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      aria-label={
                        slot.status === "completed"
                          ? `Reopen ${slot.label}`
                          : `Mark ${slot.label} completed`
                      }
                      data-testid={`mock-complete-${String(slot.pairOrder).padStart(2, "0")}`}
                      disabled={slot.status !== "completed" && !slot.scheduledDate}
                      onClick={() => onToggleMockComplete(slot.id)}
                      className={`rounded-control p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40 ${
                        slot.status === "completed"
                          ? "text-success hover:bg-success/10"
                          : "text-ink-muted hover:bg-surface-hover hover:text-success"
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );

  return (
    <div data-testid="mocks-workspace" className="flex h-full flex-col overflow-hidden bg-background">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-3.5">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-accent" aria-hidden="true" />
            <h1 className="text-base font-semibold text-ink-primary">Mocks</h1>
          </div>
          <p className="text-xs text-ink-secondary">
            27 anonymous pairs reserved within your cycle budget. Deadline{" "}
            <span className="font-medium text-ink-primary tabular-nums">{cycle.targetEndDate}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-ink-secondary">
            <span>Duration</span>
            <input
              type="number"
              min={MIN_MOCK_DURATION_MINUTES}
              max={MAX_MOCK_DURATION_MINUTES}
              step={5}
              aria-label="Mock duration in minutes"
              data-testid="mocks-duration-input"
              value={durationDraft}
              onChange={(e) => setDurationDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applyDuration();
              }}
              className="w-16 rounded-control border border-border bg-surface-subtle px-2 py-1 text-xs text-ink-primary tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
            <span className="text-[11px] text-ink-muted">m</span>
          </label>
          <Button
            size="sm"
            variant="secondary"
            data-testid="mocks-duration-apply"
            onClick={applyDuration}
          >
            Apply
          </Button>
          {onUpdateMockPausePolicy && (
            <label
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-control border border-border bg-surface-subtle px-2.5 py-1 text-xs text-ink-secondary"
              title="Pause is disabled by default during timed mocks"
            >
              <input
                type="checkbox"
                data-testid="mocks-pause-policy-toggle"
                checked={pauseAllowed}
                onChange={(e) => onUpdateMockPausePolicy(e.target.checked)}
                className="rounded border-border accent-accent"
              />
              <span>Allow pause</span>
            </label>
          )}
          <Button
            size="sm"
            variant="secondary"
            data-testid="mocks-reconcile"
            onClick={onReconcileMocks}
          >
            <RefreshCw className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            Reconcile
          </Button>
          <Button
            size="sm"
            variant="secondary"
            data-testid="mocks-regenerate"
            onClick={onRegenerateMocks}
          >
            <RotateCcw className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            Regenerate
          </Button>
        </div>
      </header>

      {(saveError || startError) && (
        <div
          role="alert"
          data-testid={startError ? "mocks-start-error" : "mocks-save-error"}
          className="flex items-center justify-between gap-2 border-b border-warning/40 bg-warning/10 px-5 py-2 text-xs text-ink-primary"
        >
          <span>{startError ?? saveError}</span>
          {startError ? (
            <Button size="sm" variant="secondary" onClick={() => setStartError(null)}>
              Dismiss
            </Button>
          ) : (
            <Button size="sm" variant="secondary" onClick={onRetrySave}>
              Retry save
            </Button>
          )}
        </div>
      )}

      <div className="flex-1 space-y-5 overflow-auto p-5">
        {latestSubmission && (
          <MockSubmissionSummary
            submission={latestSubmission}
            onClose={
              viewedSubmissionSlotId
                ? () => setViewedSubmissionSlotId(null)
                : undefined
            }
          />
        )}
        {latestCompletedSession &&
          latestSubmission &&
          onStartOrResumeAssessment &&
          onUpdateAssessmentQuestion &&
          onUpdateAssessmentPairNote &&
          onSaveAssessment &&
          assessmentCollapsedSlotId !== latestCompletedSession.slotId && (
            <MockSelfAssessmentPanel
              session={latestCompletedSession}
              draft={activeAssessmentDraft}
              savedEntry={activeSavedEntry}
              onStartOrResume={() => onStartOrResumeAssessment(latestCompletedSession.slotId)}
              onUpdateQuestion={(itemId, patch) =>
                onUpdateAssessmentQuestion(latestCompletedSession.slotId, itemId, patch)
              }
              onUpdatePairNote={(note) =>
                onUpdateAssessmentPairNote(latestCompletedSession.slotId, note)
              }
              onSave={() => onSaveAssessment(latestCompletedSession.slotId)}
              onInterrupt={() => setAssessmentCollapsedSlotId(latestCompletedSession.slotId)}
            />
          )}
        <MockHistoryList
          history={mockHistory}
          onSelectSlot={(slotId) => {
            setViewedSubmissionSlotId(slotId);
            setAssessmentCollapsedSlotId(null);
          }}
        />
        <div
          data-testid="mocks-summary"
          className="grid grid-cols-2 gap-3 sm:grid-cols-5"
        >
          <div className="rounded-card border border-border bg-surface px-3.5 py-2.5">
            <div className="text-[11px] text-ink-muted">Scheduled</div>
            <div
              data-testid="mocks-count-total"
              className="mt-0.5 text-base font-semibold text-ink-primary tabular-nums"
            >
              {report.scheduledCount} / {report.totalPairs}
            </div>
          </div>
          <div className="rounded-card border border-border bg-surface px-3.5 py-2.5">
            <div className="text-[11px] text-ink-muted">Days 1–30</div>
            <div
              data-testid="mocks-count-phase-1"
              className="mt-0.5 text-base font-semibold text-ink-primary tabular-nums"
            >
              {report.countsByPhase[1]} / 0
            </div>
          </div>
          <div className="rounded-card border border-border bg-surface px-3.5 py-2.5">
            <div className="text-[11px] text-ink-muted">Days 31–60</div>
            <div
              data-testid="mocks-count-phase-2"
              className="mt-0.5 text-base font-semibold text-ink-primary tabular-nums"
            >
              {report.countsByPhase[2]} / 10
            </div>
          </div>
          <div className="rounded-card border border-border bg-surface px-3.5 py-2.5">
            <div className="text-[11px] text-ink-muted">Days 61–90</div>
            <div
              data-testid="mocks-count-phase-3"
              className="mt-0.5 text-base font-semibold text-ink-primary tabular-nums"
            >
              {report.countsByPhase[3]} / 17
            </div>
          </div>
          <div
            className={`rounded-card border px-3.5 py-2.5 ${
              report.hasOverflow
                ? "border-warning/50 bg-warning/10"
                : "border-border bg-surface"
            }`}
          >
            <div className="text-[11px] text-ink-muted">Unscheduled</div>
            <div
              data-testid="mocks-count-overflow"
              className={`mt-0.5 text-base font-semibold tabular-nums ${
                report.hasOverflow ? "text-warning" : "text-ink-primary"
              }`}
            >
              {report.unscheduledSlots.length} ({report.unscheduledMinutes}m)
            </div>
          </div>
        </div>

        <div
          data-testid="mocks-budget-breakdown"
          className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-card border border-border bg-surface px-4 py-2.5 text-xs tabular-nums"
        >
          <span className="font-medium text-ink-primary">
            Standard {cycle.budget.dailyBudgetMinutes}m day with a {mockDuration}m mock:
          </span>
          <span className="text-ink-secondary">
            Review <strong className="text-ink-primary">{cycle.budget.revisionMinutes}m</strong>
          </span>
          <span className="text-ink-secondary">
            New solving <strong className="text-ink-primary">{standardNewAfterMock}m</strong>
          </span>
          <span className="text-ink-secondary">
            Mock <strong className="text-accent">{mockDuration}m</strong>
          </span>
          <span className="text-ink-secondary">
            Reflection <strong className="text-ink-primary">{cycle.budget.reflectionMinutes}m</strong>
          </span>
          {standardShortfall > 0 && (
            <span className="inline-flex items-center gap-1 font-medium text-warning">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Exceeds new-solving budget by {standardShortfall}m
            </span>
          )}
        </div>

        {report.hasOverflow && (
          <div
            role="alert"
            data-testid="mocks-overflow-banner"
            className="space-y-1.5 rounded-card border border-warning/50 bg-warning/10 px-4 py-3 text-xs text-ink-primary"
          >
            <div className="flex items-center gap-1.5 font-semibold text-warning">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Insufficient capacity: {report.unscheduledSlots.length} unscheduled slot(s) (
                {report.unscheduledMinutes}m)
                {report.overCapacitySlots.length > 0
                  ? `, ${report.overCapacitySlots.length} over-capacity slot(s)`
                  : ""}
              </span>
            </div>
            <ul className="list-inside list-disc space-y-0.5 text-[11px] text-ink-secondary">
              {report.issues.map((issue) => (
                <li key={issue.slotId} className="tabular-nums">
                  <strong className="text-ink-primary">{issue.label}</strong> ({issue.minutes}m):{" "}
                  {issue.reason}
                </li>
              ))}
            </ul>
          </div>
        )}

        <section className="space-y-1 rounded-card border border-border bg-surface px-4 py-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
              Block 1 · Days 1–30
            </h2>
            <span className="text-[11px] text-ink-muted tabular-nums">0 pairs target</span>
          </div>
          <p className="text-xs text-ink-muted">
            No mock pairs are scheduled during Foundations (days 1–30).
          </p>
        </section>

        {renderSlotGroup(
          "Block 2 · Days 31–60",
          `${report.countsByPhase[2]} / 10 placed`,
          block2Slots,
        )}

        {renderSlotGroup(
          "Block 3 · Days 61–90",
          `${report.countsByPhase[3]} / 17 placed`,
          block3Slots,
        )}
      </div>
    </div>
  );
}
