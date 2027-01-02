import { promisify } from "node:util";
import { gunzipSync, gzip } from "node:zlib";
import { companyById } from "../shared/companies.ts";
import type { Company, GradeStep, Item, ItemDetail, Profile } from "../shared/types.ts";
import { publish } from "./bus.ts";
import { log } from "./config.ts";
import { all, get, readKv, run, tx, writeKv } from "./db.ts";
import { commendationsFinished } from "./notify.ts";
import { type BuiltItem, buildItems, type CatalogRow } from "./items.ts";
import { PARSER_VERSION, type ParsedProfile, parseProfile, profileProblem, unwrap } from "./profile-parse.ts";
import { addLifetimeGold, onProfileImported } from "./sessions.ts";

const SECTIONS = ["achievements", "balance", "captaincy", "chest", "flameheart", "overview", "piratelord", "reputation", "seasons-progress"];

export class ImportError extends Error {}

function storedRaw(): Record<string, unknown> | null {
  const row = get<{ body: Uint8Array }>("SELECT body FROM raw_profile WHERE id = 1");
  return row ? JSON.parse(gunzipSync(row.body).toString("utf8")) : null;
}

export const hasProfile = () => !!get("SELECT 1 FROM raw_profile");

/** Stores an export and everything derived from it, or throws ImportError and changes nothing. */
export async function importProfile(payload: unknown, source: string, syncedAt = new Date().toISOString()): Promise<ParsedProfile> {
  const problem = profileProblem(payload);
  if (problem) throw new ImportError(`This export can't be used. ${problem}`);

  let raw = unwrap(payload);
  const previous = storedRaw();
  // The pirate's name is only on the profile page, so a sync in the background may not have it.
  if (!raw.gamertag && previous?.gamertag) raw = { ...raw, gamertag: previous.gamertag };
  const samePirate = previous && previous.gamertag === raw.gamertag;
  if (samePirate) {
    // A section that failed to download keeps its last good copy.
    const kept = SECTIONS.filter((s) => !raw[s] && previous[s]);
    if (kept.length) log("import", `missing sections kept from the last sync: ${kept.join(", ")}`);
    raw = { ...Object.fromEntries(kept.map((s) => [s, previous[s]])), ...Object.fromEntries(Object.entries(raw).filter(([, v]) => v != null)) };
  }

  const parsed = parseProfile(raw);
  const before = get<{ n: number }>("SELECT count(*) n FROM items WHERE known = 1 AND kind = 'commendation'")?.n ?? 0;
  const after = parsed.items.filter((i) => i.kind === "commendation").length;
  if (samePirate && after < before / 2) throw new ImportError(`This export lists only ${after} commendations and the last one had ${before}. Kept the last one.`);

  const body = await promisify(gzip)(JSON.stringify(raw));
  const finished = () => all<{ id: string; name: string }>("SELECT id, name FROM items WHERE completed = 1 AND kind = 'commendation'");
  const had = samePirate ? new Set(finished().map((i) => i.id)) : null;
  tx(() => {
    run("INSERT INTO raw_profile (id, synced_at, source, body) VALUES (1, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET synced_at = excluded.synced_at, source = excluded.source, body = excluded.body", syncedAt, source, body);
    writeDerived(parsed);
    onProfileImported();
  });
  log("import", `${parsed.items.length} items from ${source}`);
  publish("state", "items", "sessions");
  if (had) commendationsFinished(finished().filter((i) => !had.has(i.id)));
  return parsed;
}

/** Rebuilds items after the catalog changes. */
export function rebuildItems() {
  const raw = storedRaw();
  const unmatched = tx(() => writeDerived(raw ? parseProfile(raw) : null));
  publish("state", "items");
  return unmatched;
}

/** After an update, reads the stored export again so new details show without waiting for a sync. */
export function rereadProfile() {
  if (!hasProfile() || readKv("parserVersion", 1) >= PARSER_VERSION) return;
  rebuildItems();
  addLifetimeGold();
  log("import", "the stored profile was read again after an update");
}

function readCatalog(): CatalogRow[] {
  return all<any>("SELECT * FROM catalog ORDER BY rowid").map((r) => ({
    sotdbId: r.sotdb_id, key: r.match_key, name: r.name, description: r.description, path: JSON.parse(r.path),
    image: r.image, url: r.url, steps: JSON.parse(r.steps), rewards: JSON.parse(r.rewards),
  }));
}

function writeDerived(parsed: ParsedProfile | null): string[] {
  if (parsed) {
    const { items: _items, companies, ...profile } = parsed;
    writeKv("profile", profile);
    writeKv("parserVersion", PARSER_VERSION);
    run("DELETE FROM companies");
    for (const c of companies) run("INSERT INTO companies (id, level, progress, distinction, rank, motto) VALUES (?, ?, ?, ?, ?, ?)", c.id, c.level, c.progress, c.distinction, c.rank, c.motto);
  }
  const { items, unmatched } = buildItems(parsed?.items ?? null, readCatalog());
  run("DELETE FROM items");
  items.forEach((i: BuiltItem, n) =>
    run(
      `INSERT INTO items (id, kind, name, description, company, grp, arc, image, official_image, completed, value, threshold, target,
        grade, max_grade, legacy, known, steps, rewards, sotdb_url, unlocked_at, twin_id, sort) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      i.id, i.kind, i.name, i.description, i.company, i.group, i.arc, i.image, i.officialImage, Number(i.completed), i.value, i.threshold, i.target,
      i.grade, i.maxGrade, Number(i.legacy), Number(i.known), JSON.stringify(i.steps), JSON.stringify(i.rewards), i.sotdbUrl, i.unlockedAt, i.twinId, n,
    ),
  );
  writeKv("itemsVersion", readKv("itemsVersion", 0) + 1);
  writeKv("unmatched", unmatched);
  return unmatched;
}

export function readProfile(): Profile | null {
  const row = get<{ synced_at: string; source: string }>("SELECT synced_at, source FROM raw_profile WHERE id = 1");
  const stored = readKv<Omit<Profile, "syncedAt" | "source"> | null>("profile", null);
  return row && stored ? { ...stored, syncedAt: row.synced_at, source: row.source } : null;
}

export function readCompanies(): Company[] {
  const counts = new Map(
    all<{ company: string; done: number; total: number }>("SELECT company, sum(completed) done, count(*) total FROM items WHERE kind = 'commendation' GROUP BY company").map((r) => [r.company, r]),
  );
  return all<Omit<Company, "done" | "total">>("SELECT * FROM companies")
    .filter((c) => companyById(c.id).levelled)
    .map((c) => ({ ...c, done: counts.get(c.id)?.done ?? 0, total: counts.get(c.id)?.total ?? 0 }));
}

const toItem = (r: any): Item => ({
  id: r.id, kind: r.kind, name: r.name, description: r.description, company: r.company, group: r.grp, arc: r.arc, image: r.image,
  completed: !!r.completed, value: r.value, threshold: r.threshold, target: r.target, grade: r.grade, maxGrade: r.max_grade,
  legacy: !!r.legacy, known: !!r.known, rewardCount: r.reward_count ?? JSON.parse(r.rewards).length,
  needs: r.max_grade > 1 ? (JSON.parse(r.steps) as GradeStep[]).map((s) => s.need) : [],
});

const ITEM_COLUMNS = "id, kind, name, description, company, grp, arc, image, completed, value, threshold, target, grade, max_grade, legacy, known, steps, json_array_length(rewards) reward_count";
export const readItems = (): Item[] => all(`SELECT ${ITEM_COLUMNS} FROM items ORDER BY sort`).map(toItem);
export const readPins = (): Item[] => all(`SELECT ${ITEM_COLUMNS} FROM items JOIN (SELECT item_id, position, pinned_at FROM pins) p ON p.item_id = items.id ORDER BY p.position, p.pinned_at`).map(toItem);

export function readItem(id: string): ItemDetail | null {
  const r = get<any>("SELECT * FROM items WHERE id = ?", id);
  if (!r) return null;
  return { ...toItem(r), steps: JSON.parse(r.steps), rewards: JSON.parse(r.rewards), officialImage: r.official_image, sotdbUrl: r.sotdb_url, unlockedAt: r.unlocked_at, twinId: r.twin_id };
}
