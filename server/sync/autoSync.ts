/**
 * Puppeteer-driven auto-sync: keeps a logged-in seaofthieves.com session in a local Chromium
 * profile and periodically pulls the profile API into data/user-state/pirate-profile.json.
 */
import type { Browser, Page } from "puppeteer";
import { PUPPETEER_DATA_DIR, log } from "../config";
import { getSettings, onSettingsChange } from "../storage/settings";
import { hasProfileData, saveRawProfile } from "../storage/profileStore";

const PROFILE_URL = "https://www.seaofthieves.com/profile/overview";
const LOGIN_WAIT_MS = 5 * 60 * 1000;

let browser: Browser | null = null;
let profilePage: Page | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let starting: Promise<AutoSyncResult> | null = null;
let syncing = false;

export type AutoSyncResult = { status: "started" | "already_running" | "stopped" } | { status: "error"; message: string };

async function launch(headless: boolean): Promise<Browser> {
  const puppeteer = (await import("puppeteer")).default;
  return puppeteer.launch({
    headless,
    defaultViewport: null,
    userDataDir: PUPPETEER_DATA_DIR,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
}

async function isLoggedIn(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    try {
      const res = await fetch("/api/profilev2/balance");
      return res.ok;
    } catch {
      return !!document.querySelector(".pirate-balance__gamertag") || !!document.querySelector(".username");
    }
  });
}

async function performSync(page: Page) {
  if (syncing) return;
  syncing = true;
  try {
    const data = await page.evaluate(async () => {
      const endpoints = ["achievements", "balance", "captaincy", "chest", "flameheart", "overview", "piratelord", "reputation", "seasons-progress"];
      const gamertag = document.querySelector(".pirate-balance__gamertag")?.textContent || document.querySelector(".username")?.textContent || "Pirate";
      const avatarImg = document.querySelector(".pirate-balance__avatar img") || document.querySelector(".avatar img") || document.querySelector("img[alt*='avatar']");
      const payload: Record<string, unknown> = { v: 2, gamertag, avatarUrl: avatarImg ? avatarImg.getAttribute("src") : "" };
      const lm = window.location.href.match(/^https:\/\/www\.seaofthieves\.com\/(?:([a-zA-Z\-_]+)\/)?profile\/overview/);
      if (lm && lm[1]) payload.locale = lm[1];
      await Promise.all(
        endpoints.map(async (ep) => {
          try {
            const res = await fetch(`https://www.seaofthieves.com/api/profilev2/${ep}?_=${Date.now()}`, { cache: "no-store" });
            if (!res.ok) return;
            const text = (await res.text()).trim();
            if (text.startsWith("{") || text.startsWith("[")) payload[ep] = JSON.parse(text);
          } catch {
            // individual endpoint failures are tolerated; hasProfileData() decides if the result is usable
          }
        }),
      );
      return payload;
    });

    // Only replace the stored profile when real game data came back. An expired login returns just
    // the wrapper fields, which previously overwrote a good profile with an empty one.
    if (hasProfileData(data)) {
      await saveRawProfile(data);
      log.sync(`Pulled and saved profile data for ${data.gamertag} at ${new Date().toLocaleTimeString()}`);
    } else {
      log.sync("No profile data returned — the login may have expired. Kept the previous profile.");
    }
  } catch (err) {
    console.error("[Auto-Sync] Sync error:", (err as Error).message);
  } finally {
    syncing = false;
  }
}

function schedule(intervalMinutes: number) {
  if (timer) clearInterval(timer);
  timer = setInterval(() => {
    if (profilePage && !profilePage.isClosed()) performSync(profilePage);
  }, intervalMinutes * 60 * 1000);
  log.server(`Auto-sync every ${intervalMinutes} minute(s).`);
}

async function doStart(): Promise<AutoSyncResult> {
  let candidate: Browser | null = null;
  try {
    log.server("Launching Puppeteer browser for Auto-Sync…");
    candidate = await launch(true);
    let page = await candidate.newPage();
    await page.goto(PROFILE_URL, { waitUntil: "networkidle2", timeout: 60000 });

    if (!(await isLoggedIn(page))) {
      log.server("Not logged in. Opening a visible browser so you can sign in…");
      await candidate.close();
      candidate = await launch(false);
      page = await candidate.newPage();
      await page.goto(PROFILE_URL, { timeout: 60000 });

      const deadline = Date.now() + LOGIN_WAIT_MS;
      let loggedIn = false;
      while (!loggedIn && Date.now() < deadline && candidate.connected) {
        await new Promise((r) => setTimeout(r, 5000));
        loggedIn = await isLoggedIn(page).catch(() => false);
      }
      if (!loggedIn) return { status: "error", message: "Login timed out after 5 minutes or the browser was closed." };

      log.server("Login detected! Switching to headless mode…");
      await candidate.close();
      candidate = await launch(true);
      page = await candidate.newPage();
      await page.goto(PROFILE_URL, { timeout: 60000 });
    } else {
      log.server("Found an existing login session. Proceeding headless.");
    }

    browser = candidate;
    profilePage = page;
    candidate = null; // ownership transferred; don't close in finally

    browser.on("disconnected", () => {
      log.server("Puppeteer browser disconnected. Stopping auto-sync.");
      stopAutoSync();
    });

    await performSync(page);
    schedule(getSettings().autoSync.intervalMinutes);
    return { status: "started" };
  } catch (err) {
    console.error("[Server] Auto-Sync error:", err);
    return { status: "error", message: (err as Error).message || String(err) };
  } finally {
    // Any browser still owned here belongs to a failed start — never leak a Chromium process.
    if (candidate) await candidate.close().catch(() => undefined);
  }
}

export function startAutoSync(): Promise<AutoSyncResult> {
  if (browser) return Promise.resolve({ status: "already_running" });
  if (!starting) starting = doStart().finally(() => (starting = null));
  return starting;
}

export function stopAutoSync(): AutoSyncResult {
  if (timer) clearInterval(timer);
  timer = null;
  const b = browser;
  browser = null;
  profilePage = null;
  if (b) b.close().catch(() => undefined);
  return { status: "stopped" };
}

export function getAutoSyncStatus() {
  return { isRunning: !!browser, isStarting: !!starting, isSyncing: syncing };
}

onSettingsChange((next, prev) => {
  if (browser && next.autoSync.intervalMinutes !== prev.autoSync.intervalMinutes) schedule(next.autoSync.intervalMinutes);
});
