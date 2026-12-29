import { useEffect, useState } from "react";
import type { PracticeCurriculum, PracticeQuestion } from "@/lib/curriculum/types";
import type { AttemptRecord, RevisionMode } from "@/lib/learning/attempts";
import {
  changeSession,
  createSession,
  type SolveSession,
} from "@/lib/learning/solve-session";
import type {
  DerivedLearningState,
  LearningSettings,
} from "@/lib/learning/spaced-repetition";
import {
  DEFAULT_STUDY_DAY_CONFIG,
  activeDurationOnStudyDay,
  studyDayBounds,
  studyDayKey,
  type StudyDayConfig,
} from "@/lib/learning/study-day";
import type { SessionController } from "@/lib/storage/use-sessions";

export type Screen = "Today" | "Solve" | "History";
export type Workspace = {
  controller: SessionController;
  curriculum: PracticeCurriculum;
  questions: Map<string, PracticeQuestion>;
  ready: string[];
  unfinished: string[];
  dueReviewIds: string[];
  covered: number;
  learning: DerivedLearningState;
  learningSettings: LearningSettings;
  canonicalAttempts: readonly AttemptRecord[];
  nextRecommendation: { title: string; topicTitle?: string } | null;
  onUpdateAttempt: (attemptId: string, patch: Partial<AttemptRecord>) => void;
  onDeleteAttempt: (attemptId: string) => void;
  onRestoreAttempt: (attemptId: string) => void;
  onOpenRevision: () => void;
  onOpenJournal: () => void;
  onBackToToday: () => void;
  onExpandNote?: (input: {
    question: PracticeQuestion;
    note?: string;
    tags?: string[];
    reflection?: string;
    sessionId?: string;
    attemptId?: string;
    outcome?: string;
  }) => void;
  show: (screen: Screen | null) => void;
};

export function directSession(
  c: SessionController,
  id: string,
  launch: boolean,
  options?: { blind?: boolean; revisionMode?: RevisionMode; reviewIds?: string[] },
) {
  const now = Date.now();
  const session = createSession(
    newId(),
    [id],
    now,
    { ...c.state.settings, minutes: 0 },
    options,
  );
  if (launch) changeSession(session, { type: "start" }, now);
  c.send({ type: "begin", session, direct: true });
}

export function newId() {
  return "session-" + (crypto.randomUUID?.() ?? Date.now() + "-" + Math.random());
}

export function useClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 500);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  return now;
}

export function midnight(now: number, config: Partial<StudyDayConfig> = DEFAULT_STUDY_DAY_CONFIG) {
  const key = studyDayKey(now, config);
  return studyDayBounds(key, config).startMs;
}

export function clock(ms: number) {
  const seconds = Math.floor(Math.abs(ms) / 1000);
  return (
    (ms < 0 ? "+" : "") +
    [Math.floor(seconds / 60), seconds % 60].map((v) => String(v).padStart(2, "0")).join(":")
  );
}

export function activeToday(
  sessions: SolveSession[],
  now: number,
  config: Partial<StudyDayConfig> = DEFAULT_STUDY_DAY_CONFIG,
) {
  const today = studyDayKey(now, config);
  return sessions.reduce(
    (sum, s) => sum + activeDurationOnStudyDay(s.intervals, today, now, config),
    0,
  );
}
