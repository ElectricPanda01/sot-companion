/**
 * Company identity: profile API keys, emblem and colour.
 * Emblems are Rare's artwork, copied from seaofthieves.wiki.gg; colours are sampled from those files.
 * See public/emblems/SOURCES.md.
 */
export interface CompanyInfo {
  id: string;
  key: string;
  name: string;
  emblem: string | null;
  color: string;
  /** Has a reputation level (as opposed to being only a commendation category). */
  levelled: boolean;
  hourglass?: boolean;
}

export const COMPANIES: CompanyInfo[] = [
  { id: "gold-hoarders", key: "GoldHoarders", name: "Gold Hoarders", emblem: "gold-hoarders", color: "#efe93e", levelled: true },
  { id: "order-of-souls", key: "OrderOfSouls", name: "Order of Souls", emblem: "order-of-souls", color: "#b24c81", levelled: true },
  { id: "merchant-alliance", key: "MerchantAlliance", name: "Merchant Alliance", emblem: "merchant-alliance", color: "#1395b2", levelled: true },
  { id: "reapers-bones", key: "ReapersBones", name: "Reaper's Bones", emblem: "reapers-bones", color: "#b22517", levelled: true },
  { id: "athenas-fortune", key: "AthenasFortune", name: "Athena's Fortune", emblem: "athenas-fortune", color: "#6aeda8", levelled: true },
  { id: "hunters-call", key: "HuntersCall", name: "The Hunter's Call", emblem: "hunters-call", color: "#668b91", levelled: true },
  { id: "guardians-of-fortune", key: "PirateLord", name: "Guardians of Fortune", emblem: "guardians-of-fortune", color: "#57d08b", levelled: true, hourglass: true },
  { id: "servants-of-the-flame", key: "Flameheart", name: "Servants of the Flame", emblem: "servants-of-the-flame", color: "#cd7f4b", levelled: true, hourglass: true },
  { id: "adventures-at-sea", key: "BilgeRats", name: "Adventures at Sea", emblem: "bilge-rats", color: "#c69b6c", levelled: false },
  { id: "tall-tales", key: "TallTales", name: "Tall Tales", emblem: "tall-tales", color: "#93712f", levelled: false },
  { id: "creator-crew", key: "CreatorCrew", name: "Creator Crew", emblem: null, color: "#9fb3b8", levelled: false },
  { id: "general", key: "", name: "General", emblem: null, color: "#9fb3b8", levelled: false },
];

const byId = new Map(COMPANIES.map((c) => [c.id, c]));
const byKey = new Map(COMPANIES.filter((c) => c.key).map((c) => [c.key, c]));
export const companyById = (id: string): CompanyInfo => byId.get(id) ?? byId.get("general")!;
export const companyByKey = (key: string): CompanyInfo | undefined => byKey.get(key);

/** Company levels run to 100 per distinction, five distinctions, then stop at 501. Hourglass allegiances run to 1,000. */
export function companyStanding(c: { id: string; level: number; progress: number }) {
  const hourglass = !!companyById(c.id).hourglass;
  if (hourglass) return { maxed: c.level >= 1000, distinction: 0, level: c.level, of: c.level < 100 ? 100 : 1000 };
  const distinction = Math.min(5, Math.max(0, Math.floor((c.level - 1) / 100)));
  return { maxed: distinction >= 5, distinction, level: c.level - distinction * 100, of: 100 };
}
