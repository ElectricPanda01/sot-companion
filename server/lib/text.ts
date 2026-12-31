const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: "\"",
  apos: "'",
  nbsp: " ",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  ndash: "–",
  mdash: "—",
  hellip: "…",
};

/** Decodes named and numeric (decimal and hex) HTML character references. */
export function decodeHtmlEntities(text?: string | null): string {
  if (!text) return "";
  return String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      try {
        return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
      } catch {
        return whole;
      }
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

export function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, "");
}

/** Strip tags, decode entities and collapse whitespace. */
export function htmlToText(html?: string | null): string {
  if (!html) return "";
  return decodeHtmlEntities(stripTags(html)).replace(/\s+/g, " ").trim();
}

/**
 * Single canonical identity key used everywhere a commendation/achievement name is matched
 * against another source (SoTDB catalogs, rewards cache, session diffs).
 */
export function canonicalKey(name?: string | null): string {
  return decodeHtmlEntities(String(name || "")).toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function parseNum(v: unknown): number {
  return parseInt(String(v ?? "").replace(/[^0-9]/g, ""), 10) || 0;
}

export function titleCaseSlug(slug: string): string {
  return slug
    .replace(/\//g, "")
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
