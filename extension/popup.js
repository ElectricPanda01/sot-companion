const $ = (id) => document.getElementById(id);
const send = (type) => chrome.runtime.sendMessage({ type });

function ago(at) {
  if (!at) return "Not synced yet";
  const m = Math.floor((Date.now() - at) / 60_000);
  return m < 1 ? "Synced just now" : m < 60 ? `Synced ${m} m ago` : m < 1440 ? `Synced ${Math.floor(m / 60)} h ago` : `Synced ${Math.floor(m / 1440)} d ago`;
}

async function draw() {
  const s = await chrome.storage.local.get();
  if (!s.server) {
    await chrome.runtime.openOptionsPage();
    return close();
  }
  const signIn = s.state === "sign-in";
  $("pirate").textContent = s.pirate || "Companion Sync";
  $("last").textContent = ago(s.lastSync);
  $("status").textContent = s.offline || s.message || (s.state === "syncing" ? "Reading your profile" : s.enabled ? `Syncs every ${s.minutes === 1 ? "minute" : `${s.minutes} minutes`} during your session` : s.waiting ? "Waiting for a session to start in your companion" : "Automatic sync is off in your companion's settings");
  $("status").className = s.offline || s.state === "error" ? "bad" : signIn ? "" : "mut";
  $("signin").hidden = !signIn;
  $("sync").disabled = s.state === "syncing";
  $("sync").className = signIn ? "" : "p";
  $("open").onclick = () => chrome.tabs.create({ url: s.server });
}
$("sync").onclick = () => send("sync");
$("signin").onclick = () => send("signIn");
$("settings").onclick = () => chrome.runtime.openOptionsPage();
chrome.storage.onChanged.addListener(draw);
draw();
