import type { PinnedAchievement, SessionSnapshot, SotProfileData, UnlockItem } from "../types";

type Progressable = Pick<PinnedAchievement, "progress" | "maxProgress" | "grades">;

export function parseRequirement(requirement: unknown): number {
  return parseInt(String(requirement ?? "").replace(/,/g, ""), 10);
}

/**
 * Progress for display. Multi-grade commendations measure against their final grade; everything
 * else against maxProgress.
 */
export function getAchievementProgress(ach: Progressable) {
  const current = ach.progress ?? 0;
  const isMultiGrade = (ach.grades?.length || 0) >= 2;
  let max = ach.maxProgress ?? 1;
  if (isMultiGrade) {
    const last = parseRequirement(ach.grades![ach.grades!.length - 1].requirement);
    if (Number.isFinite(last) && last > 0) max = last;
  }
  if (!max || max < 0) max = 1;
  const percent = Math.min(100, Math.round((current / max) * 100));
  return { current, max, percent, isMultiGrade, isComplete: current >= max };
}

/** Single-step items (no count to track) are shown only as completed or not, never as a fraction or %. */
export const isSingleStep = (max: number, isMultiGrade = false) => !isMultiGrade && max <= 1;

export function progressText(current: number, max: number, percent: number, isMultiGrade = false): string {
  if (isSingleStep(max, isMultiGrade)) return current >= max ? "Completed" : "Not completed";
  return `${current.toLocaleString()} / ${max.toLocaleString()} (${percent}%)`;
}

export function isLegacyAchievement(ach: { name: string; description?: string }) {
  const name = ach.name.toLowerCase();
  const desc = (ach.description || "").toLowerCase();
  return name.includes("(legacy)") || name.includes("[legacy]") || desc.includes("legacy");
}

export function unlockName(u: UnlockItem): string {
  return typeof u === "string" ? u : u?.name || "Unknown";
}

/** Link to the commendation on sotdb.gg — its own page when known, otherwise a site search. */
export function sotdbLink(ach: { name: string; url?: string }): string {
  return ach.url || `https://sotdb.gg/search/?q=${encodeURIComponent(ach.name).replace(/%20/g, "+")}`;
}

/** Placeholder entries some very old profile exports produced. */
export function isPlaceholderAchievement(a: { name?: string; description?: string }) {
  return !!(
    (a.description && a.description.toLowerCase().includes("automatically discovered commendation")) ||
    (a.name && a.name.endsWith(" Commendation"))
  );
}

export function buildSnapshot(data: SotProfileData | null | undefined): SessionSnapshot {
  const toUnlock = (a: PinnedAchievement) => ({
    name: a.name,
    progress: a.progress || 0,
    maxProgress: a.maxProgress || 1,
    completed: a.completed,
  });
  const achievements = data?.achievements || [];
  return {
    gold: data?.stats?.gold || 0,
    doubloons: data?.stats?.doubloons || 0,
    ancient_coins: data?.stats?.ancientCoins || 0,
    factions: Object.fromEntries((data?.factions || []).map((f) => [f.name, f.level])),
    commendations: achievements.filter((a) => a.isCommendation).map(toUnlock),
    achievements: achievements.filter((a) => !a.isCommendation).map(toUnlock),
  };
}
