/** Filtering and sorting for the Commendations page. Pure. */
import { progressOf } from "./progress.ts";
import type { Item } from "./types.ts";

export type Status = "open" | "done" | "all";
export type Sort = "closest" | "furthest" | "name";
export interface Place { company: string; group: string }
export interface Filter extends Place { status: Status; kinds: string[]; sort: Sort; search: string }

/** Kinds are "commendation", "achievement" and "legacy". Legacy items show only when asked for. */
export const ofKind = (i: Item, kinds: string[]) => kinds.includes(i.kind) && (!i.legacy || kinds.includes("legacy"));

/** Tall Tales are filed by arc, then tale; everything else by campaign. */
export const inPlace = (i: Item, p: Place) => (!p.company || i.company === p.company) && (!p.group || i.group === p.group || i.arc === p.group);

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘]/g, "'");

export function filterItems(items: Item[], f: Filter): Item[] {
  const words = plain(f.search).split(/\s+/).filter(Boolean);
  const found = items.filter((i) => {
    if (!ofKind(i, f.kinds) || !inPlace(i, f)) return false;
    if (f.status !== "all" && i.completed !== (f.status === "done")) return false;
    if (!words.length) return true;
    const text = plain(`${i.name} ${i.description} ${i.group} ${i.arc}`);
    return words.every((w) => text.includes(w));
  });
  const byName = (a: Item, b: Item) => a.name.localeCompare(b.name);
  if (f.sort === "name") return found.sort(byName);
  const percent = new Map(found.map((i) => [i, progressOf(i).percent]));
  const way = f.sort === "closest" ? -1 : 1;
  return found.sort((a, b) => way * (percent.get(a)! - percent.get(b)!) || byName(a, b));
}

/** Groups inside a company with their counts, in the order the game lists them. */
export function groupsOf(items: Item[], company: string, kinds: string[]) {
  const out = new Map<string, { name: string; done: number; total: number; inside: Set<string> }>();
  for (const i of items) {
    if (i.company !== company || !ofKind(i, kinds)) continue;
    const name = i.arc || i.group;
    if (!name) continue;
    const g = out.get(name) ?? { name, done: 0, total: 0, inside: new Set<string>() };
    g.total++;
    if (i.completed) g.done++;
    if (i.arc && i.group && i.group !== i.arc) g.inside.add(i.group);
    out.set(name, g);
  }
  return [...out.values()];
}
