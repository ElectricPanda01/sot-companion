import { GOLD_RUSH } from "./facts.ts";
import type { CalendarEvent } from "./types.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const ZONES: { value: string; label: string; zone?: string }[] = [
  { value: "local", label: "My time zone" },
  { value: "utc", label: "UTC", zone: "UTC" },
  { value: "gmt", label: "UK", zone: "Europe/London" },
  { value: "est", label: "US Eastern", zone: "America/New_York" },
  { value: "pst", label: "US Pacific", zone: "America/Los_Angeles" },
];
/** Also takes a time zone name as it is, such as the one set with TZ on the server. */
export const zoneOf = (value: string) => (ZONES.find((z) => z.value === value) ?? { zone: value }).zone;

export const clockTime = (t: number | string | Date, zoneValue = "local") => {
  const zone = zoneOf(zoneValue);
  return new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: zone, ...(zone ? { timeZoneName: "short" as const } : {}) });
};

export interface Window { start: number; end: number; suspendedBy: string | null }

/** Gold Rush windows overlapping [from, to), each marked with the event that switches it off, if any. */
export function goldRushWindows(from: number, to: number, events: Pick<CalendarEvent, "title" | "start" | "end">[] = []): Window[] {
  const blockers = events.filter((e) => GOLD_RUSH.suspendedBy.test(e.title));
  const out: Window[] = [];
  for (let day = Math.floor(from / DAY) * DAY; day < to; day += DAY) {
    for (const h of GOLD_RUSH.startHoursUtc) {
      const start = day + h * HOUR;
      const end = start + HOUR;
      if (end <= from || start >= to) continue;
      const by = blockers.find((e) => Date.parse(e.start) < end && Date.parse(e.end) > start);
      out.push({ start, end, suspendedBy: by?.title ?? null });
    }
  }
  return out;
}

export interface GoldRushStatus {
  active: boolean;
  /** Milliseconds until it ends (active) or until the next one that will really run. */
  ms: number;
  next: Window | null;
  suspendedBy: string | null;
}

export function goldRushStatus(now: number, events: Pick<CalendarEvent, "title" | "start" | "end">[] = []): GoldRushStatus {
  const windows = goldRushWindows(now, now + 21 * DAY, events);
  const current = windows.find((w) => w.start <= now && w.end > now);
  if (current && !current.suspendedBy) return { active: true, ms: current.end - now, next: current, suspendedBy: null };
  const blocking = events.find((e) => GOLD_RUSH.suspendedBy.test(e.title) && Date.parse(e.start) <= now && Date.parse(e.end) > now);
  const next = windows.find((w) => w.start > now && !w.suspendedBy) ?? null;
  return { active: false, ms: next ? next.start - now : 0, next, suspendedBy: blocking?.title ?? null };
}

/** "2 d 4 h", "1 h 05 m", "12 m" — or with seconds for the final hour when asked. */
export function countdown(ms: number, seconds = false): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${String(m).padStart(2, "0")} m`;
  return seconds ? `${m}:${String(s % 60).padStart(2, "0")}` : `${Math.max(1, m)} m`;
}

export const stopwatchText = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const tail = `${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return h > 0 ? `${h}:${tail}` : tail;
};

export const duration = (minutes: number) => {
  const m = Math.max(0, Math.round(minutes));
  return m < 60 ? `${m} m` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} m`;
};

export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "never";
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

/** Ledgers close at the end of the month. Rare doesn't publish the hour, so only days are shown. */
export function ledgerReset(now: Date) {
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const days = Math.round((last.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / DAY);
  return { days, when: days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days` };
}
