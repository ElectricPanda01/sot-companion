import { type CatalogCard, parseCards, parseCategories, SOTDB } from "./catalog-parse.ts";
import { errorText } from "./config.ts";
import { get, run, tx } from "./db.ts";
import { fetchText, limiter } from "./http.ts";
import { rebuildItems } from "./profile.ts";
import { isStale, refreshSource } from "./sources.ts";
import { matchKey } from "./text.ts";

const WEEK = 7 * 86_400_000;
const MAX_PAGES = 400;
const polite = limiter(2, 250);

interface Found extends CatalogCard { path: string[] }

/** Walks the category tree once, two requests at a time. /search/ is never used (robots.txt). */
async function crawl(): Promise<{ found: Found[]; warnings: string[] }> {
  const found = new Map<number, Found>();
  const warnings: string[] = [];
  const seen = new Set<string>();

  const visit = async (url: string, path: string[]): Promise<void> => {
    if (seen.has(url)) return;
    if (seen.size >= MAX_PAGES) return void warnings.push(`Stopped at ${MAX_PAGES} pages, before ${url}`);
    seen.add(url);
    try {
      const html = await polite(() => fetchText(`${SOTDB}${url}?view=cards`));
      for (const card of parseCards(html)) {
        const known = found.get(card.sotdbId);
        if (!known || known.path.length < path.length) found.set(card.sotdbId, { ...card, path });
      }
      await Promise.all(parseCategories(html).map((c) => visit(c.url, [...path, c.name])));
    } catch (e) {
      warnings.push(`${url}: ${errorText(e)}`);
    }
  };

  const roots = parseCategories(await polite(() => fetchText(`${SOTDB}/`)));
  if (!roots.length) throw new Error("sotdb.gg listed no categories. Its layout may have changed.");
  for (const r of roots) if (!r.url.endsWith("/milestones/")) await visit(r.url, [r.name]);
  return { found: [...found.values()], warnings };
}

export function saveCatalog(rows: Found[]) {
  tx(() => {
    run("DELETE FROM catalog");
    for (const c of rows)
      run("INSERT INTO catalog (sotdb_id, match_key, name, description, path, image, url, steps, rewards) VALUES (?,?,?,?,?,?,?,?,?)",
        c.sotdbId, matchKey(c.name), c.name, c.description, JSON.stringify(c.path), c.image, c.url, JSON.stringify(c.steps), JSON.stringify(c.rewards));
  });
  return rebuildItems();
}

export const refreshCatalog = () =>
  refreshSource("catalog", async () => {
    const { found, warnings } = await crawl();
    const before = get<{ n: number }>("SELECT count(*) n FROM catalog")!.n;
    if (!found.length || found.length < before / 2) throw new Error(`sotdb.gg returned ${found.length} commendations, down from ${before}. Its layout may have changed.`);
    saveCatalog(found);
    return { count: found.length, warnings };
  });

export const refreshCatalogIfStale = () => (isStale("catalog", WEEK) ? refreshCatalog() : Promise.resolve());
