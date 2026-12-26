import { useState } from "react";
import { deriveAnalyticsSnapshot, filterAttemptsForCycle, resolveAnalyticsCycles, type DeriveAnalyticsInput } from "@/lib/analytics/analytics";
import { studyDayBounds } from "@/lib/learning/study-day";
import { STREAK_MINUTES, countPractice, type weeklyActivity } from "@/lib/planner/weekly";

export interface WeeklyProps {
  activity: ReturnType<typeof weeklyActivity> | null;
  finish?: string | null;
  onForecast: () => void;
  onPractice: () => void;
}

function evidence(input: DeriveAnalyticsInput, start: string, end: string) {
  const config = input.settings.studyDay;
  const from = studyDayBounds(start, config).startMs;
  const until = studyDayBounds(end, config).endMs;
  const cycle = resolveAnalyticsCycles(input.plannerState, config)[0]!;
  const { effective } = filterAttemptsForCycle(input.attempts, cycle, config);
  const attempts = effective.filter(a => Date.parse(a.recordedAt) < until)
    .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
  const { fresh, reviews } = countPractice(attempts, from, input.sessions, input.plannerState.activeCycle?.type);
  const plannerState = { ...input.plannerState,
    mockHistory: input.plannerState.mockHistory?.filter(m => m.endedAtMs < until) };
  const { overall, readiness, retention } = deriveAnalyticsSnapshot({
    ...input, attempts, plannerState, nowMs: until - 1,
  });
  const prior = attempts.filter(a => Date.parse(a.recordedAt) < from);
  const previouslyReviewed = prior.length ? deriveAnalyticsSnapshot({
    ...input, attempts: prior, nowMs: from - 1,
  }).retention.eligibleReviews : 0;
  const scheduledReviews = retention.eligibleReviews - previouslyReviewed + overall.dueCount;
  const mocks = new Set(input.plannerState.mockSessions?.flatMap(s => {
    const result = s.submission;
    return result && s.cycleId === plannerState.activeCycle?.id &&
      result.endedAtMs >= from && result.endedAtMs < until ? [result.submissionId] : [];
  }));
  return { fresh, reviews, scheduledReviews, mocks: mocks.size, readiness, retention };
}

export function WeeklyReport({ activity, finish, input, onForecast, onPractice, onRevision, onMocks }: WeeklyProps & {
  input: DeriveAnalyticsInput;
  onRevision?: () => void;
  onMocks?: () => void;
}) {
  const [selected, select] = useState("");
  if (!activity) return <p className="text-xs text-ink-secondary">Start a cycle to track weekly goals.</p>;
  const { days, weeks, streak } = activity;
  const week = weeks.find(w => w.start === selected) ?? weeks.at(-1);
  const actual = week && evidence(input, week.start, week.end);
  const reviewGoal = Math.max(week?.reviews ?? 0, actual?.scheduledReviews ?? 0);
  const link = "text-accent underline underline-offset-2";
  return (
    <section aria-label="Weekly report" className="space-y-3 rounded-card border border-border bg-surface p-4 text-xs text-ink-secondary">
      <h2 className="text-sm font-semibold text-ink-primary">Active cycle · {streak}-day streak</h2>
      <p>Study heatmap · {STREAK_MINUTES} min earns a day. Rest freezes the streak. Full targets use daily capacity.</p>
      <ol aria-label="Study heatmap" className="flex flex-wrap gap-1">
        {days.map(({ key, minutes, rest, earned, full, plan }) => {
          const label = key + " · " + minutes + "/" + plan.target + " min" + (rest ? " · Rest" : full ? " · Full target" : "");
          return <li key={key} title={label} className={"grid h-6 w-7 place-items-center rounded text-[10px] tabular-nums " +
            (rest ? "border border-dashed border-border" : full ? "bg-accent text-surface" :
              earned ? "bg-accent/30 text-ink-primary" : "bg-surface-elevated")}>
            <span className="sr-only">{label}</span><span aria-hidden>{rest ? "R" : minutes}</span>
          </li>;
        })}
      </ol>
      {week && actual ? <>
        <label>Report period <select className="rounded border border-border bg-surface p-1 text-ink-primary"
          value={week.start} onChange={event => select(event.target.value)}>
          {weeks.map(w => <option key={w.start} value={w.start}>{w.start} to {w.end}</option>)}
        </select></label>
        <div className="flex flex-wrap gap-4 font-medium text-ink-primary">
          <span>Minutes {week.minutes}/{week.target}</span><span>New work {actual.fresh}/{week.fresh}</span>
          <span>Reviews {actual.reviews}/{reviewGoal}</span><span>Mocks {actual.mocks}/{week.mocks}</span>
          <span>Full targets {week.full}/{week.planned}</span>
        </div>
        <p>Through {week.end} · Retention {actual.retention.eligibleReviews
          ? actual.retention.retainedCount + "/" + actual.retention.eligibleReviews : "awaiting reviews"} · Readiness {
          actual.readiness.score === null ? "awaiting evidence" : actual.readiness.score.toFixed(1) + "%"
        } · Current finish {finish ?? "not projected"}</p>
        <div className="space-y-1">
          {week.fresh > actual.fresh && <p>{week.fresh - actual.fresh} new problems short. <button className={link} onClick={onPractice}>Choose practice</button></p>}
          {reviewGoal > actual.reviews && <p>{reviewGoal - actual.reviews} reviews short. <button className={link} onClick={onRevision}>Check due reviews</button></p>}
          {week.mocks > actual.mocks && <p>{week.mocks - actual.mocks} mocks short. <button className={link} onClick={onMocks}>View mock schedule</button></p>}
          <p>{week.target > week.minutes ? (week.target - week.minutes) + " min below target. Check available time." : "Time goal met. Check your pace."} <button className={link} onClick={onForecast}>Review forecast</button></p>
        </div>
      </> : <p>Your first report appears after seven complete study days.</p>}
    </section>
  );
}
