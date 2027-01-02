/** Cooking burners and the event stopwatch. The server keeps them, so every device and the overlay show the same ones. */
import { FOODS } from "./facts.ts";

/** Time that can be paused: what was counted before, plus what has run since `since`. */
export interface Clock { since: number | null; before: number }
/** `by` is the page or overlay that started it, which is the one that sounds its alerts. */
export interface Pan extends Clock { food: string; by: string }
export interface Watch extends Clock { event: string; crew: number }
export interface Timers { pans: (Pan | null)[]; watch: Watch }

export type TimerAction =
  | { do: "cook"; food: string; by: string; k?: number }
  | { do: "pause"; k: number }
  /** Without `k`, the pan closest to burning. */
  | { do: "off"; k?: number }
  | { do: "watch" }
  | { do: "reset" }
  | { do: "event"; event?: string; crew?: number };

export class TimerError extends Error {}

export const NO_TIMERS: Timers = { pans: [null, null, null, null], watch: { since: null, before: 0, event: "", crew: 1 } };

export const elapsed = (c: Clock, at: number) => (c.before + (c.since === null ? 0 : Math.max(0, at - c.since))) / 1000;
const flip = <T extends Clock>(c: T, at: number): T => (c.since === null ? { ...c, since: at } : { ...c, before: elapsed(c, at) * 1000, since: null });

export type PanStage = "raw" | "cooked" | "burnt";
export function panView(p: Pan, at: number) {
  const food = FOODS.find((f) => f.id === p.food) ?? FOODS[0];
  const sec = Math.min(food.burnt, elapsed(p, at));
  const stage: PanStage = sec >= food.burnt ? "burnt" : food.cooked !== null && sec >= food.cooked ? "cooked" : "raw";
  return { food, sec, stage, left: food.burnt - sec, toCook: food.cooked === null ? null : Math.max(0, food.cooked - sec) };
}

/** The next burner to use: an empty one, or one whose food has burnt. -1 when all are busy. */
export function freeBurner(pans: Timers["pans"], at: number) {
  const empty = pans.findIndex((p) => !p);
  return empty >= 0 ? empty : pans.findIndex((p) => p && panView(p, at).stage === "burnt");
}

/** The timers after one action, or a TimerError that says why it can't be done. */
export function changeTimers(t: Timers, a: any, at: number): Timers {
  const put = (k: number, p: Pan | null): Timers => ({ ...t, pans: t.pans.map((v, n) => (n === k ? p : v)) });
  const used = (k: unknown) => {
    const p = Number.isInteger(k) ? t.pans[k as number] : null;
    if (!p) throw new TimerError("That burner is empty.");
    return p;
  };
  switch (a?.do) {
    case "cook": {
      if (!FOODS.some((f) => f.id === a.food)) throw new TimerError("That food isn't known.");
      const k = Number.isInteger(a.k) && a.k >= 0 && a.k < t.pans.length ? a.k : freeBurner(t.pans, at);
      if (k < 0) throw new TimerError("Every burner is in use.");
      return put(k, { food: a.food, by: String(a.by ?? "").slice(0, 40), since: at, before: 0 });
    }
    case "pause":
      return put(a.k, flip(used(a.k), at));
    case "off": {
      if (a.k !== undefined) return put(a.k, (used(a.k), null));
      const next = t.pans.flatMap((p, k) => (p ? [{ k, left: panView(p, at).left }] : [])).sort((x, y) => x.left - y.left)[0];
      if (!next) throw new TimerError("Nothing is cooking.");
      return put(next.k, null);
    }
    case "watch":
      return { ...t, watch: flip(t.watch, at) };
    case "reset":
      return { ...t, watch: { ...t.watch, since: null, before: 0 } };
    case "event": {
      const event = typeof a.event === "string" ? a.event.slice(0, 120) : t.watch.event;
      const crew = [1, 2, 3, 4].includes(a.crew) ? a.crew : t.watch.crew;
      return { ...t, watch: { ...t.watch, event, crew } };
    }
  }
  throw new TimerError("That isn't something the timers can do.");
}
