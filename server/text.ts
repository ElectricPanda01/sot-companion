const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…" };

export function decodeEntities(text: unknown): string {
  return String(text ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] !== "#") return ENTITIES[body.toLowerCase()] ?? whole;
    const code = /^#x/i.test(body) ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

export const htmlToText = (html: unknown) => decodeEntities(String(html ?? "").replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();

/** Matching key for names that come from different sources: no case, accents, punctuation or link glyphs. */
export const matchKey = (name: unknown) =>
  decodeEntities(name).normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");

export const toInt = (v: unknown): number => {
  if (typeof v === "number") return Number.isFinite(v) ? Math.trunc(v) : 0;
  return parseInt(String(v ?? "").replace(/[^0-9-]/g, ""), 10) || 0;
};
