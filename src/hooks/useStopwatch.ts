import { useCallback, useEffect, useState } from "react";
import { useNow } from "./common";

interface StoredStopwatch {
  accumulatedMs: number;
  startedAt: number | null;
}

function load(key: string): StoredStopwatch {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    if (v && typeof v.accumulatedMs === "number") return { accumulatedMs: v.accumulatedMs, startedAt: typeof v.startedAt === "number" ? v.startedAt : null };
  } catch {
    // ignore corrupt value
  }
  return { accumulatedMs: 0, startedAt: null };
}

/**
 * Wall-clock stopwatch: elapsed time comes from timestamps, so it stays correct when the browser
 * throttles background tabs, and it is persisted so a running event survives a page reload.
 * `visible` only controls whether the display re-renders every second.
 */
export function useStopwatch(storageKey: string, visible: boolean) {
  const [sw, setSw] = useState<StoredStopwatch>(() => load(storageKey));
  const running = sw.startedAt !== null;
  const now = useNow(1000, visible && running).getTime();

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(sw));
    } catch {
      // storage unavailable
    }
  }, [storageKey, sw]);

  const seconds = Math.floor((sw.accumulatedMs + (sw.startedAt ? Math.max(now, sw.startedAt) - sw.startedAt : 0)) / 1000);

  const start = useCallback(() => setSw((s) => (s.startedAt ? s : { ...s, startedAt: Date.now() })), []);
  const pause = useCallback(() => setSw((s) => (s.startedAt ? { accumulatedMs: s.accumulatedMs + Date.now() - s.startedAt, startedAt: null } : s)), []);
  const toggle = useCallback(
    () => setSw((s) => (s.startedAt ? { accumulatedMs: s.accumulatedMs + Date.now() - s.startedAt, startedAt: null } : { ...s, startedAt: Date.now() })),
    [],
  );
  const reset = useCallback(() => setSw({ accumulatedMs: 0, startedAt: null }), []);
  /** Exact elapsed seconds at this moment (independent of the display tick). */
  const read = useCallback(() => Math.floor((sw.accumulatedMs + (sw.startedAt ? Date.now() - sw.startedAt : 0)) / 1000), [sw]);

  return { seconds, running, start, pause, toggle, reset, read };
}
