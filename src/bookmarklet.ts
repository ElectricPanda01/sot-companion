/**
 * The "Sync Pirate" bookmark. It runs on seaofthieves.com in the user's own signed-in tab, reads the
 * profile the way the page itself does, and hands it to this app through a small window (/receive).
 * It carries no password or access token. Keep it free of `//` comments: it becomes one line.
 */
export const GAME = "https://www.seaofthieves.com";
export const PROFILE_URL = `${GAME}/profile/overview`;

const SOURCE = `
(() => {
  const APP = __APP__, HOME = __HOME__;
  const at = location.href.match(/^https:\\/\\/www\\.seaofthieves\\.com\\/(?:([a-zA-Z_-]+)\\/)?profile\\/overview/);
  if (!at) { if (confirm("Open your Sea of Thieves profile first. Go there now?")) location.href = HOME; return; }
  const parts = ["achievements","balance","captaincy","chest","flameheart","overview","piratelord","reputation","seasons-progress"];
  const win = window.open(APP + "/receive", "sot-companion", "width=560,height=640");
  const text = (s) => document.querySelector(s)?.textContent?.trim();
  const img = document.querySelector(".pirate-balance__avatar img, .avatar img, img[alt*='avatar']");
  const data = { v: 2, gamertag: text(".pirate-balance__gamertag") || text(".username") || "Pirate", avatarUrl: img ? img.getAttribute("src") : "" };
  if (at[1]) data.locale = at[1];
  document.getElementById("sot-sync")?.remove();
  const box = document.createElement("div");
  box.id = "sot-sync";
  box.style.cssText = "position:fixed;top:24px;right:24px;width:360px;max-width:90vw;background:#14232b;color:#f0f1e6;border:1px solid #3c5763;padding:18px 20px;z-index:2147483647;font:15px/1.45 system-ui,sans-serif;text-align:left";
  const msg = document.createElement("p");
  msg.style.margin = "0";
  const button = (label, fn) => { const b = document.createElement("button"); b.textContent = label; b.style.cssText = "margin:12px 8px 0 0;padding:7px 14px;background:#e6ca8b;color:#1d2520;border:0;font:600 14px system-ui,sans-serif;cursor:pointer"; b.onclick = () => fn(b); box.append(b); return b; };
  box.append(msg);
  document.body.append(box);
  const say = (t) => { msg.textContent = t; };
  let ready = false, loaded = false, sent = false, over = false;
  const send = () => { if (ready && loaded && !sent) { sent = true; say("Sending to Your Companion"); win.postMessage({ type: "sot-profile", data }, APP); } };
  addEventListener("message", (e) => {
    if (e.origin !== APP || !e.data) return;
    if (e.data.type === "sot-ready") { ready = true; send(); }
    if (e.data.type === "sot-done") { over = true; say("Synced. You Can Close This Tab."); setTimeout(() => box.remove(), 4000); }
  });
  let n = 0, good = 0;
  say("Reading Your Profile");
  Promise.all(parts.map((p) => fetch("/api/profilev2/" + p + "?_=" + Date.now(), { cache: "no-store" })
    .then((r) => r.ok ? r.json() : Promise.reject())
    .then((j) => { data[p] = j; good++; })
    .catch(() => {})
    .then(() => { n++; if (n < parts.length) say("Reading Your Profile, " + n + " of " + parts.length); })
  )).then(() => {
    if (!good) { say("Nothing Came Back. Sign In on This Page, Then Click the Bookmark Again."); win?.close(); button("Close", () => box.remove()); return; }
    loaded = true;
    send();
    setTimeout(() => {
      if (over || sent && ready) return;
      say("Your Companion Didn't Answer. Copy the Data and Paste It Into the Sync Screen.");
      button("Copy Data", (b) => { const t = document.createElement("textarea"); t.value = JSON.stringify(data); box.append(t); t.select(); document.execCommand("copy"); t.remove(); b.textContent = "Copied"; });
      button("Close", () => box.remove());
    }, 8000);
  });
})()`;

export function buildBookmarklet(app: string): string {
  const body = SOURCE.replace("__APP__", () => JSON.stringify(app)).replace("__HOME__", () => JSON.stringify(PROFILE_URL));
  // Encoded so that % and quotes in an address bar can't change what runs.
  return `javascript:${encodeURIComponent(body.split("\n").map((l) => l.trim()).filter(Boolean).join(" "))}`;
}
