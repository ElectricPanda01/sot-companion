import fs from "node:fs";
import path from "node:path";

try {
  process.loadEnvFile(".env");
} catch {
  // .env is optional
}

const env = process.env;
export const PORT = Number(env.PORT) || 5070;
/** Only this computer by default. The Docker image sets 0.0.0.0. */
export const HOST = env.HOST || "127.0.0.1";
export const APP_TOKEN = (env.APP_TOKEN || "").trim();
export const DATA_DIR = path.resolve(env.DATA_DIR || "data");
export const MEDIA_DIR = path.join(DATA_DIR, "media");
export const BACKUP_DIR = path.join(DATA_DIR, "backups");
export const DB_FILE = env.DB_FILE || path.join(DATA_DIR, "companion.db");
/** Old app's data folder, imported once when this app's database is new. */
export const OLD_DATA_DIR = env.OLD_DATA_DIR || "";
export const CLIENT_DIR = path.resolve("dist/client");

export const CALENDAR_ID = env.CALENDAR_ID || "";
export const CALENDAR_KEY = env.CALENDAR_KEY || "";

/** The extension's files, offered as a download. */
export const EXTENSION_DIR = path.resolve("extension");
/** The program that shows the companion over the game. */
export const OVERLAY_DIR = path.resolve("overlay");

/** Where the profile is read. Only tests change it. */
export const GAME_URL = env.GAME_URL || "https://www.seaofthieves.com";

/** Edge or Chrome on this computer, for syncing without the extension. Empty in Docker, and where no window can open. */
export const BROWSER = (() => {
  const windows = [env["ProgramFiles(x86)"], env.ProgramFiles, env.LOCALAPPDATA].filter((d) => d !== undefined);
  const places = {
    win32: ["Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"].flatMap((p) => windows.map((d) => path.join(d, p))),
    darwin: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"],
    linux: env.DISPLAY || env.WAYLAND_DISPLAY ? ["/usr/bin/google-chrome", "/usr/bin/microsoft-edge", "/usr/bin/chromium"] : [],
  }[process.platform as string];
  return [env.BROWSER_PATH, ...(places ?? [])].find((p) => p && fs.existsSync(p)) ?? "";
})();

/** A time zone name such as America/Los_Angeles. Anything the system doesn't know is left out. */
export const TIME_ZONE = ((zone) => {
  if (!zone) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return zone;
  } catch {
    console.error(`TZ is set to "${zone}", which isn't a time zone name like America/Los_Angeles. It is ignored.`);
    return null;
  }
})((env.TZ || "").trim());
export const MAX_UPLOAD = 200 * 1024 * 1024;

export function ensureDirs() {
  try {
    for (const d of [DATA_DIR, MEDIA_DIR, BACKUP_DIR]) fs.mkdirSync(d, { recursive: true });
    fs.accessSync(DATA_DIR, fs.constants.W_OK);
  } catch (e) {
    const owner = fs.statSync(DATA_DIR, { throwIfNoEntry: false });
    console.error(`The data folder ${DATA_DIR} can't be written to (${errorText(e)}).${owner ? ` In Docker, set PUID=${owner.uid} and PGID=${owner.gid}, the owner of that folder.` : ""}`);
    process.exit(1);
  }
}

export const log = (area: string, message: string) => console.log(`${new Date().toISOString()} [${area}] ${message}`);
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
