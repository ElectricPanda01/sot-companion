import { RANKED } from "../shared/companies.ts";
import { cleanLayout, DEFAULT_LAYOUT } from "../shared/layout.ts";
import { changeOverlay, cleanOverlay, DEFAULT_OVERLAY } from "../shared/overlay.ts";
import { THEMES } from "../shared/themes.ts";
import { ZONES } from "../shared/time.ts";
import type { Settings } from "../shared/types.ts";
import { readKv, writeKv } from "./db.ts";

export const DEFAULTS: Settings = {
  theme: "dusk",
  goldRushZone: "local",
  setupDone: false,
  syncMinutes: 15,
  syncEnabled: true,
  browserSync: false,
  mute: false,
  quickAccess: true,
  layout: DEFAULT_LAYOUT,
  overlay: DEFAULT_OVERLAY,
  companyOrder: [],
  ledger: { status: "open", kinds: ["commendation"], sort: "closest" },
};

export function readSettings(): Settings {
  const s = { ...DEFAULTS, ...readKv<Partial<Settings>>("settings", {}) };
  return { ...s, layout: cleanLayout(s.layout), overlay: cleanOverlay(s.overlay) };
}

/** Accepts only known keys with sensible values; anything else keeps its current value. */
export function patchSettings(patch: any): Settings {
  const s = readSettings();
  const bool = (k: "setupDone" | "syncEnabled" | "browserSync" | "mute" | "quickAccess") => typeof patch?.[k] === "boolean" && (s[k] = patch[k]);
  bool("setupDone");
  bool("syncEnabled");
  bool("browserSync");
  bool("mute");
  bool("quickAccess");
  if (patch?.layout && typeof patch.layout === "object") s.layout = cleanLayout({ ...s.layout, ...patch.layout });
  if (patch?.overlay && typeof patch.overlay === "object") s.overlay = changeOverlay(s.overlay, patch.overlay);
  if (Array.isArray(patch?.companyOrder)) s.companyOrder = RANKED.filter((id) => patch.companyOrder.includes(id)).sort((a, b) => patch.companyOrder.indexOf(a) - patch.companyOrder.indexOf(b));
  if (THEMES.some((t) => t.id === patch?.theme)) s.theme = patch.theme;
  if (ZONES.some((z) => z.value === patch?.goldRushZone)) s.goldRushZone = patch.goldRushZone;
  if (Number.isFinite(patch?.syncMinutes)) s.syncMinutes = Math.min(1440, Math.max(1, Math.round(patch.syncMinutes)));
  const l = patch?.ledger;
  if (l && ["open", "done", "all"].includes(l.status) && Array.isArray(l.kinds) && typeof l.sort === "string")
    s.ledger = { status: l.status, kinds: l.kinds.filter((k: unknown) => ["commendation", "achievement", "legacy"].includes(k as string)), sort: l.sort.slice(0, 20) };
  writeKv("settings", s);
  return s;
}
