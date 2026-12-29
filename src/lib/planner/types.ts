import type { Difficulty, RegionName } from "@/lib/curriculum/types";
import { isRevisionMode, type RevisionMode } from "@/lib/learning/attempts";
import { sanitizeMockSession, type MockSession } from "@/lib/mocks/mock-session";
import {
  sanitizeMockAssessmentDraft,
  sanitizeMockHistoryEntry,
  sanitizeMockReviewItem,
  type MockAssessmentDraft,
  type MockHistoryEntry,
  type MockReviewItem,
} from "@/lib/mocks/mock-assessment";

export type CycleType = "full" | "second_pass" | "revision_only";
export type CycleStatus = "active" | "paused" | "completed" | "archived";
export type LegacyHistoryChoice = "archive_clean" | "include_history";
export type DeadlinePolicy = "extend_deadline" | "keep_deadline";
export type DayOverrideKind = "normal" | "holiday" | "rest" | "extra_time" | "custom";
export type CalendarViewMode = "daily" | "weekly" | "monthly";
export type PlannerPresentationMode = "agenda" | "calendar" | "workload";
export type LandingPageId =
  | "today"
  | "roadmap"
  | "planner"
  | "mocks"
  | "problems"
  | "revision"
  | "knowledge"
  | "mistakes";

export type PlannedTaskKind = "new" | "revision" | "reflection";
export type PlannedTaskStatus = "pending" | "completed" | "skipped";
export type PhaseNumber = 1 | 2 | 3;

export type MockSlotStatus = "scheduled" | "unscheduled" | "missed" | "completed" | "skipped";

export interface MockSlot {
  id: string;
  cycleId: string;
  pairId: string;
  pairOrder: number;
  label: string;
  phase: 2 | 3;
  scheduledDate: string | null;
  generatedDate: string | null;
  originalDate: string | null;
  durationMinutes: number;
  pinned: boolean;
  pinnedDate: string | null;
  status: MockSlotStatus;
  completedAt?: string;
}

export const DEFAULT_MOCK_DURATION_MINUTES = 60;
export const MIN_MOCK_DURATION_MINUTES = 15;
export const MAX_MOCK_DURATION_MINUTES = 240;
export const TOTAL_SYNTHETIC_MOCK_PAIRS = 27;
export const MOCK_PHASE_DISTRIBUTION: Readonly<Record<PhaseNumber, number>> = {
  1: 0,
  2: 10,
  3: 17,
};

export interface TaskDurationBreakdown {
  solveMinutes: number;
  reflectionMinutes: number;
  totalMinutes: number;
}

export const DIFFICULTY_TASK_ESTIMATES: Record<Difficulty, TaskDurationBreakdown> = {
  Easy: { solveMinutes: 15, reflectionMinutes: 5, totalMinutes: 20 },
  Medium: { solveMinutes: 30, reflectionMinutes: 10, totalMinutes: 40 },
  Hard: { solveMinutes: 45, reflectionMinutes: 15, totalMinutes: 60 },
};

export interface CycleBudgetConfig {
  dailyBudgetMinutes: number;
  revisionMinutes: number;
  newSolvingMinutes: number;
  reflectionMinutes: number;
  protectedNewSolvingMinutes: number;
  weeklyBufferPercent: number;
}

export const DEFAULT_CYCLE_BUDGET: CycleBudgetConfig = {
  dailyBudgetMinutes: 240,
  revisionMinutes: 60,
  newSolvingMinutes: 150,
  reflectionMinutes: 30,
  protectedNewSolvingMinutes: 90,
  weeklyBufferPercent: 10,
};

export const DEFAULT_WEEKDAY_MINUTES: readonly number[] = [
  240, // Sun
  240, // Mon
  240, // Tue
  240, // Wed
  240, // Thu
  240, // Fri
  240, // Sat
];

export const reminderViews = ["today", "revision", "mocks"] as const;
export type ReminderView = (typeof reminderViews)[number];

export interface PreparationPreferences {
  defaultStartDate: string;
  cycleDays: number;
  budget: CycleBudgetConfig;
  weekdayMinutes: number[];
  sessionBudgetMinutes: number;
  sessionBreaks: boolean;
  preferredLanguage: string;
  reviewOrder: "reviews_first" | "new_first";
  defaultBlindMode: boolean;
  defaultRevisionMode: RevisionMode;
  remindersEnabled: boolean;
  reminderTime: string;
  reminderViews?: ReminderView[];
  defaultLandingPage: LandingPageId;
  legacyHistoryChoice: LegacyHistoryChoice;
  calendarView: CalendarViewMode;
  plannerPresentation: PlannerPresentationMode;
  plannerSelectedDate?: string;
  mockDurationMinutes: number;
  mockPauseAllowed?: boolean;
}

export interface DayOverride {
  dayKey: string;
  kind: DayOverrideKind;
  minutes: number;
  reason?: string;
}

export interface PauseRecord {
  id: string;
  startDate: string;
  endDate?: string;
  policy: DeadlinePolicy;
  reason?: string;
}

export interface PlannedTask {
  id: string;
  cycleId: string;
  questionId: string;
  topicId: string;
  region: RegionName;
  practiceNumber: number;
  title: string;
  difficulty: Difficulty;
  kind: PlannedTaskKind;
  scheduledDate: string;
  generatedDate: string;
  originalDueDate: string | null;
  pinned: boolean;
  pinnedDate: string | null;
  estimateMinutes: number;
  solveMinutes: number;
  reflectionMinutes: number;
  status: PlannedTaskStatus;
  phase: PhaseNumber;
  isDelayedReturn: boolean;
}

export interface CustomMilestone {
  id: string;
  label: string;
  targetDate: string;
  kind: "region" | "topic" | "custom";
  refId?: string;
}

export interface DailyGoal {
  target: number;
  fresh: number;
  reviews: number;
  mocks: number;
}

export interface PreparationCycle {
  pastGoals?: Record<string, DailyGoal>;
  id: string;
  type: CycleType;
  status: CycleStatus;
  startDate: string;
  targetEndDate: string;
  originalEndDate: string;
  legacyChoice: LegacyHistoryChoice;
  archivedBeforeIso?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  budget: CycleBudgetConfig;
  weekdayMinutes: number[];
  dayOverrides: Record<string, DayOverride>;
  pauses: PauseRecord[];
  tasks: PlannedTask[];
  mockDurationMinutes: number;
  mockSlots: MockSlot[];
  customMilestones: CustomMilestone[];
  extraWorkOptInDays: string[];
  cycleEndChoice?: "extension" | "another_pass" | "maintenance";
}

export interface PlannerUndoEntry {
  id: string;
  label: string;
  at: string;
  cycle: PreparationCycle;
}

export interface PlannerState {
  revision: number;
  onboardingDismissed: boolean;
  preferences: PreparationPreferences;
  activeCycle: PreparationCycle | null;
  archivedCycles: PreparationCycle[];
  undoStack: PlannerUndoEntry[];
  mockSessions?: MockSession[];
  mockAssessmentDrafts?: MockAssessmentDraft[];
  mockHistory?: MockHistoryEntry[];
  mockReviewItems?: MockReviewItem[];
}

export const DEFAULT_PLANNER_CYCLE_DAYS = 90;
export const MAX_UNDO_ENTRIES = 20;
export const DELAYED_RETURN_PRACTICE_NUMBER = 101;

export function createDefaultPreparationPreferences(todayKey: string): PreparationPreferences {
  return {
    defaultStartDate: todayKey,
    cycleDays: DEFAULT_PLANNER_CYCLE_DAYS,
    budget: { ...DEFAULT_CYCLE_BUDGET },
    weekdayMinutes: [...DEFAULT_WEEKDAY_MINUTES],
    sessionBudgetMinutes: 60,
    sessionBreaks: true,
    preferredLanguage: "Java",
    reviewOrder: "reviews_first",
    defaultBlindMode: true,
    defaultRevisionMode: "full_solve",
    remindersEnabled: false,
    reminderTime: "09:00",
    defaultLandingPage: "today",
    legacyHistoryChoice: "archive_clean",
    calendarView: "weekly",
    plannerPresentation: "agenda",
    mockDurationMinutes: DEFAULT_MOCK_DURATION_MINUTES,
    mockPauseAllowed: false,
  };
}

export function createEmptyPlannerState(todayKey: string): PlannerState {
  return {
    revision: 0,
    onboardingDismissed: false,
    preferences: createDefaultPreparationPreferences(todayKey),
    activeCycle: null,
    archivedCycles: [],
    undoStack: [],
    mockSessions: [],
    mockAssessmentDrafts: [],
    mockHistory: [],
    mockReviewItems: [],
  };
}

const VALID_CYCLE_TYPES: readonly CycleType[] = ["full", "second_pass", "revision_only"];
const VALID_CYCLE_STATUSES: readonly CycleStatus[] = ["active", "paused", "completed", "archived"];
const VALID_LEGACY_CHOICES: readonly LegacyHistoryChoice[] = ["archive_clean", "include_history"];
const VALID_POLICIES: readonly DeadlinePolicy[] = ["extend_deadline", "keep_deadline"];
const VALID_OVERRIDE_KINDS: readonly DayOverrideKind[] = [
  "normal",
  "holiday",
  "rest",
  "extra_time",
  "custom",
];
const VALID_CALENDAR_VIEWS: readonly CalendarViewMode[] = ["daily", "weekly", "monthly"];
const VALID_PLANNER_PRESENTATIONS: readonly PlannerPresentationMode[] = [
  "agenda",
  "calendar",
  "workload",
];
const VALID_LANDING_PAGES: readonly LandingPageId[] = [
  "today",
  "roadmap",
  "planner",
  "mocks",
  "problems",
  "revision",
  "knowledge",
  "mistakes",
];
const VALID_TASK_KINDS: readonly PlannedTaskKind[] = ["new", "revision", "reflection"];
const VALID_TASK_STATUSES: readonly PlannedTaskStatus[] = ["pending", "completed", "skipped"];
const VALID_MOCK_STATUSES: readonly MockSlotStatus[] = [
  "scheduled",
  "unscheduled",
  "missed",
  "completed",
  "skipped",
];
const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function nonNegInt(v: unknown, fallback: number, max = 1440): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max
    ? Math.round(v)
    : fallback;
}

function isDayKey(v: unknown): v is string {
  return typeof v === "string" && DAY_KEY_RE.test(v);
}

export function sanitizeCycleBudget(raw: unknown): CycleBudgetConfig {
  if (!isObj(raw)) return { ...DEFAULT_CYCLE_BUDGET };
  return {
    dailyBudgetMinutes: nonNegInt(raw.dailyBudgetMinutes, DEFAULT_CYCLE_BUDGET.dailyBudgetMinutes, 1440),
    revisionMinutes: nonNegInt(raw.revisionMinutes, DEFAULT_CYCLE_BUDGET.revisionMinutes, 1440),
    newSolvingMinutes: nonNegInt(raw.newSolvingMinutes, DEFAULT_CYCLE_BUDGET.newSolvingMinutes, 1440),
    reflectionMinutes: nonNegInt(raw.reflectionMinutes, DEFAULT_CYCLE_BUDGET.reflectionMinutes, 1440),
    protectedNewSolvingMinutes: nonNegInt(
      raw.protectedNewSolvingMinutes,
      DEFAULT_CYCLE_BUDGET.protectedNewSolvingMinutes,
      1440,
    ),
    weeklyBufferPercent: nonNegInt(raw.weeklyBufferPercent, DEFAULT_CYCLE_BUDGET.weeklyBufferPercent, 50),
  };
}

export function sanitizeWeekdayMinutes(raw: unknown): number[] {
  if (!Array.isArray(raw) || raw.length !== 7) {
    return [...DEFAULT_WEEKDAY_MINUTES];
  }
  return raw.map((val, idx) => nonNegInt(val, DEFAULT_WEEKDAY_MINUTES[idx] ?? 240, 1440));
}

export function sanitizePreparationPreferences(
  raw: unknown,
  fallbackTodayKey: string,
): PreparationPreferences {
  const defaults = createDefaultPreparationPreferences(fallbackTodayKey);
  if (!isObj(raw)) return defaults;
  return {
    defaultStartDate: isDayKey(raw.defaultStartDate) ? raw.defaultStartDate : defaults.defaultStartDate,
    cycleDays: nonNegInt(raw.cycleDays, defaults.cycleDays, 365) || defaults.cycleDays,
    budget: sanitizeCycleBudget(raw.budget),
    weekdayMinutes: sanitizeWeekdayMinutes(raw.weekdayMinutes),
    sessionBudgetMinutes: nonNegInt(raw.sessionBudgetMinutes, defaults.sessionBudgetMinutes, 480) || 60,
    sessionBreaks: typeof raw.sessionBreaks === "boolean" ? raw.sessionBreaks : defaults.sessionBreaks,
    preferredLanguage:
      typeof raw.preferredLanguage === "string" && raw.preferredLanguage.trim().length > 0
        ? raw.preferredLanguage.trim().slice(0, 40)
        : defaults.preferredLanguage,
    reviewOrder:
      raw.reviewOrder === "reviews_first" || raw.reviewOrder === "new_first"
        ? raw.reviewOrder
        : defaults.reviewOrder,
    defaultBlindMode:
      typeof raw.defaultBlindMode === "boolean" ? raw.defaultBlindMode : defaults.defaultBlindMode,
    defaultRevisionMode: isRevisionMode(raw.defaultRevisionMode)
      ? raw.defaultRevisionMode
      : defaults.defaultRevisionMode,
    remindersEnabled:
      typeof raw.remindersEnabled === "boolean" ? raw.remindersEnabled : defaults.remindersEnabled,
    ...(Array.isArray(raw.reminderViews) ? {
      reminderViews: raw.reminderViews.filter((view): view is ReminderView =>
        reminderViews.includes(view)),
    } : {}),
    reminderTime:
      typeof raw.reminderTime === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(raw.reminderTime)
        ? raw.reminderTime
        : defaults.reminderTime,
    defaultLandingPage: VALID_LANDING_PAGES.includes(raw.defaultLandingPage as LandingPageId)
      ? (raw.defaultLandingPage as LandingPageId)
      : defaults.defaultLandingPage,
    legacyHistoryChoice: VALID_LEGACY_CHOICES.includes(raw.legacyHistoryChoice as LegacyHistoryChoice)
      ? (raw.legacyHistoryChoice as LegacyHistoryChoice)
      : defaults.legacyHistoryChoice,
    calendarView: VALID_CALENDAR_VIEWS.includes(raw.calendarView as CalendarViewMode)
      ? (raw.calendarView as CalendarViewMode)
      : defaults.calendarView,
    plannerPresentation: VALID_PLANNER_PRESENTATIONS.includes(
      raw.plannerPresentation as PlannerPresentationMode,
    )
      ? (raw.plannerPresentation as PlannerPresentationMode)
      : defaults.plannerPresentation,
    ...(isDayKey(raw.plannerSelectedDate)
      ? { plannerSelectedDate: raw.plannerSelectedDate }
      : {}),
    mockDurationMinutes: clampMockDuration(raw.mockDurationMinutes, defaults.mockDurationMinutes),
    mockPauseAllowed: typeof raw.mockPauseAllowed === "boolean" ? raw.mockPauseAllowed : false,
  };
}

export function clampMockDuration(raw: unknown, fallback = DEFAULT_MOCK_DURATION_MINUTES): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return fallback;
  return Math.max(MIN_MOCK_DURATION_MINUTES, Math.min(MAX_MOCK_DURATION_MINUTES, Math.round(raw)));
}

function sanitizeMockSlot(raw: unknown): MockSlot | null {
  if (!isObj(raw)) return null;
  if (
    typeof raw.id !== "string" ||
    typeof raw.cycleId !== "string" ||
    typeof raw.pairId !== "string" ||
    typeof raw.label !== "string" ||
    typeof raw.pairOrder !== "number" ||
    !Number.isInteger(raw.pairOrder) ||
    raw.pairOrder < 1 ||
    raw.pairOrder > TOTAL_SYNTHETIC_MOCK_PAIRS
  ) {
    return null;
  }
  const phase: 2 | 3 = raw.phase === 2 || raw.phase === 3 ? raw.phase : raw.pairOrder <= 10 ? 2 : 3;
  const scheduledDate = isDayKey(raw.scheduledDate) ? raw.scheduledDate : null;
  const generatedDate = isDayKey(raw.generatedDate) ? raw.generatedDate : null;
  const originalDate = isDayKey(raw.originalDate) ? raw.originalDate : null;
  const pinnedDate = isDayKey(raw.pinnedDate) ? raw.pinnedDate : null;
  const rawStatus = VALID_MOCK_STATUSES.includes(raw.status as MockSlotStatus)
    ? (raw.status as MockSlotStatus)
    : scheduledDate
      ? "scheduled"
      : "unscheduled";
  const status: MockSlotStatus =
    rawStatus !== "unscheduled" && rawStatus !== "skipped" && !scheduledDate
      ? "unscheduled"
      : rawStatus;

  return {
    id: raw.id,
    cycleId: raw.cycleId,
    pairId: raw.pairId,
    pairOrder: raw.pairOrder,
    label: raw.label.slice(0, 60),
    phase,
    scheduledDate,
    generatedDate,
    originalDate,
    durationMinutes: clampMockDuration(raw.durationMinutes, DEFAULT_MOCK_DURATION_MINUTES),
    pinned: Boolean(raw.pinned) && Boolean(pinnedDate ?? scheduledDate),
    pinnedDate: Boolean(raw.pinned) ? (pinnedDate ?? scheduledDate) : null,
    status,
    ...(typeof raw.completedAt === "string" ? { completedAt: raw.completedAt } : {}),
  };
}

function sanitizeDayOverride(raw: unknown): DayOverride | null {
  if (!isObj(raw) || !isDayKey(raw.dayKey)) return null;
  if (!VALID_OVERRIDE_KINDS.includes(raw.kind as DayOverrideKind)) return null;
  return {
    dayKey: raw.dayKey,
    kind: raw.kind as DayOverrideKind,
    minutes: nonNegInt(raw.minutes, 0, 1440),
    ...(typeof raw.reason === "string" && raw.reason.trim().length > 0
      ? { reason: raw.reason.trim().slice(0, 120) }
      : {}),
  };
}

function sanitizePauseRecord(raw: unknown): PauseRecord | null {
  if (!isObj(raw) || typeof raw.id !== "string" || !isDayKey(raw.startDate)) return null;
  if (!VALID_POLICIES.includes(raw.policy as DeadlinePolicy)) return null;
  return {
    id: raw.id,
    startDate: raw.startDate,
    ...(isDayKey(raw.endDate) ? { endDate: raw.endDate } : {}),
    policy: raw.policy as DeadlinePolicy,
    ...(typeof raw.reason === "string" && raw.reason.trim().length > 0
      ? { reason: raw.reason.trim().slice(0, 120) }
      : {}),
  };
}

function sanitizePlannedTask(raw: unknown): PlannedTask | null {
  if (!isObj(raw)) return null;
  if (
    typeof raw.id !== "string" ||
    typeof raw.cycleId !== "string" ||
    typeof raw.questionId !== "string" ||
    typeof raw.topicId !== "string" ||
    typeof raw.region !== "string" ||
    typeof raw.title !== "string" ||
    !isDayKey(raw.scheduledDate) ||
    !isDayKey(raw.generatedDate)
  ) {
    return null;
  }
  const difficulty: Difficulty =
    raw.difficulty === "Easy" || raw.difficulty === "Medium" || raw.difficulty === "Hard"
      ? raw.difficulty
      : "Medium";
  const breakdown = DIFFICULTY_TASK_ESTIMATES[difficulty];
  const kind: PlannedTaskKind = VALID_TASK_KINDS.includes(raw.kind as PlannedTaskKind)
    ? (raw.kind as PlannedTaskKind)
    : "new";
  const status: PlannedTaskStatus = VALID_TASK_STATUSES.includes(raw.status as PlannedTaskStatus)
    ? (raw.status as PlannedTaskStatus)
    : "pending";
  const phase: PhaseNumber = raw.phase === 1 || raw.phase === 2 || raw.phase === 3 ? raw.phase : 1;

  return {
    id: raw.id,
    cycleId: raw.cycleId,
    questionId: raw.questionId,
    topicId: raw.topicId,
    region: raw.region as RegionName,
    practiceNumber: typeof raw.practiceNumber === "number" ? Math.round(raw.practiceNumber) : 0,
    title: raw.title,
    difficulty,
    kind,
    scheduledDate: raw.scheduledDate,
    generatedDate: raw.generatedDate,
    originalDueDate: isDayKey(raw.originalDueDate) ? raw.originalDueDate : null,
    pinned: Boolean(raw.pinned),
    pinnedDate: isDayKey(raw.pinnedDate) ? raw.pinnedDate : null,
    estimateMinutes: nonNegInt(raw.estimateMinutes, breakdown.totalMinutes, 480) || breakdown.totalMinutes,
    solveMinutes: nonNegInt(raw.solveMinutes, breakdown.solveMinutes, 480),
    reflectionMinutes: nonNegInt(raw.reflectionMinutes, breakdown.reflectionMinutes, 120),
    status,
    phase,
    isDelayedReturn: Boolean(raw.isDelayedReturn),
  };
}

function sanitizeCustomMilestone(raw: unknown): CustomMilestone | null {
  if (!isObj(raw) || typeof raw.id !== "string" || typeof raw.label !== "string" || !isDayKey(raw.targetDate)) {
    return null;
  }
  const kind =
    raw.kind === "region" || raw.kind === "topic" || raw.kind === "custom" ? raw.kind : "custom";
  return {
    id: raw.id,
    label: raw.label.slice(0, 120),
    targetDate: raw.targetDate,
    kind,
    ...(typeof raw.refId === "string" ? { refId: raw.refId } : {}),
  };
}

export function sanitizePreparationCycle(raw: unknown): PreparationCycle | null {
  if (!isObj(raw)) return null;
  if (
    typeof raw.id !== "string" ||
    !isDayKey(raw.startDate) ||
    !isDayKey(raw.targetEndDate) ||
    !isDayKey(raw.originalEndDate)
  ) {
    return null;
  }
  const type: CycleType = VALID_CYCLE_TYPES.includes(raw.type as CycleType)
    ? (raw.type as CycleType)
    : "full";
  const status: CycleStatus = VALID_CYCLE_STATUSES.includes(raw.status as CycleStatus)
    ? (raw.status as CycleStatus)
    : "active";
  const legacyChoice: LegacyHistoryChoice = VALID_LEGACY_CHOICES.includes(
    raw.legacyChoice as LegacyHistoryChoice,
  )
    ? (raw.legacyChoice as LegacyHistoryChoice)
    : "archive_clean";

  const dayOverrides: Record<string, DayOverride> = {};
  if (isObj(raw.dayOverrides)) {
    for (const [key, val] of Object.entries(raw.dayOverrides)) {
      const clean = sanitizeDayOverride(val);
      if (clean && key === clean.dayKey) {
        dayOverrides[key] = clean;
      }
    }
  }

  const pauses = Array.isArray(raw.pauses)
    ? raw.pauses.map(sanitizePauseRecord).filter((p): p is PauseRecord => p !== null)
    : [];

  const tasks = Array.isArray(raw.tasks)
    ? raw.tasks.map(sanitizePlannedTask).filter((t): t is PlannedTask => t !== null)
    : [];

  const mockDurationMinutes = clampMockDuration(
    raw.mockDurationMinutes,
    DEFAULT_MOCK_DURATION_MINUTES,
  );

  const rawMockSlots = Array.isArray(raw.mockSlots)
    ? raw.mockSlots.map(sanitizeMockSlot).filter((m): m is MockSlot => m !== null)
    : [];
  const seenPairOrders = new Set<number>();
  const mockSlots: MockSlot[] = [];
  for (const slot of rawMockSlots) {
    if (seenPairOrders.has(slot.pairOrder)) continue;
    seenPairOrders.add(slot.pairOrder);
    mockSlots.push(slot);
  }
  mockSlots.sort((a, b) => a.pairOrder - b.pairOrder);

  const customMilestones = Array.isArray(raw.customMilestones)
    ? raw.customMilestones
        .map(sanitizeCustomMilestone)
        .filter((m): m is CustomMilestone => m !== null)
    : [];

  const extraWorkOptInDays = Array.isArray(raw.extraWorkOptInDays)
    ? Array.from(new Set(raw.extraWorkOptInDays.filter(isDayKey)))
    : [];

  const cycleEndChoice =
    raw.cycleEndChoice === "extension" ||
    raw.cycleEndChoice === "another_pass" ||
    raw.cycleEndChoice === "maintenance"
      ? raw.cycleEndChoice
      : undefined;

  return {
    id: raw.id,
    ...(isObj(raw.pastGoals) ? {
      pastGoals: Object.fromEntries(Object.entries(raw.pastGoals).flatMap(([key, g]) =>
        isDayKey(key) && isObj(g) ? [[key, {
          target: nonNegInt(g.target, 0), fresh: nonNegInt(g.fresh, 0),
          reviews: nonNegInt(g.reviews, 0), mocks: nonNegInt(g.mocks, 0),
        }]] : [])),
    } : {}),
    type,
    status,
    startDate: raw.startDate,
    targetEndDate: raw.targetEndDate,
    originalEndDate: raw.originalEndDate,
    legacyChoice,
    ...(typeof raw.archivedBeforeIso === "string" ? { archivedBeforeIso: raw.archivedBeforeIso } : {}),
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date(0).toISOString(),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date(0).toISOString(),
    ...(typeof raw.completedAt === "string" ? { completedAt: raw.completedAt } : {}),
    budget: sanitizeCycleBudget(raw.budget),
    weekdayMinutes: sanitizeWeekdayMinutes(raw.weekdayMinutes),
    dayOverrides,
    pauses,
    tasks,
    mockDurationMinutes,
    mockSlots,
    customMilestones,
    extraWorkOptInDays,
    ...(cycleEndChoice ? { cycleEndChoice } : {}),
  };
}

export function sanitizePlannerState(raw: unknown, fallbackTodayKey: string): PlannerState | null {
  if (!isObj(raw)) return null;
  const preferences = sanitizePreparationPreferences(raw.preferences, fallbackTodayKey);
  const activeCycle = raw.activeCycle ? sanitizePreparationCycle(raw.activeCycle) : null;
  const archivedCycles = Array.isArray(raw.archivedCycles)
    ? raw.archivedCycles
        .map(sanitizePreparationCycle)
        .filter((c): c is PreparationCycle => c !== null)
    : [];
  const undoStack: PlannerUndoEntry[] = Array.isArray(raw.undoStack)
    ? raw.undoStack
        .map((entry): PlannerUndoEntry | null => {
          if (!isObj(entry) || typeof entry.id !== "string" || typeof entry.label !== "string") {
            return null;
          }
          const cycle = sanitizePreparationCycle(entry.cycle);
          if (!cycle) return null;
          return {
            id: entry.id,
            label: entry.label,
            at: typeof entry.at === "string" ? entry.at : new Date(0).toISOString(),
            cycle,
          };
        })
        .filter((e): e is PlannerUndoEntry => e !== null)
        .slice(-MAX_UNDO_ENTRIES)
    : [];

  const mockSessions: MockSession[] = Array.isArray(raw.mockSessions)
    ? raw.mockSessions
        .map(sanitizeMockSession)
        .filter((s): s is MockSession => s !== null)
    : [];

  const mockAssessmentDrafts: MockAssessmentDraft[] = Array.isArray(raw.mockAssessmentDrafts)
    ? raw.mockAssessmentDrafts
        .map(sanitizeMockAssessmentDraft)
        .filter((d): d is MockAssessmentDraft => d !== null)
    : [];

  const rawMockHistory: MockHistoryEntry[] = Array.isArray(raw.mockHistory)
    ? raw.mockHistory
        .map(sanitizeMockHistoryEntry)
        .filter((h): h is MockHistoryEntry => h !== null)
    : [];
  const seenSubmissionIds = new Set<string>();
  const mockHistory: MockHistoryEntry[] = [];
  for (const entry of rawMockHistory) {
    if (seenSubmissionIds.has(entry.submissionId)) continue;
    seenSubmissionIds.add(entry.submissionId);
    mockHistory.push(entry);
  }

  const rawMockReviewItems: MockReviewItem[] = Array.isArray(raw.mockReviewItems)
    ? raw.mockReviewItems
        .map(sanitizeMockReviewItem)
        .filter((r): r is MockReviewItem => r !== null)
    : [];
  const seenReviewIds = new Set<string>();
  const mockReviewItems: MockReviewItem[] = [];
  for (const item of rawMockReviewItems) {
    if (seenReviewIds.has(item.id)) continue;
    seenReviewIds.add(item.id);
    mockReviewItems.push(item);
  }

  return {
    revision: typeof raw.revision === "number" && Number.isSafeInteger(raw.revision) ? raw.revision : 0,
    onboardingDismissed: Boolean(raw.onboardingDismissed),
    preferences,
    activeCycle,
    archivedCycles,
    undoStack,
    mockSessions,
    mockAssessmentDrafts,
    mockHistory,
    mockReviewItems,
  };
}
