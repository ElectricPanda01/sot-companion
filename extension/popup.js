// A small version of the companion's header: who you are, what you have, your session and the last sync.
const $ = (id) => document.getElementById(id);
const n = (v) => (v ?? 0).toLocaleString("en-US");
const signed = (v) => (v > 0 ? "+" : "") + n(v);
const two = (v) => String(v).padStart(2, "0");

// These three read the same as in the companion.
function ago(iso) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  const d = Math.floor(s / 86400);
  return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : d === 1 ? "yesterday" : `${d} days ago`;
}
function clock(iso) {
  const s = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  const tail = `${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
  return s >= 3600 ? `${Math.floor(s / 3600)}:${tail}` : tail;
}
function played(iso) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return m < 60 ? `${m} m` : `${Math.floor(m / 60)} h ${two(m % 60)} m`;
}

let s = {};
let asking = false;
let working = false;
let note = null; // what just happened here, until the next click

function status() {
  if (s.offline) return [s.offline, "bad"];
  if (note) return note;
  if (s.state === "error") return [s.message, "bad"];
  if (s.state === "sign-in") return [s.message, ""];
  if (s.state === "syncing") return ["Reading your profile", "mut"];
  if (s.other) return ["Your companion syncs with its own hidden browser", "mut"];
  if (!s.enabled) return [s.waiting ? "Waiting for a session to start" : "Off. The round arrows still sync at any time.", "mut"];
  const left = Math.ceil((s.lastTry + s.minutes * 60_000 - Date.now()) / 60_000);
  return [left > 0 ? `Next sync in ${left} min` : "Next sync in a moment", "mut"];
}

function draw() {
  const v = s.view;
  const session = v?.session;
  const off = !!s.offline || working;
  const busy = s.state === "syncing";
  $("pirate").textContent = v?.name || s.pirate || "Your Companion";
  $("title").textContent = v?.title || "";
  $("purse").hidden = !v?.name;
  for (const k of ["gold", "doubloons", "ancientCoins"]) {
    $(k).textContent = n(v?.[k]);
    $(`e-${k}`).textContent = signed(session?.[k]);
  }
  $("e-ancient").hidden = !session?.ancientCoins;
  $("last").textContent = busy ? "Syncing" : v?.syncedAt ? ago(v.syncedAt) : "Not synced yet";
  $("sync").title = busy ? "Syncing" : `${v?.syncedAt ? `Synced ${ago(v.syncedAt)}` : "Not synced yet"}. Sync now`;
  $("sync").setAttribute("aria-label", $("sync").title);
  $("sync").className = `sync ${busy ? "busy" : ""}`;
  $("sync").disabled = busy || off;
  asking &&= !!session;
  $("clock").hidden = !session;
  $("start").hidden = !v || !!session;
  $("session").hidden = !session || asking;
  $("ask").hidden = !asking;
  for (const id of ["start", "end", "yes", "auto", "minutes"]) $(id).disabled = off || !v;
  $("auto").checked = !!v?.auto;
  if (document.activeElement !== $("minutes")) $("minutes").value = s.minutes;
  $("unit").textContent = s.minutes === 1 ? "minute" : "minutes";
  if (session) {
    $("time").textContent = clock(session.startedAt);
    $("ask-text").textContent = `${played(session.startedAt)} played. ${v.auto && s.state !== "sign-in" ? "One last sync follows, so everything you earned is counted." : "Totals count up to your last sync. Sync first to include everything you earned since."}`;
  }
  const [text, tone] = status();
  $("status").textContent = text;
  $("status").className = tone;
  $("signin").hidden = s.state !== "sign-in";
}

async function send(type, done, extra) {
  note = null;
  working = true;
  draw();
  const r = await chrome.runtime.sendMessage({ type, ...extra }).catch((e) => ({ error: e.message }));
  working = false;
  if (r?.error) note = [r.error, "bad"];
  else if (done) note = [done, "good"];
  s = await chrome.storage.local.get();
  draw();
}
$("sync").onclick = () => send("sync");
$("signin").onclick = () => send("signIn");
$("start").onclick = () => send("startSession", "Session started");
$("end").onclick = () => {
  asking = true;
  note = null;
  draw();
  $("yes").focus();
};
$("no").onclick = () => {
  asking = false;
  draw();
  $("end").focus();
};
$("yes").onclick = async () => {
  const auto = s.view?.auto && s.state !== "sign-in";
  await send("endSession", auto ? "Session saved. Getting your last earnings." : "Session saved");
  asking = false;
  draw();
};
$("auto").onchange = () => send("settings", "", { syncEnabled: $("auto").checked });
$("minutes").onchange = () => {
  const v = Math.round($("minutes").valueAsNumber);
  // An empty or impossible number goes back to what was saved.
  if (v >= 1 && v <= 1440) void send("settings", "", { syncMinutes: v });
  else $("minutes").value = s.minutes;
};
$("open").onclick = () => chrome.tabs.create({ url: s.server });
$("settings").onclick = () => chrome.runtime.openOptionsPage();

chrome.storage.onChanged.addListener(async () => {
  s = await chrome.storage.local.get();
  if (!working) draw();
});
chrome.storage.local.get().then(async (v) => {
  s = v;
  if (!s.server) {
    await chrome.runtime.openOptionsPage();
    return close();
  }
  draw();
  const look = () => chrome.runtime.sendMessage({ type: "look" }).catch(() => {});
  look();
  setInterval(look, 5000);
  setInterval(draw, 1000);
});
