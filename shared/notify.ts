/** What a phone or computer can be told about, and what there is to tell at a given moment. */
import { bothSides } from "./battles.ts";
import { type Notice, rushNotice } from "./overlay.ts";
import { clockTime, countdown, duration, zoneOf } from "./time.ts";
import { panView, type Timers } from "./timers.ts";
import type { CalendarEvent, Session } from "./types.ts";

export const TOPICS = [
  { id: "session", name: "Session summary", about: "When a session ends. Opening it shows that session" },
  { id: "rush", name: "Gold Rush", about: "10 minutes before, at the start and with 10 minutes left" },
  { id: "cooking", name: "Cooking", about: "When food is cooked, and before it burns" },
  { id: "events", name: "Events", about: "When an event on the calendar starts" },
  { id: "commendations", name: "Commendations", about: "When a sync finds one you finished" },
] as const;
export type NoteTopic = (typeof TOPICS)[number]["id"];
export const cleanTopics = (v: unknown): NoteTopic[] => (Array.isArray(v) ? TOPICS.map((t) => t.id).filter((id) => v.includes(id)) : []);

/** `open` is the address inside the app. A note replaces an earlier one with the same `tag`. */
export interface Note extends Notice { topic: NoteTopic; open: string; tag: string }

const some = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const list = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts.join(""));

export function sessionNote(s: Session): Note {
  const levels = s.levels.reduce((n, l) => n + l.gained, 0);
  const fought = bothSides(s.battles);
  const done = s.unlocks.filter((u) => u.kind === "commendation").length;
  const got = [
    `${s.gold.toLocaleString("en-US")} gold in ${duration(s.minutes)}`,
    ...(s.doubloons > 0 ? [some(s.doubloons, "doubloon")] : []),
    ...(s.ancientCoins > 0 ? [some(s.ancientCoins, "ancient coin")] : []),
    ...(fought.battles ? [`${fought.wins} of ${some(fought.battles, "battle")} won`] : []),
    ...(levels ? [some(levels, "level")] : []),
    ...(done ? [some(done, "commendation")] : []),
  ];
  return { topic: "session", title: "Session Summary", text: list(got), open: `/#/sessions/${s.id}`, tag: `session-${s.id}` };
}

export function commendationNote(done: { id: string; name: string }[]): Note | null {
  if (!done.length) return null;
  const names = done.length > 3 ? [...done.slice(0, 3).map((d) => d.name), `${done.length - 3} more`] : done.map((d) => d.name);
  return {
    topic: "commendations", title: done.length === 1 ? "Commendation Finished" : `${done.length} Commendations Finished`, text: list(names),
    open: done.length === 1 ? `/#/commendations/${encodeURIComponent(done[0].id)}` : "/#/commendations", tag: "commendations",
  };
}

const MINUTE = 60_000;
/** Seconds before food burns that it is mentioned once more. A notification takes a moment to arrive. */
const WARN = 20;
/** The notes for moments that passed between two looks at the clock. Ones over a minute old are left out. */
export function notesDue(before: number, now: number, timers: Timers, events: CalendarEvent[], zone: string): Note[] {
  const passed = (t: number) => before < t && now >= t && now - t < MINUTE;
  const notes: Note[] = [];
  const rush = rushNotice(before, now, events, zone);
  if (rush) notes.push({ topic: "rush", ...rush, open: "/#/timers", tag: "rush" });
  timers.pans.forEach((p, k) => {
    if (!p || p.since === null) return;
    const { food } = panView(p, now);
    const at = (sec: number) => p.since! - p.before + sec * 1000;
    const note = { topic: "cooking" as const, open: "/#/timers", tag: `pan-${k}` };
    if (food.cooked === null) return; // burns too soon after it starts for a notification to help
    const left = food.burnt - food.cooked;
    if (passed(at(food.cooked))) notes.push({ ...note, title: `${food.name} Is Cooked`, text: `Take it off within ${countdown(left * 1000, true)}` });
    else if (left > WARN && passed(at(food.burnt - WARN))) notes.push({ ...note, title: `${food.name} Is About to Burn`, text: `${WARN} seconds left` });
  });
  for (const e of events)
    if (passed(Date.parse(e.start)))
      notes.push({ topic: "events", title: `${e.title} Has Started`, text: `Until ${new Date(e.end).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: zoneOf(zone) })}, ${clockTime(e.end, zone)}`, open: `/#/calendar/${encodeURIComponent(e.id)}`, tag: `event-${e.id}` });
  return notes;
}
