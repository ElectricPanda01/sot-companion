/**
 * Builds the "SoT Sync" bookmarklet. It runs on seaofthieves.com (not in this app), so it must be
 * fully self-contained: no CSS variables from this app, no external scripts. It pulls the profile
 * API endpoints and POSTs them to this companion server, falling back to a copyable JSON block when
 * the browser blocks the request (e.g. mixed content to a plain-HTTP NAS address).
 *
 * Keep the source free of `//` comments: it is collapsed onto one line.
 */
const SOURCE = `
(() => {
  const ORIGIN = __ORIGIN__;
  const TOKEN = __TOKEN__;
  const C = { bg: "#0d121a", panel: "#151c28", border: "#2a3547", accent: "#d4af37", text: "#e2e8f0", muted: "#94a3b8", ok: "#10b981", err: "#ef4444" };
  const endpoints = ["achievements","balance","captaincy","chest","flameheart","overview","piratelord","reputation","seasons-progress"];
  const base = "https://www.seaofthieves.com/profile/overview";
  const lm = window.location.href.match(/^https:\\/\\/www\\.seaofthieves\\.com\\/(?:([a-zA-Z\\-_]+)\\/)?profile\\/overview/);
  if (!lm) { if (confirm("You are not on the Sea of Thieves profile page!\\nPress OK to visit " + base)) window.location.href = base; return; }
  const gamertag = document.querySelector(".pirate-balance__gamertag")?.textContent || document.querySelector(".username")?.textContent || "Pirate";
  const avatarImg = document.querySelector(".pirate-balance__avatar img") || document.querySelector(".avatar img") || document.querySelector("img[alt*='avatar']");
  const data = { v: 2, gamertag, avatarUrl: avatarImg ? avatarImg.getAttribute("src") : "" };
  if (lm[1]) data.locale = lm[1];
  document.getElementById("sot-sync-panel")?.remove();
  const panel = document.createElement("div");
  panel.id = "sot-sync-panel";
  panel.style.cssText = "position:fixed;top:10%;left:50%;transform:translateX(-50%);width:450px;max-width:92vw;background:" + C.bg + ";border:2px solid " + C.accent + ";color:" + C.text + ";padding:25px;z-index:2147483647;font-family:sans-serif;border-radius:4px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,0.8);line-height:1.5;";
  const title = document.createElement("h2");
  title.textContent = "SEA OF THIEVES SYNC";
  title.style.cssText = "color:" + C.accent + ";margin:0 0 10px 0;font-size:18px;font-family:monospace;letter-spacing:1px;";
  const msg = document.createElement("div");
  msg.style.cssText = "font-size:13px;color:" + C.muted + ";";
  const close = document.createElement("button");
  close.textContent = "Close";
  close.style.cssText = "background:transparent;color:" + C.muted + ";border:none;margin-top:12px;cursor:pointer;font-size:11px;text-decoration:underline;";
  close.onclick = () => panel.remove();
  panel.append(title, msg, close);
  document.body.appendChild(panel);
  const say = (text, color) => { msg.textContent = text; msg.style.color = color || C.muted; };
  let done = 0;
  say("Loading pirate profile data (0/" + endpoints.length + ")...");
  Promise.all(endpoints.map((ep) =>
    fetch("https://www.seaofthieves.com/api/profilev2/" + ep + "?_=" + Date.now(), { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(ep + " returned " + r.status))))
      .then((j) => { data[ep] = j; done += 1; say("Loading pirate profile data (" + done + "/" + endpoints.length + ")..."); })
  )).then(() => {
    say("Profile data extracted. Sending to companion tracker...", C.ok);
    const headers = { "Content-Type": "application/json" };
    if (TOKEN) headers["X-App-Token"] = TOKEN;
    return fetch(ORIGIN + "/api/import-profile", { method: "POST", headers, body: JSON.stringify(data) })
      .then((res) => { if (!res.ok) throw new Error("Server responded " + res.status); say("Successfully synced! Closing in 2 seconds...", C.ok); setTimeout(() => panel.remove(), 2000); })
      .catch((err) => {
        console.error(err);
        say("Could not reach the companion tracker. Copy the JSON below and paste it into Step 2 of the Sync Center.", C.err);
        const ta = document.createElement("textarea");
        ta.readOnly = true;
        ta.value = JSON.stringify(data);
        ta.style.cssText = "width:100%;height:120px;margin-top:12px;background:" + C.panel + ";border:1px solid " + C.border + ";color:#a7f3d0;font-family:monospace;font-size:10px;padding:8px;border-radius:2px;box-sizing:border-box;resize:none;";
        const copy = document.createElement("button");
        copy.textContent = "Copy Profile JSON";
        copy.style.cssText = "margin-top:8px;width:100%;background:" + C.accent + ";color:" + C.bg + ";border:none;padding:8px 16px;font-weight:bold;font-family:monospace;border-radius:2px;cursor:pointer;font-size:12px;text-transform:uppercase;";
        copy.onclick = () => { ta.select(); document.execCommand("copy"); copy.textContent = "Copied to clipboard!"; copy.style.background = C.ok; };
        panel.insertBefore(ta, close);
        panel.insertBefore(copy, close);
      });
  }).catch((err) => {
    console.error(err);
    say("Failed to query the Sea of Thieves API. Are you logged in to seaofthieves.com?", C.err);
  });
})()
`;

export function buildBookmarklet(origin: string, token: string): string {
  const body = SOURCE.replace("__ORIGIN__", JSON.stringify(origin)).replace("__TOKEN__", JSON.stringify(token || ""));
  const oneLine = body
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join(" ");
  return `javascript:${oneLine}`;
}
