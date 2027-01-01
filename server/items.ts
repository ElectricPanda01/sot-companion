/** Joins the profile (the authority on progress) with the sotdb catalog (grade steps and rewards). Pure. */
import { COMPANIES } from "../shared/companies.ts";
import type { GradeStep, Reward } from "../shared/types.ts";
import type { ParsedItem } from "./profile-parse.ts";
import { matchKey } from "./text.ts";

export interface CatalogRow { sotdbId: number; key: string; name: string; description: string; path: string[]; image: string; url: string; steps: GradeStep[]; rewards: Reward[] }

export interface BuiltItem extends Omit<ParsedItem, "key"> {
  id: string;
  arc: string;
  officialImage: string;
  target: number;
  legacy: boolean;
  known: boolean;
  steps: GradeStep[];
  rewards: Reward[];
  sotdbUrl: string | null;
  twinId: string | null;
}

const isLegacy = (name: string, description: string) => /[([]legacy[)\]]/i.test(name) || /\blegacy\b/i.test(description);
const companyByName = new Map(COMPANIES.map((c) => [matchKey(c.name).replace(/^the/, ""), c.id]));
const companyOf = (root: string) => companyByName.get(matchKey(root).replace(/^the/, "")) ?? "general";

/** Several sotdb entries can share a name; prefer the one filed under the same campaign, then the same company. */
function bestMatch(rows: CatalogRow[] | undefined, item: ParsedItem): CatalogRow | undefined {
  if (!rows || rows.length < 2) return rows?.[0];
  const group = matchKey(item.group);
  const score = (r: CatalogRow) => (group && r.path.some((p) => matchKey(p) === group) ? 4 : 0) + (companyOf(r.path[0]) === item.company ? 2 : 0) + (r.steps.length || r.rewards.length ? 1 : 0);
  return rows.reduce((a, b) => (score(b) > score(a) ? b : a));
}

export function buildItems(profileItems: ParsedItem[] | null, catalog: CatalogRow[]): { items: BuiltItem[]; unmatched: string[] } {
  const byKey = new Map<string, CatalogRow[]>();
  for (const r of catalog) byKey.set(r.key, [...(byKey.get(r.key) ?? []), r]);

  const ids = new Set<string>();
  const claim = (base: string) => {
    let id = base;
    for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
    ids.add(id);
    return id;
  };

  const unmatched: string[] = [];
  const items: BuiltItem[] = [];

  if (!profileItems) {
    // Nothing synced yet: show the catalog so it can be browsed, with progress marked unknown.
    for (const r of catalog) {
      const company = companyOf(r.path[0]);
      items.push({
        id: claim(r.key), kind: "commendation", name: r.name, description: r.description, company,
        group: r.path.length > 1 ? r.path[r.path.length - 1] : "", arc: company === "tall-tales" ? (r.path[1] ?? "") : "",
        image: r.image, officialImage: r.image, completed: false, value: 0, threshold: r.steps[0]?.need ?? 0, target: r.steps.at(-1)?.need ?? 0,
        grade: 0, maxGrade: Math.max(1, r.steps.length), unlockedAt: null, legacy: isLegacy(r.name, r.description), known: false,
        steps: r.steps, rewards: r.rewards, sotdbUrl: r.url, twinId: null,
      });
    }
    return { items, unmatched };
  }

  const arcs = new Map<string, string>();
  for (const { key, ...p } of profileItems) {
    const c = p.kind === "commendation" ? bestMatch(byKey.get(key), { key, ...p }) : undefined;
    if (p.kind === "commendation" && !c && catalog.length) unmatched.push(p.name);
    if (c && p.company === "tall-tales" && c.path[1] && !arcs.has(p.group)) arcs.set(p.group, c.path[1]);
    const lastStep = c?.steps.at(-1)?.need ?? 0;
    items.push({
      ...p,
      id: claim(p.kind === "achievement" ? `x-${key}` : key),
      arc: "",
      image: c?.image || p.image,
      officialImage: p.image || c?.image || "",
      // The profile only knows the current grade's target; the last one comes from sotdb.
      target: p.maxGrade > 1 ? Math.max(p.threshold, lastStep) : p.threshold,
      legacy: isLegacy(p.name, p.description),
      known: true,
      steps: c?.steps ?? [],
      rewards: c?.rewards ?? [],
      sotdbUrl: c?.url ?? null,
      twinId: null,
    });
  }
  for (const i of items) {
    if (i.company === "tall-tales") i.arc = arcs.get(i.group) ?? i.group;
    const twin = i.kind === "achievement" ? i.id.slice(2) : `x-${i.id}`;
    if (ids.has(twin)) i.twinId = twin;
  }
  return { items, unmatched };
}
