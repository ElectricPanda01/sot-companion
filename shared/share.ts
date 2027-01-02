import { bothSides, wonAndLost } from "./battles.ts";
import { companyById } from "./companies.ts";
import { duration } from "./time.ts";
import type { Session } from "./types.ts";

export type ShareFormat = "discord" | "markdown" | "plain";
export interface ShareParts { money: boolean; battles: boolean; levels: boolean; unlocks: boolean; notes: boolean }

const signed = (n: number) => `${n > 0 ? "+" : ""}${n.toLocaleString("en-US")}`;

/** What was bought during a session, as "1,200 gold". Empty when nothing was. */
export const spentText = (s: Session) =>
  ([["gold", s.spent.gold], ["doubloons", s.spent.doubloons], ["ancient coins", s.spent.ancientCoins]] as const).filter(([, v]) => v > 0).map(([name, v]) => `${v.toLocaleString("en-US")} ${name}`);

/** Session summary to paste elsewhere. */
export function shareText(s: Session, format: ShareFormat, parts: ShareParts): string {
  const date = new Date(s.startedAt).toLocaleDateString();
  const money = [
    ["Gold", s.gold, "33"],
    ["Doubloons", s.doubloons, "34"],
    ["Ancient Coins", s.ancientCoins, "36"],
  ].filter(([label, v]) => label === "Gold" || v !== 0) as [string, number, string][];
  const levels = [...s.levels].sort((a, b) => b.gained - a.gained).map((l) => `${companyById(l.company).name} +${l.gained} (level ${l.level})`);
  const groups = [
    ["Commendations", s.unlocks.filter((u) => u.kind === "commendation")],
    ["Achievements", s.unlocks.filter((u) => u.kind === "achievement")],
  ] as const;

  const bold = (t: string) => (format === "plain" ? t : `**${t}**`);
  const bullet = "- ";
  const out: string[] = [format === "plain" ? `Sea of Thieves session, ${date}` : `### Sea of Thieves session, ${date}`, `Sailed for ${duration(s.minutes)}`];

  if (parts.money) {
    if (format === "discord") out.push("```ansi", ...money.map(([l, v, c]) => `\u001b[2;${c}m${signed(v)} ${l}\u001b[0m`), "```");
    else out.push("", ...money.map(([l, v]) => `${bullet}${bold(l)}: ${signed(v)}`));
  }
  if (parts.money && spentText(s).length) out.push("", `Spent ${spentText(s).join(", ")}`);
  const fought = bothSides(s.battles);
  if (parts.battles && fought.battles) out.push("", `${bold("Hourglass")}: ${wonAndLost(fought)} (${fought.percent}%)`);
  if (parts.levels && levels.length) out.push("", bold("Levels"), ...levels.map((l) => bullet + l));
  if (parts.unlocks) for (const [title, list] of groups) if (list.length) out.push("", bold(title), ...list.map((u) => bullet + u.name));
  if (parts.notes && s.notes.trim()) out.push("", format === "plain" ? s.notes.trim() : s.notes.trim().split("\n").map((l) => `> ${l}`).join("\n"));
  return out.join("\n").trim();
}
