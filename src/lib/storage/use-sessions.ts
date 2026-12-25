"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  emptySessions,
  nextState,
  type Command,
  type SessionWrite,
} from "@/lib/learning/session-state";
import { getDepthRepository } from "./repository";

export function useSessions() {
  const [repo] = useState(getDepthRepository);
  const [state, setState] = useState(emptySessions);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const current = useRef(state);
  const pending = useRef<SessionWrite[]>([]);
  const flushing = useRef(false);
  const channel = useRef<BroadcastChannel | null>(null);

  const reload = useCallback(async () => {
    try {
      const snapshot = await repo.getSessions();
      if (pending.current.length || snapshot.revision < current.current.revision) return;
      current.current = snapshot;
      setState(snapshot);
      setReady(true);
      setError("");
    } catch {
      setError("Could not load sessions. Close older Depth tabs and retry.");
    }
  }, [repo]);

  useEffect(() => {
    const bus =
      typeof BroadcastChannel !== "undefined" && repo.durable
        ? new BroadcastChannel("depth:sessions")
        : null;
    channel.current = bus;
    if (bus) bus.onmessage = reload;
    void reload();
    window.addEventListener("focus", reload);
    document.addEventListener("visibilitychange", reload);
    return () => {
      bus?.close();
      channel.current = null;
      window.removeEventListener("focus", reload);
      document.removeEventListener("visibilitychange", reload);
    };
  }, [repo, reload]);

  async function flush() {
    if (flushing.current) return;
    flushing.current = true;
    setSaving(true);
    setError("");
    try {
      while (pending.current.length) {
        if (!(await repo.commitSession(pending.current[0]))) {
          pending.current = [];
          setReady(false);
          current.current = emptySessions();
          await reload();
          setError("Another tab changed this session. Check the latest state before continuing.");
          return;
        }
        pending.current.shift();
        channel.current?.postMessage("saved");
      }
    } catch {
      setError("Session changes are unsaved. Retry before closing this tab.");
    } finally {
      flushing.current = false;
      setSaving(false);
    }
  }

  function send(command: Command) {
    if (!ready || error || current.current !== state) return;
    const write = nextState(state, command, Date.now());
    current.current = write;
    setState(write);
    pending.current.push(write);
    void flush();
  }

  return {
    state,
    ready,
    saving,
    error,
    durable: repo.durable,
    send,
    retry: () => (pending.current.length ? flush() : reload()),
  };
}

export type SessionController = ReturnType<typeof useSessions>;
