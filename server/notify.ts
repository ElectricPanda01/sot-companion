/** Decides who is told what. Each device picks its own topics, and gets times in its own time zone. */
import { cleanTopics, commendationNote, type Note, type NoteTopic, notesDue, sessionNote } from "../shared/notify.ts";
import { NO_TIMERS } from "../shared/timers.ts";
import type { Session } from "../shared/types.ts";
import { readEvents } from "./calendar.ts";
import { TIME_ZONE } from "./config.ts";
import { readKv, writeKv } from "./db.ts";
import { readSubscription, send, type Subscription } from "./push.ts";
import { readSettings } from "./settings.ts";

interface Device extends Subscription { topics: NoteTopic[]; zone: string }
const MOST_DEVICES = 20;
const devices = () => readKv<Device[]>("pushDevices", []);

const knownZone = (v: unknown) => {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: String(v) }).resolvedOptions().timeZone;
  } catch {
    return "UTC";
  }
};
/** Saves what a device wants to hear about. Nothing at all takes it off the list. False when it isn't a usable device. */
export function saveDevice(v: any): boolean {
  const sub = readSubscription(v?.subscription);
  if (!sub) return false;
  const topics = cleanTopics(v.topics);
  const others = devices().filter((d) => d.endpoint !== sub.endpoint);
  writeKv("pushDevices", topics.length ? [...others, { ...sub, topics, zone: knownZone(v.zone) }].slice(-MOST_DEVICES) : others);
  return true;
}

/** How long a notification is still worth delivering, in seconds. */
const KEEP: Record<NoteTopic, number> = { session: 86_400, rush: 600, cooking: 60, events: 21_600, commendations: 86_400 };
async function deliver(to: Device, note: Note) {
  const { topic, ...shown } = note;
  const result = await send(to, JSON.stringify(shown), KEEP[topic]);
  if (result === "gone") writeKv("pushDevices", devices().filter((d) => d.endpoint !== to.endpoint));
  return result;
}
const tell = (note: Note | null) => void (note && devices().filter((d) => d.topics.includes(note.topic)).forEach((d) => void deliver(d, note)));

export async function sendTest(endpoint: unknown) {
  const to = devices().find((d) => d.endpoint === endpoint);
  return to ? deliver(to, { topic: "rush", title: "Notifications Work", text: "This device will hear from your companion", open: "/#/settings", tag: "test" }) : "gone";
}

export const sessionCounted = (s: Session) => tell(sessionNote(s));
export const commendationsFinished = (done: { id: string; name: string }[]) => tell(commendationNote(done));

/** Looks at the clock, and tells every device about what passed since the last look. */
let looked = Date.now();
export function lookAtClock(at = Date.now()) {
  const before = looked;
  looked = at;
  const all = devices();
  if (!all.length) return;
  const timers = readKv("timers", NO_TIMERS);
  const events = readEvents();
  const { goldRushZone } = readSettings();
  const due = new Map<string, Note[]>();
  for (const d of all) {
    const zone = TIME_ZONE ?? (goldRushZone === "local" ? d.zone : goldRushZone);
    if (!due.has(zone)) due.set(zone, notesDue(before, at, timers, events, zone));
    for (const note of due.get(zone)!) if (d.topics.includes(note.topic)) void deliver(d, note);
  }
}
export const startNotifying = () => void setInterval(lookAtClock, 1000).unref();
