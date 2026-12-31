import fs from "fs";
import path from "path";

export const IS_PRODUCTION = process.env.NODE_ENV === "production";
export const PORT = parseInt(process.env.PORT || "3000", 10);
// Bind to all interfaces by default to preserve existing behaviour (LAN/NAS access). Set
// HOST=127.0.0.1 to restrict the app to this machine only.
export const HOST = process.env.HOST || "0.0.0.0";
// Optional shared secret. When set, every non-GET /api request must carry it in the
// X-App-Token header. Leave unset for a purely local install.
export const APP_TOKEN = (process.env.APP_TOKEN || "").trim();

// Public browser key published by the Rare Thief calendar site. Overridable via env so it can be
// rotated without a code change.
export const RARE_THIEF_CALENDAR_ID =
  process.env.RARE_THIEF_CALENDAR_ID || "c_10fomfvgafp5atjgb2t8i190i4@group.calendar.google.com";
export const RARE_THIEF_CALENDAR_KEY =
  process.env.RARE_THIEF_CALENDAR_KEY || "AIzaSyAGMA7x4YMgXyEo1SvStY8Rm0x0jOj8AgI";

export const ROOT_DIR = process.cwd();
export const DATA_DIR = path.join(ROOT_DIR, "data");
export const SETTINGS_DIR = path.join(DATA_DIR, "settings");
export const USER_STATE_DIR = path.join(DATA_DIR, "user-state");
export const GAME_DATA_DIR = path.join(DATA_DIR, "game-data");
export const SYSTEM_DIR = path.join(DATA_DIR, "system");
export const MEDIA_DIR = path.join(SYSTEM_DIR, "attachments");
export const PUPPETEER_DATA_DIR = path.join(SYSTEM_DIR, "puppeteer_profile");
export const CLIENT_DIST_DIR = path.join(ROOT_DIR, "dist", "client");

export const FILES = {
  customSettings: path.join(SETTINGS_DIR, "custom-settings.json"),
  pirateProfile: path.join(USER_STATE_DIR, "pirate-profile.json"),
  userData: path.join(USER_STATE_DIR, "user-data.json"),
  legacyTracker: path.join(USER_STATE_DIR, "session-tracker.json"),
  calendar: path.join(GAME_DATA_DIR, "calendar", "calendar-events.json"),
  adventures: path.join(GAME_DATA_DIR, "commendations", "adventures-at-sea.json"),
  tallTales: path.join(GAME_DATA_DIR, "commendations", "tall-tales.json"),
  creatorCrew: path.join(GAME_DATA_DIR, "commendations", "creator-crew.json"),
  milestones: path.join(GAME_DATA_DIR, "sotdb", "milestones.json"),
  rewardsCache: path.join(GAME_DATA_DIR, "sotdb", "rewards-cache.json"),
  allGradesMarker: path.join(GAME_DATA_DIR, "sotdb", "all-grades.json"),
  httpCache: path.join(GAME_DATA_DIR, "sotdb", "http-cache.json"),
  scrapeStatus: path.join(GAME_DATA_DIR, "sotdb", "scrape-status.json"),
};

export const CATALOG_TTL_MS = 7 * 86400000;

export function ensureDataDirs() {
  [
    DATA_DIR,
    SETTINGS_DIR,
    USER_STATE_DIR,
    GAME_DATA_DIR,
    SYSTEM_DIR,
    MEDIA_DIR,
    PUPPETEER_DATA_DIR,
    path.join(GAME_DATA_DIR, "calendar"),
    path.join(GAME_DATA_DIR, "commendations"),
    path.join(GAME_DATA_DIR, "sotdb"),
  ].forEach((dir) => fs.mkdirSync(dir, { recursive: true }));
}

export const log = {
  server: (msg: string) => console.log(`\x1b[36m[Server]\x1b[0m ${msg}`),
  sotdb: (msg: string) => console.log(`\x1b[33m[SoTDB]\x1b[0m ${msg}`),
  calendar: (msg: string) => console.log(`\x1b[93m[Calendar]\x1b[0m ${msg}`),
  sync: (msg: string) => console.log(`\x1b[34m[Auto-Sync]\x1b[0m ${msg}`),
  system: (msg: string) => console.log(`\x1b[35m[System]\x1b[0m ${msg}`),
  import: (msg: string) => console.log(`\x1b[32m[Import]\x1b[0m ${msg}`),
};
