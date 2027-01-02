/**
 * Shows the companion's /over-game page in a see-through window above the game.
 * It is a window of its own: it never reads, changes or hooks into the game.
 */
import fs from "node:fs";
import path from "node:path";
import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, screen, session, shell, Tray } from "electron";
import { address, check } from "./connect.mjs";
import { accelerator, cleanKeys } from "./keys.mjs";

const HERE = import.meta.dirname;
const WINDOWS = process.platform === "win32";
// Settings and the companion sign-in stay in this folder.
app.setPath("userData", path.join(HERE, "profile"));
const CONFIG = path.join(HERE, "profile", "overlay.json");
const config = (() => {
  try {
    return JSON.parse(fs.readFileSync(CONFIG, "utf8"));
  } catch {
    return {};
  }
})();
const save = (patch) => {
  Object.assign(config, patch);
  fs.mkdirSync(path.dirname(CONFIG), { recursive: true });
  fs.writeFileSync(CONFIG, JSON.stringify(config, null, 2));
};

/** From the button in Settings: the address it was pressed at, and a code that signs in once. */
const given = address(process.argv.find((a) => a.startsWith("--companion="))?.slice(12));
let code = process.env.COMPANION_CODE ?? "";
delete process.env.COMPANION_CODE;
if (given) save({ url: given });

/** What this program does itself. The page does the rest, and knows the cooking keys by their number. */
const OWN = { edit: () => customize(!editing), show: () => show(!shown) };
let keys = cleanKeys(config.keys);

let win = null;
let setup = null;
let tray = null;
let shown = true;
let editing = false;
/** While a new hotkey is being pressed, none may be registered, or the system would keep it from the page. */
let holding = false;
let status = "";
let taken = [];
let retry = 0;

const icon = nativeImage.createFromPath(path.join(HERE, "icon.png"));
const fetcher = (url, options) => session.defaultSession.fetch(url, options);
/** Signs in, and writes that to disk now: left alone it can take half a minute, and a shutdown before then would lose it. */
async function signIn(url, code) {
  const found = await check(fetcher, url, code);
  if (found.ok) await session.defaultSession.cookies.flushStore();
  return found;
}
const press = (key) => win?.webContents.send("key", key);

function register() {
  globalShortcut.unregisterAll();
  taken = [];
  if (!holding)
    for (const [id, key] of Object.entries(keys)) {
      const combo = accelerator(key);
      if (combo && !globalShortcut.register(combo, OWN[id] ?? (() => press(id.replace("cook", ""))))) taken.push(id);
    }
  menu();
}
function hold(on) {
  if (on === holding) return;
  holding = on;
  register();
}

function say(text) {
  status = text;
  menu();
}

function show(on) {
  shown = on;
  if (!on) customize(false);
  if (on) win?.showInactive();
  else win?.hide();
  menu();
}

/** While it is being customized the overlay takes clicks and keys, so the game has to let go of them. */
function customize(on) {
  if (!win || on === editing) return;
  editing = on;
  hold(false);
  if (on && !shown) show(true);
  // Linux decides whether a window can take keys when it is made, so there it is made again.
  if (!WINDOWS) return openOverlay();
  win.setIgnoreMouseEvents(!on);
  win.setFocusable(on);
  win.setSkipTaskbar(true);
  win.setAlwaysOnTop(true, "screen-saver");
  if (on) win.focus();
  else win.blur();
  win.webContents.send("move", on);
  menu();
}

const display = () => screen.getAllDisplays().find((d) => d.id === config.display) ?? screen.getPrimaryDisplay();
const fit = () => win?.setBounds(display().bounds);
const screenList = () => screen.getAllDisplays().map((d, k) => ({ id: d.id, name: `${k + 1}: ${d.size.width} x ${d.size.height}${d.id === screen.getPrimaryDisplay().id ? ", main" : ""}`, on: d.id === display().id }));
function useScreen(id) {
  save({ display: id });
  fit();
  menu();
}

function menu() {
  if (!tray) return;
  const screens = screen.getAllDisplays();
  const on = !!win;
  tray.setToolTip(status || "Companion Overlay");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      ...(status ? [{ label: status, enabled: false }] : []),
      ...(taken.length ? [{ label: `Used by another program: ${taken.map((id) => keys[id]).join(", ")}`, enabled: false }] : []),
      ...(status || taken.length ? [{ type: "separator" }] : []),
      { label: shown ? "Hide overlay" : "Show overlay", enabled: on, click: () => show(!shown) },
      { label: "Full or one line", enabled: on, click: () => press("slim") },
      { label: "Next preset", enabled: on, click: () => press("next") },
      { label: editing ? "Done customizing" : "Customize", enabled: on, click: () => customize(!editing) },
      ...(screens.length > 1
        ? [{ label: "Screen", submenu: screenList().map((s) => ({ label: s.name, type: "radio", checked: s.on, click: () => useScreen(s.id) })) }]
        : []),
      { type: "separator" },
      { label: "Open companion", enabled: !!config.url, click: () => shell.openExternal(config.url) },
      { label: "Change address", click: () => openSetup() },
      { label: "Quit", click: () => app.quit() },
    ]),
  );
}

/** Pages stay on the companion. Nothing opens another window or asks for a permission. */
function fence(contents, allowed) {
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("will-navigate", (e) => !allowed(e.url) && e.preventDefault());
}
const fromOverlay = (e) => win && e.sender === win.webContents;
const fromSetup = (e) => setup && e.sender === setup.webContents;

function openOverlay() {
  win?.destroy();
  if (WINDOWS) editing = false;
  const open = editing;
  win = new BrowserWindow({
    ...display().bounds, show: false, transparent: true, frame: false, hasShadow: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false,
    focusable: open, skipTaskbar: true, title: "Companion Overlay", icon,
    webPreferences: { preload: path.join(HERE, "preload.cjs"), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: "no-user-gesture-required" },
  });
  const made = win;
  fit(); // Windows makes a new window leave room for the taskbar, which a game covers
  win.setAlwaysOnTop(true, "screen-saver");
  win.setIgnoreMouseEvents(!open);
  fence(win.webContents, (url) => URL.canParse(url) && new URL(url).origin === config.url);
  win.webContents.on("render-process-gone", () => later(start));
  win.on("closed", () => win === made && (win = null));
  win.once("ready-to-show", () => shown && (open ? made.show() : made.showInactive()));
  win.loadURL(`${config.url}/over-game`).then(
    () => {
      if (open) made.webContents.send("move", true);
      say("");
    },
    () => win === made && later(start), // one that was replaced has nothing to retry
  );
}

const later = (fn) => {
  clearTimeout(retry);
  retry = setTimeout(fn, 5000);
};

/** Connects to the saved address, and keeps trying while the companion isn't running. */
async function start() {
  clearTimeout(retry);
  if (!config.url) return openSetup();
  editing = false;
  hold(false);
  const url = config.url;
  let found = await check(fetcher, url);
  if (found.signIn && code) {
    found = await signIn(url, code);
    code = "";
  }
  if (url !== config.url) return; // changed while this was waiting
  if (found.ok) return openOverlay();
  win?.destroy();
  say(found.error);
  if (found.signIn || found.old) return openSetup(found);
  later(start);
}

function openSetup(problem = null) {
  if (setup) return setup.focus();
  setup = new BrowserWindow({
    width: 480, height: 460, useContentSize: true, resizable: false, maximizable: false, fullscreenable: false, autoHideMenuBar: true, title: "Connect the Overlay", icon, backgroundColor: "#17181b",
    webPreferences: { preload: path.join(HERE, "setup-preload.cjs"), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  setup.problem = problem;
  fence(setup.webContents, () => false);
  setup.on("closed", () => (setup = null));
  void setup.loadFile("setup.html");
}

ipcMain.handle("setup-start", (e) => (fromSetup(e) ? { url: config.url ?? "http://localhost:5070", problem: setup.problem } : null));
ipcMain.handle("setup-connect", async (e, given, code) => {
  if (!fromSetup(e)) return null;
  const url = address(given);
  if (!url) return { error: "That isn't an address. It looks like http://localhost:5070." };
  const found = await signIn(url, String(code ?? "").trim());
  if (found.ok) {
    save({ url });
    clearTimeout(retry);
    openOverlay();
    setTimeout(() => setup?.close(), 0);
  }
  return found;
});
ipcMain.on("moved", (e) => fromOverlay(e) && customize(false));
ipcMain.handle("set-keys", (e, wanted) => {
  if (!fromOverlay(e)) return [];
  keys = cleanKeys(wanted);
  save({ keys });
  holding = false;
  register();
  return taken;
});
ipcMain.on("hold-keys", (e, on) => fromOverlay(e) && hold(!!on));
ipcMain.handle("screens", (e) => (fromOverlay(e) ? screenList() : []));
ipcMain.on("set-screen", (e, id) => fromOverlay(e) && screen.getAllDisplays().some((d) => d.id === id) && useScreen(id));
ipcMain.on("signed-out", (e) => fromOverlay(e) && void start());

function ready() {
  session.defaultSession.setPermissionRequestHandler((_contents, _what, answer) => answer(false));
  tray = new Tray(icon.resize({ width: 16, height: 16 }));
  tray.on("click", () => win && show(!shown));
  register();
  for (const change of ["display-added", "display-removed", "display-metrics-changed"]) screen.on(change, () => (fit(), menu()));
  menu();
  void start();
}

if (!app.requestSingleInstanceLock() || process.argv.includes("--quit")) app.quit();
else {
  // Opening it again shows it. Some Linux desktops have no system tray, so these do what its menu would.
  app.on("second-instance", (_e, args) => {
    if (args.includes("--quit")) app.quit();
    else if (args.includes("--setup")) openSetup();
    else if (win) show(true);
    else void start();
  });
  app.on("window-all-closed", () => {}); // it lives in the system tray
  app.on("will-quit", () => globalShortcut.unregisterAll());
  // Not awaited: Electron is only ready once this file has finished loading.
  void app.whenReady().then(ready);
}
