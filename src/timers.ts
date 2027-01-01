/** Cooking burners and the event stopwatch. Kept in this browser, so a reload never loses a pan. */
import { computed } from "@preact/signals";
import { FOODS } from "../shared/facts.ts";
import { beep, ding, unlock, womp } from "./sound.ts";
import { now, settings, stored } from "./store.ts";

/** Time that can be paused: what was counted before, plus what has run since `since`. */
export interface Clock { since: number | null; before: number }
export const elapsed = (c: Clock, at: number) => (c.before + (c.since === null ? 0 : Math.max(0, at - c.since))) / 1000;
const pause = <T extends Clock>(c: T): T => ({ ...c, before: elapsed(c, Date.now()) * 1000, since: null });
const resume = <T extends Clock>(c: T): T => ({ ...c, since: Date.now() });

export interface Pan extends Clock { food: string; burnt?: boolean }
export const pans = stored<(Pan | null)[]>("pans", [null, null, null, null]);
export const panCount = computed(() => pans.value.filter(Boolean).length);
const setPan = (k: number, p: Pan | null) => (pans.value = pans.peek().map((v, n) => (n === k ? p : v)));

function cook(k: number, food: string) {
  unlock();
  setPan(k, { food, since: Date.now(), before: 0 });
}
/** The next burner to use: an empty one, or one whose food has burnt. */
export const freeBurner = computed(() => {
  const empty = pans.value.findIndex((p) => !p);
  return empty >= 0 ? empty : pans.value.findIndex((p) => p?.burnt);
});
export const cookNext = (food: string) => void (freeBurner.peek() >= 0 && cook(freeBurner.peek(), food));
export const recook = (k: number) => {
  const p = pans.peek()[k];
  if (p) cook(k, p.food);
};
export const togglePan = (k: number) => {
  const p = pans.peek()[k];
  unlock();
  if (p) setPan(k, p.since === null ? resume(p) : pause(p));
};
export const takeOff = (k: number) => setPan(k, null);

export type PanStage = "raw" | "cooked" | "burnt";
export function panView(p: Pan, at: number) {
  const food = FOODS.find((f) => f.id === p.food) ?? FOODS[0];
  const sec = Math.min(food.burnt, elapsed(p, at));
  const stage: PanStage = sec >= food.burnt ? "burnt" : food.cooked !== null && sec >= food.cooked ? "cooked" : "raw";
  return { food, sec, stage, left: food.burnt - sec, toCook: food.cooked === null ? null : Math.max(0, food.cooked - sec) };
}

// Runs more often than once a second so alerts land on time.
const heard = new Map<number, number>();
setInterval(() => {
  const mute = settings.peek()?.mute;
  pans.peek().forEach((p, k) => {
    if (!p || p.burnt || p.since === null) return void heard.delete(k);
    const v = panView(p, Date.now());
    const sec = Math.floor(v.sec);
    const last = heard.get(k);
    heard.set(k, sec);
    if (v.stage === "burnt") {
      setPan(k, { ...pause(p), burnt: true });
      if (!mute) womp();
      return;
    }
    if (last === undefined || last === sec || mute) return;
    const { cooked } = v.food;
    if (cooked !== null && last < cooked && sec >= cooked) return ding();
    if (cooked !== null && v.stage !== "cooked") return;
    const left = Math.ceil(v.left);
    if (left <= 5) beep(2);
    else if (left <= 15 || left % 3 === 0) beep();
  });
}, 200);

export const watch = stored<Clock>("stopwatch", { since: null, before: 0 });
export const watchForm = stored("stopwatchForm", { event: "", other: "", crew: 1, notes: "" });
export const watchSeconds = computed(() => elapsed(watch.value, now.value));
export const toggleWatch = () => (watch.value = watch.peek().since === null ? resume(watch.peek()) : pause(watch.peek()));
export const resetWatch = () => (watch.value = { since: null, before: 0 });
