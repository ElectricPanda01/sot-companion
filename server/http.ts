const AGENT = "sot-companion (self-hosted fan app)";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET text with a timeout, retrying network errors, 429 and 5xx. Never returns an error page as data. */
export async function fetchText(url: string, retries = 2): Promise<string> {
  let last: Error = new Error("not attempted");
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt) await wait(1000 * 2 ** attempt);
    let res: Response;
    try {
      res = await fetch(url, { headers: { "User-Agent": AGENT }, signal: AbortSignal.timeout(20_000) });
    } catch (e) {
      last = e as Error;
      continue;
    }
    if (res.ok) return res.text();
    // The query string can hold an API key, so it stays out of the message.
    last = new Error(`${new URL(url).host} answered ${res.status}`);
    if (res.status !== 429 && res.status < 500) break;
  }
  throw last;
}

/** At most `max` calls at once, started at least `gap` ms apart. */
export function limiter(max = 2, gap = 250) {
  let active = 0;
  let nextStart = 0;
  const queue: (() => void)[] = [];
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active >= max) await new Promise<void>((r) => queue.push(r));
    else active++;
    const start = Math.max(Date.now(), nextStart);
    nextStart = start + gap;
    await wait(start - Date.now());
    try {
      return await fn();
    } finally {
      const next = queue.shift();
      if (next) next();
      else active--;
    }
  };
}
