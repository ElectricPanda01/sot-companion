/**
 * Optional sync helper. Runs on the PC you play on, opens your Sea of Thieves profile in its own
 * Edge or Chrome profile, and sends the data to your companion. You sign in yourself, in a normal
 * window; the sign-in stays in the "profile" folder on this PC and is never sent anywhere.
 * It only reads, and stops to ask when the site wants a person.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
try {
  process.loadEnvFile(path.join(here, ".env"));
} catch {
  // settings can also come from the environment
}
const SERVER = (process.env.COMPANION_URL || "http://localhost:5070").replace(/\/+$/, "");
const TOKEN = (process.env.APP_TOKEN || "").trim();
const PROFILE = "https://www.seaofthieves.com/profile/overview";
const PARTS = ["achievements", "balance", "captaincy", "chest", "flameheart", "overview", "piratelord", "reputation", "seasons-progress"];
const SIGN_IN_WAIT = 10 * 60_000;
const BEAT = 15_000;

const log = (text) => console.log(`${new Date().toLocaleTimeString()}  ${text}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function findBrowser() {
  const roots = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
  const places = [
    process.env.BROWSER_PATH,
    ...["Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"].flatMap((p) => roots.map((r) => path.join(r, p))),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ];
  return places.find((p) => p && fs.existsSync(p));
}

async function call(route, body) {
  let res;
  try {
    res = await fetch(`${SERVER}/api${route}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(TOKEN ? { "X-App-Token": TOKEN } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new Error(`Can't reach ${SERVER}. Check COMPANION_URL and that the companion is running.`);
  }
  if (res.status === 401) throw new Error("The companion refused the access token. Check APP_TOKEN in agent/.env.");
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `The companion answered ${res.status}.`);
  return data;
}

let state = "idle";
let message = "";
const set = (next, text = "") => {
  if (text && (next !== state || text !== message)) log(text);
  state = next;
  message = text;
};

async function open(visible) {
  const executablePath = findBrowser();
  if (!executablePath) throw new Error("No Edge or Chrome found. Set BROWSER_PATH in agent/.env.");
  const { default: puppeteer } = await import("puppeteer-core");
  const browser = await puppeteer.launch({ executablePath, headless: !visible, defaultViewport: null, userDataDir: path.join(here, "profile") });
  const page = (await browser.pages())[0] ?? (await browser.newPage());
  await page.goto(PROFILE, { waitUntil: "domcontentloaded", timeout: 60_000 });
  return { browser, page };
}

/** Reads the profile the way the page does. Returns null when nobody is signed in. */
async function read(page) {
  if (new URL(page.url()).host !== "www.seaofthieves.com") return null;
  return page.evaluate(async (parts) => {
    const get = async (part) => {
      const res = await fetch(`/api/profilev2/${part}?_=${Date.now()}`, { cache: "no-store" }).catch(() => null);
      return res?.ok ? res.json().catch(() => null) : null;
    };
    const balance = await get("balance");
    if (!balance) return null;
    const text = (s) => document.querySelector(s)?.textContent?.trim();
    const img = document.querySelector(".pirate-balance__avatar img, .avatar img, img[alt*='avatar']");
    const data = { v: 2, gamertag: text(".pirate-balance__gamertag") || text(".username") || "Pirate", avatarUrl: img?.getAttribute("src") ?? "", balance };
    await Promise.all(parts.filter((p) => p !== "balance").map(async (p) => {
      const part = await get(p);
      if (part) data[p] = part;
    }));
    return data;
  }, PARTS);
}

/** Opens a normal window and waits for the user to sign in, or to answer whatever the site asks. */
async function signIn() {
  set("sign-in", "Sign in to Sea of Thieves in the window that just opened.");
  const { browser, page } = await open(true);
  try {
    for (const end = Date.now() + SIGN_IN_WAIT; Date.now() < end && browser.connected; await wait(4000)) {
      const data = await read(page).catch(() => null);
      if (data) return data;
    }
  } finally {
    await browser.close().catch(() => {});
  }
  return null;
}

let busy = false;
let lastSync = 0;
/** After an unanswered sign-in, don't keep opening windows. "Sync Now" tries again. */
let gaveUp = false;

async function sync(asked) {
  if (busy || (gaveUp && !asked)) return;
  busy = true;
  lastSync = Date.now();
  gaveUp = false;
  try {
    set("syncing", "Reading your profile.");
    const { browser, page } = await open(false);
    let data;
    try {
      await wait(1500);
      data = await read(page);
    } finally {
      await browser.close().catch(() => {});
    }
    data ??= await signIn();
    if (!data) {
      gaveUp = true;
      set("error", "Nobody signed in. Choose Sync Now in the companion to try again.");
      return;
    }
    const done = await call("/import?source=Helper", data);
    set("idle");
    log(`Synced ${done.name}.`);
  } catch (e) {
    set("error", e.message);
  } finally {
    busy = false;
  }
}

async function beat() {
  try {
    const want = await call("/helper/heartbeat", { state, message });
    if (!want.enabled && state === "idle") state = "paused";
    if (want.enabled && state === "paused") state = "idle";
    if (want.syncNow) void sync(true);
    else if (want.enabled && Date.now() - lastSync >= want.minutes * 60_000) void sync(false);
  } catch (e) {
    log(e.message);
  }
}

if (process.argv.includes("--check")) {
  console.log(`Companion: ${SERVER}`);
  console.log(`Browser:   ${findBrowser() ?? "none found"}`);
  try {
    await call("/helper/heartbeat", { state: "idle", message: "" });
    console.log("Connected. Run npm start to begin syncing.");
  } catch (e) {
    console.log(e.message);
    process.exitCode = 1;
  }
} else {
  log(`Sync helper running for ${SERVER}. Leave this window open while you play.`);
  await beat();
  setInterval(beat, BEAT);
}
