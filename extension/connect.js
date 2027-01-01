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
  if (!url) return tell("That Isn't a Web Address.", "bad");
  // Chrome only shows its question directly after a click, so this comes before anything else.
  const allowed = await chrome.permissions.request({ origins: [`${url.protocol}//${url.hostname}/*`] }).catch(() => false);
  if (!allowed) return tell("The Extension Needs Your Permission to Reach That Address.", "bad");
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
  tell("Disconnected. The Address and Token Were Removed from This Browser.");
};

let watching = false;
async function draw() {
  const s = await chrome.storage.local.get();
  $("signin").hidden = s.state !== "sign-in";
  if (!watching || !s.server) return;
  if (s.state === "syncing") tell("Connected. Reading Your Profile, Which Can Open a Tab for a Few Seconds.");
  else if (s.state === "sign-in") tell("Connected. Now Sign In on the Sea of Thieves Site, and the First Sync Runs by Itself.");
  else if (s.state === "error" || s.offline) tell(s.offline || s.message, "bad");
  else if (s.lastSync) tell(`Connected and Synced${s.pirate ? ` as ${s.pirate}` : ""}. You Can Close This Tab.`, "good");
}
$("signin").onclick = () => chrome.runtime.sendMessage({ type: "signIn" });
chrome.storage.onChanged.addListener(draw);
draw();
chrome.storage.local.get().then((s) => {
  if (!s.server) return;
  $("server").value = s.server;
  $("token").value = s.token;
  $("disconnect").hidden = false;
});
