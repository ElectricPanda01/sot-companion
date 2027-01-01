/** One-time import of the previous version's JSON data folder. Only reads from it. */
import fs from "node:fs";
import path from "node:path";
import { COMPANIES } from "../shared/companies.ts";
import { saveEvents } from "./calendar.ts";
import { rewardType } from "./catalog-parse.ts";
import { saveCatalog } from "./catalog.ts";
import { MEDIA_DIR } from "./config.ts";
import { all, get, run, tx, writeKv } from "./db.ts";
import { importProfile } from "./profile.ts";
import { patchSettings } from "./settings.ts";
import { decodeEntities, matchKey, toInt } from "./text.ts";

const companyByName = new Map(COMPANIES.map((c) => [matchKey(c.name), c.id]));
const cleanName = (n: unknown) => decodeEntities(typeof n === "string" ? n : (n as any)?.name).replace(/\s*[⧉↗]+\s*$/u, "").trim();
const isLink = (u: unknown): u is string => typeof u === "string" && /^https:\/\//.test(u);

export async function importOldData(dir: string): Promise<Record<string, number>> {
  const read = (...p: string[]) => {
    const file = path.join(dir, ...p);
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
  };
  const user = read("user-state", "user-data.json");
  const profileFile = path.join(dir, "user-state", "pirate-profile.json");
  if (!user && !fs.existsSync(profileFile)) throw new Error(`No data from the old app in ${dir}`);

  const counts: Record<string, number> = { profile: 0, catalog: 0, events: 0, sessions: 0, pins: 0, pinsNotFound: 0, goals: 0, eventLogs: 0, media: 0, autoLogsSkipped: 0 };

  // Catalog and calendar first, so the app is useful before its own first refresh (which still runs).
  const files = ["adventures-at-sea", "tall-tales", "creator-crew"].map((f) => read("game-data", "commendations", `${f}.json`) ?? []);
  const paths = new Map<number, string[]>();
  for (const i of files.flat()) paths.set(i.sotdbId, [i.faction, i.tallTaleGroup, i.subCategory].filter((v, k, a) => v && a.indexOf(v) === k));
  const names = new Map(files.flat().map((i: any) => [i.sotdbId, i.name]));
  const images = new Map(files.flat().map((i: any) => [i.sotdbId, i.image]));
  const rewards = Object.entries<any>(read("game-data", "sotdb", "rewards-cache.json") ?? {}).filter(([, r]) => r.sotdbId && isLink(r.url));
  if (rewards.length) {
    saveCatalog(
      rewards.map(([key, r]) => ({
        sotdbId: r.sotdbId,
        name: names.get(r.sotdbId) ?? key,
        description: decodeEntities(r.description),
        image: isLink(images.get(r.sotdbId)) ? images.get(r.sotdbId) : "",
        url: r.url,
        path: paths.get(r.sotdbId) ?? ["General"],
        steps: (r.grades ?? []).map((g: any, i: number) => ({ grade: i + 1, need: toInt(String(g.requirement).match(/^[\d,]+/)?.[0]), unit: String(g.requirement).replace(/^[\d,\s]+/, "").replace(/^times$/, "") })),
        rewards: (r.rewardItems ?? []).map((w: any) => ({ name: decodeEntities(w.name), type: rewardType(decodeEntities(w.name)), ...(isLink(w.image) ? { image: w.image } : {}), ...(isLink(w.link) ? { link: w.link } : {}) })),
      })),
    );
    counts.catalog = rewards.length;
  }
  const events = read("game-data", "calendar", "calendar-events.json") ?? [];
  if (events.length) {
    saveEvents(events.map((e: any) => ({ id: e.id, title: decodeEntities(e.title), start: new Date(e.start).toISOString(), end: new Date(e.end).toISOString(), description: decodeEntities(e.description), image: isLink(e.imageUrl) ? e.imageUrl : null, link: isLink(e.link) ? e.link : "https://calendar.seaofthieves.rarethief.com/" })));
    counts.events = events.length;
  }

  if (fs.existsSync(profileFile)) {
    await importProfile(JSON.parse(fs.readFileSync(profileFile, "utf8")), "Old app", fs.statSync(profileFile).mtime.toISOString());
    counts.profile = 1;
  }
  if (!user) return counts;

  const itemByKey = new Map<string, string>();
  for (const i of all<{ id: string; name: string; kind: string }>("SELECT id, name, kind FROM items")) itemByKey.set(`${i.kind}:${matchKey(i.name)}`, i.id);

  tx(() => {
    for (const s of (user.sessionHistory ?? []).map((h: any) => h?.current_session).filter((s: any) => s?.timestamp)) {
      const end = new Date(s.timestamp);
      const start = new Date(end.getTime() - Math.max(1, Number(s.duration_minutes) || 1) * 60_000);
      if (get("SELECT 1 FROM sessions WHERE ended_at = ?", end.toISOString())) continue;
      const unlocks = (["commendation", "achievement"] as const).flatMap((kind) =>
        (s.new_unlocks?.[`${kind}s`] ?? []).map((u: unknown) => ({ id: itemByKey.get(`${kind}:${matchKey(cleanName(u))}`) ?? null, kind, name: cleanName(u) })),
      );
      const levels = (s.faction_advancement ?? []).flatMap((f: any) => {
        const company = companyByName.get(matchKey(f.faction));
        return company ? [{ company, gained: toInt(f.levels_gained), level: toInt(f.new_level) }] : [];
      });
      const { lastInsertRowid } = run(
        "INSERT INTO sessions (started_at, ended_at, notes, excluded, gold, doubloons, ancient_coins, levels, unlocks) VALUES (?,?,?,?,?,?,?,?,?)",
        start.toISOString(), end.toISOString(), String(s.notes ?? ""), Number(!!s.exclude_from_average),
        toInt(s.currencies_earned?.gold), toInt(s.currencies_earned?.doubloons), toInt(s.currencies_earned?.ancient_coins), JSON.stringify(levels), JSON.stringify(unlocks),
      );
      counts.sessions++;
      for (const m of s.media ?? []) {
        const file = decodeURIComponent(path.basename(String(m.url ?? "")));
        const from = path.join(dir, "system", "attachments", file);
        if (!file || !fs.existsSync(from)) continue;
        const to = `old-${Number(lastInsertRowid)}-${counts.media + 1}${path.extname(file).toLowerCase()}`;
        fs.copyFileSync(from, path.join(MEDIA_DIR, to));
        run("INSERT INTO media (session_id, file, type, added_at) VALUES (?, ?, ?, ?)", lastInsertRowid, to, m.type === "video" ? "video" : "image", end.toISOString());
        counts.media++;
      }
    }

    (user.pinnedAchievements ?? []).forEach((p: any, n: number) => {
      const kind = p.isCommendation === false ? "achievement" : "commendation";
      const id = itemByKey.get(`${kind}:${matchKey(p.name)}`);
      if (!id) return void counts.pinsNotFound++;
      run("INSERT OR IGNORE INTO pins (item_id, name, pinned_at) VALUES (?, ?, ?)", id, p.name, new Date(Date.now() + n).toISOString());
      counts.pins++;
    });

    for (const g of [...(user.dailyGoals ?? []), ...(user.customGoals ?? [])]) {
      if (!g?.text) continue;
      run("INSERT INTO goals (text, done, created_at) VALUES (?, ?, ?)", String(g.text), Number(!!g.completed), g.createdAt ?? new Date().toISOString());
      counts.goals++;
    }

    for (const l of user.eventLogs ?? []) {
      // The old app also logged 0-second entries for unlocks and uploads. Those belong to sessions, not timings.
      if (!(l.durationSeconds > 0)) {
        counts.autoLogsSkipped++;
        continue;
      }
      run("INSERT INTO event_logs (event, crew, seconds, notes, at) VALUES (?, ?, ?, ?, ?)", String(l.eventName), toInt(l.crewSize) || 1, toInt(l.durationSeconds), String(l.notes ?? ""), l.timestamp);
      counts.eventLogs++;
    }

    writeKv("notes", String(user.notes ?? ""));
    const old = read("settings", "custom-settings.json")?.autoSync;
    patchSettings({ setupDone: true, ...(old?.intervalMinutes ? { syncMinutes: old.intervalMinutes } : {}) });
  });
  return counts;
}
