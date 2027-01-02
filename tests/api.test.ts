/** The whole server, on an empty database in a temporary folder. Nothing here uses the network. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { sortCompanies } from "../shared/companies.ts";
import { places } from "../shared/overlay.ts";
import { pirate } from "./pirate.ts";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sot-api-"));
Object.assign(process.env, { DATA_DIR: dir, DB_FILE: path.join(dir, "test.db"), APP_TOKEN: "", OLD_DATA_DIR: "", BROWSER_PATH: process.execPath });
const { app } = await import("../server/app.ts");
const { db } = await import("../server/db.ts");
after(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const call = async (method: string, url: string, body?: unknown, headers: Record<string, string> = {}) => {
  const res = await app.request(`/api${url}`, { method, headers: { "Content-Type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: (await res.json().catch(() => null)) as any, headers: res.headers };
};
const state = async () => (await call("GET", "/state")).body;

test("starts empty and refuses an unusable export", async () => {
  const s = await state();
  assert.equal(s.profile, null);
  assert.equal(s.settings.setupDone, false);
  assert.equal(s.settings.quickAccess, true);
  assert.equal((await call("POST", "/import", { v: 2 })).status, 400);
  assert.equal((await state()).profile, null);
});

test("imports a profile and serves its commendations", async () => {
  assert.equal((await call("POST", "/import?source=Test", pirate())).status, 200);
  const s = await state();
  assert.equal(s.profile.name, "Test Pirate");
  assert.deepEqual(s.totals, { done: 1, total: 4 });
  const items = await call("GET", "/items");
  assert.equal(items.body.length, 5);
  const again = await app.request("/api/items", { headers: { "If-None-Match": items.headers.get("etag")! } });
  assert.equal(again.status, 304);
  assert.equal((await call("GET", "/items/hoarderoftests")).body.name, "Hoarder of Tests");
  assert.equal((await call("GET", "/items/nothing")).status, 404);
});

test("timers are shared, and a refused action changes nothing", async () => {
  const before = Date.now();
  const first = await call("POST", "/timers", { do: "cook", food: "fish", by: "a" });
  assert.equal(first.body.pans[0].food, "fish");
  assert.ok(first.body.pans[0].since >= before && first.body.now >= first.body.pans[0].since, "stamped by the server");
  assert.equal((await call("POST", "/timers", { do: "pause", k: 3 })).status, 400);
  assert.deepEqual((await call("GET", "/timers")).body.pans, first.body.pans);
  await call("POST", "/timers", { do: "off" });
  assert.deepEqual((await call("GET", "/timers")).body.pans, [null, null, null, null]);
});

test("the overlay download leaves out Electron and the sign-in, and only Settings can start it", async () => {
  const zip = Buffer.from(await (await app.request("/api/overlay")).arrayBuffer()).toString("latin1");
  assert.ok(zip.includes("sot-companion-overlay/main.mjs") && zip.includes("sot-companion-overlay/start.cmd"));
  assert.ok(!zip.includes("sot-companion-overlay/node_modules/") && !zip.includes("sot-companion-overlay/profile/"));
  assert.equal((await call("POST", "/overlay/start")).status, 400);
});

test("overlay settings are saved one at a time", async () => {
  const before = (await state()).settings.overlay;
  await call("PATCH", "/settings", { overlay: { preset: { id: "hourglass", at: { mr: ["rush", "money"] } } } });
  await call("PATCH", "/settings", { overlay: { keys: { ...before.keys, show: "F8" } } });
  await call("PATCH", "/settings", { overlay: { screen: { w: 2560, h: 1440, scale: 125 } } });
  const s = await call("PATCH", "/settings", { overlay: { preset: { id: "hourglass", slim: true }, use: "hourglass" } });
  const [adventure, hourglass] = before.presets;
  assert.deepEqual(s.body.overlay, { use: "hourglass", presets: [adventure, { ...hourglass, slim: true, at: places({ mr: ["rush", "money"] }) }], keys: { ...before.keys, show: "F8" }, screen: { w: 2560, h: 1440, scale: 125 } });
});

test("a section missing from a later sync keeps its last copy", async () => {
  const { achievements: _gone, ...rest } = pirate(1500);
  await call("POST", "/import", rest);
  const s = await state();
  assert.equal(s.profile.gold, 1500);
  assert.equal((await call("GET", "/items")).body.length, 5);
});

test("a session measures what changed between syncs", async () => {
  assert.equal((await call("POST", "/sessions")).status, 200);
  assert.equal((await call("POST", "/sessions")).status, 400, "only one at a time");
  const next: any = pirate(4000);
  next.reputation.HuntersCall.Level = 183;
  next.reputation.HuntersCall.Emblems[0].Completed = true;
  await call("POST", "/import", next);
  const live = (await state()).session;
  assert.equal(live.gold, 2500);
  assert.deepEqual(live.levels, [{ company: "hunters-call", gained: 3, level: 183 }]);
  assert.deepEqual(live.unlocks.map((u: any) => u.name), ["One Off"]);

  await call("PATCH", `/sessions/${live.id}`, { notes: "Good wind" });
  await call("POST", `/sessions/${live.id}/end`);
  await call("POST", "/import", pirate(9999));
  const [done] = (await call("GET", "/sessions")).body;
  assert.equal(done.gold, 2500, "later syncs don't change a finished session");
  assert.equal(done.notes, "Good wind");
  assert.equal((await state()).session, null);
});

test("buying things never lowers what a session earned", async () => {
  const sync = (gold: number, lifetime: number, doubloons = 20) => call("POST", "/import", { ...pirate(gold, {}, lifetime), balance: { gold, doubloons, ancientCoins: 3 } });
  await sync(10_000, 100_000);
  await call("POST", "/sessions");
  const live = async () => (await state()).session;
  await sync(13_000, 103_000, 50);
  await sync(4_000, 103_000, 10); // bought something for 9,000 gold and 40 doubloons
  assert.deepEqual([(await live()).gold, (await live()).doubloons, (await live()).spent], [3000, 30, { gold: 9000, doubloons: 40, ancientCoins: 0 }]);
  await sync(5_000, 109_000, 15); // sold 6,000 and bought for 5,000 between the same two syncs
  assert.deepEqual([(await live()).gold, (await live()).doubloons, (await live()).spent.gold], [9000, 35, 14_000]);
  await sync(7_000, 109_000, 15); // a source the game's counter leaves out still counts once it shows in the balance
  assert.equal((await live()).gold, 9000);
  await call("POST", `/sessions/${(await live()).id}/end`);
  const [done] = (await call("GET", "/sessions")).body;
  assert.deepEqual([done.gold, done.spent.gold], [9000, 12_000]);
  await call("DELETE", `/sessions/${done.id}`);
});

test("a session counts Hourglass battles won and lost", async () => {
  const sync = (fought: [number, number], won: [number, number], parts: object = {}) => {
    const p: any = pirate(1000);
    const add = (id: string, v: number) => p.captaincy.Pirate.Alignments[0].Accolades.push({ ProgressId: `${id}:x:0`, Stats: [{ Value: v }] });
    add("a3325f7c-31a5-482d-a9e1-48a35a9bbc12", fought[0]);
    add("4e2440ba-9472-4dfb-8ced-c884c4a6a036", won[0]);
    add("2e160334-b56a-4db6-afcc-9b035e281d32", fought[1]);
    add("156c78bb-d64a-4fda-95fd-79ff052049d0", won[1]);
    return call("POST", "/import", { ...p, ...parts });
  };
  const live = async () => (await state()).session.battles;
  await sync([10, 50], [4, 30]);
  await call("POST", "/sessions");
  assert.deepEqual(await live(), { servants: { battles: 0, wins: 0 }, guardians: { battles: 0, wins: 0 } });
  await sync([10, 53], [4, 32]);
  assert.deepEqual(await live(), { servants: { battles: 0, wins: 0 }, guardians: { battles: 3, wins: 2 } });
  await sync([0, 0], [0, 0], { captaincy: undefined }); // an export with that part missing
  await sync([12, 53], [4, 32]);
  const { id } = (await state()).session;
  await call("POST", `/sessions/${id}/end`);
  await sync([99, 99], [99, 99]);
  const [done] = (await call("GET", "/sessions")).body;
  assert.deepEqual(done.battles, { servants: { battles: 2, wins: 0 }, guardians: { battles: 3, wins: 2 } });
  await call("DELETE", `/sessions/${id}`);

  await sync([0, 0], [0, 0], { captaincy: undefined });
  await call("POST", "/sessions");
  await sync([12, 53], [4, 32]);
  assert.equal((await live()).guardians.battles, 0, "without a count to start from, a lifetime isn't one session");
  await call("DELETE", `/sessions/${(await state()).session.id}`);
});

test("session times can be fixed and restored, but not made impossible", async () => {
  const [s] = (await call("GET", "/sessions")).body;
  const at = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
  assert.equal((await call("PATCH", `/sessions/${s.id}`, { startedAt: at(2), endedAt: at(3) })).status, 400);
  assert.equal((await call("PATCH", `/sessions/${s.id}`, { endedAt: at(-5) })).status, 400);
  await call("PATCH", `/sessions/${s.id}`, { startedAt: at(5), endedAt: at(2) });
  let [now] = (await call("GET", "/sessions")).body;
  assert.ok(Math.abs(now.minutes - 180) < 0.1 && now.edited);
  await call("PATCH", `/sessions/${s.id}`, { undoTimes: true });
  [now] = (await call("GET", "/sessions")).body;
  assert.equal(now.startedAt, s.startedAt);
  assert.equal(now.edited, false);
});

test("media is stored, served and removed with its session", async () => {
  const [s] = (await call("GET", "/sessions")).body;
  const put = (type: string) => app.request(`/api/sessions/${s.id}/media`, { method: "PUT", headers: { "Content-Type": type }, body: new Uint8Array([1, 2, 3]), duplex: "half" } as RequestInit);
  assert.equal((await put("text/html")).status, 415);
  assert.equal((await put("image/png")).status, 200);
  const [{ media }] = (await call("GET", "/sessions")).body;
  const file = path.join(dir, "media", path.basename(media[0].url));
  assert.ok(fs.existsSync(file));
  await call("DELETE", `/sessions/${s.id}`);
  assert.ok(!fs.existsSync(file));
  assert.deepEqual((await call("GET", "/sessions")).body, []);
});

test("companies keep the player's own order", async () => {
  assert.deepEqual((await state()).settings.companyOrder, []);
  await call("PATCH", "/settings", { companyOrder: ["hunters-call", "nonsense", "gold-hoarders", "hunters-call", "servants-of-the-flame"] });
  const { companyOrder } = (await state()).settings;
  assert.deepEqual(companyOrder, ["hunters-call", "gold-hoarders"]);
  const c = (id: string, level: number) => ({ id, level, progress: 0 });
  const list = [c("gold-hoarders", 501), c("merchant-alliance", 40), c("hunters-call", 80)];
  const ids = (order: string[]) => sortCompanies(list, order).map((v) => v.id);
  assert.deepEqual(ids(companyOrder), ["hunters-call", "gold-hoarders", "merchant-alliance"]);
  assert.deepEqual(ids([]), ["merchant-alliance", "hunters-call", "gold-hoarders"]);
  await call("PATCH", "/settings", { companyOrder: [] });
});

test("desktop and phone layouts are saved separately", async () => {
  const before = (await state()).settings.layout;
  const phone = [...before.phone].reverse();
  await call("PATCH", "/settings", { layout: { phone } });
  let now = (await state()).settings.layout;
  assert.deepEqual(now.phone, phone);
  assert.deepEqual(now.desktop, before.desktop);
  const desktop = before.desktop.map((b: any) => (b.id === "notes" ? { ...b, hidden: true } : b));
  await call("PATCH", "/settings", { layout: { desktop } });
  now = (await state()).settings.layout;
  assert.equal(now.desktop.find((b: any) => b.id === "notes").hidden, true);
  assert.deepEqual(now.phone, phone);
});

test("settings ignore unknown or silly values", async () => {
  const s = (await call("PATCH", "/settings", { theme: "nope", syncMinutes: 99999, goldRushZone: "mars", setupDone: "yes", evil: 1 })).body;
  assert.equal(s.theme, "dusk");
  assert.equal(s.syncMinutes, 1440);
  assert.equal(s.goldRushZone, "local");
  assert.equal(s.setupDone, false);
  assert.ok(!("evil" in s));
  assert.equal((await call("PATCH", "/settings", { theme: "day", quickAccess: false })).body.theme, "day");
});

test("goals, notes, pins and event times", async () => {
  assert.equal((await call("POST", "/goals", { text: "  " })).status, 400);
  await call("POST", "/goals", { text: "Sell a Chest" });
  const [goal] = (await state()).goals;
  await call("PATCH", `/goals/${goal.id}`, { done: true });
  assert.equal((await state()).goals[0].done, true);
  await call("DELETE", "/goals/done");
  assert.deepEqual((await state()).goals, []);

  await call("PUT", "/notes", { text: "Remember" });
  assert.equal((await state()).notes, "Remember");

  await call("PUT", "/pins/hoarderoftests");
  await call("PUT", "/pins/hoarderoftests");
  assert.deepEqual((await state()).pins.map((p: any) => p.id), ["hoarderoftests"]);
  await call("PUT", "/pins/oneoff");
  await call("PUT", "/pins/finishedfiled");
  const order = async () => (await state()).pins.map((p: any) => p.id);
  assert.deepEqual(await order(), ["hoarderoftests", "oneoff", "finishedfiled"]);
  await call("PUT", "/pins", { order: ["finishedfiled", "hoarderoftests", "nothing"] });
  assert.deepEqual(await order(), ["finishedfiled", "hoarderoftests", "oneoff"]);
  assert.equal((await call("PUT", "/pins", { order: "x" })).status, 400);
  for (const id of await order()) await call("DELETE", `/pins/${id}`);
  assert.deepEqual((await state()).pins, []);

  assert.equal((await call("POST", "/logs", { event: "Fort", seconds: 0 })).status, 400);
  await call("POST", "/logs", { event: "Fort", seconds: 90, crew: 9 });
  const [log] = (await call("GET", "/logs")).body;
  assert.deepEqual([log.seconds, log.crew], [90, 4]);
  await call("DELETE", `/logs/${log.id}`);
  assert.deepEqual((await call("GET", "/logs")).body, []);
});

test("another website can't change anything", async () => {
  assert.equal((await call("PUT", "/notes", { text: "Hacked" }, { Origin: "https://evil.example", Host: "localhost:5070" })).status, 403);
  assert.equal((await state()).notes, "Remember");
  // The extension's header needs permission from this server in a web page, and none is given.
  const ask = await app.request("/api/notes", { method: "OPTIONS", headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "PUT", "Access-Control-Request-Headers": "x-app-token" } });
  assert.equal(ask.headers.get("access-control-allow-origin"), null);
  assert.equal(ask.headers.get("access-control-allow-headers"), null);
});

test("the extension can sync, even without the pirate's name", async () => {
  const { gamertag: _name, ...rest } = pirate(6000);
  const from = { Origin: "chrome-extension://abcdefghijklmnop", Host: "localhost:5070" };
  assert.equal((await call("POST", "/import", rest, from)).status, 403);
  assert.equal((await call("POST", "/import?source=Extension", rest, { ...from, "X-App-Token": "none" })).status, 200);
  const { profile } = await state();
  assert.deepEqual([profile.name, profile.gold], ["Test Pirate", 6000]);
});

test("the sync helper gets its settings and one sync request", async () => {
  assert.equal((await call("POST", "/helper/sync")).status, 409, "not connected yet");
  const beat = () => call("POST", "/helper/heartbeat", { state: "idle", message: "" });
  assert.equal((await beat()).body.syncNow, false);
  assert.equal((await state()).helper.connected, true);
  await call("POST", "/helper/sync");
  assert.equal((await beat()).body.syncNow, true);
  assert.equal((await beat()).body.syncNow, false);
});

test("syncing by itself only runs during a session, and covers its start and end", async () => {
  const beat = async () => (await call("POST", "/helper/heartbeat", { state: "idle", message: "" })).body;
  const sync = (gold: number) => call("POST", "/import", pirate(gold));
  await sync(1000);
  let b = await beat();
  assert.deepEqual([b.enabled, b.waiting, b.syncNow], [false, true, false]);
  await call("POST", "/sessions");
  b = await beat();
  assert.deepEqual([b.enabled, b.waiting, b.syncNow], [true, false, true], "one sync is asked for at the start");
  await sync(50_000); // earned before the session, but not synced until now
  assert.equal((await state()).session.gold, 0);
  await sync(51_000);
  assert.equal((await state()).session.gold, 1000);
  const { id } = (await state()).session;
  await call("POST", `/sessions/${id}/end`);
  b = await beat();
  assert.deepEqual([b.enabled, b.syncNow], [false, true], "and one at the end");
  const gold = async () => (await call("GET", "/sessions")).body.find((s: any) => s.id === id).gold;
  await sync(53_500);
  assert.equal(await gold(), 3500, "the last sync still counts");
  await sync(90_000);
  assert.equal(await gold(), 3500, "later ones don't");
  await call("PATCH", "/settings", { syncEnabled: false });
  await call("POST", "/sessions");
  b = await beat();
  assert.deepEqual([b.enabled, b.waiting, b.syncNow], [false, false, false], "nothing when it's switched off");
  await call("POST", `/sessions/${(await state()).session.id}/end`);
  await call("PATCH", "/settings", { syncEnabled: true });
});

test("no codes are given out when no password is set", async () => {
  assert.equal((await call("POST", "/pair")).status, 400);
  assert.equal((await state()).locked, false);
});

test("the backup is a complete database", async () => {
  const res = await app.request("/api/backup");
  const file = path.join(dir, "copy.db");
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  const { DatabaseSync } = await import("node:sqlite");
  const copy = new DatabaseSync(file, { readOnly: true });
  assert.equal((copy.prepare("SELECT count(*) n FROM items").get() as any).n, 5);
  copy.close();
});

test("the extension can be downloaded as a zip file", async () => {
  const res = await app.request("/api/extension");
  assert.equal(res.headers.get("content-type"), "application/zip");
  const zip = Buffer.from(await res.arrayBuffer());
  assert.equal(zip.toString("latin1", 0, 4), "PK\x03\x04");
  for (const f of ["manifest.json", "background.js", "icons/16.png"]) assert.ok(zip.includes(`sot-companion-extension/${f}`), f);
});

test("the extension rests while the companion uses its own browser", async () => {
  assert.equal((await state()).canBrowse, true);
  const beat = async () => (await call("POST", "/helper/heartbeat", { state: "idle", message: "" })).body;
  assert.equal((await beat()).other, false);
  assert.equal((await call("PATCH", "/settings", { browserSync: true })).body.browserSync, true);
  await call("POST", "/helper/sync");
  const rest = await beat();
  assert.deepEqual([rest.other, rest.enabled, rest.syncNow], [true, false, false]);
  await call("PATCH", "/settings", { browserSync: false });
  assert.equal((await beat()).syncNow, true, "a sync asked for is still waiting");
});
