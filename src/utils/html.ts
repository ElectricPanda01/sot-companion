// Decodes HTML entities (named like &amp; and &quot;, and numeric like &#39; or &#x29C9;) using
// the browser's own HTML parser instead of a hand-maintained regex list — sotdb.gg sometimes uses
// numeric character references for decorative symbols (e.g. "FIRE SALE &#X29C9;") that a fixed
// named-entity list will never cover.
export function decodeHtmlEntities(text?: string | null): string {
  if (!text) return "";
  const el = document.createElement("textarea");
  el.innerHTML = text;
  return el.value;
}
