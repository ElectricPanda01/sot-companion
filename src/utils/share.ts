import type { SessionSummary } from "../types";
import { unlockName } from "./achievements";
import { formatDuration } from "./time";

export type ShareFormat = "plain" | "markdown" | "discord";

export interface ShareConfig {
  gold: boolean;
  doubloons: boolean;
  ancientCoins: boolean;
  emissary: boolean;
  unlocks: boolean;
  notes: boolean;
}

export const DEFAULT_SHARE_CONFIG: ShareConfig = { gold: true, doubloons: true, ancientCoins: true, emissary: true, unlocks: true, notes: true };

interface Template {
  header: (duration: string, date: string) => string;
  haulTitle: string;
  haul: (gold: string | null, doubloons: string | null, ancient: string | null) => string;
  factionsTitle: string;
  faction: (name: string, gained: number, level: number) => string;
  factionsEnd: string;
  commendationsTitle: string;
  achievementsTitle: string;
  unlock: (name: string) => string;
  unlocksEnd: string;
  notes: (notes: string) => string;
}

const TEMPLATES: Record<ShareFormat, Template> = {
  plain: {
    header: (d, date) => `Sea of Thieves Session\nDuration: ${d} (${date})\n`,
    haulTitle: "\nThe Haul:\n",
    haul: (g, d, a) => [g && `Gold: ${g}`, d && `Doubloons: ${d}`, a && `Ancient Coins: ${a}`].filter(Boolean).map((l) => `${l}\n`).join(""),
    factionsTitle: "\nEmissary Progress:\n",
    faction: (n, g, l) => `- ${n}: +${g} levels (Lvl. ${l})\n`,
    factionsEnd: "",
    commendationsTitle: "\nCommendations:\n",
    achievementsTitle: "\nAchievements:\n",
    unlock: (n) => `- ${n}\n`,
    unlocksEnd: "",
    notes: (n) => `\nNotes: ${n}`,
  },
  markdown: {
    header: (d, date) => `### ⚓ Sea of Thieves Session ⚓\n**Duration**: ${d} (${date})\n`,
    haulTitle: "\n**The Haul**:\n",
    haul: (g, d, a) =>
      [g && `- **Gold**: ${g}`, d && `- **Doubloons**: ${d}`, a && `- **Ancient Coins**: ${a}`].filter(Boolean).map((l) => `${l}\n`).join(""),
    factionsTitle: "\n**Emissary Progress**:\n",
    faction: (n, g, l) => `- ${n}: +${g} levels (Lvl. ${l})\n`,
    factionsEnd: "",
    commendationsTitle: "\n**Commendations**:\n",
    achievementsTitle: "\n**Achievements**:\n",
    unlock: (n) => `- ${n}\n`,
    unlocksEnd: "",
    notes: (n) => `\n> ${n}`,
  },
  discord: {
    header: (d, date) => `# 🏴‍☠️ Captain's Log 🏴‍☠️\n*Sailed for ${d} on ${date}*\n\n`,
    haulTitle: "",
    haul: (g, d, a) => {
      const lines = [g && `\u001b[2;33m${g} Gold\u001b[0m`, d && `\u001b[2;34m${d} Doubloons\u001b[0m`, a && `\u001b[2;36m${a} Ancient Coins\u001b[0m`]
        .filter(Boolean)
        .map((l) => `${l}\n`)
        .join("");
      return lines ? `**💰 The Haul**\n\`\`\`ansi\n${lines}\`\`\`\n` : "";
    },
    factionsTitle: "> **📈 Emissary Progress**\n",
    faction: (n, g, l) => `> **${n}:** \`+${g}\` levels (${l})\n`,
    factionsEnd: "\n",
    commendationsTitle: "**🎖️ Commendations Unlocked**\n",
    achievementsTitle: "**🏆 Achievements Unlocked**\n",
    unlock: (n) => `> ${n}\n`,
    unlocksEnd: "\n",
    notes: (n) => `**📜 Session Notes**\n\`\`\`${n}\`\`\``,
  },
};

export function buildShareText(format: ShareFormat, session: SessionSummary, durationMinutes: number, config: ShareConfig): string {
  const t = TEMPLATES[format];
  const date = new Date(session.timestamp || Date.now()).toLocaleDateString();
  const earned = session.currencies_earned || {};
  const fmt = (n?: number) => (n || 0).toLocaleString();

  let text = t.header(formatDuration(durationMinutes), date);

  const haul = t.haul(
    config.gold ? fmt(earned.gold) : null,
    config.doubloons && (earned.doubloons || 0) > 0 ? fmt(earned.doubloons) : null,
    config.ancientCoins && (earned.ancient_coins || 0) > 0 ? fmt(earned.ancient_coins) : null,
  );
  if (haul) text += t.haulTitle + haul;

  const factions = [...(session.faction_advancement || [])].sort((a, b) => b.levels_gained - a.levels_gained);
  if (config.emissary && factions.length > 0) {
    text += t.factionsTitle + factions.map((f) => t.faction(f.faction, f.levels_gained, f.new_level)).join("") + t.factionsEnd;
  }

  if (config.unlocks) {
    const commendations = session.new_unlocks?.commendations || [];
    const achievements = session.new_unlocks?.achievements || [];
    if (commendations.length > 0) text += t.commendationsTitle + commendations.map((c) => t.unlock(unlockName(c))).join("") + t.unlocksEnd;
    if (achievements.length > 0) text += t.achievementsTitle + achievements.map((a) => t.unlock(unlockName(a))).join("") + t.unlocksEnd;
  }

  if (config.notes && session.notes) text += t.notes(session.notes);
  return text.trim();
}
