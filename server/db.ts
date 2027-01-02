import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { DB_FILE, ensureDirs } from "./config.ts";

/**
 * Each entry upgrades the schema by one version. Never edit a released entry; append a new one.
 */
const MIGRATIONS = [
  `
  CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;

  -- The last good profile export, compressed. Everything in "items" can be rebuilt from it.
  CREATE TABLE raw_profile (id INTEGER PRIMARY KEY CHECK (id = 1), synced_at TEXT NOT NULL, source TEXT NOT NULL, body BLOB NOT NULL);

  CREATE TABLE companies (
    id TEXT PRIMARY KEY, level INTEGER NOT NULL, progress REAL NOT NULL, distinction INTEGER NOT NULL,
    rank TEXT NOT NULL, motto TEXT NOT NULL
  );

  CREATE TABLE items (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, description TEXT NOT NULL,
    company TEXT NOT NULL, grp TEXT NOT NULL, arc TEXT NOT NULL,
    image TEXT NOT NULL, official_image TEXT NOT NULL,
    completed INTEGER NOT NULL, value REAL NOT NULL, threshold REAL NOT NULL, target REAL NOT NULL,
    grade INTEGER NOT NULL, max_grade INTEGER NOT NULL, legacy INTEGER NOT NULL, known INTEGER NOT NULL,
    steps TEXT NOT NULL, rewards TEXT NOT NULL, sotdb_url TEXT, unlocked_at TEXT, twin_id TEXT, sort INTEGER NOT NULL
  );
  CREATE INDEX items_company ON items (company, completed);

  CREATE TABLE catalog (
    sotdb_id INTEGER PRIMARY KEY, match_key TEXT NOT NULL, name TEXT NOT NULL, description TEXT NOT NULL,
    path TEXT NOT NULL, image TEXT NOT NULL, url TEXT NOT NULL, steps TEXT NOT NULL, rewards TEXT NOT NULL
  );

  CREATE TABLE pins (item_id TEXT PRIMARY KEY, name TEXT NOT NULL, pinned_at TEXT NOT NULL);
  CREATE TABLE goals (id INTEGER PRIMARY KEY, text TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);

  CREATE TABLE sessions (
    id INTEGER PRIMARY KEY, started_at TEXT NOT NULL, ended_at TEXT,
    notes TEXT NOT NULL DEFAULT '', excluded INTEGER NOT NULL DEFAULT 0,
    original_start TEXT, original_end TEXT,
    baseline TEXT, removed TEXT NOT NULL DEFAULT '[]',
    gold INTEGER NOT NULL DEFAULT 0, doubloons INTEGER NOT NULL DEFAULT 0, ancient_coins INTEGER NOT NULL DEFAULT 0,
    levels TEXT NOT NULL DEFAULT '[]', unlocks TEXT NOT NULL DEFAULT '[]'
  );
  CREATE UNIQUE INDEX one_open_session ON sessions ((ended_at IS NULL)) WHERE ended_at IS NULL;

  CREATE TABLE media (
    id INTEGER PRIMARY KEY, session_id INTEGER NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
    file TEXT NOT NULL, type TEXT NOT NULL, added_at TEXT NOT NULL
  );
  CREATE INDEX media_session ON media (session_id);

  CREATE TABLE event_logs (
    id INTEGER PRIMARY KEY, event TEXT NOT NULL, crew INTEGER NOT NULL, seconds INTEGER NOT NULL,
    notes TEXT NOT NULL, at TEXT NOT NULL
  );

  CREATE TABLE calendar (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, starts TEXT NOT NULL, ends TEXT NOT NULL,
    description TEXT NOT NULL, image TEXT, link TEXT NOT NULL
  );
  CREATE INDEX calendar_starts ON calendar (starts);

  CREATE TABLE sources (
    name TEXT PRIMARY KEY, last_attempt TEXT, last_success TEXT, last_error TEXT,
    count INTEGER NOT NULL DEFAULT 0, warnings TEXT NOT NULL DEFAULT '[]'
  );
  `,
  `
  ALTER TABLE pins ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
  UPDATE pins SET position = (SELECT count(*) FROM pins p WHERE p.pinned_at < pins.pinned_at);

  -- "spent" is what was bought during a session; "track" adds up every rise in the balance while one runs.
  ALTER TABLE sessions ADD COLUMN spent TEXT NOT NULL DEFAULT '{"gold":0,"doubloons":0,"ancientCoins":0}';
  ALTER TABLE sessions ADD COLUMN track TEXT;
  `,
  `
  -- Hourglass battles fought and won during a session, for each side.
  ALTER TABLE sessions ADD COLUMN battles TEXT NOT NULL DEFAULT '{"servants":{"battles":0,"wins":0},"guardians":{"battles":0,"wins":0}}';
  `,
];

ensureDirs();
export const db = new DatabaseSync(DB_FILE);
db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

const version = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
export const isNewDatabase = version === 0;
if (version > MIGRATIONS.length) throw new Error(`This database was written by a newer version of the app (schema ${version}).`);
for (let v = version; v < MIGRATIONS.length; v++) {
  tx(() => {
    db.exec(MIGRATIONS[v]);
    db.exec(`PRAGMA user_version = ${v + 1}`);
  });
}

type Args = SQLInputValue[];
type Statement = ReturnType<typeof db.prepare>;
const statements = new Map<string, Statement>();
function statement(sql: string): Statement {
  let s = statements.get(sql);
  if (!s) statements.set(sql, (s = db.prepare(sql)));
  return s;
}

export const all = <T>(sql: string, ...args: Args) => statement(sql).all(...args) as T[];
export const get = <T>(sql: string, ...args: Args) => statement(sql).get(...args) as T | undefined;
export const run = (sql: string, ...args: Args) => statement(sql).run(...args);

/** Runs `fn` in a transaction: either all of its writes happen or none do. */
export function tx<T>(fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export function readKv<T>(key: string, fallback: T): T {
  const row = get<{ value: string }>("SELECT value FROM kv WHERE key = ?", key);
  return row ? (JSON.parse(row.value) as T) : fallback;
}
export const writeKv = (key: string, value: unknown) =>
  run("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, JSON.stringify(value));
