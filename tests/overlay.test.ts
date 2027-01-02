/** Shared timers, the Gold Rush notices, and how the overlay program finds the companion. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanOverlay, DEFAULT_OVERLAY, rushNotice } from "../shared/overlay.ts";
import { changeTimers, elapsed, freeBurner, NO_TIMERS, panView, TimerError, type Timers } from "../shared/timers.ts";
// @ts-expect-error plain JavaScript, so the overlay runs without a build
import { address, check } from "../overlay/connect.mjs";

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
  assert.deepEqual(cleanOverlay(undefined), DEFAULT_OVERLAY);
  assert.deepEqual(cleanOverlay({ slim: "yes", blocks: ["pins", "nothing", "money"] }), { slim: false, blocks: ["money", "pins"] });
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
