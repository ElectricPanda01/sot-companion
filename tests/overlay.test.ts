/** Shared timers, the Gold Rush notices, and how the overlay program finds the companion. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { allKeys, changeOverlay, cleanOverlay, DEFAULT_OVERLAY, firstLook, hotkeyOf, HOTKEYS, inUse, isShown, keyProblem, MOST_PRESETS, nearestSpot, nextPreset, placeBlock, places, rushNotice, spotOf, usableHotkey, withKey } from "../shared/overlay.ts";
import { changeTimers, elapsed, freeBurner, NO_TIMERS, panView, TimerError, type Timers } from "../shared/timers.ts";
// @ts-expect-error plain JavaScript, so the overlay runs without a build
import { address, check } from "../overlay/connect.mjs";
// @ts-expect-error plain JavaScript, so the overlay runs without a build
import { accelerator, cleanKeys, DEFAULT_KEYS } from "../overlay/keys.mjs";

const S = 1000;
const run = (...steps: [number, object][]) => steps.reduce<Timers>((t, [at, a]) => changeTimers(t, a, at), NO_TIMERS);
const cook = (food: string) => ({ do: "cook", food, by: "me" });

test("food goes on the next free burner, and a burnt one counts as free", () => {
  const full = run([0, cook("trophy")], [0, cook("trophy")], [0, cook("bait")], [0, cook("trophy")]);
  assert.throws(() => changeTimers(full, cook("fish"), 9 * S), TimerError);
  assert.equal(freeBurner(full.pans, 10 * S), 2);
  assert.equal(changeTimers(full, cook("fish"), 10 * S).pans[2]!.food, "fish");
});

test("a pan passes through its stages and a pause holds it", () => {
  const t = run([0, cook("fish")], [30 * S, { do: "pause", k: 0 }], [500 * S, { do: "pause", k: 0 }]);
  const at = (s: number) => panView(t.pans[0]!, s * S);
  assert.deepEqual([at(505).stage, at(505).toCook], ["raw", 5]);
  assert.deepEqual([at(510).stage, at(510).left], ["cooked", 40]);
  assert.deepEqual([at(550).stage, at(9999).left], ["burnt", 0]);
});

test("taking off without a burner picks the pan closest to burning", () => {
  const t = run([0, cook("monster")], [0, cook("fish")], [5 * S, { do: "off" }]);
  assert.deepEqual(t.pans.map((p) => p?.food), ["monster", undefined, undefined, undefined]);
  assert.throws(() => changeTimers(NO_TIMERS, { do: "off" }, 0), TimerError);
});

test("the stopwatch stops, goes on, and keeps its event when reset", () => {
  const t = run([0, { do: "event", event: "Fort of Fortune", crew: 2 }], [0, { do: "watch" }], [60 * S, { do: "watch" }], [100 * S, { do: "watch" }]);
  assert.equal(elapsed(t.watch, 130 * S), 90);
  assert.deepEqual(changeTimers(t, { do: "reset" }, 0).watch, { since: null, before: 0, event: "Fort of Fortune", crew: 2 });
});

test("nonsense never reaches the timers", () => {
  for (const a of [null, {}, { do: "cook", food: "boot" }, { do: "pause", k: 9 }, { do: "pause", k: "__proto__" }, { do: "off", k: -1 }]) assert.throws(() => changeTimers(NO_TIMERS, a, 0), TimerError);
  assert.equal(changeTimers(NO_TIMERS, { do: "event", crew: 77 }, 0).watch.crew, 1);
});

test("Gold Rush speaks up before, at the start and near the end, once each", () => {
  const at = (t: string) => Date.parse(`2027-02-01T${t}Z`);
  const title = (t: string, events: any[] = []) => rushNotice(at(t) - S, at(t), events, "utc")?.title;
  assert.equal(title("16:50:00"), "Gold Rush in 10 Minutes");
  assert.equal(title("17:00:00"), "Gold Rush Is On");
  assert.equal(title("17:50:00"), "10 Minutes of Gold Rush Left");
  for (const t of ["16:49:59", "16:50:01", "17:00:01", "17:30:00", "18:00:00"]) assert.equal(title(t), undefined, t);
  assert.equal(title("17:00:00", [{ title: "Gold & Glory", start: "2027-01-31T10:00:00Z", end: "2027-02-04T10:00:00Z" }]), undefined, "off during Gold & Glory");
  assert.equal(rushNotice(at("15:00:00"), at("17:30:00"), []), null, "nothing old after the computer wakes up");
  assert.match(rushNotice(at("15:00:00"), at("17:00:20"), [], "utc")!.text, /6:00/);
});

test("overlay settings keep what is usable", () => {
  const s = inUse(cleanOverlay({ slim: "yes", size: 9999, solid: "x", gap: -5, own: { pins: 400, rush: "x", evil: 5 }, cross: { on: true, style: "evil", size: 33, solid: 1, color: "red;}", x: 5000, y: -3.4 }, at: { tl: ["pins", "nothing", "pins", "level"], mr: ["pins", "goals"], middle: ["rush"] }, free: { level: { x: -4, y: 33.333 }, rush: { x: "a", y: 1 }, evil: { x: 1, y: 1 } }, shift: { mr: { x: 5000, y: "x" }, tl: { x: 0, y: 0 }, evil: { x: 1, y: 1 } } }));
  assert.deepEqual([s.slim, s.size, s.solid, s.gap], [false, 150, 85, 0]);
  assert.deepEqual(s.at, places({ tl: ["pins"], mr: ["goals"] }), "each block once, in a real spot");
  assert.deepEqual(s.free, { level: { x: 0, y: 33.33 } }, "never off the screen");
  assert.deepEqual(s.shift, { mr: { x: 600, y: 0 } });
  assert.deepEqual(s.own, { pins: 100 });
  assert.deepEqual(s.cross, { on: true, style: "cross", size: 34, solid: 10, color: "#ffffff", x: 300, y: -3 });
  for (const bad of [null, 5, [], { at: null }, { at: [] }, { keys: 7 }, { screen: { w: 1, h: "x" } }, { presets: 5 }, { presets: [null, 3, {}] }, { presets: [{ id: "adventure", at: 4, own: 3, cross: 2, free: 1, shift: "x", key: 4 }] }]) assert.deepEqual(cleanOverlay(bad).presets.map((x) => x.id), ["adventure", "hourglass"]);
});

test("settings from before there were spots keep the same blocks", () => {
  assert.deepEqual(inUse(cleanOverlay({ slim: true, blocks: ["rush", "session"] })).at, places({ tr: ["money", "rush"] }));
  assert.deepEqual(inUse(cleanOverlay({ blocks: [] })).at.tr, []);
  assert.deepEqual(cleanOverlay({ slim: false, blocks: ["money", "session", "rush", "cooking", "watch", "event", "pins"] }), DEFAULT_OVERLAY);
});

test("blocks move between spots, to places of their own, and out of sight", () => {
  const first = firstLook("adventure");
  const { at } = first;
  assert.deepEqual(placeBlock(first, "money", "mr"), { at: { ...at, mr: ["money"], tr: at.tr.slice(1) }, free: {} });
  assert.deepEqual(placeBlock(first, "pins", "tr", 0).at.tr.slice(0, 2), ["pins", "money"]);
  const own = placeBlock(first, "rush", { x: 40, y: 60 });
  assert.deepEqual([own.free, spotOf(own.at, "rush"), isShown(own, "rush")], [{ rush: { x: 40, y: 60 } }, null, true]);
  assert.deepEqual(placeBlock(own, "rush", "bc"), { at: { ...at, tr: at.tr.filter((b) => b !== "rush"), bc: ["rush"] }, free: {} });
  assert.equal(isShown(placeBlock(own, "rush", null), "rush"), false);
  assert.deepEqual([at.tr.length, first.free], [7, {}], "the original is left alone");
});

test("the nearest spot is one of eight, and never the middle, where the crosshair is", () => {
  const row = (y: number) => [0.1, 0.45, 0.55, 0.9].map((x) => nearestSpot(x, y));
  assert.deepEqual([row(0.1), row(0.5), row(0.9)], [["tl", "tc", "tc", "tr"], ["ml", "ml", "mr", "mr"], ["bl", "bc", "bc", "br"]]);
  assert.deepEqual([nearestSpot(0, 0), nearestSpot(1, 1)], ["tl", "br"]);
});

test("each preset keeps its own look, next to Adventure and Hourglass", () => {
  let s = changeOverlay(DEFAULT_OVERLAY, { preset: { id: "adventure", size: 120, own: { rush: 20 } } });
  s = changeOverlay(s, { add: "  Fishing \n trip  " });
  assert.deepEqual([s.use, inUse(s).name, inUse(s).size, inUse(s).own, inUse(s).key], ["1", "Fishing trip", 120, { rush: 20 }, "Ctrl+Shift+3"]);
  s = changeOverlay(s, { preset: { id: "1", size: 90, name: "Calm" } });
  assert.deepEqual(s.presets.map((x) => [x.name, x.size]), [["Adventure", 120], ["Hourglass", 100], ["Calm", 90]]);
  assert.deepEqual([nextPreset(s).id, nextPreset(changeOverlay(s, { use: "adventure" })).id], ["adventure", "hourglass"]);
  assert.deepEqual(inUse(changeOverlay(s, { add: "Copy", from: "hourglass" })).at, firstLook("hourglass").at);
  for (let k = 0; k < 9; k++) s = changeOverlay(s, { add: "" });
  assert.deepEqual([s.presets.length, s.presets.at(-1)!.name, s.presets.at(-1)!.key], [2 + MOST_PRESETS, "Preset 5", "Ctrl+Shift+7"]);
  s = changeOverlay(s, { remove: "5" });
  assert.deepEqual([s.use, s.presets.length], ["adventure", 6], "one in use that is deleted leaves Adventure");
  assert.equal(changeOverlay(s, { add: "New" }).use, "5", "its place is free again");
  assert.deepEqual(changeOverlay(s, { remove: "hourglass", use: "nothing", preset: { id: "hourglass", name: "Mine" } }), s, "the first two can't be deleted or renamed");
  assert.deepEqual(cleanOverlay(JSON.parse(JSON.stringify(s))), s, "what is stored reads back the same");
  const all = changeOverlay(DEFAULT_OVERLAY, { presets: s.presets, use: "2" });
  assert.deepEqual([all.presets, all.use], [s.presets, "2"], "the editor saves them all at once");
  assert.deepEqual(changeOverlay(s, { presets: [] }).presets.map((p) => p.id), ["adventure", "hourglass"]);
});

test("presets have hotkeys of their own, which no other action can share", () => {
  const s = changeOverlay(DEFAULT_OVERLAY, withKey(DEFAULT_OVERLAY, "use-hourglass", "F9"));
  assert.equal(allKeys(s).find((k) => k.id === "use-hourglass")!.key, "F9");
  assert.match(keyProblem(s, "show", "F9"), /already used for: Switch to Hourglass/);
  assert.match(keyProblem(s, "use-adventure", "Ctrl+Alt+M"), /already used/);
  assert.match(keyProblem(s, "show", "H"), /Ctrl or Alt/);
  assert.match(keyProblem(s, "edit", ""), /can't be off/);
  assert.deepEqual([keyProblem(s, "use-hourglass", "F9"), keyProblem(s, "show", ""), keyProblem(s, "show", "F10")], ["", "", ""]);
  const off = changeOverlay(s, withKey(s, "use-adventure", ""));
  assert.equal(off.presets[0].key, "", "stays off");
  assert.equal(changeOverlay(s, { preset: { id: "adventure", key: "Ctrl+Alt+M" } }).presets[0].key, "");
  const sent = cleanKeys({ ...Object.fromEntries(allKeys(s).map((k) => [k.id, k.key])), "use-9": "F10", "use-1": "W" });
  assert.deepEqual([sent["use-hourglass"], sent["use-adventure"], sent["use-1"], sent["use-9"]], ["F9", "Ctrl+Shift+1", "", undefined]);
});

test("hotkeys leave the game its own keys, and two actions never share one", () => {
  const down = (code: string, mods = "") => hotkeyOf({ code, ctrlKey: mods.includes("c"), altKey: mods.includes("a"), shiftKey: mods.includes("s") });
  assert.deepEqual([down("KeyM", "ca"), down("Digit1", "cs"), down("Numpad4", "a"), down("F8"), down("ArrowUp", "c"), down("ControlLeft", "c"), down("Escape", "c")], ["Ctrl+Alt+M", "Ctrl+Shift+1", "Alt+Num4", "F8", "Ctrl+Up", "", ""]);
  for (const key of ["Ctrl+Alt+M", "Alt+Num4", "F8", "Shift+F1", "Ctrl+Space"]) assert.ok(usableHotkey(key) && accelerator(key), key);
  for (const key of ["M", "Shift+M", "Space", "Alt+F4", "F25", "Ctrl+", "Alt+Ctrl+M", "Ctrl+Alt+MM", "", null, "Super+L"]) assert.ok(!usableHotkey(key as string) && !accelerator(key), String(key));
  assert.equal(accelerator("Ctrl+Alt+Num1"), "Control+Alt+num1");
  const keys = cleanOverlay({ keys: { show: "F8", slim: "F8", watch: "", off: "W", evil: "F9" } }).keys;
  assert.deepEqual([keys.show, keys.slim, keys.watch, keys.off, "evil" in keys], ["F8", "", "", "Ctrl+Alt+X", false]);
});

test("the overlay program starts with the same hotkeys as the companion", () => {
  assert.deepEqual(DEFAULT_KEYS, Object.fromEntries(HOTKEYS.map((k) => [k.id, k.key])));
  assert.deepEqual(cleanKeys(undefined), DEFAULT_KEYS);
  const keys = cleanKeys({ show: "F8", slim: "W", watch: "", evil: "F9" });
  assert.deepEqual([keys.show, keys.slim, keys.watch, keys.evil], ["F8", "", "", undefined]);
});

test("the overlay finds a companion, or says what is wrong", async () => {
  assert.equal(address(" nas:5070 "), "http://nas:5070");
  assert.equal(address("https://ship.example/#/timers"), "https://ship.example");
  for (const bad of ["", "file:///c:/x", "http://", "javascript:alert(1)"]) assert.equal(address(bad), null, bad);

  const server = (routes: Record<string, [number, unknown]>) => async (url: string) => {
    const [status, body] = routes[new URL(url).pathname] ?? [404, { error: "Not found" }];
    return new Response(JSON.stringify(body), { status });
  };
  const ask = (routes: Record<string, [number, unknown]>, code?: string) => check(server(routes), "http://nas:5070", code);
  assert.deepEqual(await ask({ "/api/timers": [200, { pans: [] }] }), { ok: true });
  assert.equal((await ask({ "/api/timers": [401, { signIn: true }] })).signIn, true);
  assert.equal((await ask({ "/api/login": [401, { error: "Wrong" }] }, "1")).error, "Wrong");
  assert.equal((await ask({ "/api/health": [200, { ok: true }] })).old, true);
  assert.match((await ask({})).error, /no companion/);
  assert.match((await check(async () => { throw new Error(); }, "http://x")).error, /can't be reached/);
});
