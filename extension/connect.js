const $ = (id) => document.getElementById(id);
const tell = (text, tone = "") => {
  $("status").textContent = text;
  $("status").className = tone;
};

function origin(text) {
  const t = text.trim();
  const full = /^https?:\/\//i.test(t) ? t : `http://${t}`;
  return URL.canParse(full) ? new URL(full) : null;
}

document.querySelector("form").onsubmit = async (e) => {
  e.preventDefault();
  const url = origin($("server").value);
  if (!url) return tell("That isn't a web address.", "bad");
  // Chrome only shows its question directly after a click, so this comes before anything else.
  const allowed = await chrome.permissions.request({ origins: [`${url.protocol}//${url.hostname}/*`] }).catch(() => false);
  if (!allowed) return tell("The extension needs your permission to reach that address.", "bad");
  $("connect").disabled = true;
  tell("Connecting");
  const r = await chrome.runtime.sendMessage({ type: "connect", server: url.origin, token: $("token").value.trim() });
  $("connect").disabled = false;
  if (r?.error) return tell(r.error, "bad");
  $("server").value = url.origin;
  $("disconnect").hidden = false;
  watching = true;
  draw();
};
$("disconnect").onclick = async () => {
  watching = false;
  await chrome.runtime.sendMessage({ type: "disconnect" });
  $("server").value = $("token").value = "";
  $("disconnect").hidden = true;
  tell("Disconnected. The address and password were removed from this browser.");
};

let watching = false;
async function draw() {
  const s = await chrome.storage.local.get();
  $("signin").hidden = s.state !== "sign-in";
  $("open").hidden = !s.server;
  if (!watching || !s.server) return;
  if (s.state === "syncing") tell("Connected. Reading your profile, which can open a tab for a few seconds.");
  else if (s.state === "sign-in") tell("Connected. Now sign in on the Sea of Thieves site, and the first sync runs by itself.");
  else if (s.state === "error" || s.offline) tell(s.offline || s.message, "bad");
  else if (s.lastSync) tell(`Connected and synced${s.pirate ? ` as ${s.pirate}` : ""}. You can close this tab.`, "good");
}
$("open").onclick = async () => chrome.tabs.create({ url: (await chrome.storage.local.get("server")).server });
$("signin").onclick = () => chrome.runtime.sendMessage({ type: "signIn" });
chrome.storage.onChanged.addListener(draw);
draw();
chrome.storage.local.get().then((s) => {
  if (!s.server) return;
  $("server").value = s.server;
  $("token").value = s.token;
  $("disconnect").hidden = false;
});
