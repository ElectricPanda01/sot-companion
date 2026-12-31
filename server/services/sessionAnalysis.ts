import { canonicalKey, parseNum } from "../lib/text";

type Unlock = string | { name: string; completed?: boolean };

export interface SessionSnapshot {
  gold?: number | string;
  doubloons?: number | string;
  ancient_coins?: number | string;
  factions?: Record<string, number>;
  commendations?: Unlock[];
  achievements?: Unlock[];
}

export interface SessionAnalysisInput {
  baselineSnapshot?: SessionSnapshot | null;
  currentSnapshot?: SessionSnapshot | null;
  sessionStartTime?: string;
}

const unlockName = (u: Unlock) => (typeof u === "string" ? u : u?.name) || "";
const unlockCompleted = (u: Unlock) => (typeof u === "string" ? true : !!u?.completed);

/**
 * Names completed now that were not completed in the baseline. Matching uses canonicalKey (not raw
 * equality) because a commendation's display name can shift slightly between syncs once catalog
 * names are substituted for raw profile names. The baseline is indexed once, so this is O(n).
 */
export function diffUnlocks(current: Unlock[] = [], baseline: Unlock[] = []): string[] {
  const baselineCompleted = new Map<string, boolean>();
  for (const b of baseline || []) {
    const key = canonicalKey(unlockName(b));
    baselineCompleted.set(key, (baselineCompleted.get(key) ?? false) || unlockCompleted(b));
  }
  const results: string[] = [];
  for (const c of current || []) {
    const name = unlockName(c);
    if (unlockCompleted(c) && !baselineCompleted.get(canonicalKey(name))) results.push(name);
  }
  return results;
}

export function analyzeSession({ baselineSnapshot, currentSnapshot, sessionStartTime }: SessionAnalysisInput, now = Date.now()) {
  const curr = currentSnapshot || {};
  const base = baselineSnapshot || {};

  let durationMinutes = 0;
  if (sessionStartTime) {
    const start = new Date(sessionStartTime).getTime();
    if (Number.isFinite(start)) durationMinutes = Math.max(1, Math.round((now - start) / 60000));
  }

  const gold = Math.max(0, parseNum(curr.gold) - parseNum(base.gold));
  const doubloons = Math.max(0, parseNum(curr.doubloons) - parseNum(base.doubloons));
  const ancientCoins = Math.max(0, parseNum(curr.ancient_coins) - parseNum(base.ancient_coins));

  const factionAdvancement: { faction: string; levels_gained: number; new_level: number }[] = [];
  const baseFactions = base.factions || {};
  for (const [faction, currentLevel] of Object.entries(curr.factions || {})) {
    const baseLevel = typeof baseFactions[faction] === "number" ? baseFactions[faction] : currentLevel;
    const gained = Number(currentLevel) - Number(baseLevel);
    if (gained > 0) factionAdvancement.push({ faction, levels_gained: gained, new_level: Number(currentLevel) });
  }

  return {
    current_session: {
      status: "completed",
      timestamp: new Date(now).toISOString(),
      duration_minutes: durationMinutes,
      notes: "",
      exclude_from_average: false,
      currencies_earned: { gold, doubloons, ancient_coins: ancientCoins },
      faction_advancement: factionAdvancement,
      new_unlocks: {
        commendations: diffUnlocks(curr.commendations, base.commendations),
        achievements: diffUnlocks(curr.achievements, base.achievements),
      },
    },
  };
}
