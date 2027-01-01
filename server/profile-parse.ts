/**
 * Turns a seaofthieves.com profile export into plain records. Pure: no database, no network.
 *
 * The export is undocumented, so every field is read defensively. Statistics are looked up by their
 * stable ProgressId rather than by title, because titles are translated and several look alike.
 */
import { companyByKey } from "../shared/companies.ts";
import type { Allegiance, Guild, Hourglass, ItemKind, Milestone, MilestoneGroup } from "../shared/types.ts";
import { decodeEntities, matchKey, toInt } from "./text.ts";

export interface ParsedItem {
  key: string;
  kind: ItemKind;
  name: string;
  description: string;
  company: string;
  group: string;
  image: string;
  completed: boolean;
  value: number;
  threshold: number;
  grade: number;
  maxGrade: number;
  unlockedAt: string | null;
}

export interface ParsedProfile {
  name: string;
  title: string;
  avatar: string;
  gold: number;
  doubloons: number;
  ancientCoins: number;
  companies: { id: string; level: number; progress: number; distinction: number; rank: string; motto: string }[];
  hourglass: Hourglass | null;
  lifetimeGold: number | null;
  milestones: MilestoneGroup[];
  guilds: Guild[];
  items: ParsedItem[];
}

type Obj = Record<string, any>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

/** Some export tools wrap each section as { data: … }. */
export function unwrap(raw: unknown): Obj {
  if (!isObj(raw)) return {};
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, isObj(v) && "data" in v ? v.data : v]));
}

/** Null when usable; otherwise why the export can't be trusted. An expired login returns only wrappers. */
export function profileProblem(raw: unknown): string | null {
  const p = unwrap(raw);
  if (!isObj(p.balance) || !("gold" in p.balance)) return "It has no gold balance. The seaofthieves.com login has probably expired.";
  const reputation = p.reputation?.factions ?? p.reputation;
  if (!isObj(reputation) || !Object.keys(reputation).some((k) => companyByKey(k))) return "It has no trading company data.";
  return null;
}

/** Counts all gold ever earned. Spending never lowers it. */
const GOLD_EARNED = "bc37df11-682e-44f5-8e3e-a78a3492a03b";
/** Raise this when parseProfile starts reading something new, so stored exports are read again. */
export const PARSER_VERSION = 2;

const BATTLES = {
  servants: { fought: "a3325f7c-31a5-482d-a9e1-48a35a9bbc12", won: ["4e2440ba-9472-4dfb-8ced-c884c4a6a036", "fe1fad94-bb56-4c99-9d09-8a3331853318"] },
  guardians: { fought: "2e160334-b56a-4db6-afcc-9b035e281d32", won: ["156c78bb-d64a-4fda-95fd-79ff052049d0", "3aee8fe6-93ec-4945-ae0b-a874020dd040"] },
};

/** First stat of every accolade, keyed by the ProgressId without its scope suffix. */
function accolades(p: Obj): Map<string, number> {
  const out = new Map<string, number>();
  for (const a of p.captaincy?.Pirate?.Alignments ?? [])
    for (const acc of a?.Accolades ?? []) {
      const value = acc?.Stats?.[0]?.Value;
      if (acc?.ProgressId && value !== undefined) out.set(String(acc.ProgressId).split(":")[0], toInt(value));
    }
  return out;
}

/** The game marks each total with whose it is: (Me), (Crew) or (Ship). Only the pirate's own are kept. */
function milestone(a: Obj): Milestone[] {
  const total: Obj | undefined = a?.Stats?.[0];
  const label = decodeEntities(a?.LocalisedTitle).trim();
  if (!label || !/\(Me\)/i.test(String(total?.LocalisedTitle))) return [];
  const need = Math.max(0, Number(a.Threshold) || 0);
  const have = Math.max(0, Number(a.CurrentProgress) || 0);
  return [{ id: String(a.ProgressId ?? label).split(":")[0], label, value: toInt(total?.Value), level: toInt(a.MilestoneLevel), progress: need ? Math.min(1, have / need) : 0, left: Math.max(0, need - have) }];
}

const fraction = (v: unknown) => Math.min(1, Math.max(0, Number(v) || 0));

function allegiance(section: Obj | undefined, rep: Obj | undefined, found: Map<string, number>, ids: { fought: string; won: string[] }): Allegiance {
  const stat = (re: RegExp) => toInt((section?.Stats ?? []).find((s: Obj) => re.test(String(s?.Name)))?.Value);
  const battles = found.get(ids.fought) ?? 0;
  return {
    level: toInt(rep?.Level),
    progress: fraction(rep?.Progress),
    shipsSunk: stat(/ships_sunk$/i),
    bestStreak: stat(/maxstreak$/i),
    battles,
    wins: Math.min(battles, ids.won.reduce((sum, id) => sum + (found.get(id) ?? 0), 0)),
  };
}

function commendation(e: Obj, company: string, group: string): ParsedItem | null {
  const name = decodeEntities(e.DisplayName ?? e.title).trim();
  if (!name) return null;
  return {
    key: matchKey(name),
    kind: "commendation",
    name,
    description: decodeEntities(e.Description ?? e.subtitle).trim(),
    company,
    group,
    image: /^https:/.test(e.image) ? e.image : "",
    // Unfinished entries leave the key out altogether, so only an explicit true counts.
    completed: e.Completed === true,
    value: Math.max(0, Number(e.Value) || 0),
    threshold: Math.max(0, Number(e.Threshold) || 0),
    grade: toInt(e.Grade),
    maxGrade: Math.max(1, toInt(e.MaxGrade)),
    unlockedAt: null,
  };
}

export function parseProfile(raw: unknown): ParsedProfile {
  const p = unwrap(raw);
  const balance: Obj = p.balance ?? {};
  const reputation: Obj = p.reputation?.factions ?? p.reputation ?? {};

  const items: ParsedItem[] = [];
  const companies: ParsedProfile["companies"] = [];
  const guilds: Guild[] = [];

  for (const [key, f] of Object.entries(reputation)) {
    if (!isObj(f)) continue;
    if (f.IsGuild) {
      guilds.push({
        name: String(f.GuildName ?? "Guild"), motto: String(f.Motto ?? "").trim(), level: toInt(f.Level), distinction: toInt(f.DistinctionLevel), progress: fraction(f.Progress),
        icon: String(f.Icon?.Description ?? ""), colours: String(f.ColourSwatch?.Description ?? ""),
      });
      continue;
    }
    const info = companyByKey(key);
    if (!info) continue;
    if (info.levelled) {
      companies.push({ id: info.id, level: toInt(f.Level), progress: fraction(f.Progress), distinction: toInt(f.DistinctionLevel), rank: String(f.Rank ?? ""), motto: String(f.Motto ?? "") });
    }
    const add = (list: unknown, group: string) => {
      if (Array.isArray(list)) for (const e of list) if (isObj(e)) items.push(...[commendation(e, info.id, group)].filter((x) => x !== null));
    };
    add(f.Emblems?.Emblems ?? f.Emblems, "");
    for (const [slug, c] of Object.entries<Obj>(f.Campaigns ?? {})) {
      add(c?.Emblems, String(c?.Title || slug.replace(/-/g, " ")).replace(/^\d+\.\s*/, "").trim());
    }
  }

  const commendationCompany = new Map(items.map((i) => [i.key, i.company]));
  for (const entry of p.achievements?.sorted ?? p.overview?.achievements?.sorted ?? []) {
    const a: Obj = entry?.achievement ?? entry;
    const name = decodeEntities(a?.Name).trim();
    if (!name) continue;
    const percent = Math.min(100, Math.max(0, Number(a.Progress) || 0));
    const key = matchKey(name);
    items.push({
      key,
      kind: "achievement",
      name,
      description: decodeEntities(a.Description).trim(),
      company: commendationCompany.get(key) ?? "general",
      group: "",
      image: /^https:/.test(a.MediaUrl) ? a.MediaUrl : "",
      completed: percent >= 100,
      value: percent,
      threshold: 100,
      grade: 0,
      maxGrade: 1,
      unlockedAt: percent >= 100 && a.TimeUnlocked > 0 ? new Date(a.TimeUnlocked).toISOString() : null,
    });
  }

  const found = accolades(p);
  const milestones: MilestoneGroup[] = (p.captaincy?.Pirate?.Alignments ?? [])
    .map((a: Obj) => ({ title: String(a?.LocalisedTitle ?? a?.Title ?? "").trim(), items: (a?.Accolades ?? []).flatMap(milestone) }))
    .filter((g: MilestoneGroup) => g.title && g.items.length);
  const hourglass =
    reputation.Flameheart || reputation.PirateLord
      ? {
          servants: allegiance(p.flameheart, reputation.Flameheart, found, BATTLES.servants),
          guardians: allegiance(p.piratelord, reputation.PirateLord, found, BATTLES.guardians),
        }
      : null;

  const title = balance.title;
  return {
    name: String(p.gamertag || "Pirate").trim(),
    title: isObj(title) ? String(title.LocalisedTitle ?? title.Title ?? "") : String(title ?? ""),
    avatar: [p.avatarUrl, balance.image].find((u) => typeof u === "string" && /^https:/.test(u)) ?? "",
    gold: toInt(balance.gold),
    doubloons: toInt(balance.doubloons),
    ancientCoins: toInt(balance.ancientCoins),
    companies,
    hourglass,
    lifetimeGold: found.get(GOLD_EARNED) ?? null,
    milestones,
    guilds,
    items,
  };
}
