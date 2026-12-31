import { useCallback, useEffect, useRef, useState } from "react";
import { api, apiFetch, uploadMedia, UploadHandle } from "../api/client";
import { useConfirm } from "../state/ConfirmProvider";
import { useTracker } from "../state/TrackerStateProvider";
import type { EventLog, MediaItem, SessionAnalysis, SessionSnapshot, SotProfileData, TrackerState, UnlockItem } from "../types";
import { buildSnapshot, unlockName } from "../utils/achievements";
import { compactDate } from "../utils/time";

type UnlockType = "commendations" | "achievements";

/** null = the active session; a number = index into sessionHistory. */
export type SessionTarget = number | null;

const mediaLog = (note: string): EventLog => ({
  id: `log_${Date.now()}`,
  eventName: "Media Attached",
  crewSize: 0,
  durationSeconds: 0,
  notes: note,
  timestamp: new Date().toISOString(),
});

function updateHistoryEntry(s: TrackerState, idx: number, fn: (session: SessionAnalysis) => SessionAnalysis): TrackerState {
  const history = s.sessionHistory || [];
  if (!history[idx]) return s;
  return { ...s, sessionHistory: history.map((h, i) => (i === idx ? fn(h) : h)) };
}

function withoutUnlock(list: UnlockItem[] | undefined, name: string) {
  return (list || []).filter((u) => unlockName(u) !== name);
}

/**
 * Session tracker logic. Every state change goes through functional updates on the tracker store,
 * so background syncs, uploads and analyses can no longer overwrite each other's results.
 */
export function useSession(getSotData: () => SotProfileData | null) {
  const { getState, update, updateNow } = useTracker();
  const confirm = useConfirm();
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [upload, setUpload] = useState<{ target: SessionTarget; progress: number } | null>(null);

  const generation = useRef(0);
  const activeUpload = useRef<UploadHandle | null>(null);

  useEffect(() => () => activeUpload.current?.abort(), []);

  /** Compares the session baseline to the latest profile. Results for an ended or superseded run are dropped. */
  const analyze = useCallback(
    async (baselineOverride?: SessionSnapshot, dataOverride?: SotProfileData | null) => {
      const startedState = getState();
      if (!startedState.sessionActive) return;
      const run = ++generation.current;
      const sessionStart = startedState.sessionStartTime;
      setIsAnalyzing(true);

      const current = buildSnapshot(dataOverride ?? getSotData());
      const baseline = baselineOverride || startedState.baselineSnapshot || current;
      let result: SessionAnalysis;
      try {
        result = await apiFetch<SessionAnalysis>("/api/analyze-session", {
          method: "POST",
          json: { baselineSnapshot: baseline, currentSnapshot: current, sessionStartTime: sessionStart },
        });
      } catch (err) {
        result = { error: (err as Error).message || "Failed to analyze session" };
      }

      if (run === generation.current) setIsAnalyzing(false);
      const latest = getState();
      if (run !== generation.current || !latest.sessionActive || latest.sessionStartTime !== sessionStart) return;

      const removed = latest.sessionRemovedUnlocks || {};
      const unlocks = result.current_session?.new_unlocks;
      if (unlocks) {
        unlocks.commendations = (unlocks.commendations || []).filter((c) => !removed.commendations?.includes(unlockName(c)));
        unlocks.achievements = (unlocks.achievements || []).filter((a) => !removed.achievements?.includes(unlockName(a)));
      }
      update((s) => (s.sessionActive && s.sessionStartTime === sessionStart ? { ...s, currentSessionStats: result } : s));
    },
    [getState, getSotData, update],
  );

  const start = useCallback(async () => {
    const baseline = buildSnapshot(getSotData());
    await updateNow((s) => ({
      ...s,
      sessionActive: true,
      sessionStartTime: new Date().toISOString(),
      sessionNotes: "",
      sessionExcludeFromAverage: false,
      sessionMedia: [],
      sessionRemovedUnlocks: { commendations: [], achievements: [] },
      baselineSnapshot: baseline,
      currentSessionStats: null,
    }));
    await analyze(baseline);
  }, [analyze, getSotData, updateNow]);

  const end = useCallback(async () => {
    if (activeUpload.current) {
      window.alert("Please wait for the media upload to finish.");
      return;
    }
    generation.current++; // discard any analysis still in flight
    setIsAnalyzing(false);
    await updateNow((s) => {
      const history = [...(s.sessionHistory || [])];
      const stats = s.currentSessionStats;
      if (stats && !stats.error && stats.current_session) {
        history.push({
          ...stats,
          current_session: {
            ...stats.current_session,
            notes: s.sessionNotes || "",
            exclude_from_average: s.sessionExcludeFromAverage || false,
            media: s.sessionMedia || [],
          },
        });
      }
      return {
        ...s,
        sessionActive: false,
        sessionStartTime: "",
        sessionNotes: "",
        sessionExcludeFromAverage: false,
        sessionMedia: [],
        sessionRemovedUnlocks: { commendations: [], achievements: [] },
        baselineSnapshot: null,
        currentSessionStats: null,
        sessionHistory: history,
      };
    });
  }, [updateNow]);

  const setNotes = useCallback(
    (target: SessionTarget, notes: string) => {
      if (target === null) update((s) => ({ ...s, sessionNotes: notes }));
      else update((s) => updateHistoryEntry(s, target, (h) => ({ ...h, current_session: { ...h.current_session, notes } })));
    },
    [update],
  );

  const attachMedia = useCallback(
    (target: SessionTarget, file: File) => {
      if (activeUpload.current) return;
      const s = getState();
      const sessionNum = target === null ? (s.sessionHistory?.length || 0) + 1 : target + 1;
      const attachmentNum =
        (target === null ? s.sessionMedia?.length : s.sessionHistory?.[target]?.current_session?.media?.length) || 0;
      const customName = `${compactDate()}_session ${sessionNum}_attachment ${attachmentNum + 1}`;

      setUpload({ target, progress: 0 });
      const handle = uploadMedia(file, customName, (progress) => setUpload({ target, progress }));
      activeUpload.current = handle;

      handle.promise
        .then((media: MediaItem) => {
          const log = mediaLog(target === null ? `Uploaded attachment: ${customName}` : `Uploaded attachment to history: ${customName}`);
          update((st) => {
            const withMedia =
              target === null
                ? { ...st, sessionMedia: [...(st.sessionMedia || []), media] }
                : updateHistoryEntry(st, target, (h) => ({
                    ...h,
                    current_session: { ...h.current_session, media: [...(h.current_session?.media || []), media] },
                  }));
            return { ...withMedia, eventLogs: [log, ...(withMedia.eventLogs || [])] };
          });
        })
        .catch((err: Error) => {
          if (err.message !== "Upload cancelled") window.alert(err.message);
        })
        .finally(() => {
          activeUpload.current = null;
          setUpload(null);
        });
    },
    [getState, update],
  );

  const deleteMedia = useCallback(
    (target: SessionTarget, url: string) => {
      confirm("Delete Media", "Are you sure you want to delete this media file? It will be removed from the server.", async () => {
        const filename = url.split("/").pop();
        if (filename) {
          try {
            await api.deleteMedia(filename);
          } catch (err) {
            console.warn("Media file could not be deleted on the server:", err);
          }
        }
        if (target === null) update((s) => ({ ...s, sessionMedia: (s.sessionMedia || []).filter((m) => m.url !== url) }));
        else
          update((s) =>
            updateHistoryEntry(s, target, (h) => ({
              ...h,
              current_session: { ...h.current_session, media: (h.current_session?.media || []).filter((m) => m.url !== url) },
            })),
          );
      });
    },
    [confirm, update],
  );

  const removeUnlock = useCallback(
    (target: SessionTarget, type: UnlockType, name: string) => {
      const label = type === "commendations" ? "Commendation" : "Achievement";
      const where = target === null ? "this active session" : `Session #${target + 1}`;
      confirm(`Remove ${label}`, `Are you sure you want to remove "${name}" from ${where}?`, () => {
        if (target === null) {
          update((s) => {
            const stats = s.currentSessionStats;
            const removed = s.sessionRemovedUnlocks || { commendations: [], achievements: [] };
            const already = removed[type] || [];
            return {
              ...s,
              sessionRemovedUnlocks: { ...removed, [type]: already.includes(name) ? already : [...already, name] },
              currentSessionStats: stats?.current_session
                ? {
                    ...stats,
                    current_session: {
                      ...stats.current_session,
                      new_unlocks: { ...stats.current_session.new_unlocks, [type]: withoutUnlock(stats.current_session.new_unlocks?.[type], name) },
                    },
                  }
                : stats,
            };
          });
        } else {
          update((s) =>
            updateHistoryEntry(s, target, (h) => ({
              ...h,
              current_session: {
                ...h.current_session,
                new_unlocks: { ...h.current_session?.new_unlocks, [type]: withoutUnlock(h.current_session?.new_unlocks?.[type], name) },
              },
            })),
          );
        }
      });
    },
    [confirm, update],
  );

  const deleteHistory = useCallback(
    (idx: number) => {
      confirm("Delete Session", "Are you sure you want to delete this historic session record? This action cannot be undone.", () => {
        update((s) => ({ ...s, sessionHistory: (s.sessionHistory || []).filter((_, i) => i !== idx) }));
      });
    },
    [confirm, update],
  );

  return { analyze, start, end, setNotes, attachMedia, deleteMedia, removeUnlock, deleteHistory, isAnalyzing, upload };
}
