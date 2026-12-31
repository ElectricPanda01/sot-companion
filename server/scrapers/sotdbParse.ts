/**
 * The one sotdb.gg HTML parser. Every scraper (catalog crawl, grades, rewards lookup) goes through
 * these functions so a markup change only needs fixing in one place — and the fixture tests in
 * server/__tests__ catch that change before it silently empties the catalogs.
 */
import { htmlToText } from "../lib/text";

export const SOTDB_ORIGIN = "https://sotdb.gg";

export interface SotdbGrade {
  name: string;
  requirement: string;
}

export interface SotdbReward {
  name: string;
  image?: string;
  type: string;
  link?: string;
}

export interface SotdbCommendation {
  sotdbId?: number;
  url?: string;
  name: string;
  description: string;
  image: string;
  grades: SotdbGrade[];
  rewardItems: SotdbReward[];
  maxProgress: number;
}

export interface SotdbCategoryLink {
  id: number;
  url: string;
  name: string;
}

export function absoluteUrl(href: string): string {
  if (!href) return "";
  if (/^https?:\/\//i.test(href)) return href;
  return SOTDB_ORIGIN + (href.startsWith("/") ? href : `/${href}`);
}

/**
 * sotdb.gg doesn't publish a category for cosmetics, so the type is read from the item noun that ends
 * the name ("Sovereign Eyepatch", "Legendary Capstan"). Only whole words are matched — the old
 * substring check turned "Scarlet Sails" into clothing ("scar") and "Cursed Sails" into vanity
 * ("curse"). Anything unrecognised is labelled plainly as "Cosmetic" rather than guessed.
 */
const COSMETIC_TYPES: [string, string[]][] = [
  ["Title", ["title"]],
  ["Emote", ["emote", "emotes"]],
  ["Ship Customization", ["sail", "sails", "hull", "hulls", "figurehead", "wheel", "capstan", "cannon", "cannons", "flag", "flags", "ship set", "ship collection", "ship customisation", "ship customization"]],
  ["Weapon", ["cutlass", "rapier", "sword", "heavy sword", "blade", "pistol", "double barrel pistol", "flintlock", "blunderbuss", "eye of reach", "blowpipe", "throwing knives", "harpoon gun"]],
  ["Instrument", ["hurdy-gurdy", "hurdy gurdy", "drum", "banjo", "concertina", "accordion"]],
  ["Equipment", ["compass", "shovel", "lantern", "spyglass", "tankard", "bucket", "speaking trumpet", "pocket watch", "fishing rod", "rod", "grapple gun", "lure", "lures", "grog mug"]],
  ["Clothing & Vanity", ["hat", "jacket", "coat", "shirt", "trousers", "boots", "gloves", "belt", "dress", "eyepatch", "hook", "tattoo set", "pegleg", "peg leg", "costume", "beard", "hair", "makeup", "tattoo", "tattoos", "scar", "scars", "earring", "earrings", "necklace", "sash", "bandana", "mask", "hood", "wig", "outfit", "clothing set", "jewellery", "jewelry"]],
  ["Pet Outfit", ["pet outfit", "pet hat"]],
  ["Plaque", ["plaque", "plaques"]],
  ["Disguise", ["disguise", "disguises"]],
];
const PREFIX_TYPES: [RegExp, string][] = [[/^flag of /, "Ship Customization"]];

export function classifyCosmetic(name: string): string {
  const words = name
    .toLowerCase()
    .replace(/["'’]/g, "")
    .replace(/[^a-z0-9-]+/g, " ")
    .trim()
    .split(/\s+/);
  // Prefer the longest matching suffix ("double barrel pistol" before "pistol").
  for (let len = Math.min(3, words.length); len >= 1; len--) {
    const suffix = words.slice(-len).join(" ");
    for (const [type, nouns] of COSMETIC_TYPES) if (nouns.includes(suffix)) return type;
  }
  const joined = words.join(" ");
  for (const [re, type] of PREFIX_TYPES) if (re.test(joined)) return type;
  return "Cosmetic";
}

/**
 * Works out how many times a commendation must be completed:
 * 1. an explicit "Total Required" figure (older sotdb markup),
 * 2. the final grade's requirement for multi-grade commendations,
 * 3. a count that immediately follows the leading verb in the description
 *    ("Destroy 15 Sapphire Cursed Mermaid Statues" → 15). Deliberately conservative so phrases like
 *    "Sell a chest worth 10,000 gold" are not misread as a 10,000-step commendation.
 */
export function computeTarget(cardHtml: string, grades: SotdbGrade[], description: string): number {
  const total = cardHtml.match(/Total Required:\s*<\/strong>\s*([\d,]+)/i);
  if (total) return parseInt(total[1].replace(/,/g, ""), 10) || 1;

  if (grades.length > 0) {
    const last = parseInt(String(grades[grades.length - 1].requirement).replace(/,/g, ""), 10);
    if (Number.isFinite(last) && last > 0) return last;
  }

  const lead = description.match(/^[A-Za-z']+(?:\s+(?:a\s+total\s+of|at\s+least|up\s+to))?\s+([\d,]+)\b/);
  if (lead) {
    const n = parseInt(lead[1].replace(/,/g, ""), 10);
    if (Number.isFinite(n) && n > 1 && n < 100000) return n;
  }
  return 1;
}

function attr(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i"));
  return m ? m[1] : undefined;
}

/** Sub-category tiles (`<a class="category-card card" href="/category/N/slug/">…<h3>Name</h3>`). */
export function parseCategoryCards(html: string): SotdbCategoryLink[] {
  const out: SotdbCategoryLink[] = [];
  const seen = new Set<number>();
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const attrs = m[1];
    if (!/\bcategory-card\b/.test(attr(attrs, "class") || "")) continue;
    const href = attr(attrs, "href") || "";
    const idMatch = href.match(/^\/category\/(\d+)\/[^/?#"]+\/?/);
    if (!idMatch) continue;
    const id = parseInt(idMatch[1], 10);
    if (seen.has(id)) continue;
    seen.add(id);
    const heading = m[2].match(/<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/i);
    const imgAlt = attr(m[2].match(/<img\b[^>]*>/i)?.[0] || "", "alt")?.replace(/\s+icon$/i, "");
    out.push({ id, url: idMatch[0].endsWith("/") ? idMatch[0] : `${idMatch[0]}/`, name: htmlToText(heading?.[1] || imgAlt || "") });
  }
  return out;
}

function cleanCommendationName(rawTitleHtml: string): string {
  const withoutPermalink = rawTitleHtml.replace(/<a\b[^>]*comm-permalink[^>]*>[\s\S]*?<\/a>/gi, "");
  let name = htmlToText(withoutPermalink).replace(/[⧉↗]+\s*$/u, "").trim();
  if (name.toLowerCase().endsWith(" commendation")) name = name.slice(0, -" commendation".length).trim();
  return name;
}

function parseRewards(cardHtml: string): SotdbReward[] {
  const rewards: SotdbReward[] = [];
  const re = /<a\b[^>]*href=["'](\/cosmetic\/\d+\/?)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cardHtml)) !== null) {
    const block = m[2];
    const img = block.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
    const alt = attr(block.match(/<img\b[^>]*>/i)?.[0] || "", "alt");
    const name = htmlToText(block.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] || alt || "") || "Unlocked Cosmetic";
    rewards.push({ name, image: img ? absoluteUrl(img.trim()) : undefined, type: classifyCosmetic(name), link: absoluteUrl(m[1]) });
  }
  return rewards;
}

function parseGrades(cardHtml: string): SotdbGrade[] {
  const grades: SotdbGrade[] = [];
  const re = /<span[^>]*class=["'][^"']*\bgrade-text\b[^"']*["'][^>]*>\s*<strong>\s*(Grade\s*\d+)\s*:?\s*<\/strong>([\s\S]*?)<\/span>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cardHtml)) !== null) {
    const requirement = htmlToText(m[2]);
    if (requirement) grades.push({ name: m[1].replace(/\s+/g, " ").trim(), requirement });
  }
  return grades;
}

/** Index just past the </div> that closes the <div> opening at `start` (or `limit` if unbalanced). */
function matchingDivEnd(html: string, start: number, limit: number): number {
  const re = /<div\b|<\/div\s*>/gi;
  re.lastIndex = start;
  let depth = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null && m.index < limit) {
    depth += m[0][1] === "/" ? -1 : 1;
    if (depth === 0) return m.index + m[0].length;
  }
  return limit;
}

/** All commendation cards on a category or commendation page. */
export function parseCommendationCards(html: string): SotdbCommendation[] {
  const starts: { index: number; tag: string }[] = [];
  const re = /<div\b[^>]*class=["'][^"']*\bcommendation-card\b[^"']*["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) starts.push({ index: m.index, tag: m[0] });

  const cards: SotdbCommendation[] = [];
  starts.forEach((start, i) => {
    // A card ends where its own <div> closes. Ending at the next card (or the footer) let the last card
    // on a faction page swallow the page's "reputation level unlocks" grid, so items like
    // "Gold Hoarders Measly Hoarder Shovel (LVL 5)" were listed as that commendation's rewards.
    const limit = i + 1 < starts.length ? starts[i + 1].index : html.length;
    const end = matchingDivEnd(html, start.index, limit);
    const cardHtml = html.slice(start.index, end);

    const title = cardHtml.match(/<h[12]\b[^>]*\bcomm-title\b[^>]*>([\s\S]*?)<\/h[12]>/i) || cardHtml.match(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/i);
    if (!title) return;
    const name = cleanCommendationName(title[1]);
    if (!name) return;

    const permalink = cardHtml.match(/href=["'](\/commendation\/(\d+)\/[^"']*)["']/i);
    const idFromTag = start.tag.match(/\bid=["']commendation-(\d+)["']/i)?.[1];
    const sotdbId = idFromTag ? parseInt(idFromTag, 10) : permalink ? parseInt(permalink[2], 10) : undefined;

    const img = cardHtml.match(/<div[^>]*class=["'][^"']*\bcard-header\b[^"']*["'][^>]*>[\s\S]*?<img\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1]
      || cardHtml.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1]
      || "";
    const description = htmlToText(cardHtml.match(/<p>\s*<em>([\s\S]*?)<\/em>\s*<\/p>/i)?.[1] || "");
    const grades = parseGrades(cardHtml);

    cards.push({
      sotdbId,
      url: permalink ? absoluteUrl(permalink[1]) : undefined,
      name,
      description,
      image: img ? absoluteUrl(img.trim()) : "",
      grades,
      rewardItems: parseRewards(cardHtml),
      maxProgress: computeTarget(cardHtml, grades, description),
    });
  });
  return cards;
}

/** Category names from the BreadcrumbList JSON-LD on detail pages (root → leaf, excluding "Commendations"). */
export function parseBreadcrumb(html: string): string[] {
  const blocks = html.match(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi) || [];
  for (const block of blocks) {
    try {
      const json = JSON.parse(block.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, ""));
      if (json?.["@type"] === "BreadcrumbList" && Array.isArray(json.itemListElement)) {
        return json.itemListElement
          .map((e: any) => htmlToText(e?.name))
          .filter((n: string) => n && n.toLowerCase() !== "commendations");
      }
    } catch {
      // ignore malformed blocks
    }
  }
  return [];
}

export interface ParseHealth {
  ok: boolean;
  warnings: string[];
}

/** Flags pages whose markup looks like it has changed, so the caller can keep the previous cache. */
export function checkParseHealth(label: string, cards: SotdbCommendation[]): ParseHealth {
  const warnings: string[] = [];
  if (cards.length === 0) return { ok: true, warnings };
  const missingImage = cards.filter((c) => !c.image).length;
  const missingId = cards.filter((c) => !c.sotdbId).length;
  if (missingImage / cards.length > 0.5) warnings.push(`${label}: ${missingImage}/${cards.length} cards had no image`);
  if (missingId / cards.length > 0.5) warnings.push(`${label}: ${missingId}/${cards.length} cards had no sotdb id`);
  return { ok: warnings.length === 0, warnings };
}
