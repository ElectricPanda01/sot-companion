/** Hourglass battles. The game counts how many were fought and won for each side, so the rest were lost. */
export interface Fought { battles: number; wins: number }
export interface Battles { servants: Fought; guardians: Fought }
export const NO_BATTLES: Battles = { servants: { battles: 0, wins: 0 }, guardians: { battles: 0, wins: 0 } };
export const SIDES = [{ id: "servants-of-the-flame", key: "servants", name: "Servants" }, { id: "guardians-of-fortune", key: "guardians", name: "Guardians" }] as const;

export const record = (f: Fought) => ({ ...f, losses: f.battles - f.wins, percent: f.battles ? Math.floor((f.wins / f.battles) * 100) : 0 });
export const bothSides = (b: Battles) => record({ battles: b.servants.battles + b.guardians.battles, wins: b.servants.wins + b.guardians.wins });
/** What was fought between two counts. Without an earlier count there is nothing to compare with. */
export function battlesSince(from: Battles | null | undefined, to: Battles | null | undefined): Battles {
  if (!from || !to) return NO_BATTLES;
  const side = (k: keyof Battles): Fought => {
    const battles = Math.max(0, to[k].battles - from[k].battles);
    return { battles, wins: Math.min(battles, Math.max(0, to[k].wins - from[k].wins)) };
  };
  return { servants: side("servants"), guardians: side("guardians") };
}
export const wonAndLost = (f: Fought) => `${f.wins.toLocaleString("en-US")} won, ${(f.battles - f.wins).toLocaleString("en-US")} lost`;
