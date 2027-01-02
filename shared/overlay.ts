/** What the overlay can show, where, its presets and hotkeys, and when it speaks up about Gold Rush. */
import { clockTime, goldRushWindows } from "./time.ts";
import type { CalendarEvent } from "./types.ts";

export const BLOCKS = [
  { id: "money", name: "Money and session", about: "Gold, doubloons, ancient coins, time played and last sync" },
  { id: "rush", name: "Gold Rush", about: "The countdown, and a notice before, at the start and near the end" },
  { id: "cooking", name: "Cooking", about: "Only while something is cooking" },
  { id: "watch", name: "Stopwatch", about: "Only while it has time on it" },
  { id: "event", name: "Event", about: "The event that ends first, or the next one" },
  { id: "pins", name: "Closest pins", about: "The two pinned commendations nearest to done" },
  { id: "level", name: "Next level", about: "The trading company closest to its next level" },
  { id: "goals", name: "Goals", about: "Your goals, ticked off as you finish them" },
  { id: "unlocks", name: "Finished this session", about: "Commendations you completed since you started" },
  { id: "hourglass", name: "Hourglass", about: "Battles won and lost this session, and your win rate" },
] as const;
export type BlockId = (typeof BLOCKS)[number]["id"];

/** Where blocks snap to. The first letter is top, middle or bottom, the second left, center or right. */
export const SPOTS = [
  { id: "tl", name: "Top left" },
  { id: "tc", name: "Top middle" },
  { id: "tr", name: "Top right" },
  { id: "ml", name: "Middle left" },
  { id: "mr", name: "Middle right" },
  { id: "bl", name: "Bottom left" },
  { id: "bc", name: "Bottom middle" },
  { id: "br", name: "Bottom right" },
] as const;
export type Spot = (typeof SPOTS)[number]["id"];
export type Places = Record<Spot, BlockId[]>;
/** The blocks for the spots that are named, and none in the others. */
export const places = (at: Partial<Places>): Places => Object.fromEntries(SPOTS.map((s) => [s.id, at[s.id] ?? []])) as Places;
export interface Point { x: number; y: number }

/** The overlay program registers these with the system. overlay/keys.mjs has its own copy, because it runs without a build. */
export const HOTKEYS = [
  { id: "edit", does: "Customize the overlay", key: "Ctrl+Alt+M" },
  { id: "show", does: "Show or hide it", key: "Ctrl+Alt+O" },
  { id: "slim", does: "Full or one line", key: "Ctrl+Alt+L" },
  { id: "next", does: "Switch to the next preset", key: "Ctrl+Alt+N" },
  { id: "cross", does: "Crosshair on or off", key: "Ctrl+Alt+C" },
  { id: "session", does: "Start a session, or press twice to end it", key: "Ctrl+Alt+E" },
  { id: "watch", does: "Start or stop the stopwatch", key: "Ctrl+Alt+S" },
  { id: "off", does: "Take off the pan closest to burning", key: "Ctrl+Alt+X" },
  { id: "cook1", does: "Cook fish", key: "Ctrl+Alt+1" },
  { id: "cook2", does: "Cook trophy fish", key: "Ctrl+Alt+2" },
  { id: "cook3", does: "Cook animal meat", key: "Ctrl+Alt+3" },
  { id: "cook4", does: "Cook kraken or megalodon", key: "Ctrl+Alt+4" },
  { id: "cook5", does: "Cook merfruit", key: "Ctrl+Alt+5" },
  { id: "cook6", does: "Cook fruit or bait", key: "Ctrl+Alt+6" },
] as const;
export type HotkeyId = (typeof HOTKEYS)[number]["id"];
/** What each hotkey is. Empty when it is turned off. */
export type Hotkeys = Record<HotkeyId, string>;

const NAMED: Record<string, string> = { ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", PageUp: "PageUp", PageDown: "PageDown", Home: "Home", End: "End", Insert: "Insert", Space: "Space" };
/** The hotkey pressed, such as "Ctrl+Alt+M", or "" while only Ctrl, Alt or Shift is down. Goes by the key's place, not its letter. */
export function hotkeyOf(e: { code: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean }): string {
  const key = /^(?:Key|Digit)(.)$/.exec(e.code)?.[1] ?? /^F\d{1,2}$/.exec(e.code)?.[0] ?? e.code.replace(/^Numpad(\d)$/, "Num$1").match(/^Num\d$/)?.[0] ?? NAMED[e.code] ?? "";
  return key && [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", key].filter(Boolean).join("+");
}
const HOTKEY = /^(?:(?:Ctrl\+(?:Alt\+)?|Alt\+)(?:Shift\+)?(?:[A-Z\d]|F(?:[1-9]|1\d|2[0-4])|Num\d|Up|Down|Left|Right|PageUp|PageDown|Home|End|Insert|Space)|(?:Shift\+)?F(?:[1-9]|1\d|2[0-4]))$/;
/** Without Ctrl or Alt, only F keys: the game needs the rest. Alt+F4 stays with the system. */
export const usableHotkey = (key: string) => HOTKEY.test(key) && key !== "Alt+F4";

/** A crosshair in the middle of the screen. The second half of the styles fit the game. */
export const CROSSES = [
  { id: "cross", name: "Cross" },
  { id: "aimed", name: "Cross and dot" },
  { id: "dot", name: "Dot" },
  { id: "circle", name: "Circle" },
  { id: "compass", name: "Compass rose" },
  { id: "wheel", name: "Ship's wheel" },
  { id: "cutlasses", name: "Cutlasses" },
  { id: "skull", name: "Skull" },
] as const;
export type CrossStyle = (typeof CROSSES)[number]["id"];
export interface Cross { on: boolean; style: CrossStyle; /** Pixels. */ size: number; /** Percent. */ solid: number; /** Such as "#e8c15a". */ color: string; /** Pixels right of the middle, and below it. */ x: number; y: number }
export const CROSS_LIMITS = { size: [8, 160], solid: [10, 100], off: [-300, 300] } as const;
export const CROSS_COLORS = [
  { color: "#ffffff", name: "White" },
  { color: "#e8c15a", name: "Gold" },
  { color: "#5fe0a0", name: "Ghost green" },
  { color: "#4fd2e6", name: "Sea blue" },
  { color: "#ff5a4f", name: "Flame red" },
  { color: "#ff7ad9", name: "Pink" },
] as const;

/** What shows where, and how it looks. */
export interface Look {
  slim: boolean;
  /** The blocks in each spot, from top to bottom. */
  at: Places;
  /** Pixels a whole spot is moved right and down. */
  shift: Partial<Record<Spot, Point>>;
  /**
   * Blocks with a place of their own instead of a spot. In percent of the room there is: 0 is against the left or top edge and
   * 100 against the right or bottom one, so a block stays on the screen whatever the screen's size.
   */
  free: Partial<Record<BlockId, Point>>;
  /** Percent. */
  size: number;
  /** How solid the background is, in percent. */
  solid: number;
  /** The same for single blocks that don't follow `solid`. */
  own: Partial<Record<BlockId, number>>;
  cross: Cross;
  /** Pixels between the blocks and the edge of the screen. */
  gap: number;
}
/** Adventure and Hourglass are always there. The player's own are numbered. `key` switches to it, and is empty without one. */
export interface Preset extends Look { id: string; name: string; key: string }
export const MOST_PRESETS = 5;
/** The screen the overlay was last on. `w` and `h` are in real pixels, `scale` is the system's display scaling in percent. */
export interface ScreenSize { w: number; h: number; scale: number }
export interface OverlaySettings { use: string; presets: Preset[]; keys: Hotkeys; screen: ScreenSize | null }
export const LIMITS = { size: [70, 150], solid: [0, 100], gap: [0, 120] } as const;
export const SHIFT = [-600, 600] as const;
const PLAIN = { slim: false, size: 100, solid: 85, gap: 20, own: {}, shift: {}, free: {}, cross: { on: false, style: "cross" as const, size: 24, solid: 90, color: "#ffffff", x: 0, y: 0 } };
const BUILT_IN: Preset[] = [
  { id: "adventure", name: "Adventure", key: "Ctrl+Shift+1", ...PLAIN, at: places({ tr: ["money", "rush", "cooking", "watch", "event", "pins", "unlocks"] }) },
  { id: "hourglass", name: "Hourglass", key: "Ctrl+Shift+2", ...PLAIN, at: places({ tr: ["hourglass", "cooking"] }) },
];
export const isOwn = (id: string) => !BUILT_IN.some((b) => b.id === id);
/** How a preset started. The player's own go back to what Adventure started with. */
export function firstLook(id: string): Look {
  const { id: _id, name: _name, key: _key, ...look } = BUILT_IN.find((b) => b.id === id) ?? BUILT_IN[0];
  return look;
}
export const DEFAULT_OVERLAY: OverlaySettings = {
  use: "adventure",
  presets: BUILT_IN,
  keys: Object.fromEntries(HOTKEYS.map((k) => [k.id, k.key])) as Hotkeys,
  screen: null,
};

/** Fine enough for a single pixel on any screen. */
const hundredth = (v: number) => Math.round(v * 100) / 100;
/** Each known block once: where it was put by hand, or else in the first spot that names it. */
function cleanPlaces(at: any, free: any): Pick<Look, "at" | "free"> {
  const left = new Set<unknown>(BLOCKS.map((b) => b.id));
  const put = BLOCKS.filter((b) => Number.isFinite(free?.[b.id]?.x) && Number.isFinite(free[b.id].y) && left.delete(b.id));
  return {
    free: Object.fromEntries(put.map((b) => [b.id, { x: hundredth(Math.min(100, Math.max(0, free[b.id].x))), y: hundredth(Math.min(100, Math.max(0, free[b.id].y))) }])),
    at: places(Object.fromEntries(SPOTS.map((s) => [s.id, Array.isArray(at[s.id]) ? at[s.id].filter((b: unknown) => left.delete(b)) : []]))),
  };
}

const between = (v: any, [low, high]: readonly [number, number], or: number) => (Number.isFinite(v) ? Math.round(Math.min(high, Math.max(low, v))) : or);
const cleanCross = (v: any, d: Cross): Cross => ({
  on: typeof v?.on === "boolean" ? v.on : d.on,
  style: CROSSES.find((c) => c.id === v?.style)?.id ?? d.style,
  size: Math.round(between(v?.size, CROSS_LIMITS.size, d.size) / 2) * 2, // an even size has its middle between pixels, as a screen does
  solid: between(v?.solid, CROSS_LIMITS.solid, d.solid),
  color: /^#[\da-f]{6}$/i.test(v?.color) ? v.color.toLowerCase() : d.color,
  x: between(v?.x, CROSS_LIMITS.off, d.x),
  y: between(v?.y, CROSS_LIMITS.off, d.y),
});
function cleanLook(v: any, d: Look): Look {
  const within = (k: keyof typeof LIMITS) => between(v?.[k], LIMITS[k], d[k]);
  // Before there were corners, "blocks" listed what was on, and session was a block of its own.
  const had = (b: string) => v.blocks.includes(b) || (b === "money" && v.blocks.includes("session"));
  const old = Array.isArray(v?.blocks) && !OLD_BLOCKS.every(had) ? { tr: OLD_BLOCKS.filter(had) } : null;
  return {
    slim: typeof v?.slim === "boolean" ? v.slim : d.slim,
    ...cleanPlaces(v?.at && typeof v.at === "object" ? v.at : (old ?? d.at), v?.free),
    shift: Object.fromEntries(
      SPOTS.map((s) => [s.id, { x: between(v?.shift?.[s.id]?.x, SHIFT, 0), y: between(v?.shift?.[s.id]?.y, SHIFT, 0) }] as const).filter(([, p]) => p.x || p.y),
    ),
    size: within("size"),
    solid: within("solid"),
    gap: within("gap"),
    own: Object.fromEntries(BLOCKS.filter((b) => Number.isFinite(v?.own?.[b.id])).map((b) => [b.id, between(v.own[b.id], LIMITS.solid, d.solid)])),
    cross: cleanCross(v?.cross, d.cross),
  };
}
const OLD_BLOCKS = ["money", "rush", "cooking", "watch", "event", "pins"];
const cleanName = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 24).trim() : "");

function cleanScreen(v: any): ScreenSize | null {
  const ok = [v?.w, v?.h].every((n) => Number.isFinite(n) && n >= 400 && n <= 20_000) && Number.isFinite(v.scale) && v.scale >= 50 && v.scale <= 500;
  return ok ? { w: Math.round(v.w), h: Math.round(v.h), scale: Math.round(v.scale) } : null;
}
/** Keeps what is usable and fills in the rest. */
export function cleanOverlay(v: any): OverlaySettings {
  const given: any[] = Array.isArray(v?.presets) ? v.presets.filter((s: any) => s && typeof s === "object") : [];
  // One action for each hotkey. A later one that wants the same keys is turned off.
  const used = new Set<string>();
  const hotkey = (want: unknown, or: string) => {
    const key = typeof want === "string" && (want === "" || usableHotkey(want)) ? want : or;
    if (!key || used.has(key)) return "";
    used.add(key);
    return key;
  };
  const keys = Object.fromEntries(HOTKEYS.map(({ id, key }) => [id, hotkey(v?.keys?.[id], key)])) as Hotkeys;
  const presets = BUILT_IN.map((b) => {
    // Before there were presets, the only look was the settings themselves.
    const from = given.find((s) => s.id === b.id) ?? (b.id === "adventure" && !given.length ? v : null);
    return { id: b.id, name: b.name, key: hotkey(from?.key, b.key), ...cleanLook(from, firstLook(b.id)) };
  });
  for (let k = 1; k <= MOST_PRESETS; k++) {
    const own = given.find((s) => s.id === String(k));
    if (own) presets.push({ id: own.id, name: cleanName(own.name) || `Preset ${k}`, key: hotkey(own.key, `Ctrl+Shift+${k + BUILT_IN.length}`), ...cleanLook(own, firstLook(own.id)) });
  }
  return { use: presets.some((s) => s.id === v?.use) ? v.use : "adventure", presets, keys, screen: cleanScreen(v?.screen) };
}

export const inUse = (s: OverlaySettings) => s.presets.find((x) => x.id === s.use) ?? s.presets[0];
/** One step at a time, so changes made in two places don't undo each other. */
export interface OverlayChange {
  use?: string;
  /** Changes one preset. */
  preset?: Partial<Preset> & { id: string };
  /** Copies the preset in use, or the one named in `from`, to a new one with this name, and switches to it. */
  add?: string;
  from?: string;
  remove?: string;
  keys?: Hotkeys;
  /** All of them at once, from the editor. */
  presets?: Preset[];
  screen?: ScreenSize;
}
export function changeOverlay(s: OverlaySettings, c: OverlayChange): OverlaySettings {
  let { use, presets } = s;
  if (Array.isArray(c.presets)) presets = cleanOverlay({ ...s, presets: c.presets }).presets;
  if (c.preset && typeof c.preset === "object") presets = presets.map((x) => (x.id === c.preset!.id ? { ...x, ...c.preset } : x));
  if (typeof c.remove === "string" && isOwn(c.remove)) presets = presets.filter((x) => x.id !== c.remove);
  if (typeof c.use === "string" && presets.some((x) => x.id === c.use)) use = c.use;
  if (typeof c.add === "string") {
    const id = Array.from({ length: MOST_PRESETS }, (_, k) => String(k + 1)).find((n) => !presets.some((x) => x.id === n));
    if (id) {
      const { key: _key, ...copy } = presets.find((x) => x.id === c.from) ?? inUse({ ...s, use, presets });
      presets = [...presets, { ...copy, id, name: c.add } as Preset]; // without a hotkey it gets the usual one for its number
      use = id;
    }
  }
  return cleanOverlay({ use, presets, keys: c.keys ?? s.keys, screen: c.screen ?? s.screen });
}
export const nextPreset = (s: OverlaySettings) => s.presets[(s.presets.findIndex((x) => x.id === s.use) + 1) % s.presets.length];

/** Every hotkey, the ones of the presets as well. Those have "use-" before the preset's id. */
export const allKeys = (s: OverlaySettings) => [...HOTKEYS.map(({ id, does }) => ({ id: id as string, does: does as string, key: s.keys[id] })), ...s.presets.map((p) => ({ id: `use-${p.id}`, does: `Switch to ${p.name}`, key: p.key }))];
export const withKey = (s: OverlaySettings, id: string, key: string): OverlayChange => (id.startsWith("use-") ? { preset: { id: id.slice(4), key } } : { keys: { ...s.keys, [id]: key } });
/** Why an action can't have this hotkey, or "". */
export function keyProblem(s: OverlaySettings, id: string, key: string): string {
  if (!key) return id === "edit" ? "This one can't be off, or you couldn't get back here." : "";
  if (key === "Alt+F4") return "Alt+F4 closes the game. Pick another.";
  if (!usableHotkey(key)) return "Add Ctrl or Alt, so the game keeps its own keys.";
  const other = allKeys(s).find((k) => k.id !== id && k.key === key);
  return other ? `${key} is already used for: ${other.does}.` : "";
}

type Placed = Pick<Look, "at" | "free">;
export const spotOf = (at: Places, block: BlockId): Spot | null => SPOTS.find((c) => at[c.id].includes(block))?.id ?? null;
export const isShown = (look: Placed, block: BlockId) => !!look.free[block] || !!spotOf(look.at, block);
/** Moves a block to a place in a spot, at its end when none is given, or to a point of its own. With neither it is hidden. */
export function placeBlock(look: Placed, block: BlockId, to: Spot | Point | null, index = Infinity): Placed {
  const at = places(Object.fromEntries(SPOTS.map((c) => [c.id, look.at[c.id].filter((b) => b !== block)])));
  const free = { ...look.free };
  delete free[block];
  if (typeof to === "string") at[to].splice(index, 0, block);
  else if (to) free[block] = to;
  return { at, free };
}
/** The spot for a pointer at this part of the screen, both from 0 to 1. The middle is for the crosshair, so there the nearest side counts. */
export function nearestSpot(x: number, y: number): Spot {
  const row = y < 1 / 3 ? "t" : y < 2 / 3 ? "m" : "b";
  const column = x < 1 / 3 ? "l" : x < 2 / 3 ? "c" : "r";
  return (row === "m" && column === "c" ? (x < 0.5 ? "ml" : "mr") : row + column) as Spot;
}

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
