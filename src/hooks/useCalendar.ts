import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../api/client";
import type { CalendarResponse, SotCalendarEvent } from "../types";
import { cachedFetch, writeCache } from "../utils/cache";

const CALENDAR_URL = "/api/calendar";
const CLIENT_TTL_MS = 3600000;

export function useCalendar() {
  const [events, setEvents] = useState<SotCalendarEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lastFetchedAt, setLastFetchedAt] = useState("");

  const apply = (data: CalendarResponse) => {
    if (data?.success && Array.isArray(data.events)) {
      setEvents(data.events);
      if (data.lastFetchedAt) setLastFetchedAt(data.lastFetchedAt);
      return true;
    }
    return false;
  };

  useEffect(() => {
    let cancelled = false;
    cachedFetch<CalendarResponse>(CALENDAR_URL, CLIENT_TTL_MS)
      .then((data) => !cancelled && apply(data))
      .catch((err) => console.error("Failed to fetch calendar events:", err))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  /** Forces the server to re-fetch the Rare Thief calendar and refreshes the local cache. */
  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await apiFetch<CalendarResponse>("/api/calendar/sync", { method: "POST", json: {} });
      if (apply(data)) writeCache(CALENDAR_URL, data);
    } catch (err) {
      console.error("Failed to sync calendar:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  return { events, isLoading, lastFetchedAt, refresh };
}
