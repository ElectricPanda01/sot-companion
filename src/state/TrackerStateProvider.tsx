import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, getAppToken } from "../api/client";
import type { TrackerState } from "../types";

const EMPTY_STATE: TrackerState = {
  dailyGoals: [],
  pinnedAchievements: [],
  customGoals: [],
  eventLogs: [],
  sessionActive: false,
  sessionStartTime: "",
  baselineSnapshot: null,
  hasCompletedSetupWizard: false,
};

type Updater = (prev: TrackerState) => TrackerState;

interface TrackerStateContextValue {
  state: TrackerState;
  /** Latest state, readable from async callbacks without stale closures. */
  getState: () => TrackerState;
  /** Applies a functional update and schedules a debounced save. */
  update: (fn: Updater) => void;
  /** Applies an update and saves immediately (for session start/end and other milestones). */
  updateNow: (fn: Updater) => Promise<void>;
  isLoaded: boolean;
  hasProfile: boolean;
  saveError: string | null;
}

const TrackerStateContext = createContext<TrackerStateContextValue | null>(null);

const SAVE_DEBOUNCE_MS = 300;

export function TrackerStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<TrackerState>(EMPTY_STATE);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasProfile, setHasProfile] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const stateRef = useRef(state);
  const dirty = useRef(false);
  const saving = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Serialized save loop: at most one request in flight, always ending with the latest state. */
  const flush = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (saving.current) {
      await saving.current;
      if (!dirty.current) return;
    }
    if (!dirty.current) return;
    const run = (async () => {
      while (dirty.current) {
        dirty.current = false;
        try {
          await api.saveState(stateRef.current);
          setSaveError(null);
        } catch (err) {
          dirty.current = true; // keep it pending so the next change (or tab close) retries
          setSaveError((err as Error).message || "Failed to save");
          console.error("Failed to save tracker state:", err);
          break;
        }
      }
    })();
    saving.current = run;
    try {
      await run;
    } finally {
      saving.current = null;
    }
  }, []);

  const apply = useCallback((fn: Updater) => {
    const next = fn(stateRef.current);
    if (next === stateRef.current) return false;
    stateRef.current = next;
    dirty.current = true;
    setState(next);
    return true;
  }, []);

  const update = useCallback(
    (fn: Updater) => {
      if (!apply(fn)) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DEBOUNCE_MS);
    },
    [apply, flush],
  );

  const updateNow = useCallback(
    async (fn: Updater) => {
      if (apply(fn)) await flush();
    },
    [apply, flush],
  );

  const getState = useCallback(() => stateRef.current, []);

  useEffect(() => {
    let cancelled = false;
    // Remove keys written by older versions that are no longer used (and could grow very large).
    ["sot_known_achievements", "sot_missing_prefs", "sot_auto_sync_interval"].forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // ignore
      }
    });
    api
      .load()
      .then(({ state: loaded, hasProfile: profile }) => {
        if (cancelled) return;
        const next = { ...EMPTY_STATE, ...loaded, eventLogs: loaded.eventLogs || [] };
        stateRef.current = next;
        setState(next);
        setHasProfile(!!profile);
      })
      .catch((err) => console.error("Error loading application state:", err))
      .finally(() => !cancelled && setIsLoaded(true));
    return () => {
      cancelled = true;
    };
  }, []);

  // Don't lose a pending debounced save when the tab closes.
  useEffect(() => {
    const onHide = () => {
      if (!dirty.current) return;
      const token = getAppToken();
      fetch("/api/save", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json", ...(token ? { "X-App-Token": token } : {}) },
        body: JSON.stringify(stateRef.current),
      }).catch(() => undefined);
      dirty.current = false;
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);

  const value = useMemo(
    () => ({ state, getState, update, updateNow, isLoaded, hasProfile, saveError }),
    [state, getState, update, updateNow, isLoaded, hasProfile, saveError],
  );

  return <TrackerStateContext.Provider value={value}>{children}</TrackerStateContext.Provider>;
}

export function useTracker() {
  const ctx = useContext(TrackerStateContext);
  if (!ctx) throw new Error("useTracker must be used inside TrackerStateProvider");
  return ctx;
}
