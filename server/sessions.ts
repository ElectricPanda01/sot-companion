import fs from "node:fs";
import path from "node:path";
import { type Battles, battlesSince, NO_BATTLES } from "../shared/battles.ts";
import { COMPANIES } from "../shared/companies.ts";
import type { Hourglass, LevelGain, Media, Money, Session, Unlock } from "../shared/types.ts";
import { publish } from "./bus.ts";
import { MEDIA_DIR } from "./config.ts";
import { all, get, readKv, run } from "./db.ts";
import { requestAutoSync } from "./helper.ts";
import { sessionCounted } from "./notify.ts";

/** What the profile looked like at one moment, kept so a session can be measured against it. */
export interface Snapshot extends Money { lifetimeGold?: number | null; levels: Record<string, number>; done: string[]; battles?: Battles }
/** The balance at the last sync, and everything it has risen by since the session started. */
export interface Track { last: Money; up: Money }
export interface SessionResult extends Money { spent: Money; levels: LevelGain[]; unlocks: Unlock[]; battles: Battles }

export class SessionError extends Error {}

const NONE: Money = { gold: 0, doubloons: 0, ancientCoins: 0 };
const EMPTY: SessionResult = { ...NONE, spent: NONE, levels: [], unlocks: [], battles: NO_BATTLES };

const each = (f: (k: keyof Money) => number): Money => ({ gold: f("gold"), doubloons: f("doubloons"), ancientCoins: f("ancientCoins") });
const startTrack = (s: Money): Track => ({ last: each((k) => s[k]), up: NONE });
/** Adds one sync to a track. A balance that fell means something was bought, so nothing is taken off. */
export const follow = (t: Track, now: Money): Track => ({ last: each((k) => now[k]), up: each((k) => t.up[k] + Math.max(0, now[k] - t.last[k])) });

/**
 * What a session earned, kept apart from what was spent.
 * A purchase and a sale between the same two syncs would hide each other in the balance. For gold the game's own
 * lifetime counter shows through that; doubloons and ancient coins have no such counter.
 */
export function earnings(from: Snapshot, to: Snapshot, track: Track | null): { earned: Money; spent: Money } {
  const { up } = follow(track ?? startTrack(from), to);
  const counted = from.lifetimeGold != null && to.lifetimeGold != null ? to.lifetimeGold - from.lifetimeGold : 0;
  const earned = { ...up, gold: Math.max(up.gold, counted) };
  return { earned, spent: each((k) => earned[k] - (to[k] - from[k])) };
}

/** Compares two snapshots. */
export function compare(from: Snapshot, to: Snapshot, track: Track | null, lookup: (id: string) => Unlock | null, removed: string[] = []): SessionResult {
  const before = new Set([...from.done, ...removed]);
  const { earned, spent } = earnings(from, to, track);
  return {
    ...earned,
    spent,
    levels: COMPANIES.flatMap((c) => {
      const a = from.levels[c.id];
      const b = to.levels[c.id];
      return a !== undefined && b > a ? [{ company: c.id, gained: b - a, level: b }] : [];
    }),
    unlocks: to.done.filter((id) => !before.has(id)).flatMap((id) => lookup(id) ?? []),
    battles: battlesSince(from.battles, to.battles),
  };
}

function snapshot(): Snapshot | null {
  const p = readKv<(Money & { lifetimeGold?: number | null; hourglass?: Hourglass | null }) | null>("profile", null);
  if (!p) return null;
  const h = p.hourglass;
  return {
    gold: p.gold,
    doubloons: p.doubloons,
    ancientCoins: p.ancientCoins,
    lifetimeGold: p.lifetimeGold,
    // Both come from the same part of the export. Without it, zero would look like a pirate who never fought.
    battles: p.lifetimeGold == null ? undefined : !h ? NO_BATTLES : { servants: { battles: h.servants.battles, wins: h.servants.wins }, guardians: { battles: h.guardians.battles, wins: h.guardians.wins } },
    levels: Object.fromEntries(all<{ id: string; level: number }>("SELECT id, level FROM companies").map((c) => [c.id, c.level])),
    done: all<{ id: string }>("SELECT id FROM items WHERE completed = 1").map((r) => r.id),
  };
}

const lookupUnlock = (id: string) => get<Unlock>("SELECT id, kind, name FROM items WHERE id = ?", id) ?? null;

interface Row {
  id: number; started_at: string; ended_at: string | null; notes: string; excluded: number; original_start: string | null; original_end: string | null;
  baseline: string | null; removed: string; gold: number; doubloons: number; ancient_coins: number; levels: string; unlocks: string;
  spent: string; track: string | null; battles: string;
}

function measure(r: Row): SessionResult {
  const now = snapshot();
  return r.baseline && now ? compare(JSON.parse(r.baseline), now, r.track ? JSON.parse(r.track) : null, lookupUnlock, JSON.parse(r.removed)) : EMPTY;
}

/** Writes a finished session's totals. What it was measured from is no longer needed then, unless one more sync is coming. */
const store = (r: Row, res: SessionResult, more = false) =>
  run(
    "UPDATE sessions SET gold = ?, doubloons = ?, ancient_coins = ?, spent = ?, levels = ?, unlocks = ?, battles = ?, baseline = ?, track = ? WHERE id = ?",
    res.gold, res.doubloons, res.ancientCoins, JSON.stringify(res.spent), JSON.stringify(res.levels), JSON.stringify(res.unlocks), JSON.stringify(res.battles), more ? r.baseline : null, more ? r.track : null, r.id,
  );

function resultOf(r: Row): SessionResult {
  if (r.ended_at) return { gold: r.gold, doubloons: r.doubloons, ancientCoins: r.ancient_coins, spent: JSON.parse(r.spent), levels: JSON.parse(r.levels), unlocks: JSON.parse(r.unlocks), battles: JSON.parse(r.battles) };
  return measure(r);
}

function toSession(r: Row, media: Media[]): Session {
  const end = r.ended_at ? Date.parse(r.ended_at) : Date.now();
  return {
    id: r.id, startedAt: r.started_at, endedAt: r.ended_at, minutes: Math.max(0, (end - Date.parse(r.started_at)) / 60_000),
    notes: r.notes, excluded: !!r.excluded, edited: !!(r.original_start || r.original_end), ...resultOf(r), media,
  };
}

interface MediaRow { id: number; session_id: number; file: string; type: "image" | "video" }
const toMedia = (m: MediaRow): Media => ({ id: m.id, url: `/media/${m.file}`, type: m.type });

export function readSessions(): Session[] {
  const media = Map.groupBy(all<MediaRow>("SELECT * FROM media ORDER BY id"), (m) => m.session_id);
  return all<Row>("SELECT * FROM sessions ORDER BY started_at DESC").map((r) => toSession(r, (media.get(r.id) ?? []).map(toMedia)));
}

function row(id: number): Row {
  const r = get<Row>("SELECT * FROM sessions WHERE id = ?", id);
  if (!r) throw new SessionError("That session no longer exists.");
  return r;
}

export function activeSession(): Session | null {
  const r = get<Row>("SELECT * FROM sessions WHERE ended_at IS NULL");
  return r ? toSession(r, all<MediaRow>("SELECT * FROM media WHERE session_id = ? ORDER BY id", r.id).map(toMedia)) : null;
}

const changed = () => publish("state", "sessions");

/**
 * Syncing by itself only happens during a session, so the profile can be days old when one starts. The sync asked for
 * at the start therefore becomes the starting point, and the one asked for at the end is still counted.
 */
const EDGE = 2 * 60_000;
let edge: { id: number; at: "start" | "end"; until: number } | null = null;
const markEdge = (id: number, at: "start" | "end") => void (edge = requestAutoSync() ? { id, at, until: Date.now() + EDGE } : null);
function takeEdge() {
  const e = edge && edge.until > Date.now() ? edge : null;
  edge = null;
  return e;
}

export function startSession() {
  if (activeSession()) throw new SessionError("A session is already running.");
  const base = snapshot();
  run("UPDATE sessions SET baseline = NULL, track = NULL WHERE ended_at IS NOT NULL");
  run("INSERT INTO sessions (started_at, baseline) VALUES (?, ?)", new Date().toISOString(), base && JSON.stringify(base));
  markEdge(get<{ id: number }>("SELECT id FROM sessions WHERE ended_at IS NULL")!.id, "start");
  changed();
}

/** Adds a sync to the running session. One started before the first ever sync measures from that first sync. */
export function onProfileImported() {
  const open = get<Row>("SELECT * FROM sessions WHERE ended_at IS NULL");
  const now = snapshot();
  if (!now) return;
  const e = takeEdge();
  if (e?.at === "end") {
    const r = get<Row>("SELECT * FROM sessions WHERE id = ? AND ended_at IS NOT NULL AND baseline IS NOT NULL", e.id);
    if (r) store(r, measure(r));
    summarize(e.id);
  }
  if (!open) return;
  if (!open.baseline || (e?.at === "start" && e.id === open.id)) run("UPDATE sessions SET baseline = ?, track = ? WHERE id = ?", JSON.stringify(now), JSON.stringify(startTrack(now)), open.id);
  else run("UPDATE sessions SET track = ? WHERE id = ?", JSON.stringify(follow(open.track ? JSON.parse(open.track) : startTrack(JSON.parse(open.baseline)), now)), open.id);
}

/** A session already running when the app learned to read the lifetime counter gets it too, if nothing was synced since it began. */
export function addLifetimeGold() {
  const open = get<Row>("SELECT * FROM sessions WHERE ended_at IS NULL AND baseline IS NOT NULL");
  const now = snapshot();
  if (!open || !now) return;
  const from: Snapshot = JSON.parse(open.baseline!);
  if (from.lifetimeGold == null && from.gold === now.gold) run("UPDATE sessions SET baseline = ? WHERE id = ?", JSON.stringify({ ...from, lifetimeGold: now.lifetimeGold }), open.id);
}

/** Sends a session's summary. With one more sync coming, it waits for that, so the totals are right. */
let waiting: NodeJS.Timeout | undefined;
function summarize(id: number, wait = 0) {
  clearTimeout(waiting);
  waiting = setTimeout(() => {
    const r = get<Row>("SELECT * FROM sessions WHERE id = ? AND ended_at IS NOT NULL", id);
    if (r) sessionCounted(toSession(r, []));
  }, wait);
  waiting.unref();
}

export function endSession(id: number) {
  const r = row(id);
  if (r.ended_at) throw new SessionError("That session has already ended.");
  markEdge(id, "end");
  store(r, measure(r), !!edge);
  run("UPDATE sessions SET ended_at = ? WHERE id = ?", new Date().toISOString(), id);
  summarize(id, edge ? EDGE : 0);
  changed();
}

export interface SessionPatch { notes?: string; excluded?: boolean; startedAt?: string; endedAt?: string; removeUnlock?: string; undoTimes?: boolean }

/** Why a pair of times can't be right, or null. */
export function timeProblem(start: number, end: number | null, now: number): string | null {
  if (!Number.isFinite(start) || (end !== null && !Number.isFinite(end))) return "Enter a valid date and time.";
  if (start > now || (end ?? 0) > now) return "Times can't be in the future.";
  if (end !== null && end <= start) return "The end has to be after the start.";
  return null;
}

export function patchSession(id: number, patch: SessionPatch) {
  const r = row(id);
  if (patch.notes !== undefined) run("UPDATE sessions SET notes = ? WHERE id = ?", String(patch.notes).slice(0, 20_000), id);
  if (patch.excluded !== undefined) run("UPDATE sessions SET excluded = ? WHERE id = ?", Number(!!patch.excluded), id);

  if (patch.undoTimes) {
    run("UPDATE sessions SET started_at = coalesce(original_start, started_at), ended_at = coalesce(original_end, ended_at), original_start = NULL, original_end = NULL WHERE id = ?", id);
  } else if (patch.startedAt || patch.endedAt) {
    const start = Date.parse(patch.startedAt ?? r.started_at);
    const end = r.ended_at ? Date.parse(patch.endedAt ?? r.ended_at) : null;
    const problem = timeProblem(start, end, Date.now());
    if (problem) throw new SessionError(problem);
    run(
      "UPDATE sessions SET original_start = coalesce(original_start, started_at), original_end = coalesce(original_end, ended_at), started_at = ?, ended_at = ? WHERE id = ?",
      new Date(start).toISOString(), end === null ? null : new Date(end).toISOString(), id,
    );
  }

  if (patch.removeUnlock) {
    // Unlocks imported from the old app may have no id, so they are matched by name.
    const gone = (u: Unlock) => (u.id ?? u.name) === patch.removeUnlock;
    if (r.ended_at) run("UPDATE sessions SET unlocks = ? WHERE id = ?", JSON.stringify((JSON.parse(r.unlocks) as Unlock[]).filter((u) => !gone(u))), id);
    // Kept for a running session, and for one that is still waiting for its last sync.
    if (!r.ended_at || r.baseline) run("UPDATE sessions SET removed = ? WHERE id = ?", JSON.stringify([...new Set([...JSON.parse(r.removed), patch.removeUnlock])]), id);
  }
  changed();
}

const unlink = (file: string) => fs.rmSync(path.join(MEDIA_DIR, path.basename(file)), { force: true });

export function deleteSession(id: number) {
  const files = all<MediaRow>("SELECT * FROM media WHERE session_id = ?", id);
  run("DELETE FROM sessions WHERE id = ?", id);
  files.forEach((m) => unlink(m.file));
  changed();
}

export function addMedia(sessionId: number, file: string, type: "image" | "video") {
  row(sessionId);
  run("INSERT INTO media (session_id, file, type, added_at) VALUES (?, ?, ?, ?)", sessionId, file, type, new Date().toISOString());
  changed();
}

export function deleteMedia(id: number) {
  const m = get<MediaRow>("SELECT * FROM media WHERE id = ?", id);
  if (!m) return;
  run("DELETE FROM media WHERE id = ?", id);
  unlink(m.file);
  changed();
}
