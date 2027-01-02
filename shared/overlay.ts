/** What the overlay can show, and when it speaks up about Gold Rush. */
import { clockTime, goldRushWindows } from "./time.ts";
import type { CalendarEvent } from "./types.ts";

export const BLOCKS = [
  { id: "money", name: "Money", about: "Gold, doubloons and ancient coins" },
  { id: "session", name: "Session", about: "Time played, what you earned and gold per hour" },
  { id: "rush", name: "Gold Rush", about: "The countdown, and a notice before, at the start and near the end" },
  { id: "cooking", name: "Cooking", about: "Only while something is cooking" },
  { id: "watch", name: "Stopwatch", about: "Only while it has time on it" },
  { id: "event", name: "Event", about: "The event that ends first, or the next one" },
  { id: "pins", name: "Closest pins", about: "The two pinned commendations nearest to done" },
] as const;
export type BlockId = (typeof BLOCKS)[number]["id"];
export interface OverlaySettings { slim: boolean; blocks: BlockId[] }
export const DEFAULT_OVERLAY: OverlaySettings = { slim: false, blocks: BLOCKS.map((b) => b.id) };

/** Keeps what is usable and fills in the rest. */
export const cleanOverlay = (v: any): OverlaySettings => ({
  slim: typeof v?.slim === "boolean" ? v.slim : DEFAULT_OVERLAY.slim,
  blocks: Array.isArray(v?.blocks) ? DEFAULT_OVERLAY.blocks.filter((b) => v.blocks.includes(b)) : DEFAULT_OVERLAY.blocks,
});

const MINUTE = 60_000;
export interface Notice { title: string; text: string }
/**
 * The Gold Rush notice for a moment that passed between two looks at the clock, or null.
 * One that passed over a minute ago, such as while the computer slept, is left out.
 */
export function rushNotice(before: number, now: number, events: Pick<CalendarEvent, "title" | "start" | "end">[], zone = "local"): Notice | null {
  const passed = (t: number) => before < t && now >= t && now - t < MINUTE;
  for (const w of goldRushWindows(now - MINUTE, now + 11 * MINUTE, events)) {
    if (w.suspendedBy) continue;
    if (passed(w.start - 10 * MINUTE)) return { title: "Gold Rush in 10 Minutes", text: `Hold your loot until ${clockTime(w.start, zone)}` };
    if (passed(w.start)) return { title: "Gold Rush Is On", text: `1.5x gold and reputation until ${clockTime(w.end, zone)}` };
    if (passed(w.end - 10 * MINUTE)) return { title: "10 Minutes of Gold Rush Left", text: `Sell before ${clockTime(w.end, zone)}` };
  }
  return null;
}
