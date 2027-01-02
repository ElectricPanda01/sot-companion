/** The browser extension, the companion's own hidden browser or the helper program reports in here. State is in memory only. */
import type { HelperStatus } from "../shared/types.ts";
import { publish } from "./bus.ts";
import { BROWSER } from "./config.ts";
import { get } from "./db.ts";
import { readSettings } from "./settings.ts";

/** The extension checks in every 30 seconds, and browsers may run that late. */
const SILENT_AFTER = 80_000;
let last: { state: string; message: string; at: number } | null = null;
let requested: "" | "auto" | "user" = "";

/** Whether the companion syncs with a hidden browser on its own computer. */
export const ownBrowser = () => !!BROWSER && readSettings().browserSync;

export const helperStatus = (): HelperStatus => ({
  connected: !!last && Date.now() - last.at < SILENT_AFTER,
  state: last?.state ?? "",
  message: last?.message ?? "",
  lastSeen: last ? new Date(last.at).toISOString() : null,
});

/** `own`: from the hidden browser here. While that is on, the extension has nothing to do, which `other` tells it. */
export function heartbeat(state: string, message: string, own = false) {
  const s = readSettings();
  if (!own && ownBrowser()) return { enabled: false, waiting: false, minutes: s.syncMinutes, syncNow: false, asked: false, other: true };
  const before = helperStatus();
  last = { state: state.slice(0, 40), message: message.slice(0, 300), at: Date.now() };
  if (!before.connected || before.state !== last.state || before.message !== last.message) publish("state");
  const playing = !!get("SELECT 1 FROM sessions WHERE ended_at IS NULL");
  const asked = requested === "user";
  const syncNow = !!requested;
  requested = "";
  // Scheduled syncs only run during a session. `waiting` tells the extension why there are none.
  return { enabled: s.syncEnabled && playing, waiting: s.syncEnabled && !playing, minutes: s.syncMinutes, syncNow, asked, other: false };
}

export const requestSync = () => void (requested = "user");

/** Whatever was syncing has been turned off. */
export function disconnect() {
  last = null;
  requested = "";
  publish("state");
}

/** Asks for the extra sync at the start or end of a session, if syncing by itself is on and connected. */
export function requestAutoSync(): boolean {
  if (!readSettings().syncEnabled || !helperStatus().connected) return false;
  requested ||= "auto";
  return true;
}

// Notice when the helper goes quiet, so open browsers stop showing it as connected.
let wasConnected = false;
setInterval(() => {
  const connected = helperStatus().connected;
  if (wasConnected && !connected) publish("state");
  wasConnected = connected;
}, 15_000).unref();
