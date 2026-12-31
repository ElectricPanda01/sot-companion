import { Anchor, Beer, Coins, Compass, Crown, Fish, Flame, Shield, Skull, Swords, type LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";

/** Lower-case alphanumerics only — the shared matching key for faction/category names. */
export const normalizeKey = (s?: string | null) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

export const FACTION_ICONS: Record<string, LucideIcon> = {
  Coins,
  Skull,
  Compass,
  Flame,
  Crown,
  Anchor,
  Beer,
  Fish,
  Shield,
  Swords,
};

const ICON_COLOR_CLASSES: Record<string, string> = {
  Coins: "text-amber-500",
  Skull: "text-purple-500",
  Compass: "text-sky-400",
  Flame: "text-red-500",
  Crown: "text-teal-400",
  Anchor: "text-sky-400",
  Beer: "text-indigo-400",
  Fish: "text-emerald-500",
  Shield: "text-blue-500",
  Swords: "text-orange-500",
};

export function factionColorClass(iconName: string) {
  return ICON_COLOR_CLASSES[iconName] || "text-slate-400";
}

export function FactionIcon({ icon, className = "w-5 h-5" }: { icon: string; className?: string }) {
  const Icon = FACTION_ICONS[icon] || Compass;
  const color = className.includes("text-") ? "" : factionColorClass(icon);
  return <Icon className={`${className} ${color}`.trim()} />;
}

export interface FactionBadgeInfo {
  name: string;
  icon: LucideIcon;
  styles: CSSProperties;
}

const badge = (name: string, icon: LucideIcon, hex: string, rgb: string): FactionBadgeInfo => ({
  name,
  icon,
  styles: { borderColor: hex, color: hex, backgroundColor: `rgba(${rgb}, 0.1)` },
});

/** Ordered: the first matching fragment wins. */
const BADGES: [string[], FactionBadgeInfo][] = [
  [["goldhoarder"], badge("Gold Hoarders", Coins, "#c8a13a", "200, 161, 58")],
  [["orderofsoul"], badge("Order of Souls", Skull, "#8c3df5", "140, 61, 245")],
  [["merchant"], badge("Merchant Alliance", Compass, "#2c83c9", "44, 131, 201")],
  [["reaper"], badge("Reaper's Bones", Flame, "#d93434", "217, 52, 52")],
  [["athena"], badge("Athena's Fortune", Crown, "#12c96b", "18, 201, 107")],
  [["hunter"], badge("The Hunter's Call", Fish, "#16a34a", "22, 163, 74")],
  [["bilge", "adventuresatsea"], badge("Adventures at Sea", Beer, "#818cf8", "129, 140, 248")],
  [["servant", "flame"], badge("Servants of the Flame", Swords, "#f97316", "249, 115, 22")],
  [["guardian", "piratelord"], badge("Guardians of Fortune", Shield, "#3b82f6", "59, 130, 246")],
];

export function getFactionBadge(faction?: string): FactionBadgeInfo | null {
  const key = normalizeKey(faction);
  if (!key) return null;
  return BADGES.find(([frags]) => frags.some((f) => key.includes(f)))?.[1] ?? null;
}

export function FactionBadge({ faction, className = "" }: { faction?: string; className?: string }) {
  const info = getFactionBadge(faction);
  if (!info) {
    return (
      <span className={`text-base uppercase tracking-wider text-[var(--text-muted)]/80 bg-[var(--bg-dark)] px-1.5 py-0.5 rounded-sm font-mono border border-[var(--border)] inline-block ${className}`}>
        {faction ? faction.replace(/_/g, " ") : "General"}
      </span>
    );
  }
  const Icon = info.icon;
  return (
    <span className={`font-mono text-base px-1.5 py-0.5 border uppercase inline-flex items-center gap-1 rounded-sm ${className}`} style={info.styles}>
      <Icon className="w-3.5 h-3.5" /> {info.name}
    </span>
  );
}

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
export const toRoman = (n: number) => ROMAN[n] || String(n);
