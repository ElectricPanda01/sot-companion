/** Outbound HTTP helpers shared by every scraper. */

export const USER_AGENT = "SoT-Companion/2.0 (self-hosted Sea of Thieves companion; polite crawler)";

export class HttpError extends Error {
  constructor(public status: number, public url: string) {
    super(`HTTP ${status} for ${url}`);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT, ...(init.headers || {}) },
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * GET a text resource with a timeout, retrying (with backoff) on network errors, 429 and 5xx.
 * Throws HttpError for any final non-2xx response so callers never parse an error page as data.
 */
export async function fetchText(url: string, { retries = 2, timeoutMs = 15000 } = {}): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchWithTimeout(url, {}, timeoutMs);
      if (res.ok) return await res.text();
      if (res.status === 429 || res.status >= 500) {
        lastErr = new HttpError(res.status, url);
        const retryAfter = parseInt(res.headers.get("retry-after") || "", 10);
        await sleep(Number.isFinite(retryAfter) ? Math.min(retryAfter, 30) * 1000 : 1000 * 2 ** attempt);
        continue;
      }
      throw new HttpError(res.status, url);
    } catch (err) {
      if (err instanceof HttpError && err.status < 500 && err.status !== 429) throw err;
      lastErr = err;
      if (attempt < retries) await sleep(1000 * 2 ** attempt);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/**
 * Limits concurrency and spaces out requests to the same host so a full crawl stays polite.
 */
export function createRateLimiter(maxConcurrent = 2, minGapMs = 250) {
  let active = 0;
  let lastStart = 0;
  const waiters: (() => void)[] = [];

  const acquire = async () => {
    if (active >= maxConcurrent) await new Promise<void>((r) => waiters.push(r));
    active++;
    const wait = lastStart + minGapMs - Date.now();
    lastStart = Math.max(Date.now(), lastStart + minGapMs);
    if (wait > 0) await sleep(wait);
  };
  const release = () => {
    active--;
    waiters.shift()?.();
  };

  return async function run<T>(fn: () => Promise<T>): Promise<T> {
    await acquire();
    try {
      return await fn();
    } finally {
      release();
    }
  };
}

/** Collapses concurrent calls of the same async job into one in-flight promise. */
export function singleFlight<A extends unknown[], T>(fn: (...args: A) => Promise<T>) {
  let inFlight: Promise<T> | null = null;
  return (...args: A): Promise<T> => {
    if (!inFlight) {
      inFlight = fn(...args).finally(() => {
        inFlight = null;
      });
    }
    return inFlight;
  };
}
