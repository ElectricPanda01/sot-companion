import type { CalendarEvent } from "../shared/types.ts";
import { CALENDAR_ID, CALENDAR_KEY } from "./config.ts";
import { all, run, tx } from "./db.ts";
import { fetchText } from "./http.ts";
import { isStale, refreshSource } from "./sources.ts";
import { decodeEntities } from "./text.ts";

const DAY = 86_400_000;
const IMAGE = /\.(png|jpe?g|gif|webp)(\?|$)/i;
const https = (u: string | undefined) => (u && /^https?:\/\//i.test(u) ? u : undefined);

/** One Google Calendar entry. Descriptions are HTML written by hand, sometimes with a JSON tail. */
export function parseEvent(raw: any): CalendarEvent | null {
  const start = raw?.start?.dateTime ?? raw?.start?.date;
  const end = raw?.end?.dateTime ?? raw?.end?.date;
  if (!raw?.id || !start || !end || raw.status === "cancelled") return null;
  const [body, tail] = String(raw.description ?? "").split("||EVENT_INFO||");
  const links = [...body.matchAll(/<a[^>]+href="([^">]+)"/gi)].map((m) => decodeEntities(m[1]));
  let extra: { link?: string } = {};
  try {
    extra = JSON.parse(tail ?? "{}");
  } catch {
    // the tail is optional and hand-written
  }
  return {
    id: raw.id,
    title: decodeEntities(raw.summary ?? "Sea of Thieves event").trim(),
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
    description: decodeEntities(body.replace(/<br\s*\/?>|<\/p>|<\/li>/gi, "\n").replace(/<[^>]*>/g, "")).replace(/\n{3,}/g, "\n\n").trim(),
    image: https(body.match(/<img[^>]+src="([^">]+)"/i)?.[1]) ?? https(links.find((l) => IMAGE.test(l))) ?? null,
    link: https(links.find((l) => !IMAGE.test(l))) ?? https(extra.link) ?? "https://calendar.seaofthieves.rarethief.com/",
  };
}

export function saveEvents(events: CalendarEvent[]) {
  tx(() => {
    run("DELETE FROM calendar");
    for (const e of events) run("INSERT OR REPLACE INTO calendar (id, title, starts, ends, description, image, link) VALUES (?,?,?,?,?,?,?)", e.id, e.title, e.start, e.end, e.description, e.image, e.link);
  });
}

export const readEvents = () => all<CalendarEvent>(`SELECT id, title, starts "start", ends "end", description, image, link FROM calendar ORDER BY starts, ends DESC`);

export const refreshCalendar = () =>
  refreshSource("calendar", async () => {
    if (!CALENDAR_ID || !CALENDAR_KEY) throw new Error("CALENDAR_ID and CALENDAR_KEY are not set. See the README.");
    const query = new URLSearchParams({
      key: CALENDAR_KEY, singleEvents: "true", orderBy: "startTime", maxResults: "500",
      timeMin: new Date(Date.now() - 45 * DAY).toISOString(), timeMax: new Date(Date.now() + 120 * DAY).toISOString(),
    });
    const data = JSON.parse(await fetchText(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(CALENDAR_ID)}/events?${query}`));
    const events = (data.items ?? []).map(parseEvent).filter((e: CalendarEvent | null) => e !== null);
    if (!events.length) throw new Error("The calendar came back empty.");
    saveEvents(events);
    return { count: events.length };
  });

export const refreshCalendarIfStale = () => (isStale("calendar", 6 * 3_600_000) ? refreshCalendar() : Promise.resolve());
