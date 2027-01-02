import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { compress } from "hono/compress";
import { getCookie, setCookie } from "hono/cookie";
import { HTTPException } from "hono/http-exception";
import { streamSSE } from "hono/streaming";
import { changeTimers, NO_TIMERS, TimerError, type Timers } from "../shared/timers.ts";
import type { AppState, EventLog, Goal } from "../shared/types.ts";
import { backupTo } from "./backup.ts";
import { signOut } from "./browser.ts";
import { publish, subscribe } from "./bus.ts";
import { readEvents, refreshCalendar } from "./calendar.ts";
import { refreshCatalog } from "./catalog.ts";
import { APP_TOKEN, BACKUP_DIR, BROWSER, CLIENT_DIR, errorText, EXTENSION_DIR, log, MAX_UPLOAD, MEDIA_DIR, OVERLAY_DIR, TIME_ZONE } from "./config.ts";
import { all, get, readKv, run, tx, writeKv } from "./db.ts";
import { heartbeat, helperStatus, requestSync } from "./helper.ts";
import { saveDevice, sendTest } from "./notify.ts";
import { downloadOverlay, OverlayError, overlayProgram, startOverlay } from "./overlay.ts";
import { publicKey } from "./push.ts";
import { importProfile, ImportError, readCompanies, readItem, readItems, readPins, readProfile } from "./profile.ts";
import { activeSession, addMedia, deleteMedia, deleteSession, endSession, patchSession, readSessions, SessionError, startSession } from "./sessions.ts";
import { patchSettings, readSettings } from "./settings.ts";
import { sourceStatuses } from "./sources.ts";
import { zipFolder } from "./zip.ts";

const COOKIE = "sot_session";
const MEDIA_TYPES: Record<string, string> = { "image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp", "video/mp4": ".mp4", "video/webm": ".webm", "video/quicktime": ".mov" };

const digest = (v: string) => crypto.createHmac("sha256", "sot-companion").update(v).digest();
const same = (a: string, b: string) => crypto.timingSafeEqual(digest(a), digest(b));
/** The cookie holds a value derived from the token, never the token itself. */
const cookieValue = APP_TOKEN ? digest(`cookie:${APP_TOKEN}`).toString("hex") : "";

const signedIn = (c: Context) => !APP_TOKEN || same(c.req.header("x-app-token") ?? "", APP_TOKEN) || same(getCookie(c, COOKIE) ?? "", cookieValue);

const body = async (c: Context): Promise<any> => {
  const data = await c.req.json().catch(() => null);
  if (!data || typeof data !== "object") throw new HTTPException(400, { message: "Expected a JSON object." });
  return data;
};
const numericId = (c: Context) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) throw new HTTPException(400, { message: "Bad id." });
  return id;
};
const ok = (c: Context) => c.json({ ok: true });

function state(): AppState {
  return {
    profile: readProfile(),
    companies: readCompanies(),
    pins: readPins(),
    goals: all<{ id: number; text: string; done: number }>("SELECT id, text, done FROM goals ORDER BY id").map((g): Goal => ({ ...g, done: !!g.done })),
    notes: readKv("notes", ""),
    settings: readSettings(),
    session: activeSession(),
    events: readEvents(),
    sources: sourceStatuses(),
    helper: helperStatus(),
    canBrowse: !!BROWSER,
    overlayProgram: overlayProgram(),
    itemsVersion: readKv("itemsVersion", 0),
    totals: get<AppState["totals"]>("SELECT coalesce(sum(completed), 0) done, count(*) total FROM items WHERE kind = 'commendation'")!,
    zone: TIME_ZONE,
    locked: !!APP_TOKEN,
  };
}

export const app = new Hono();

app.onError((e, c) => {
  if (e instanceof HTTPException) return c.json({ error: e.message }, e.status);
  if (e instanceof SessionError || e instanceof ImportError || e instanceof TimerError || e instanceof OverlayError) return c.json({ error: e.message }, 400);
  log("server", `${c.req.method} ${c.req.path}: ${e.stack ?? errorText(e)}`);
  return c.json({ error: "Something went wrong on the server. Its log has the details." }, 500);
});

app.use(async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  if (!c.req.path.startsWith("/media/"))
    c.header("Content-Security-Policy", "default-src 'self'; img-src 'self' https: data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
});

// Browsers send Origin with every write, so a page on another site can't change anything here.
// The sync extension has its own origin and marks itself with X-App-Token. A web page can't do the same:
// a custom header needs this server's permission first, and it never gives it.
app.use("/api/*", async (c, next) => {
  const origin = c.req.header("origin");
  if (c.req.method !== "GET" && origin && !c.req.header("x-app-token")) {
    const host = URL.canParse(origin) ? new URL(origin).host : "";
    if (host !== c.req.header("host") && host !== c.req.header("x-forwarded-host")) return c.json({ error: "Blocked: this request came from another site." }, 403);
  }
  await next();
});

app.get("/api/health", (c) => c.json({ ok: !!get("SELECT 1") }));

/** A short code, shown on a device that is signed in, that signs in one other device. */
let pairing: { code: string; until: number; tries: number } | null = null;
function usePairing(code: string) {
  if (!pairing || !/^\d{6}$/.test(code)) return false;
  if (Date.now() > pairing.until) pairing = null;
  else if (same(code, pairing.code)) {
    pairing = null;
    return true;
  } else if (++pairing.tries >= 5) pairing = null;
  return false;
}

let failures: number[] = [];
app.post("/api/login", async (c) => {
  failures = failures.filter((t) => t > Date.now() - 60_000);
  if (failures.length >= 10) return c.json({ error: "Too many attempts. Wait a minute and try again." }, 429);
  const given = String((await body(c)).token ?? "").trim();
  if (!APP_TOKEN || same(given, APP_TOKEN) || usePairing(given.replace(/\s/g, ""))) {
    if (APP_TOKEN) setCookie(c, COOKIE, cookieValue, { httpOnly: true, sameSite: "Strict", path: "/", maxAge: 34_560_000, secure: c.req.header("x-forwarded-proto") === "https" });
    return ok(c);
  }
  failures.push(Date.now());
  return c.json({ error: "That isn't the password, or the code has run out." }, 401);
});

for (const path of ["/api/*", "/media/*"])
  app.use(path, async (c, next) => {
    if (!signedIn(c)) return c.json({ error: "Sign in first.", signIn: true }, 401);
    await next();
  });

const newPairing = () => (pairing = { code: String(crypto.randomInt(1_000_000)).padStart(6, "0"), until: Date.now() + 600_000, tries: 0 });
app.post("/api/pair", (c) => {
  if (!APP_TOKEN) throw new HTTPException(400, { message: "No password is set here, so other devices don't need a code." });
  const pairing = newPairing();
  return c.json({ code: pairing.code, until: new Date(pairing.until).toISOString() });
});

app.get("/api/stream", (c) => {
  c.header("X-Accel-Buffering", "no"); // stops nginx, and so Synology's reverse proxy, from holding events back
  return streamSSE(c, async (stream) => {
    const stop = subscribe((topic) => void stream.writeSSE({ data: topic }));
    stream.onAbort(stop);
    while (!stream.aborted && !stream.closed) {
      await stream.writeSSE({ data: "ping" });
      await stream.sleep(25_000);
    }
    stop();
  });
});

const json = compress();
app.use("/api/state", json);
app.use("/api/items", json);
app.use("/api/sessions", json);

app.get("/api/state", (c) => c.json(state()));
app.get("/api/items", (c) => {
  const tag = `"${readKv("itemsVersion", 0)}"`;
  c.header("Cache-Control", "no-cache");
  c.header("ETag", tag);
  if (c.req.header("if-none-match")?.replace(/^W\//, "") === tag) return c.body(null, 304);
  return c.json(readItems());
});
app.get("/api/items/:id", (c) => {
  const item = readItem(c.req.param("id"));
  return item ? c.json(item) : c.json({ error: "That commendation isn't in the current data." }, 404);
});

app.post("/api/import", bodyLimit({ maxSize: 40 * 1024 * 1024 }), async (c) => {
  const source = (c.req.query("source") ?? "Import").slice(0, 40);
  const p = await importProfile(await body(c), source);
  return c.json({ ok: true, name: p.name, items: p.items.length });
});

/** The whole list in its new order. Pins it leaves out keep their place at the end. */
app.put("/api/pins", async (c) => {
  const { order } = await body(c);
  if (!Array.isArray(order)) throw new HTTPException(400, { message: "Expected the pins in their new order." });
  tx(() => {
    run("UPDATE pins SET position = position + 10000");
    order.slice(0, 5000).forEach((id, k) => run("UPDATE pins SET position = ? WHERE item_id = ?", k, String(id)));
  });
  publish("state");
  return ok(c);
});
app.put("/api/pins/:id", (c) => {
  const item = readItem(c.req.param("id"));
  if (!item) throw new HTTPException(404, { message: "That commendation isn't in the current data." });
  run("INSERT OR IGNORE INTO pins (item_id, name, pinned_at, position) VALUES (?, ?, ?, (SELECT coalesce(max(position), -1) + 1 FROM pins))", item.id, item.name, new Date().toISOString());
  publish("state");
  return ok(c);
});
app.delete("/api/pins/:id", (c) => {
  run("DELETE FROM pins WHERE item_id = ?", c.req.param("id"));
  publish("state");
  return ok(c);
});

app.post("/api/goals", async (c) => {
  const text = String((await body(c)).text ?? "").trim().slice(0, 300);
  if (!text) throw new HTTPException(400, { message: "Write a goal first." });
  run("INSERT INTO goals (text, created_at) VALUES (?, ?)", text, new Date().toISOString());
  publish("state");
  return ok(c);
});
app.patch("/api/goals/:id", async (c) => {
  run("UPDATE goals SET done = ? WHERE id = ?", Number(!!(await body(c)).done), numericId(c));
  publish("state");
  return ok(c);
});
app.delete("/api/goals/:id", (c) => {
  if (c.req.param("id") === "done") run("DELETE FROM goals WHERE done = 1");
  else run("DELETE FROM goals WHERE id = ?", numericId(c));
  publish("state");
  return ok(c);
});

app.put("/api/notes", async (c) => {
  writeKv("notes", String((await body(c)).text ?? "").slice(0, 100_000));
  publish("state");
  return ok(c);
});
app.patch("/api/settings", async (c) => {
  const settings = patchSettings(await body(c));
  publish("state");
  return c.json(settings);
});

app.get("/api/sessions", (c) => c.json(readSessions()));
app.post("/api/sessions", (c) => {
  startSession();
  return ok(c);
});
app.post("/api/sessions/:id/end", (c) => {
  endSession(numericId(c));
  return ok(c);
});
app.patch("/api/sessions/:id", async (c) => {
  patchSession(numericId(c), await body(c));
  return ok(c);
});
app.delete("/api/sessions/:id", (c) => {
  deleteSession(numericId(c));
  return ok(c);
});

/** The file is the raw request body, streamed to disk so a large clip never sits in memory. */
app.put("/api/sessions/:id/media", async (c) => {
  const id = numericId(c);
  const type = (c.req.header("content-type") ?? "").split(";")[0];
  const ext = MEDIA_TYPES[type];
  if (!ext) throw new HTTPException(415, { message: "Use a PNG, JPEG, GIF, WebP, MP4, WebM or MOV file." });
  if (!c.req.raw.body) throw new HTTPException(400, { message: "The file is empty." });
  if (!get("SELECT 1 FROM sessions WHERE id = ?", id)) throw new SessionError("That session no longer exists.");
  const name = `${id}-${crypto.randomUUID()}${ext}`;
  const file = path.join(MEDIA_DIR, name);
  let size = 0;
  const meter = new Transform({
    transform(chunk, _enc, done) {
      size += chunk.length;
      done(size > MAX_UPLOAD ? new HTTPException(413, { message: `Files can be up to ${MAX_UPLOAD / 1024 / 1024} MB.` }) : null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(c.req.raw.body as any), meter, fs.createWriteStream(file));
    addMedia(id, name, type.startsWith("video/") ? "video" : "image");
  } catch (e) {
    fs.rmSync(file, { force: true });
    throw e;
  }
  return ok(c);
});
app.delete("/api/media/:id", (c) => {
  deleteMedia(numericId(c));
  return ok(c);
});

/** `now` lets each device correct for its own clock. */
const timers = () => ({ now: Date.now(), ...readKv<Timers>("timers", NO_TIMERS) });
app.get("/api/timers", (c) => c.json(timers()));
app.post("/api/timers", async (c) => {
  const action = await body(c);
  writeKv("timers", changeTimers(readKv("timers", NO_TIMERS), action, Date.now()));
  publish("timers");
  return c.json(timers());
});

app.get("/api/logs", (c) => c.json(all<EventLog>("SELECT * FROM event_logs ORDER BY at DESC")));
app.post("/api/logs", async (c) => {
  const l = await body(c);
  const event = String(l.event ?? "").trim().slice(0, 120);
  const seconds = Math.floor(Number(l.seconds));
  if (!event || !(seconds > 0)) throw new HTTPException(400, { message: "A log needs an event name and a time above zero." });
  run("INSERT INTO event_logs (event, crew, seconds, notes, at) VALUES (?, ?, ?, ?, ?)", event, Math.min(4, Math.max(1, Math.floor(Number(l.crew)) || 1)), seconds, String(l.notes ?? "").slice(0, 2000), new Date().toISOString());
  publish("logs");
  return ok(c);
});
app.delete("/api/logs/:id", (c) => {
  run("DELETE FROM event_logs WHERE id = ?", numericId(c));
  publish("logs");
  return ok(c);
});

app.post("/api/refresh/:source", (c) => {
  const source = c.req.param("source");
  if (source === "calendar") void refreshCalendar();
  else if (source === "catalog") void refreshCatalog();
  else throw new HTTPException(404, { message: "Unknown source." });
  return ok(c);
});
app.get("/api/unmatched", (c) => c.json(readKv<string[]>("unmatched", [])));

app.post("/api/helper/heartbeat", async (c) => {
  const h = await body(c);
  return c.json(heartbeat(String(h.state ?? ""), String(h.message ?? "")));
});
app.post("/api/helper/sync", (c) => {
  if (!helperStatus().connected) throw new HTTPException(409, { message: "Automatic sync isn't connected." });
  requestSync();
  return ok(c);
});

app.post("/api/browser/sign-out", async (c) => {
  await signOut();
  return ok(c);
});

app.get("/api/extension", (c) => {
  c.header("Content-Type", "application/zip");
  c.header("Content-Disposition", 'attachment; filename="sot-companion-extension.zip"');
  c.header("Cache-Control", "no-store");
  return c.body(new Uint8Array(zipFolder(EXTENSION_DIR, "sot-companion-extension")));
});

app.get("/api/overlay", (c) => {
  c.header("Content-Type", "application/zip");
  c.header("Content-Disposition", 'attachment; filename="sot-companion-overlay.zip"');
  c.header("Cache-Control", "no-store");
  return c.body(new Uint8Array(zipFolder(OVERLAY_DIR, "sot-companion-overlay", ["node_modules", "profile"])));
});
app.post("/api/overlay/download", (c) => {
  downloadOverlay();
  return ok(c);
});
/** The overlay opens the companion at the address this page is open at. */
app.post("/api/overlay/start", (c) => {
  const origin = c.req.header("origin") ?? "";
  if (!/^https?:\/\/[\w.:[\]-]+$/.test(origin)) throw new HTTPException(400, { message: "Start the overlay from the Settings page." });
  startOverlay(origin, APP_TOKEN ? newPairing().code : "");
  return ok(c);
});

app.get("/api/push", (c) => c.json({ key: publicKey() }));
app.put("/api/push", async (c) => {
  if (!saveDevice(await body(c))) throw new HTTPException(400, { message: "This browser's notifications aren't supported." });
  return ok(c);
});
app.post("/api/push/test", async (c) => {
  const result = await sendTest((await body(c)).endpoint);
  if (result !== "sent") throw new HTTPException(502, { message: result === "gone" ? "This device isn't signed up anymore. Switch a notification off and on again." : "The notification couldn't be sent. Check that the companion can reach the internet." });
  return ok(c);
});

app.get("/api/backup", (c) => {
  const file = path.join(BACKUP_DIR, "download.db");
  backupTo(file);
  c.header("Content-Type", "application/vnd.sqlite3");
  c.header("Content-Disposition", `attachment; filename="sot-companion-${new Date().toISOString().slice(0, 10)}.db"`);
  return c.body(Readable.toWeb(fs.createReadStream(file)) as ReadableStream);
});

app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

app.use("/media/*", async (c, next) => {
  await next();
  c.header("Content-Security-Policy", "default-src 'none'; sandbox");
  c.header("Cache-Control", "private, max-age=31536000, immutable");
});
app.use("/media/*", serveStatic({ root: MEDIA_DIR, rewriteRequestPath: (p) => p.replace(/^\/media/, "") }));
app.all("/media/*", (c) => c.notFound());

app.use("/assets/*", compress(), async (c, next) => {
  await next();
  if (c.res.ok) c.header("Cache-Control", "public, max-age=31536000, immutable");
});
// Checked every time, so an update isn't held back by an old copy.
app.use("/sw.js", async (c, next) => {
  await next();
  c.header("Cache-Control", "no-cache");
});
// The bookmarklet opens this address; the same page then shows the receiving screen.
app.get("/receive", serveStatic({ root: CLIENT_DIR, path: "index.html" }));
// The overlay program shows this one over the game.
app.get("/over-game", serveStatic({ root: CLIENT_DIR, path: "index.html" }));
app.use(serveStatic({ root: CLIENT_DIR }));
