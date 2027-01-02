/**
 * Syncs without the extension when the companion runs on a PC: a hidden Edge or Chrome, with a browser
 * profile of its own, reads the pirate's profile on the user's schedule. The user signs in themselves, in
 * a normal window. The sign-in stays in that browser profile on this PC, and this only ever reads.
 */
import fs from "node:fs";
import path from "node:path";
import type { Browser, Page } from "puppeteer-core";
import { BROWSER, DATA_DIR, errorText, GAME_URL, log } from "./config.ts";
import { disconnect, heartbeat, ownBrowser } from "./helper.ts";
import { importProfile } from "./profile.ts";

/** Holds the Xbox sign-in, so it is kept out of backups, Git and the Docker image. */
const SIGN_IN_DIR = path.join(DATA_DIR, "browser-sign-in");
const PARTS = ["achievements", "balance", "captaincy", "chest", "flameheart", "overview", "piratelord", "reputation", "seasons-progress"];
const SIGN_IN_WAIT = 10 * 60_000;
const SIGN_IN = "Sign in to Sea of Thieves to keep syncing.";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

let state = "idle";
let message = "";
let browser: Browser | null = null;
let running: Promise<void> | null = null;
let pending: "" | "auto" | "user" = "";
let lastTry = 0;
let wasOn = false;
let stopping = false;
const wanted = () => !stopping && ownBrowser();

const set = (next: string, text = "") => {
  if (text && text !== message) log("browser", text);
  state = next;
  message = text;
};

async function open(visible: boolean): Promise<Page> {
  // Only installed where it can be used, so the Docker image does without it.
  const { default: puppeteer } = await import("puppeteer-core").catch(() => {
    throw new Error("A part is missing. Stop the companion, run npm install in its folder, and start it again.");
  });
  browser = await puppeteer.launch({ executablePath: BROWSER, headless: !visible, pipe: true, defaultViewport: null, userDataDir: SIGN_IN_DIR });
  const page = (await browser.pages())[0] ?? (await browser.newPage());
  await page.goto(`${GAME_URL}/profile/overview`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  return page;
}

async function close() {
  const b = browser;
  browser = null;
  await b?.close().catch(() => {});
}

/** Reads the profile the way the page does. Null when nobody is signed in. */
async function read(page: Page): Promise<unknown> {
  if (!page.url().startsWith(GAME_URL)) return null;
  return page.evaluate(async (parts) => {
    const get = async (part: string) => {
      const res = await fetch(`/api/profilev2/${part}?_=${Date.now()}`, { cache: "no-store" }).catch(() => null);
      return res?.ok ? res.json().catch(() => null) : null;
    };
    const balance = await get("balance");
    if (!balance || !/"gold"/i.test(JSON.stringify(balance))) return null;
    const data: Record<string, unknown> = { v: 2, balance };
    await Promise.all(
      parts.map(async (p) => {
        const part = p !== "balance" && (await get(p));
        if (part) data[p] = part;
      }),
    );
    // The pirate's name is only on the page, which fills itself in after loading.
    const text = (s: string) => document.querySelector(s)?.textContent?.trim();
    for (let k = 0; k < 12 && !data.gamertag; k++) {
      data.gamertag = text(".pirate-balance__gamertag") || text(".username");
      if (!data.gamertag) await new Promise((r) => setTimeout(r, 500));
    }
    data.avatarUrl = document.querySelector(".pirate-balance__avatar img, .avatar img, img[alt*='avatar']")?.getAttribute("src") ?? undefined;
    return data;
  }, PARTS);
}

/** Opens the profile and keeps looking until it can be read, the time is up, or the window is closed. */
async function readWithin(ms: number, visible: boolean) {
  try {
    const page = await open(visible).catch((e) => {
      if (browser && !browser.connected) return null; // the window was closed while it loaded
      throw e;
    });
    for (const end = Date.now() + ms; page && Date.now() < end && browser?.connected && wanted(); await wait(1500)) {
      // A page that is just moving on, such as during sign-in, can't be read yet.
      const data = await read(page).catch(() => null);
      if (data) return data;
    }
    return null;
  } finally {
    await close();
  }
}

/** `asked`: the user wants it now, so a window may open for the sign-in. Otherwise nothing gets in the way of the game. */
async function sync(asked: boolean) {
  lastTry = Date.now();
  const knownOut = state === "sign-in" || !fs.existsSync(SIGN_IN_DIR);
  try {
    let data: unknown = null;
    if (!asked || !knownOut) {
      set("syncing", "Reading your profile.");
      data = await readWithin(12_000, false);
    }
    if (!data && asked && wanted()) {
      set("window", "Sign in to Sea of Thieves in the window that opened on the computer running the companion.");
      data = await readWithin(SIGN_IN_WAIT, true);
    }
    if (!wanted()) return;
    if (!data) return set("sign-in", SIGN_IN);
    const p = await importProfile(data, "Browser");
    set("idle");
    log("browser", `synced ${p.name}`);
  } catch (e) {
    if (wanted()) set("error", errorText(e));
  }
}

const start = (asked: boolean) => void (running ??= sync(asked).finally(() => (running = null)));

function tick() {
  if (!ownBrowser()) {
    if (wasOn) {
      wasOn = false;
      pending = "";
      void close();
      set("idle");
      disconnect();
    }
    return;
  }
  const want = heartbeat(state, message, true);
  if (want.syncNow && state !== "window") pending = want.asked ? "user" : pending || "auto";
  if (!wasOn) {
    wasOn = true;
    pending = "user"; // just turned on, so the user is here to sign in
  }
  if (running) return;
  if (pending) {
    const asked = pending === "user";
    pending = "";
    start(asked);
  } else if (want.enabled && Date.now() - lastTry >= want.minutes * 60_000) start(false);
}

export function startBrowserSync() {
  if (!BROWSER) return;
  wasOn = ownBrowser(); // a restart isn't a reason to open a window
  setInterval(tick, 2000).unref();
}

/** Deletes the browser profile with the Xbox sign-in in it. */
export async function signOut() {
  stopping = true;
  try {
    pending = "";
    await close();
    await running;
    fs.rmSync(SIGN_IN_DIR, { recursive: true, force: true, maxRetries: 20, retryDelay: 150 });
  } finally {
    stopping = false;
  }
  if (ownBrowser()) set("sign-in", SIGN_IN);
}
