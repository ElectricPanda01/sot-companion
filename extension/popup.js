const $ = (id) => document.getElementById(id);
const send = (type) => chrome.runtime.sendMessage({ type });

function ago(at) {
  if (!at) return "Not Synced Yet";
  const m = Math.floor((Date.now() - at) / 60_000);
  return m < 1 ? "Synced Just Now" : m < 60 ? `Synced ${m} m Ago` : m < 1440 ? `Synced ${Math.floor(m / 60)} h Ago` : `Synced ${Math.floor(m / 1440)} d Ago`;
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
  $("status").textContent = s.offline || s.message || (s.state === "syncing" ? "Reading Your Profile" : s.enabled ? `Syncs Every ${s.minutes} Minutes While This Browser Is Open` : "Automatic Sync Is Off in Your Companion's Settings");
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
