const SMALL = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with"]);

/** Title case, as used for all of the app's own text. Addresses, codes and words with capitals stay as written. */
export function titleCase(text: string, start = true): string {
  let first = start;
  return text.replace(/\S+/g, (word) => {
    const core = word.replace(/^[("'“{]+|[)"'”.,:;!?}]+$/g, "");
    const opens = first;
    first = /[.!?:]["')”]?$/.test(word);
    if (!core || /[A-Z\d_/]|\w\.\w/.test(core) || (!opens && SMALL.has(core))) return word;
    return word.replace(/[a-z]/, (c) => c.toUpperCase());
  });
}
