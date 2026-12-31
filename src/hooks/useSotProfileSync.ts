import { useCallback, useEffect, useRef, useState } from "react";
import { api, apiFetch } from "../api/client";
import { useTracker } from "../state/TrackerStateProvider";
import type { EventLog, PinnedAchievement, SotProfileData } from "../types";
import { getAchievementProgress, isPlaceholderAchievement } from "../utils/achievements";
import { useLatest } from "./common";

export interface SyncStatus {
  success: boolean;
  source: string;
  message: string;
  syncedAt?: string;
}

interface SyncResponse {
  success: boolean;
  source: string;
  message: string;
  data: SotProfileData;
  syncedAt?: string;
  hasProfile: boolean;
  catalogReady: boolean;
}

const POLL_MS = 10000;
const CATALOG_RETRY_MS = 6000;

/**
 * Owns the pirate profile shown on the dashboard: fetching /api/sot-sync (one request at a time),
 * polling the auto-sync status for new data, and propagating fresh data into pinned commendations
 * and the active session's event log.
 */
export function useSotProfileSync(onSynced?: (data: SotProfileData) => void) {
  const { update, getState } = useTracker();
  const [sotData, setSotData] = useState<SotProfileData | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isAutoSyncRunning, setIsAutoSyncRunning] = useState(false);

  const inFlight = useRef<Promise<void> | null>(null);
  const lastSyncedAt = useRef<string | null>(null);
  const initialDone = useRef(false);
  const catalogRetry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevData = useRef<SotProfileData | null>(null);
  const onSyncedRef = useLatest(onSynced);

  const applyFreshData = useCallback(
    (data: SotProfileData) => {
      const previous = prevData.current;
      prevData.current = data;

      update((s) => {
        let next = s;

        // Log commendations completed since the previous sync while a session is running.
        if (s.sessionActive && previous) {
          const prevById = new Map(previous.achievements.map((a) => [a.id, a]));
          const newLogs: EventLog[] = [];
          for (const latest of data.achievements) {
            const before = prevById.get(latest.id);
            if (before && getAchievementProgress(latest).isComplete && !getAchievementProgress(before).isComplete) {
              newLogs.push({
                id: `log_${Date.now()}_${latest.id}`,
                eventName: `Completed Commendation: ${latest.name}`,
                crewSize: 1,
                durationSeconds: 0,
                notes: "Automatically tracked from sync.",
                timestamp: new Date().toISOString(),
              });
            }
          }
          if (newLogs.length > 0) next = { ...next, eventLogs: [...(next.eventLogs || []), ...newLogs] };
        }

        // Keep pinned commendations' progress in step with the latest profile.
        if (next.pinnedAchievements.length > 0) {
          const byId = new Map(data.achievements.map((a) => [a.id, a]));
          const byName = new Map(data.achievements.map((a) => [a.name.toLowerCase(), a]));
          let changed = false;
          const pins = next.pinnedAchievements.map((pinned): PinnedAchievement => {
            const latest = byId.get(pinned.id) || byName.get(pinned.name.toLowerCase());
            if (!latest) return pinned;
            if (
              pinned.progress === latest.progress &&
              pinned.maxProgress === latest.maxProgress &&
              pinned.completed === latest.completed &&
              pinned.description === latest.description &&
              pinned.image === latest.image &&
              pinned.url === latest.url
            ) {
              return pinned;
            }
            changed = true;
            return {
              ...pinned,
              progress: latest.progress,
              maxProgress: latest.maxProgress,
              completed: latest.completed,
              description: latest.description ?? pinned.description,
              image: latest.image ?? pinned.image,
              grades: latest.grades?.length ? latest.grades : pinned.grades,
              url: latest.url ?? pinned.url,
            };
          });
          if (changed) next = { ...next, pinnedAchievements: pins };
        }

        return next;
      });
    },
    [update],
  );

  const runSync = useCallback(async () => {
    setIsSyncing(true);
    try {
      const result = await apiFetch<SyncResponse>("/api/sot-sync");
      const data = result.data;
      if (data?.achievements) data.achievements = data.achievements.filter((a) => !isPlaceholderAchievement(a));

      setSotData(data);
      setSyncStatus({ success: result.success, source: result.source, message: result.message, syncedAt: result.syncedAt });
      if (result.syncedAt) lastSyncedAt.current = result.syncedAt;

      if (data) {
        applyFreshData(data);
        onSyncedRef.current?.(data);
      }
      if (result.success && getState().skippedSetupSync) update((s) => ({ ...s, skippedSetupSync: false }));

      // The sotdb catalogs may still be warming up on a fresh server; re-sync once when they are.
      if (result.catalogReady === false && !catalogRetry.current) {
        catalogRetry.current = setTimeout(() => {
          catalogRetry.current = null;
          void sync();
        }, CATALOG_RETRY_MS);
      }
    } catch (err) {
      console.error("SoT sync error:", err);
      setSyncStatus({ success: false, source: "offline_mock", message: "Could not reach the companion server." });
    } finally {
      initialDone.current = true;
      setIsSyncing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyFreshData, getState, update]);

  /** Fetches the latest mapped profile. Concurrent calls share one request. */
  const sync = useCallback((): Promise<void> => {
    if (!inFlight.current) {
      inFlight.current = runSync().finally(() => {
        inFlight.current = null;
      });
    }
    return inFlight.current;
  }, [runSync]);

  // Poll auto-sync status; pull the profile whenever the server has newer data.
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        const status = await api.autoSyncStatus();
        if (cancelled) return;
        setIsAutoSyncRunning(status.isRunning || !!status.isStarting);
        if (initialDone.current && status.lastSyncedAt && status.lastSyncedAt !== lastSyncedAt.current && !inFlight.current) {
          await sync();
        }
      } catch {
        // server unreachable; try again next tick
      }
    };
    void check();
    const id = setInterval(check, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
      if (catalogRetry.current) clearTimeout(catalogRetry.current);
    };
  }, [sync]);

  return { sotData, syncStatus, isSyncing, sync, isAutoSyncRunning, setIsAutoSyncRunning };
}
