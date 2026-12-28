import type { DaySummary } from "./plan-engine";
import type { PlannedTask, PlannedTaskKind } from "./types";

export type WorkloadSegmentKind = "review" | "practice" | "reflection" | "mock";

export interface WorkloadSegment {
  kind: WorkloadSegmentKind;
  minutes: number;
  widthPercent: number;
}

export interface DayWorkloadBar {
  dayKey: string;
  reviewMinutes: number;
  practiceMinutes: number;
  reflectionMinutes: number;
  mockMinutes: number;
  totalMinutes: number;
  capacityMinutes: number;
  isRest: boolean;
  isPaused: boolean;
  overloaded: boolean;
  overflowMinutes: number;
  budgetMarkerPercent: number | null;
  segments: WorkloadSegment[];
}

export interface TaskGroup {
  kind: PlannedTaskKind;
  label: string;
  tasks: PlannedTask[];
  totalMinutes: number;
}

const GROUP_ORDER: ReadonlyArray<{ kind: PlannedTaskKind; label: string }> = [
  { kind: "revision", label: "Review" },
  { kind: "new", label: "Practice" },
  { kind: "reflection", label: "Reflection" },
];

export function formatExactDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe === 0) return "0m";
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function computeWeekScaleMinutes(summaries: readonly DaySummary[]): number {
  let maxMinutes = 60;
  for (const summary of summaries) {
    maxMinutes = Math.max(maxMinutes, summary.capacityMinutes, summary.tasks.reduce((sum, task) => sum + task.estimateMinutes, summary.scheduledMockMinutes));
  }
  return maxMinutes;
}

export function computeDayWorkloadBar(
  summary: DaySummary,
  scaleMinutes: number,
): DayWorkloadBar {
  const safeScale = Math.max(1, scaleMinutes);
  let reviewMinutes = 0;
  let practiceMinutes = 0;
  let reflectionMinutes = 0;

  for (const task of summary.tasks) {
    const estimate = Math.max(0, task.estimateMinutes);
    if (task.kind === "reflection") {
      reflectionMinutes += estimate;
      continue;
    }

    const hasExactBreakdown =
      task.reflectionMinutes > 0 &&
      task.solveMinutes + task.reflectionMinutes === estimate;

    if (task.kind === "revision") {
      if (hasExactBreakdown) {
        reviewMinutes += task.solveMinutes;
        reflectionMinutes += task.reflectionMinutes;
      } else {
        reviewMinutes += estimate;
      }
      continue;
    }

    if (hasExactBreakdown) {
      practiceMinutes += task.solveMinutes;
      reflectionMinutes += task.reflectionMinutes;
    } else {
      practiceMinutes += estimate;
    }
  }

  const mockMinutes = Math.max(0, summary.scheduledMockMinutes);
  const totalMinutes = reviewMinutes + practiceMinutes + reflectionMinutes + mockMinutes;
  const isRest =
    !summary.isPaused &&
    summary.capacityMinutes === 0 &&
    totalMinutes === 0;

  const rawSegments: Array<{ kind: WorkloadSegmentKind; minutes: number }> = [
    { kind: "review", minutes: reviewMinutes },
    { kind: "practice", minutes: practiceMinutes },
    { kind: "mock", minutes: mockMinutes },
    { kind: "reflection", minutes: reflectionMinutes },
  ];

  const segments: WorkloadSegment[] = rawSegments
    .filter((segment) => segment.minutes > 0)
    .map((segment) => ({
      kind: segment.kind,
      minutes: segment.minutes,
      widthPercent: Math.min(100, (segment.minutes / safeScale) * 100),
    }));

  const budgetMarkerPercent =
    summary.capacityMinutes > 0
      ? Math.min(100, (summary.capacityMinutes / safeScale) * 100)
      : null;

  return {
    dayKey: summary.dayKey,
    reviewMinutes,
    practiceMinutes,
    reflectionMinutes,
    mockMinutes,
    totalMinutes,
    capacityMinutes: summary.capacityMinutes,
    isRest,
    isPaused: summary.isPaused,
    overloaded: totalMinutes > summary.capacityMinutes,
    overflowMinutes: Math.max(0, totalMinutes - summary.capacityMinutes),
    budgetMarkerPercent,
    segments,
  };
}

export function groupDayTasks(tasks: readonly PlannedTask[]): TaskGroup[] {
  return GROUP_ORDER.map(({ kind, label }) => {
    const matching = tasks.filter((task) => task.kind === kind);
    const totalMinutes = matching.reduce((sum, task) => sum + task.estimateMinutes, 0);
    return {
      kind,
      label,
      tasks: matching,
      totalMinutes,
    };
  });
}

const shortDate = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("en-US", {
  weekday: "long", month: "short", day: "numeric", timeZone: "UTC",
});

export function formatShortDayLabel(dayKey: string): string {
  const date = new Date(dayKey);
  return `${shortDate.format(date)} ${date.getUTCDate()}`;
}

export function formatLongDayLabel(dayKey: string): string {
  return longDate.format(new Date(dayKey));
}
