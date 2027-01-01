/**
 * Reads the signed-in pirate's profile from seaofthieves.com and sends it to the companion.
 * It only reads, never sees a password, and keeps the game's sign-in inside this browser.
 * Chrome stops this script when idle, so everything worth remembering lives in storage.
 */
const GAME = "https://www.seaofthieves.com";
const PROFILE = `${GAME}/profile/overview`;
const PARTS = ["achievements", "balance", "captaincy", "chest", "flameheart", "overview", "piratelord", "reputation", "seasons-progress"];
const START = { server: "", token: "", state: "idle", message: "", offline: "", enabled: true, minutes: 15, lastSync: 0, lastTry: 0, pirate: "", avatar: "", useTab: false };

const load = () => chrome.storage.local.get(START);
const save = (values) => chrome.storage.local.set(values);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const SMALL = /^(a|an|and|as|at|but|by|for|from|in|of|on|or|the|to)$/;
const titled = (text) => text.split(" ").map((w, k, all) => (k && SMALL.test(w) && !/[.!?]$/.test(all[k - 1]) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");

async function post(server, token, route, body) {
  let res;
  try {
    // The custom header also tells the companion that this isn't another website's page.
    res = await fetch(`${server}/api${route}`, { method: "POST", credentials: "omit", headers: { "Content-Type": "application/json", "X-App-Token": token || "none" }, body: JSON.stringify(body), signal: AbortSignal.timeout(25_000) });
  } catch {
    throw new Error("Your Companion Can't Be Reached. Check the Address and That It's Running.");
  }
  if (res.status === 401) throw new Error("Your Companion Didn't Accept the Access Token.");
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error ? titled(data.error) : "That Address Answered, but It Isn't the Companion.");
  return data;
}

/** Runs here or inside a profile tab, so it can't use anything from outside itself. Null means not signed in. */
async function readProfile(parts) {
  const get = async (part) => {
    const res = await fetch(`https://www.seaofthieves.com/api/profilev2/${part}?_=${Date.now()}`, { cache: "no-store", credentials: "include" }).catch(() => null);
    return res?.ok ? res.json().catch(() => null) : null;
  };
  const balance = await get("balance");
  if (!balance || !/"gold"/i.test(JSON.stringify(balance))) return null;
  const data = { v: 2, balance };
  await Promise.all(parts.filter((p) => p !== "balance").map(async (p) => {
    const part = await get(p);
    if (part) data[p] = part;
  }));
  if (typeof document === "undefined") return data;
  // The pirate's name is only on the page, which fills itself in after loading.
  const text = (s) => document.querySelector(s)?.textContent?.trim();
  for (let k = 0; k < 12 && !data.gamertag; k++) {
    data.gamertag = text(".pirate-balance__gamertag") || text(".username");
    if (!data.gamertag) await new Promise((r) => setTimeout(r, 500));
  }
  data.avatarUrl = document.querySelector(".pirate-balance__avatar img, .avatar img, img[alt*='avatar']")?.getAttribute("src") ?? undefined;
  return data;
}

const readInTab = (tabId) =>
  chrome.scripting.executeScript({ target: { tabId }, func: readProfile, args: [PARTS] }).then(([r]) => r?.result ?? null, () => null);

/** Uses a profile tab that is already open, or opens one in the background for a few seconds. */
async function readFromPage() {
  const open = (await chrome.tabs.query({ url: `${GAME}/*` })).find((t) => t.status === "complete" && /\/profile\//.test(t.url ?? ""));
  const found = open && (await readInTab(open.id));
  if (found) return found;
  const tab = await chrome.tabs.create({ url: PROFILE, active: false });
  try {
    for (const end = Date.now() + 20_000; Date.now() < end; ) {
      await wait(1500);
      const now = await chrome.tabs.get(tab.id).catch(() => null);
      if (!now) return null;
      if (now.status !== "complete") continue;
      if (!now.url?.startsWith(GAME)) return null; // sent to a sign-in page
      const data = await readInTab(tab.id);
      if (data) return data;
    }
    return null;
  } finally {
    await chrome.tabs.remove(tab.id).catch(() => {});
  }
}

let busy = false;
/** `asked`: the user pressed Sync Now. `tabId`: a game page that just finished loading. */
async function sync({ asked = false, tabId } = {}) {
  if (busy) return;
  busy = true;
  const s = await load();
  try {
    if (!s.server) return;
    await save({ state: "syncing", message: "", lastTry: Date.now() });
    await beat(false);
    // Once a sign-in is known to be needed, don't keep opening tabs while the user is playing.
    const mayOpen = asked || s.state !== "sign-in";
    let data = null;
    if (tabId) data = await readInTab(tabId);
    else {
      if (s.pirate && !s.useTab) data = await readProfile(PARTS);
      if (!data && mayOpen) {
        data = await readFromPage();
        // The page works where a quiet read doesn't, so go straight to the page from now on.
        if (data && s.pirate) await save({ useTab: true });
      }
    }
    if (!data) return await save({ state: "sign-in", message: "Sign In to Sea of Thieves to Keep Syncing." });
    data.gamertag ||= s.pirate || undefined;
    data.avatarUrl ||= s.avatar || undefined;
    await post(s.server, s.token, "/import?source=Extension", data);
    await save({ state: "idle", message: "", lastSync: Date.now(), pirate: data.gamertag ?? "", avatar: data.avatarUrl ?? "" });
  } catch (e) {
    await save({ state: "error", message: e.message });
  } finally {
    busy = false;
    await beat(false);
  }
}

/** Tells the companion how things are, and learns what it wants. */
async function beat(act = true) {
  const s = await load();
  if (!s.server) return;
  if (s.state === "syncing" && !busy) await save({ state: (s.state = "idle") }); // stopped halfway
  try {
    const want = await post(s.server, s.token, "/helper/heartbeat", { state: s.state === "idle" && !s.enabled ? "paused" : s.state, message: s.message });
    await save({ offline: "", enabled: want.enabled, minutes: want.minutes });
    if (want.syncNow) void sync({ asked: true });
    else if (act && want.enabled && Date.now() - s.lastTry >= want.minutes * 60_000) void sync();
  } catch (e) {
    await save({ offline: e.message });
  }
  await badge();
}

async function badge() {
  const s = await load();
  const attention = s.offline || s.state === "sign-in" || s.state === "error";
  await chrome.action.setBadgeBackgroundColor({ color: "#ff8cc6" });
  await chrome.action.setBadgeText({ text: attention ? "!" : "" });
}

/** Lets the companion's own Sync button work at once instead of at the next check. */
async function bridge(server) {
  const { protocol, hostname } = new URL(server);
  await chrome.scripting.unregisterContentScripts({ ids: ["bridge"] }).catch(() => {});
  await chrome.scripting.registerContentScripts([{ id: "bridge", matches: [`${protocol}//${hostname}/*`], js: ["bridge.js"], runAt: "document_start" }]);
}

const actions = {
  async connect({ server, token }) {
    const want = await post(server, token, "/helper/heartbeat", { state: "idle", message: "" });
    await save({ ...START, server, token, enabled: want.enabled, minutes: want.minutes });
    await bridge(server);
    void sync({ asked: true });
  },
  async disconnect() {
    await chrome.storage.local.clear();
    await chrome.scripting.unregisterContentScripts({ ids: ["bridge"] }).catch(() => {});
    await chrome.permissions.remove({ origins: ["http://*/*", "https://*/*"] }).catch(() => {});
    await badge();
  },
  sync: () => void sync({ asked: true }),
  signIn: () => chrome.tabs.create({ url: PROFILE }),
  beat: () => beat(),
};
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  // A web page, through the bridge, may only ask for a check-in.
  if (sender.tab && sender.url?.startsWith("http") && m?.type !== "beat") return;
  const run = Object.hasOwn(actions, m?.type) && actions[m.type];
  if (!run) return;
  Promise.resolve(run(m)).then(() => reply({ ok: true }), (e) => reply({ error: e.message }));
  return true;
});

// After the user signs in on the game's site, carry on by itself.
chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  if (change.status !== "complete" || !tab.url?.startsWith(GAME) || busy) return;
  if ((await load()).state === "sign-in") void sync({ tabId });
});

const schedule = () => chrome.alarms.create("beat", { periodInMinutes: 0.5 });
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await schedule();
  const { server } = await load();
  if (server) await bridge(server);
  else if (reason === "install") await chrome.runtime.openOptionsPage();
});
chrome.runtime.onStartup.addListener(async () => {
  await schedule();
  await beat();
});
chrome.alarms.onAlarm.addListener(() => beat());
