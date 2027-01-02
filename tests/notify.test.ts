/** Notifications: what is said and when, and that only the device it is meant for can read it. Nothing here uses the network. */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { commendationNote, notesDue, sessionNote } from "../shared/notify.ts";
import { changeTimers, NO_TIMERS, type Timers } from "../shared/timers.ts";
import { pirate } from "./pirate.ts";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sot-notify-"));
Object.assign(process.env, { DATA_DIR: dir, DB_FILE: path.join(dir, "test.db"), APP_TOKEN: "", OLD_DATA_DIR: "", TZ: "" });
const { app } = await import("../server/app.ts");
const { db } = await import("../server/db.ts");
const { lookAtClock } = await import("../server/notify.ts");

const b64 = (s: string) => Buffer.from(s, "base64url");
/** A browser's side of RFC 8291, written apart from the sending side. */
function decrypt(message: Buffer, secretKey: Buffer, auth: Buffer): string {
  const own = crypto.createECDH("prime256v1");
  own.setPrivateKey(secretKey);
  const mac = (key: Buffer, ...parts: (Buffer | string)[]) => parts.reduce((h, p) => h.update(p), crypto.createHmac("sha256", key)).digest();
  const [salt, from, sealed] = [message.subarray(0, 16), message.subarray(21, 21 + message[20]), message.subarray(21 + message[20])];
  const secret = mac(mac(auth, own.computeSecret(from)), "WebPush: info\0", own.getPublicKey(), from, "\x01");
  const start = mac(salt, secret);
  const open = crypto.createDecipheriv("aes-128-gcm", mac(start, "Content-Encoding: aes128gcm\0\x01").subarray(0, 16), mac(start, "Content-Encoding: nonce\0\x01").subarray(0, 12));
  open.setAuthTag(sealed.subarray(-16));
  const text = Buffer.concat([open.update(sealed.subarray(0, -16)), open.final()]);
  return text.subarray(0, text.lastIndexOf(2)).toString();
}

test("the test's own reader understands the example in RFC 8291", () => {
  const message = "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN";
  assert.equal(decrypt(b64(message), b64("q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94"), b64("BTBZMqHH6r4Tts7J_aSIgg")), "When I grow up, I want to be a watermelon");
});

/* A made-up push service */
const sent: { url: string; headers: Record<string, string>; body: Buffer }[] = [];
let answer = 201;
const realFetch = globalThis.fetch;
before(() => {
  globalThis.fetch = (async (url: string, o: RequestInit) => {
    sent.push({ url: String(url), headers: o.headers as Record<string, string>, body: Buffer.from(o.body as Uint8Array) });
    return new Response(null, { status: answer });
  }) as typeof fetch;
});
after(() => {
  globalThis.fetch = realFetch;
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const device = (name: string) => {
  const pair = crypto.createECDH("prime256v1");
  const p256dh = pair.generateKeys("base64url");
  const auth = crypto.randomBytes(16);
  return { subscription: { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh, auth: auth.toString("base64url") } }, read: (m: Buffer) => JSON.parse(decrypt(m, pair.getPrivateKey(), auth)) };
};
const call = async (method: string, url: string, body?: unknown) => {
  const res = await app.request(`/api${url}`, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: (await res.json().catch(() => null)) as any };
};
const settle = () => new Promise((r) => setTimeout(r, 30));
const at = (t: string) => Date.parse(`2027-02-01T${t}Z`);

test("a device gets what it asked for, signed and readable only by it", async () => {
  const phone = device("phone");
  const { key } = (await call("GET", "/push")).body;
  assert.equal(b64(key).length, 65);
  assert.equal((await call("PUT", "/push", { subscription: phone.subscription, topics: ["rush", "nonsense"], zone: "America/New_York" })).status, 200);
  lookAtClock(at("16:59:59"));
  await settle();
  sent.length = 0;
  lookAtClock(at("17:00:00"));
  await settle();
  assert.equal(sent.length, 1);
  const note = phone.read(sent[0].body);
  assert.equal(note.title, "Gold Rush Is On");
  assert.match(note.text, /1:00\sPM EST/, "in the device's own time zone");
  assert.ok(!sent[0].body.includes("Gold"), "the service can't read it");

  const [, token, signer] = /^vapid t=(\S+), k=(\S+)$/.exec(sent[0].headers.Authorization)!;
  const [head, claims, sig] = token.split(".");
  const point = b64(signer);
  const publicKey = crypto.createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: point.subarray(1, 33).toString("base64url"), y: point.subarray(33).toString("base64url") } });
  assert.equal(signer, key);
  assert.ok(crypto.verify("sha256", Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, b64(sig)));
  const c = JSON.parse(b64(claims).toString());
  assert.equal(c.aud, "https://fcm.googleapis.com");
  assert.ok(c.exp > Date.now() / 1000 && c.exp < Date.now() / 1000 + 86_400);
  assert.equal((await call("GET", "/push")).body.key, key, "the key never changes");
});

test("a device that is gone, or wants nothing, is forgotten", async () => {
  const d = device("old");
  await call("PUT", "/push", { subscription: d.subscription, topics: ["events"], zone: "Mars/Base" });
  answer = 410;
  assert.equal((await call("POST", "/push/test", { endpoint: d.subscription.endpoint })).status, 502);
  answer = 201;
  sent.length = 0;
  assert.equal((await call("POST", "/push/test", { endpoint: d.subscription.endpoint })).status, 502);
  await call("PUT", "/push", { subscription: d.subscription, topics: ["events"] });
  assert.equal((await call("POST", "/push/test", { endpoint: d.subscription.endpoint })).status, 200);
  await call("PUT", "/push", { subscription: d.subscription, topics: [] });
  assert.equal((await call("POST", "/push/test", { endpoint: d.subscription.endpoint })).status, 502);
  assert.equal(sent.length, 1);
});

test("this server can't be pointed at anything but a browser's push service", async () => {
  const good = device("x").subscription;
  for (const endpoint of ["http://fcm.googleapis.com/x", "https://192.168.1.1/x", "https://fcm.googleapis.com.evil.example/x", "https://evil.example/https://fcm.googleapis.com/", "https://user@evil.example#.push.apple.com/", ""])
    assert.equal((await call("PUT", "/push", { subscription: { ...good, endpoint }, topics: ["rush"] })).status, 400, endpoint);
  assert.equal((await call("PUT", "/push", { subscription: { ...good, keys: { p256dh: "AAAA", auth: good.keys.auth } }, topics: ["rush"] })).status, 400);
  assert.equal((await call("PUT", "/push", {})).status, 400);
});

test("a session that ends and a finished commendation are told, and open the right page", async () => {
  const d = device("pc");
  await call("PUT", "/push", { subscription: d.subscription, topics: ["session", "commendations"], zone: "UTC" });
  sent.length = 0;
  await call("POST", "/import", pirate(1000));
  await settle();
  assert.equal(sent.length, 0, "a first sync finishes nothing new");
  await call("POST", "/sessions");
  await call("POST", "/import", pirate(4500));
  const { id } = (await call("GET", "/state")).body.session;
  await call("POST", `/sessions/${id}/end`);
  await settle();
  const notes = sent.map((s) => d.read(s.body));
  const summary = notes.find((n) => n.title === "Session Summary");
  assert.match(summary.text, /^3,500 gold in 0 m/);
  assert.equal(summary.open, `/#/sessions/${id}`);
  assert.equal(notes.filter((n) => n.title === "Session Summary").length, 1);
});

test("with one more sync coming, the summary waits for it", async () => {
  const d = device("pc");
  await call("PUT", "/push", { subscription: d.subscription, topics: ["session"], zone: "UTC" });
  await call("POST", "/helper/heartbeat", { state: "idle", message: "" });
  await call("POST", "/sessions");
  await call("POST", "/import", pirate(5000));
  const { id } = (await call("GET", "/state")).body.session;
  sent.length = 0;
  await call("POST", `/sessions/${id}/end`);
  await settle();
  assert.equal(sent.length, 0);
  await call("POST", "/import", pirate(9000));
  await settle();
  assert.deepEqual(sent.map((s) => d.read(s.body).text.split(" in ")[0]), ["4,000 gold"]);
});

test("the words fit what happened", () => {
  const s: any = { id: 7, gold: 412_650, doubloons: 0, ancientCoins: 1, minutes: 102, levels: [{ gained: 2 }, { gained: 1 }], unlocks: [{ kind: "commendation" }, { kind: "achievement" }], battles: { servants: { battles: 0, wins: 0 }, guardians: { battles: 3, wins: 2 } } };
  assert.equal(sessionNote(s).text, "412,650 gold in 1 h 42 m, 1 ancient coin, 2 of 3 battles won, 3 levels and 1 commendation");
  assert.equal(sessionNote({ ...s, battles: { servants: s.battles.servants, guardians: s.battles.servants }, ancientCoins: 0, levels: [], unlocks: [] }).text, "412,650 gold in 1 h 42 m");
  assert.equal(commendationNote([]), null);
  assert.equal(commendationNote([{ id: "a b", name: "One" }])!.open, "/#/commendations/a%20b");
  assert.equal(commendationNote(["One", "Two", "Three", "Four", "Five"].map((name) => ({ id: name, name })))!.text, "One, Two, Three and 2 more");
});

test("cooking and events are mentioned once, on time, and never late", () => {
  const S = 1000;
  const t: Timers = changeTimers(changeTimers(NO_TIMERS, { do: "cook", food: "trophy" }, 0), { do: "cook", food: "bait" }, 0);
  const titles = (sec: number, timers = t) => notesDue(sec * S - S, sec * S, timers, [], "UTC").filter((n) => n.topic === "cooking").map((n) => n.title);
  const heard = Array.from({ length: 200 }, (_, k) => titles(k + 1).map((x) => `${k + 1} ${x}`)).flat();
  assert.deepEqual(heard, ["90 Trophy Fish Is Cooked", "160 Trophy Fish Is About to Burn"]);
  const paused = changeTimers(changeTimers(t, { do: "pause", k: 0 }, 50 * S), { do: "pause", k: 0 }, 500 * S);
  assert.deepEqual([titles(90, paused), titles(540, paused)], [[], ["Trophy Fish Is Cooked"]]);
  const e: any = { id: "e1", title: "Gold & Glory", start: "2027-02-01T10:00:00Z", end: "2027-02-04T10:00:00Z" };
  const [note] = notesDue(at("09:59:59"), at("10:00:00"), NO_TIMERS, [e], "UTC");
  assert.deepEqual([note.title, note.open], ["Gold & Glory Has Started", "/#/calendar/e1"]);
  assert.match(note.text, /^Until Thursday, February 4, 10:00/);
  assert.deepEqual(notesDue(at("08:00:00"), at("12:00:00"), NO_TIMERS, [e], "UTC"), [], "nothing old after the computer wakes up");
});
