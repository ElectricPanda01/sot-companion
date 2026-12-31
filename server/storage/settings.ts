import { FILES } from "../config";
import { readJsonSync, writeJson } from "./jsonStore";

export interface CustomSettings {
  autoSync: {
    autoStart: boolean;
    intervalMinutes: number;
  };
  [key: string]: unknown;
}

export const DEFAULT_INTERVAL_MINUTES = 15;
export const MIN_INTERVAL_MINUTES = 1;
export const MAX_INTERVAL_MINUTES = 1440; // keeps setInterval well below its 2^31 ms overflow

export function clampInterval(value: unknown): number {
  const n = parseInt(String(value), 10);
  if (!Number.isFinite(n)) return DEFAULT_INTERVAL_MINUTES;
  return Math.min(MAX_INTERVAL_MINUTES, Math.max(MIN_INTERVAL_MINUTES, n));
}

function normalize(raw: any): CustomSettings {
  const base = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const auto = base.autoSync && typeof base.autoSync === "object" ? base.autoSync : {};
  return {
    ...base,
    autoSync: {
      autoStart: auto.autoStart === true,
      intervalMinutes: clampInterval(auto.intervalMinutes ?? DEFAULT_INTERVAL_MINUTES),
    },
  };
}

let current: CustomSettings = normalize(readJsonSync(FILES.customSettings, {}));
const listeners = new Set<(s: CustomSettings, prev: CustomSettings) => void>();

export function getSettings(): CustomSettings {
  return current;
}

/** Deep-merges a partial update (only `autoSync` is nested), validates it, persists and notifies. */
export async function updateSettings(patch: unknown): Promise<CustomSettings> {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw new Error("Settings payload must be an object");
  const p = patch as Record<string, any>;
  if (p.autoSync !== undefined && (typeof p.autoSync !== "object" || p.autoSync === null)) {
    throw new Error("autoSync must be an object");
  }
  const prev = current;
  const { __proto__: _ignored, ...safePatch } = p;
  current = normalize({ ...prev, ...safePatch, autoSync: { ...prev.autoSync, ...(p.autoSync || {}) } });
  await writeJson(FILES.customSettings, current);
  listeners.forEach((fn) => fn(current, prev));
  return current;
}

export function onSettingsChange(fn: (s: CustomSettings, prev: CustomSettings) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
