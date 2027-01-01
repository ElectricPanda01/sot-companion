import fs from "node:fs";
import path from "node:path";
import { COMPANIES } from "../shared/companies.ts";
import type { LevelGain, Media, Session, Unlock } from "../shared/types.ts";
import { publish } from "./bus.ts";
import { MEDIA_DIR } from "./config.ts";
import { all, get, readKv, run } from "./db.ts";

/** What the profile looked like at one moment, kept so a session can be measured against it. */
export interface Snapshot { gold: number; doubloons: number; ancientCoins: number; levels: Record<string, number>; done: string[] }
export interface SessionResult { gold: number; doubloons: number; ancientCoins: number; levels: LevelGain[]; unlocks: Unlock[] }

export class SessionError extends Error {}

const EMPTY: SessionResult = { gold: 0, doubloons: 0, ancientCoins: 0, levels: [], unlocks: [] };

/** Compares two snapshots. Money is a plain difference: negative when more was spent than earned. */
export function compare(from: Snapshot, to: Snapshot, lookup: (id: string) => Unlock | null, removed: string[] = []): SessionResult {
  const before = new Set([...from.done, ...removed]);
  return {
    gold: to.gold - from.gold,
    doubloons: to.doubloons - from.doubloons,
    ancientCoins: to.ancientCoins - from.ancientCoins,
    levels: COMPANIES.flatMap((c) => {
      const a = from.levels[c.id];
      const b = to.levels[c.id];
      return a !== undefined && b > a ? [{ company: c.id, gained: b - a, level: b }] : [];
    }),
    unlocks: to.done.filter((id) => !before.has(id)).flatMap((id) => lookup(id) ?? []),
  };
}

function snapshot(): Snapshot | null {
  const p = readKv<{ gold: number; doubloons: number; ancientCoins: number } | null>("profile", null);
  if (!p) return null;
  return {
    gold: p.gold,
    doubloons: p.doubloons,
    ancientCoins: p.ancientCoins,
    levels: Object.fromEntries(all<{ id: string; level: number }>("SELECT id, level FROM companies").map((c) => [c.id, c.level])),
    done: all<{ id: string }>("SELECT id FROM items WHERE completed = 1").map((r) => r.id),
  };
}

const lookupUnlock = (id: string) => get<Unlock>("SELECT id, kind, name FROM items WHERE id = ?", id) ?? null;

interface Row {
  id: number; started_at: string; ended_at: string | null; notes: string; excluded: number; original_start: string | null; original_end: string | null;
  baseline: string | null; removed: string; gold: number; doubloons: number; ancient_coins: number; levels: string; unlocks: string;
}

function resultOf(r: Row): SessionResult {
  if (r.ended_at) return { gold: r.gold, doubloons: r.doubloons, ancientCoins: r.ancient_coins, levels: JSON.parse(r.levels), unlocks: JSON.parse(r.unlocks) };
  const now = snapshot();
  return r.baseline && now ? compare(JSON.parse(r.baseline), now, lookupUnlock, JSON.parse(r.removed)) : EMPTY;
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

export function startSession() {
  if (activeSession()) throw new SessionError("A session is already running.");
  const base = snapshot();
  run("INSERT INTO sessions (started_at, baseline) VALUES (?, ?)", new Date().toISOString(), base && JSON.stringify(base));
  changed();
}

/** A session started before the first ever sync measures from that first sync. */
export function onProfileImported() {
  const open = get<Row>("SELECT * FROM sessions WHERE ended_at IS NULL AND baseline IS NULL");
  if (open) run("UPDATE sessions SET baseline = ? WHERE id = ?", JSON.stringify(snapshot()), open.id);
}

export function endSession(id: number) {
  const r = row(id);
  if (r.ended_at) throw new SessionError("That session has already ended.");
  const res = resultOf(r);
  run(
    "UPDATE sessions SET ended_at = ?, gold = ?, doubloons = ?, ancient_coins = ?, levels = ?, unlocks = ?, baseline = NULL WHERE id = ?",
    new Date().toISOString(), res.gold, res.doubloons, res.ancientCoins, JSON.stringify(res.levels), JSON.stringify(res.unlocks), id,
  );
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
    else run("UPDATE sessions SET removed = ? WHERE id = ?", JSON.stringify([...new Set([...JSON.parse(r.removed), patch.removeUnlock])]), id);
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
