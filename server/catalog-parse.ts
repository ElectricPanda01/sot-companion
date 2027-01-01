/**
 * Reads sotdb.gg pages. All knowledge of their markup lives here, covered by tests against saved pages,
 * so a layout change shows up as a failing test instead of quietly emptying the catalog.
 */
import type { GradeStep, Reward } from "../shared/types.ts";
import { htmlToText, toInt } from "./text.ts";

export const SOTDB = "https://sotdb.gg";

export interface CatalogCard { sotdbId: number; name: string; description: string; image: string; url: string; steps: GradeStep[]; rewards: Reward[] }

const absolute = (href: string) => (href ? new URL(href, SOTDB).href : "");
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1];

/** sotdb doesn't publish a category for cosmetics, so the type comes from the noun that ends the name. */
const REWARD_TYPES: [string, string[]][] = [
  ["Title", ["title"]],
  ["Emote", ["emote", "emotes"]],
  ["Ship", ["sail", "sails", "hull", "hulls", "figurehead", "wheel", "capstan", "cannon", "cannons", "flag", "flags", "ship set", "ship collection"]],
  ["Weapon", ["cutlass", "rapier", "sword", "blade", "pistol", "flintlock", "blunderbuss", "eye of reach", "blowpipe", "throwing knives", "harpoon gun"]],
  ["Instrument", ["hurdy-gurdy", "hurdy gurdy", "drum", "banjo", "concertina", "accordion"]],
  ["Equipment", ["compass", "shovel", "lantern", "spyglass", "tankard", "bucket", "speaking trumpet", "pocket watch", "fishing rod", "grapple gun", "lure", "lures", "grog mug"]],
  ["Clothing", ["hat", "jacket", "coat", "shirt", "trousers", "boots", "gloves", "belt", "dress", "eyepatch", "hook", "pegleg", "peg leg", "costume", "beard", "hair", "makeup", "tattoo", "tattoos", "tattoo set", "scar", "scars", "earring", "earrings", "necklace", "sash", "bandana", "mask", "hood", "wig", "outfit", "clothing set", "jewellery", "jewelry"]],
  ["Pet", ["pet outfit", "pet hat"]],
  ["Plaque", ["plaque", "plaques"]],
  ["Disguise", ["disguise", "disguises"]],
];

export function rewardType(name: string): string {
  const words = name.toLowerCase().replace(/["'’‘“”]/g, "").replace(/[^a-z0-9-]+/g, " ").trim().split(" ");
  for (let n = Math.min(3, words.length); n > 0; n--) {
    const ending = words.slice(-n).join(" ");
    for (const [type, nouns] of REWARD_TYPES) if (nouns.includes(ending)) return type;
  }
  return words[0] === "flag" ? "Ship" : "Cosmetic";
}

/** Links to sub-categories on a category page or the home page. */
export function parseCategories(html: string): { url: string; name: string }[] {
  const out = new Map<string, string>();
  for (const [, attrs, body] of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    if (!/\bcategory-card\b/.test(attr(attrs, "class") ?? "")) continue;
    const url = (attr(attrs, "href") ?? "").match(/^\/category\/\d+\/[^/?#"]+/)?.[0];
    if (!url || out.has(`${url}/`)) continue;
    const heading = body.match(/<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/i)?.[1];
    out.set(`${url}/`, htmlToText(heading || attr(body.match(/<img\b[^>]*>/i)?.[0] ?? "", "alt")?.replace(/\s+icon$/i, "")));
  }
  return [...out].map(([url, name]) => ({ url, name }));
}

/** Index just past the </div> closing the <div> at `start`, so a card never swallows what follows it. */
function divEnd(html: string, start: number, limit: number): number {
  const re = /<div\b|<\/div\s*>/gi;
  re.lastIndex = start;
  let depth = 0;
  for (let m = re.exec(html); m && m.index < limit; m = re.exec(html)) {
    depth += m[0][1] === "/" ? -1 : 1;
    if (depth === 0) return m.index + m[0].length;
  }
  return limit;
}

function parseSteps(card: string): GradeStep[] {
  const re = /<span[^>]*class=["'][^"']*\bgrade-text\b[^"']*["'][^>]*>\s*<strong>\s*Grade\s*(\d+)\s*:?\s*<\/strong>([\s\S]*?)<\/span>/gi;
  return [...card.matchAll(re)]
    .map(([, grade, rest]) => {
      const text = htmlToText(rest);
      const unit = text.replace(/^[\d,.\s]+/, "");
      return { grade: Number(grade), need: toInt(text.match(/^[\d,]+/)?.[0]), unit: unit === "times" ? "" : unit };
    })
    .filter((s) => s.need > 0);
}

function parseRewards(card: string): Reward[] {
  return [...card.matchAll(/<a\b[^>]*href=["'](\/cosmetic\/\d+\/?)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(([, href, body]) => {
    const img = body.match(/<img\b[^>]*>/i)?.[0] ?? "";
    const name = htmlToText(body.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] || attr(img, "alt")) || "Unnamed cosmetic";
    const src = attr(img, "src");
    return { name, type: rewardType(name), ...(src ? { image: absolute(src.trim()) } : {}), link: absolute(href) };
  });
}

/** Every commendation card on a category or commendation page. */
export function parseCards(html: string): CatalogCard[] {
  const starts = [...html.matchAll(/<div\b[^>]*class=["'][^"']*\bcommendation-card\b[^"']*["'][^>]*>/gi)];
  const out: CatalogCard[] = [];
  starts.forEach((start, i) => {
    const card = html.slice(start.index, divEnd(html, start.index, starts[i + 1]?.index ?? html.length));
    const title = card.match(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/i)?.[1];
    const link = card.match(/href=["'](\/commendation\/(\d+)\/[^"']*)["']/i);
    const sotdbId = toInt(attr(start[0], "id")?.match(/^commendation-(\d+)$/)?.[1] ?? link?.[2]);
    const name = htmlToText(title?.replace(/<a\b[^>]*comm-permalink[^>]*>[\s\S]*?<\/a>/gi, "")).replace(/[⧉↗]+\s*$/u, "").replace(/ commendation$/i, "").trim();
    if (!name || !sotdbId) return;
    out.push({
      sotdbId,
      name,
      description: htmlToText(card.match(/<p>\s*<em>([\s\S]*?)<\/em>\s*<\/p>/i)?.[1]),
      image: absolute((card.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1] ?? "").trim()),
      url: link ? absolute(link[1]) : `${SOTDB}/commendation/${sotdbId}/`,
      steps: parseSteps(card),
      rewards: parseRewards(card),
    });
  });
  return out;
}
