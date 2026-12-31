import { FILES, RARE_THIEF_CALENDAR_ID, RARE_THIEF_CALENDAR_KEY, log } from "../config";
import { fetchText, singleFlight } from "../lib/http";
import { fileMtimeMs, readJson, writeJson } from "../storage/jsonStore";
import { markFailure, markStarted, markSuccess } from "./status";

export interface CalendarEvent {
  id: string;
  title: string;
  summary?: string;
  start: string;
  end: string;
  description: string;
  imageUrl: string | null;
  type: string;
  link: string;
}

const FRESH_MS = 6 * 3600000; // re-fetch the public calendar at most every 6 hours unless forced

function toEvent(item: any): CalendarEvent {
  const start = item.start?.dateTime || item.start?.date;
  const end = item.end?.dateTime || item.end?.date;
  const desc = String(item.description || "").replace(/<\/?html-blob>/g, "");
  const parts = desc.split("||EVENT_INFO||");
  const rawDesc = parts[0] || "";

  let imageUrl: string | null = rawDesc.match(/<img[^>]+src="([^">]+)"/)?.[1] || null;
  if (!imageUrl) imageUrl = rawDesc.match(/<a[^>]+href="([^">]+(png|jpg|jpeg|gif|webp))"/i)?.[1] || null;

  const description = rawDesc
    .replace(/<a[^>]+href="([^">]+)"[^>]*>(.*?)<\/a>/gi, "[$2]($1)")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>?/gm, "")
    .trim()
    .replace(/\n{3,}/g, "\n\n");

  let extraInfo: { type?: string; link?: string } = {};
  if (parts[1]) {
    try {
      extraInfo = JSON.parse(parts[1]);
    } catch {
      // malformed metadata block; ignore
    }
  }

  const link = [...rawDesc.matchAll(/<a[^>]+href="([^">]+)"/gi)].map((m) => m[1]).find((href) => !/\.(png|jpg|jpeg|gif|webp)$/i.test(href));

  return {
    id: item.id,
    title: item.summary || "Sea of Thieves Event",
    summary: item.summary,
    start,
    end,
    description,
    imageUrl,
    type: extraInfo.type || "In-Game Event",
    link: link || extraInfo.link || item.htmlLink || "https://calendar.seaofthieves.rarethief.com/",
  };
}

async function fetchFromRareThief(): Promise<CalendarEvent[]> {
  const now = Date.now();
  const params = new URLSearchParams({
    key: RARE_THIEF_CALENDAR_KEY,
    timeMin: new Date(now - 45 * 86400000).toISOString(),
    timeMax: new Date(now + 120 * 86400000).toISOString(),
    singleEvents: "true",
    maxResults: "250",
    orderBy: "startTime",
  });
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(RARE_THIEF_CALENDAR_ID)}/events?${params}`;
  const data = JSON.parse(await fetchText(url));
  return (data.items || []).map(toEvent);
}

const refreshOnce = singleFlight(async (): Promise<CalendarEvent[]> => {
  markStarted("calendar");
  log.calendar("Fetching Rare Thief calendar…");
  try {
    const events = await fetchFromRareThief();
    if (events.length > 0) {
      await writeJson(FILES.calendar, events);
      markSuccess("calendar", events.length);
      log.calendar(`Parsed ${events.length} events from the Rare Thief calendar.`);
      return events;
    }
    markFailure("calendar", new Error("Calendar returned no events; kept previous cache"));
  } catch (err) {
    markFailure("calendar", err);
    console.error("[Calendar] Fetch failed, serving cached events:", (err as Error).message);
  }
  return readJson<CalendarEvent[]>(FILES.calendar, []);
});

export async function getCalendarEvents(forceRefresh = false): Promise<{ events: CalendarEvent[]; lastFetchedAt: string | null }> {
  const mtime = await fileMtimeMs(FILES.calendar);
  const cached = mtime !== null ? await readJson<CalendarEvent[]>(FILES.calendar, []) : [];
  const stale = mtime === null || Date.now() - mtime > FRESH_MS || cached.length === 0;

  if (forceRefresh || stale) {
    const events = await refreshOnce();
    const newMtime = await fileMtimeMs(FILES.calendar);
    return { events, lastFetchedAt: newMtime ? new Date(newMtime).toISOString() : null };
  }
  return { events: cached, lastFetchedAt: new Date(mtime!).toISOString() };
}
