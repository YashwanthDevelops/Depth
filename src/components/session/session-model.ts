import { useEffect, useState } from "react";
import type { PracticeQuestion } from "@/lib/curriculum/types";
import {
  changeSession,
  createSession,
  totals,
  type SolveSession,
} from "@/lib/learning/solve-session";
import type { SessionController } from "@/lib/storage/use-sessions";

export type Screen = "Today" | "Solve" | "History";
export type Workspace = {
  controller: SessionController;
  questions: Map<string, PracticeQuestion>;
  ready: string[];
  unfinished: string[];
  covered: number;
  show: (screen: Screen | null) => void;
};

export function directSession(c: SessionController, id: string, launch: boolean) {
  const now = Date.now();
  const session = createSession(newId(), [id], now, { ...c.state.settings, minutes: 0 });
  if (launch) changeSession(session, { type: "start" }, now);
  c.send({ type: "begin", session, direct: true });
}

export function newId() {
  return "session-" + (crypto.randomUUID?.() ?? Date.now() + "-" + Math.random());
}

export function useClock() {
  const [now, setNow] = useState(0);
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

export function midnight(now: number) {
  return new Date(now).setHours(0, 0, 0, 0);
}

export function clock(ms: number) {
  const seconds = Math.floor(Math.abs(ms) / 1000);
  return (
    (ms < 0 ? "+" : "") +
    [Math.floor(seconds / 60), seconds % 60].map((v) => String(v).padStart(2, "0")).join(":")
  );
}

export function activeToday(sessions: SolveSession[], now: number) {
  return sessions.reduce((sum, s) => sum + totals(s, now, midnight(now)).active, 0);
}
