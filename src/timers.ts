/** This page's side of the burners and the stopwatch: what its buttons do, and the cooking alerts. */
import { computed, signal } from "@preact/signals";
import { elapsed, freeBurner as free, panView } from "../shared/timers.ts";
import { beep, ding, unlock, womp } from "./sound.ts";
import { changeTimer, now, settings, skew, stored, timers } from "./store.ts";

/** The server's time, which the timers are stamped with. */
export const serverNow = computed(() => now.value + skew.value);

/** Marks the pans started here. Only this page sounds their alerts, so two open pages never beep over each other. */
const ME = (() => {
  const fresh = Math.random().toString(36).slice(2);
  try {
    const kept = sessionStorage.getItem("me") ?? fresh;
    sessionStorage.setItem("me", kept);
    return kept;
  } catch {
    return fresh; // private windows can refuse storage
  }
})();

export const pans = computed(() => timers.value.pans);
export const panCount = computed(() => pans.value.filter(Boolean).length);
export const freeBurner = computed(() => free(pans.value, serverNow.value));

export const cookNext = (food: string) => {
  unlock();
  return changeTimer({ do: "cook", food, by: ME });
};
export const recook = (k: number) => {
  const p = pans.peek()[k];
  unlock();
  if (p) void changeTimer({ do: "cook", food: p.food, by: ME, k });
};
export const togglePan = (k: number) => {
  unlock();
  void changeTimer({ do: "pause", k });
};
export const takeOff = (k?: number) => void changeTimer({ do: "off", k });

// Runs more often than once a second so alerts land on time.
const heard = new Map<number, { since: number; sec: number }>();
setInterval(() => {
  const mute = settings.peek()?.mute;
  pans.peek().forEach((p, k) => {
    if (!p || p.by !== ME || p.since === null) return void heard.delete(k);
    const v = panView(p, Date.now() + skew.peek());
    const sec = Math.floor(v.sec);
    const last = heard.get(k);
    heard.set(k, { since: p.since, sec });
    if (!last || last.since !== p.since || last.sec >= sec || mute) return;
    const { cooked, burnt } = v.food;
    if (sec >= burnt) return womp();
    if (cooked !== null && last.sec < cooked && sec >= cooked) return ding();
    if (cooked !== null && v.stage !== "cooked") return;
    const left = Math.ceil(v.left);
    if (left <= 5) beep(2);
    else if (left <= 15 || left % 3 === 0) beep();
  });
}, 200);

export const watch = computed(() => timers.value.watch);
export const watchSeconds = computed(() => elapsed(watch.value, serverNow.value));
export const toggleWatch = () => changeTimer({ do: "watch" });
export const resetWatch = () => changeTimer({ do: "reset" });
export const setWatch = (to: { event?: string; crew?: number }) => void changeTimer({ do: "event", ...to });

export const watchNotes = stored("stopwatchNotes", "");
/** An event name being typed here, before it is saved. */
export const typedEvent = signal<string | null>(null);
