/**
 * sotdb.gg catalog crawler.
 *
 * A single polite crawl of the sotdb category tree replaces the five independent scrapers the app
 * used to run (Adventures at Sea, Tall Tales, Creator Crew, milestones, grades). Every page is
 * fetched once, with limited concurrency, timeouts and retries; the results are split into the
 * on-disk cache files the rest of the app already reads. A failed or suspicious crawl never
 * overwrites a good cache.
 */
import { CATALOG_TTL_MS, FILES, log } from "../config";
import { createRateLimiter, fetchText, singleFlight } from "../lib/http";
import { canonicalKey } from "../lib/text";
import { fileMtimeMsSync, readJsonSync, writeJson } from "../storage/jsonStore";
import {
  SOTDB_ORIGIN,
  SotdbCommendation,
  SotdbGrade,
  SotdbReward,
  checkParseHealth,
  classifyCosmetic,
  parseBreadcrumb,
  parseCategoryCards,
  parseCommendationCards,
} from "./sotdbParse";
import { markFailure, markStarted, markSuccess } from "./status";

export interface CatalogItem {
  id: string;
  name: string;
  description: string;
  progress: number;
  maxProgress: number;
  completed: boolean;
  faction: string;
  isCommendation: boolean;
  image: string;
  grades: SotdbGrade[];
  rewardItems: SotdbReward[];
  subCategory?: string;
  tallTaleGroup?: string;
  sotdbId?: number;
  url?: string;
}

export interface RewardsEntry {
  fetchedAt: string;
  grades?: SotdbGrade[];
  rewardItems?: SotdbReward[];
  subCategory?: string;
  description?: string;
  sotdbId?: number;
  url?: string;
}

// ---------------------------------------------------------------------------------------------
// In-memory state (loaded from disk at startup, replaced after each successful crawl)
// ---------------------------------------------------------------------------------------------

export let adventuresAtSeaCache: CatalogItem[] = [];
export let tallTalesCache: CatalogItem[] = [];
export let creatorCrewCache: CatalogItem[] = [];
export const sotdbRewardsCache = new Map<string, RewardsEntry>();

const BASE_MILESTONES = [
  "pirate milestones", "ship milestones", "the gold seeker", "the voyager",
  "the emissary", "the hunter", "the feared", "the rogue", "the ill-fated",
  "the guardian", "the servant", "the captain", "gold earned", "doubloons earned",
  "ancient coins earned", "nautical miles sailed", "days at sea", "islands visited",
  "provisions eaten", "provisions cooked", "fish caught", "krakens defeated",
  "megalodons defeated", "skeleton ships defeated", "skeletons defeated",
  "sea forts conquered", "ghost ships defeated", "phantoms defeated",
  "cannons fired", "damage repaired", "shanties played", "grogs poured",
  "minutes spent sleeping", "minutes spent sitting", "minutes spent in storms",
  "minutes spent in fires", "rowboats moored", "sirens defeated",
  "ocean crawlers defeated", "bounties completed", "cargo runs completed",
  "captains defeated", "tall tales completed", "emissary value earned",
  "gold earned as an emissary", "treasures sold", "treasure sold",
];
export const sotdbMilestonesSet = new Set<string>(BASE_MILESTONES);

/** Bumped whenever any catalog changes, so derived caches (e.g. the mapped profile) can invalidate. */
export let catalogVersion = 0;
let catalogReady = false;

export function isCatalogReady() {
  return catalogReady;
}

/** Re-derives reward types with the current classifier, so caches written by older versions stay correct. */
function reclassify<T extends { rewardItems?: SotdbReward[] }>(item: T): T {
  if (!item?.rewardItems?.length) return item;
  return { ...item, rewardItems: item.rewardItems.map((r) => ({ ...r, type: classifyCosmetic(r.name || "") })) };
}

function loadFromDisk() {
  adventuresAtSeaCache = readJsonSync<CatalogItem[]>(FILES.adventures, []).map(reclassify);
  tallTalesCache = readJsonSync<CatalogItem[]>(FILES.tallTales, []).map(reclassify);
  creatorCrewCache = readJsonSync<CatalogItem[]>(FILES.creatorCrew, []).map(reclassify);
  const rewards = readJsonSync<Record<string, RewardsEntry>>(FILES.rewardsCache, {});
  sotdbRewardsCache.clear();
  Object.entries(rewards).forEach(([k, v]) => sotdbRewardsCache.set(k, reclassify(v)));
  const milestones = readJsonSync<string[]>(FILES.milestones, []);
  if (Array.isArray(milestones)) milestones.forEach((m) => sotdbMilestonesSet.add(String(m).toLowerCase().trim()));
  catalogVersion++;
  log.sotdb(
    `Loaded cached catalogs: ${adventuresAtSeaCache.length} Adventures at Sea, ${tallTalesCache.length} Tall Tales, ` +
      `${creatorCrewCache.length} Creator Crew, ${sotdbRewardsCache.size} reward/grade entries.`,
  );
}

function cachesAreFresh(): boolean {
  const files = [FILES.adventures, FILES.tallTales, FILES.creatorCrew, FILES.rewardsCache, FILES.allGradesMarker];
  return files.every((f) => {
    const mtime = fileMtimeMsSync(f);
    return mtime !== null && Date.now() - mtime < CATALOG_TTL_MS;
  });
}

// ---------------------------------------------------------------------------------------------
// Milestone detection (used by the profile mapper to hide statistic-style "milestones")
// ---------------------------------------------------------------------------------------------

export function isSotdbMilestone(name?: string, id?: string, faction?: string): boolean {
  const n = (name || "").toLowerCase().trim();
  const i = (id || "").toLowerCase().trim();
  const f = (faction || "").toLowerCase().trim();
  if (!n) return false;
  if (n.includes("milestone") || i.includes("milestone") || f.includes("milestone")) return true;
  return sotdbMilestonesSet.has(n);
}

// ---------------------------------------------------------------------------------------------
// Crawling
// ---------------------------------------------------------------------------------------------

const limiter = createRateLimiter(2, 250);
const MAX_PAGES = 400;

interface CrawledCard extends SotdbCommendation {
  /** Category names from the root's first child down to the page the card was found on. */
  path: string[];
}

interface TreeResult {
  cards: CrawledCard[];
  categoryNames: string[];
  pages: number;
  warnings: string[];
}

async function crawlTree(rootUrl: string, budget: { pages: number }): Promise<TreeResult> {
  const result: TreeResult = { cards: [], categoryNames: [], pages: 0, warnings: [] };
  const visited = new Set<string>();

  const visit = async (url: string, path: string[]): Promise<void> => {
    const key = url.replace(/\?.*$/, "");
    if (visited.has(key)) return;
    if (budget.pages <= 0) {
      result.warnings.push(`page budget exhausted before ${key}`);
      return;
    }
    visited.add(key);
    budget.pages--;

    const html = await limiter(() => fetchText(`${SOTDB_ORIGIN}${key}?view=cards`));
    result.pages++;

    const cards = parseCommendationCards(html);
    const health = checkParseHealth(key, cards);
    result.warnings.push(...health.warnings);
    cards.forEach((c) => result.cards.push({ ...c, path }));

    const children = parseCategoryCards(html).filter((c) => !visited.has(c.url));
    children.forEach((c) => result.categoryNames.push(c.name));
    await Promise.all(children.map((child) => visit(child.url, [...path, child.name]).catch((err) => {
      result.warnings.push(`${child.url}: ${(err as Error).message}`);
    })));
  };

  await visit(rootUrl, []);
  return result;
}

function toCatalogItem(card: CrawledCard, extra: Partial<CatalogItem>): CatalogItem {
  return {
    id: canonicalKey(card.name),
    name: card.name,
    description: card.description,
    progress: 0,
    maxProgress: card.maxProgress,
    completed: false,
    faction: "",
    isCommendation: true,
    image: card.image,
    grades: card.grades,
    rewardItems: card.rewardItems,
    sotdbId: card.sotdbId,
    url: card.url,
    ...extra,
  };
}

function dedupeById(items: CatalogItem[]): CatalogItem[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const key = i.sotdbId ? `#${i.sotdbId}` : i.id;
    if (!i.id || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Never replace a populated cache with an empty or drastically smaller crawl result. */
function acceptCrawl(label: string, previous: number, next: number, warnings: string[]): boolean {
  if (next === 0) {
    warnings.push(`${label}: crawl returned 0 items — markup may have changed; kept previous cache (${previous})`);
    return false;
  }
  if (previous > 20 && next < previous * 0.5) {
    warnings.push(`${label}: crawl returned ${next} items vs ${previous} cached — kept previous cache`);
    return false;
  }
  return true;
}

async function runFullCrawl(): Promise<void> {
  markStarted("catalog");
  const warnings: string[] = [];
  log.sotdb("Starting catalog crawl of sotdb.gg…");
  const started = Date.now();

  try {
    const homeHtml = await limiter(() => fetchText(`${SOTDB_ORIGIN}/`));
    const roots = parseCategoryCards(homeHtml);
    if (roots.length === 0) throw new Error("sotdb.gg home page listed no categories — markup may have changed");

    const budget = { pages: MAX_PAGES };
    const trees = new Map<number, { root: (typeof roots)[number]; result: TreeResult }>();
    for (const root of roots) {
      try {
        const result = await crawlTree(root.url, budget);
        trees.set(root.id, { root, result });
        warnings.push(...result.warnings);
        log.sotdb(`Crawled ${root.name}: ${result.cards.length} commendations across ${result.pages} pages.`);
      } catch (err) {
        warnings.push(`${root.name}: ${(err as Error).message}`);
      }
    }

    const findTree = (slug: string) => [...trees.values()].find((t) => t.root.url.includes(`/${slug}/`));

    // --- Adventures at Sea -------------------------------------------------------------
    const adv = findTree("adventures-at-sea");
    if (adv) {
      const items = dedupeById(adv.result.cards.map((c) => toCatalogItem(c, { faction: "Adventures at Sea", subCategory: c.path[0] })));
      if (acceptCrawl("Adventures at Sea", adventuresAtSeaCache.length, items.length, warnings)) {
        adventuresAtSeaCache = items;
        await writeJson(FILES.adventures, items);
        markSuccess("adventures", items.length);
      }
    } else warnings.push("Adventures at Sea category not found on sotdb.gg home page");

    // --- Tall Tales --------------------------------------------------------------------
    const tt = findTree("tall-tales");
    if (tt) {
      const items = dedupeById(
        tt.result.cards
          .map((c) => toCatalogItem(c, { faction: "Tall Tales", tallTaleGroup: c.path[0], subCategory: c.path[1] || c.path[0] }))
          .filter((c) => !c.name.toLowerCase().includes("sailor of the shores of gold")),
      );
      if (acceptCrawl("Tall Tales", tallTalesCache.length, items.length, warnings)) {
        tallTalesCache = items;
        await writeJson(FILES.tallTales, items);
        markSuccess("tallTales", items.length);
      }
    } else warnings.push("Tall Tales category not found on sotdb.gg home page");

    // --- Creator Crew ------------------------------------------------------------------
    const cc = findTree("creator-crew");
    if (cc) {
      const items = dedupeById(cc.result.cards.map((c) => toCatalogItem(c, { faction: "Creator Crew" })));
      if (acceptCrawl("Creator Crew", creatorCrewCache.length, items.length, warnings)) {
        creatorCrewCache = items;
        await writeJson(FILES.creatorCrew, items);
        markSuccess("creatorCrew", items.length);
      }
    }

    // --- Milestones --------------------------------------------------------------------
    const ms = findTree("milestones");
    if (ms) {
      const names = [...ms.result.categoryNames, ...ms.result.cards.map((c) => c.name)]
        .map((n) => n.toLowerCase().trim())
        .filter(Boolean);
      if (names.length > 0) {
        sotdbMilestonesSet.clear();
        BASE_MILESTONES.forEach((m) => sotdbMilestonesSet.add(m));
        names.forEach((n) => sotdbMilestonesSet.add(n));
        await writeJson(FILES.milestones, [...sotdbMilestonesSet], false);
        markSuccess("milestones", sotdbMilestonesSet.size);
      }
    }

    // --- Grades / rewards for every non-milestone commendation -------------------------
    const nextRewards = new Map<string, RewardsEntry>();
    const fetchedAt = new Date().toISOString();
    for (const { root, result } of trees.values()) {
      if (root.url.includes("/milestones/")) continue;
      for (const card of result.cards) {
        const key = canonicalKey(card.name);
        if (!key) continue;
        const existing = nextRewards.get(key);
        // Prefer the entry that carries the most information when a name appears twice.
        if (existing && (existing.grades?.length || 0) + (existing.rewardItems?.length || 0) >= card.grades.length + card.rewardItems.length) continue;
        nextRewards.set(key, {
          fetchedAt,
          grades: card.grades,
          rewardItems: card.rewardItems,
          description: card.description,
          subCategory: root.url.includes("/adventures-at-sea/") ? card.path[0] : undefined,
          sotdbId: card.sotdbId,
          url: card.url,
        });
      }
    }
    if (acceptCrawl("Grades & rewards", sotdbRewardsCache.size, nextRewards.size, warnings)) {
      sotdbRewardsCache.clear();
      nextRewards.forEach((v, k) => sotdbRewardsCache.set(k, v));
      await saveRewardsCache();
      await writeJson(FILES.allGradesMarker, { done: true, crawledAt: fetchedAt }, false);
      const multiGrade = [...nextRewards.values()].filter((e) => (e.grades?.length || 0) >= 2).length;
      markSuccess("grades", nextRewards.size, [`${multiGrade} multi-grade commendations`]);
    }

    catalogVersion++;
    const seconds = Math.round((Date.now() - started) / 1000);
    markSuccess("catalog", sotdbRewardsCache.size, warnings);
    log.sotdb(`Catalog crawl finished in ${seconds}s with ${warnings.length} warning(s).`);
    warnings.slice(0, 10).forEach((w) => console.warn(`\x1b[33m[SoTDB]\x1b[0m warning: ${w}`));
  } catch (err) {
    markFailure("catalog", err, warnings);
    console.error("[SoTDB] Catalog crawl failed; keeping previous caches:", (err as Error).message);
  }
}

async function saveRewardsCache() {
  await writeJson(FILES.rewardsCache, Object.fromEntries(sotdbRewardsCache));
}

const crawlOnce = singleFlight(runFullCrawl);

/**
 * Loads caches from disk (even stale ones, so the app always has something to show) and crawls
 * sotdb.gg when the caches are missing, older than a week, or `force` is set.
 */
export async function refreshCatalogs(force = false): Promise<void> {
  try {
    if (force) {
      await crawlOnce();
    } else if (!cachesAreFresh()) {
      log.sotdb("Catalog caches are missing or older than 7 days — refreshing from sotdb.gg.");
      await crawlOnce();
    }
  } finally {
    catalogReady = true;
  }
}

export function initCatalogs() {
  loadFromDisk();
}

// ---------------------------------------------------------------------------------------------
// Per-commendation lookup (used by the commendation lightbox)
// ---------------------------------------------------------------------------------------------

export interface RewardsLookup {
  query: string;
  sotdbUrl?: string;
  description?: string | null;
  rewardItems: SotdbReward[];
  grades: SotdbGrade[];
  notFound?: boolean;
  error?: string;
  fetchedAt?: string;
}

const detailInFlight = new Map<string, Promise<RewardsLookup>>();

/**
 * Looks a commendation up in the crawled catalog. Only fetches from sotdb.gg when the crawl
 * recorded the commendation's own page and that entry has no rewards or grades yet. It never uses
 * sotdb's /search/ endpoint (disallowed by robots.txt), and unknown names never cause an outbound
 * request.
 */
export async function lookupRewards(query: string, sotdbId?: number): Promise<RewardsLookup> {
  const key = canonicalKey(query);
  // Several sotdb commendations share a name; the id pins down the exact one when the caller knows it.
  const byId = sotdbId ? [...sotdbRewardsCache.values()].find((e) => e.sotdbId === sotdbId) : undefined;
  const entry = byId || sotdbRewardsCache.get(key);
  const asLookup = (e: RewardsEntry): RewardsLookup => ({
    query,
    sotdbUrl: e.url,
    description: e.description ?? null,
    rewardItems: e.rewardItems || [],
    grades: e.grades || [],
    fetchedAt: e.fetchedAt,
  });

  if (!entry) return { query, rewardItems: [], grades: [], notFound: true };
  if ((entry.rewardItems?.length || entry.grades?.length) || !entry.url) return asLookup(entry);

  const pending = detailInFlight.get(key);
  if (pending) return pending;
  const job = (async () => {
    try {
      const html = await limiter(() => fetchText(entry.url!));
      const card = parseCommendationCards(html)[0];
      if (card) {
        const crumbs = parseBreadcrumb(html);
        const updated: RewardsEntry = {
          ...entry,
          fetchedAt: new Date().toISOString(),
          grades: card.grades,
          rewardItems: card.rewardItems,
          description: card.description || entry.description,
          subCategory: entry.subCategory || (crumbs[0] === "Adventures At Sea" ? crumbs[1] : undefined),
        };
        sotdbRewardsCache.set(key, updated);
        await saveRewardsCache();
        return asLookup(updated);
      }
      return asLookup(entry);
    } catch (err) {
      return { ...asLookup(entry), error: (err as Error).message };
    } finally {
      detailInFlight.delete(key);
    }
  })();
  detailInFlight.set(key, job);
  return job;
}
