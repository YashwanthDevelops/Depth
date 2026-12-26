import { diffStudyDays } from "@/lib/learning/study-day";
import type { PhaseNumber, PreparationCycle } from "./types";

export function getDayOfWeek(dayKey: string): number {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
}

export function isDayPaused(
  cycle: Pick<PreparationCycle, "pauses">,
  dayKey: string,
): boolean {
  for (const pause of cycle.pauses) {
    const startsOnOrBefore = diffStudyDays(pause.startDate, dayKey) >= 0;
    const endsOnOrAfter = !pause.endDate || diffStudyDays(dayKey, pause.endDate) >= 0;
    if (startsOnOrBefore && endsOnOrAfter) {
      return true;
    }
  }
  return false;
}

export function getEffectiveDayCapacity(
  cycle: Pick<PreparationCycle, "weekdayMinutes" | "dayOverrides" | "pauses">,
  dayKey: string,
): number {
  if (isDayPaused(cycle, dayKey)) {
    return 0;
  }
  const override = cycle.dayOverrides[dayKey];
  if (override) {
    if (override.kind === "holiday" || override.kind === "rest") {
      return 0;
    }
    return Math.max(0, Math.round(override.minutes));
  }
  const dow = getDayOfWeek(dayKey);
  return Math.max(0, Math.round(cycle.weekdayMinutes[dow] ?? 0));
}

export function getPhaseForOffset(offsetDays: number): PhaseNumber {
  if (offsetDays < 30) return 1;
  if (offsetDays < 60) return 2;
  return 3;
}
