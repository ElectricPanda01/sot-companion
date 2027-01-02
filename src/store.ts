/** App state, kept in signals. The server is the source of truth and pushes a topic name when something changes. */
import { computed, signal } from "@preact/signals";
import { changeOverlay, type OverlayChange } from "../shared/overlay.ts";
import { NO_TIMERS, type TimerAction, type Timers } from "../shared/timers.ts";
import type { AppState, EventLog, Item, Session, Settings, Topic } from "../shared/types.ts";

export const state = signal<AppState | null>(null);
export const items = signal<Item[] | null>(null);
export const sessions = signal<Session[] | null>(null);
export const logs = signal<EventLog[] | null>(null);
/** Burners and the stopwatch. `now` is the server's clock when it answered. */
export const timers = signal<Timers>(NO_TIMERS);
export const needsLogin = signal(false);
export const offline = signal(false);

/** The time, updated every second. Read it in anything that counts. */
export const now = signal(Date.now());
setInterval(() => (now.value = Date.now()), 1000);

/** How far this device's clock is behind the server's, which stamps the timers. */
export const skew = signal(0);

const phoneQuery = matchMedia("(max-width: 860px)");
export const phone = signal(phoneQuery.matches);
phoneQuery.addEventListener("change", (e) => (phone.value = e.matches));

/** A value remembered in this browser only. */
export function stored<T>(key: string, fallback: T) {
  let initial = fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) initial = JSON.parse(raw);
  } catch {
    // blocked or damaged storage falls back to the default
  }
  const s = signal<T>(initial);
  s.subscribe((v) => {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {
      // private windows can refuse storage
    }
  });
  return s;
}
export const railOpen = stored("railOpen", false);

/* Address: #/page/argument */
const readRoute = () => {
  const [page = "", arg = ""] = location.hash.replace(/^#\/?/, "").split("/");
  return { page: page || "dashboard", arg: decodeURIComponent(arg) };
};
export const route = signal(readRoute());
addEventListener("hashchange", () => {
  const before = route.value.page;
  route.value = readRoute();
  if (route.value.page !== before) scrollTo(0, 0);
});
export const go = (page: string, arg = "") => void (location.hash = `#/${page}${arg ? `/${encodeURIComponent(arg)}` : ""}`);

export type FlyId = "cooking" | "watch" | "sessions" | "goals" | "calendar" | "info";
/** The open quick access flyout. */
export const fly = signal<FlyId | null>(null);
export const syncDialog = signal(false);
/** Whether the Dashboard is being rearranged. */
export const editing = signal(false);

/* Messages */
export const toast = signal<{ text: string; bad: boolean } | null>(null);
let toastTimer = 0;
export function say(text: string, bad = false) {
  toast.value = { text, bad };
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toast.value = null), bad ? 7000 : 3500);
}

export interface Question { title: string; text: string; yes: string; danger?: boolean; done: (ok: boolean) => void }
export const question = signal<Question | null>(null);
export const ask = (q: Omit<Question, "done">) =>
  new Promise<boolean>((resolve) => {
    question.value = { ...q, done: (ok) => ((question.value = null), resolve(ok)) };
  });

/* Server */
export async function api<T = { ok: true }>(method: string, path: string, body?: unknown, type?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? {} : { "Content-Type": type ?? "application/json" },
      body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body),
    });
  } catch {
    throw new Error("The server can't be reached. Check that it's running.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (data?.signIn) needsLogin.value = true;
    throw new Error(data?.error ?? `The server answered ${res.status}.`);
  }
  return data as T;
}

/** Asks the sync extension or helper for a sync. The extension, if it's in this browser, checks in right away. */
export const checkIn = () => postMessage({ type: "sot-check-in" }, location.origin);
export const requestSync = () =>
  act(
    api("POST", "/helper/sync").then(checkIn),
    "Sync requested",
  );

/** Runs an action, shows what went wrong if it fails, and reports whether it worked. */
export async function act(work: Promise<unknown>, done?: string): Promise<boolean> {
  try {
    await work;
    if (done) say(done);
    return true;
  } catch (e) {
    say((e as Error).message, true);
    return false;
  }
}

/* Pins */
export const pinned = (id: string) => !!state.value?.pins.some((p) => p.id === id);
export const togglePin = (i: Item) => act(api(pinned(i.id) ? "DELETE" : "PUT", `/pins/${encodeURIComponent(i.id)}`), pinned(i.id) ? "Unpinned" : "Pinned to the Dashboard");
/** Shows the new order at once, then saves it. */
export async function orderPins(pins: Item[]) {
  state.value = { ...state.peek()!, pins };
  if (!(await act(api("PUT", "/pins", { order: pins.map((p) => p.id) })))) quiet(loadState());
}

/** Fetches, and fetches once more if asked again while busy, so the last answer is never stale. */
function loader<T>(path: string, into: { value: T | null }) {
  let running: Promise<void> | null = null;
  let again = false;
  const load = (): Promise<void> => {
    if (running) {
      again = true;
      return running;
    }
    running = api<T>("GET", path)
      .then((v) => void (into.value = v))
      .finally(() => {
        running = null;
        if (again) {
          again = false;
          void load().catch(() => {});
        }
      });
    return running;
  };
  return load;
}
export const loadState = loader<AppState>("/state", state);
export const loadItems = loader<Item[]>("/items", items);
export const loadSessions = loader<Session[]>("/sessions", sessions);
export const loadLogs = loader<EventLog[]>("/logs", logs);

type TimersAnswer = Timers & { now: number };
const takeTimers = ({ now: at, ...t }: TimersAnswer) => {
  skew.value = at - Date.now();
  timers.value = t;
};
const loadTimers = loader<TimersAnswer>("/timers", { get value() { return null; }, set value(v: TimersAnswer | null) { if (v) takeTimers(v); } });
/** Changes the timers on the server. Shows what went wrong if it can't. */
export const changeTimer = (a: TimerAction) => act(api<TimersAnswer>("POST", "/timers", a).then(takeTimers));

const quiet = (p: Promise<unknown>) => void p.catch(() => {});
/** Loads a list the first time a page needs it. After that the stream keeps it current. */
export const want = {
  items: () => items.peek() ?? quiet(loadItems()),
  sessions: () => sessions.peek() ?? quiet(loadSessions()),
  logs: () => logs.peek() ?? quiet(loadLogs()),
};

let stream: EventSource | null = null;
export function connect() {
  stream?.close();
  quiet(loadState());
  quiet(loadTimers());
  const s = (stream = new EventSource("/api/stream"));
  let opened = false;
  s.onopen = () => {
    offline.value = false;
    // After a dropped connection anything may have changed.
    if (opened) refreshAll();
    opened = true;
  };
  s.onmessage = (e) => {
    const topic = e.data as Topic | "ping";
    if (topic === "state") quiet(loadState());
    if (topic === "timers") quiet(loadTimers());
    if (topic === "items" && items.peek()) quiet(loadItems());
    if (topic === "sessions" && sessions.peek()) quiet(loadSessions());
    if (topic === "logs" && logs.peek()) quiet(loadLogs());
  };
  s.onerror = () => {
    offline.value = true;
    if (s.readyState === EventSource.CLOSED && !needsLogin.peek()) setTimeout(connect, 5000);
  };
}
// Browsers allow about six connections to one server, and every tab holds one open. Hidden tabs let go of theirs.
let hiding = 0;
document.addEventListener("visibilitychange", () => {
  clearTimeout(hiding);
  if (document.hidden) hiding = window.setTimeout(() => (stream?.close(), (stream = null)), 5000);
  else if (!stream && !needsLogin.peek()) {
    connect();
    refreshAll();
  }
});
function refreshAll() {
  quiet(loadState());
  quiet(loadTimers());
  if (items.peek()) quiet(loadItems());
  if (sessions.peek()) quiet(loadSessions());
  if (logs.peek()) quiet(loadLogs());
}

export const settings = computed<Settings | null>(() => state.value?.settings ?? null);
/** Time zone for Gold Rush hours: TZ on the server if it is set, otherwise the one picked in Settings. */
export const rushZone = computed(() => state.value?.zone ?? settings.value?.goldRushZone ?? "local");
/** Shows the change at once, then saves it. A failed save goes back to what the server has. */
export async function saveSettings(patch: Omit<Partial<Settings>, "layout" | "overlay"> & { layout?: Partial<Settings["layout"]>; overlay?: OverlayChange }) {
  const s = state.peek();
  if (!s) return false;
  state.value = { ...s, settings: { ...s.settings, ...patch, layout: { ...s.settings.layout, ...patch.layout }, overlay: patch.overlay ? changeOverlay(s.settings.overlay, patch.overlay) : s.settings.overlay } };
  const ok = await act(api("PATCH", "/settings", patch));
  if (!ok) quiet(loadState());
  return ok;
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Browsers hide the clipboard on plain http addresses, which is how most people open a NAS.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;opacity:0";
    (document.querySelector("dialog[open]") ?? document.body).append(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}
