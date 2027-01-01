/** The browser extension, or the optional helper program, reports in here. State is in memory only. */
import type { HelperStatus } from "../shared/types.ts";
import { publish } from "./bus.ts";
import { get } from "./db.ts";
import { readSettings } from "./settings.ts";

/** The extension checks in every 30 seconds, and browsers may run that late. */
const SILENT_AFTER = 80_000;
let last: { state: string; message: string; at: number } | null = null;
let syncRequested = false;

export const helperStatus = (): HelperStatus => ({
  connected: !!last && Date.now() - last.at < SILENT_AFTER,
  state: last?.state ?? "",
  message: last?.message ?? "",
  lastSeen: last ? new Date(last.at).toISOString() : null,
});

export function heartbeat(state: string, message: string) {
  const before = helperStatus();
  last = { state: state.slice(0, 40), message: message.slice(0, 300), at: Date.now() };
  if (!before.connected || before.state !== last.state || before.message !== last.message) publish("state");
  const s = readSettings();
  const playing = !!get("SELECT 1 FROM sessions WHERE ended_at IS NULL");
  const syncNow = syncRequested;
  syncRequested = false;
  // Scheduled syncs only run during a session. `waiting` tells the extension why there are none.
  return { enabled: s.syncEnabled && playing, waiting: s.syncEnabled && !playing, minutes: s.syncMinutes, syncNow };
}

export const requestSync = () => void (syncRequested = true);

/** Asks for the extra sync at the start or end of a session, if syncing by itself is on and connected. */
export function requestAutoSync(): boolean {
  if (!readSettings().syncEnabled || !helperStatus().connected) return false;
  requestSync();
  return true;
}

// Notice when the helper goes quiet, so open browsers stop showing it as connected.
let wasConnected = false;
setInterval(() => {
  const connected = helperStatus().connected;
  if (wasConnected && !connected) publish("state");
  wasConnected = connected;
}, 15_000).unref();
