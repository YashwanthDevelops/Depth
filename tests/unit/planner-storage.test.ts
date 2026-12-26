import { describe, expect, it } from "vitest";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { buildStudyPath } from "@/lib/curriculum/study-path";
import { MemoryDepthRepository } from "@/lib/storage/repository";
import { startCycle } from "@/lib/planner/plan-engine";
import {
  DEFAULT_CYCLE_BUDGET,
  DEFAULT_WEEKDAY_MINUTES,
  createEmptyPlannerState,
  sanitizePlannerState,
} from "@/lib/planner/types";

const curriculum = loadPracticeCurriculum();
const studyPath = buildStudyPath(curriculum);

describe("planner storage", () => {
  it("persists and restores active cycle, archived cycles, and preferences", async () => {
    const repo = new MemoryDepthRepository();
    const empty = createEmptyPlannerState("2026-01-05");
    const cycle = startCycle({
      id: "cycle-store-1",
      type: "full",
      startDate: "2026-01-05",
      cycleDays: 90,
      budget: DEFAULT_CYCLE_BUDGET,
      weekdayMinutes: [...DEFAULT_WEEKDAY_MINUTES],
      legacyChoice: "archive_clean",
      nowIso: "2026-01-05T08:00:00.000Z",
      studyPath,
    });

    await repo.savePlannerState({
      ...empty,
      revision: 1,
      onboardingDismissed: true,
      activeCycle: cycle,
    });

    const loaded = await repo.getPlannerState("2026-01-05");
    expect(loaded).not.toBeNull();
    expect(loaded?.onboardingDismissed).toBe(true);
    expect(loaded?.activeCycle?.id).toBe("cycle-store-1");
    expect(loaded?.activeCycle?.tasks.length).toBe(curriculum.questionCount);
    expect(loaded?.preferences.budget.dailyBudgetMinutes).toBe(240);
    expect(loaded?.preferences.legacyHistoryChoice).toBe("archive_clean");
  });

  it("sanitizes invalid planner state safely", () => {
    expect(sanitizePlannerState(null, "2026-01-05")).toBeNull();
    const cleaned = sanitizePlannerState(
      {
        revision: "bad",
        preferences: { defaultLandingPage: "invalid", budget: { weeklyBufferPercent: 99 } },
        activeCycle: { id: "broken" },
      },
      "2026-01-05",
    );
    expect(cleaned).not.toBeNull();
    expect(cleaned?.revision).toBe(0);
    expect(cleaned?.preferences.defaultLandingPage).toBe("today");
    expect(cleaned?.preferences.budget.weeklyBufferPercent).toBe(10);
    expect(cleaned?.activeCycle).toBeNull();
  });
});
