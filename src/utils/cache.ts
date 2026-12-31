const PREFIX = "req_cache_";
const MAX_ENTRIES = 200;

interface Entry<T> {
  data: T;
  timestamp: number;
}

function evictOldest() {
  try {
    const entries: { key: string; ts: number }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(PREFIX)) continue;
      try {
        entries.push({ key, ts: JSON.parse(localStorage.getItem(key) || "{}").timestamp || 0 });
      } catch {
        entries.push({ key, ts: 0 });
      }
    }
    if (entries.length <= MAX_ENTRIES) return;
    entries.sort((a, b) => a.ts - b.ts).slice(0, entries.length - MAX_ENTRIES).forEach((e) => localStorage.removeItem(e.key));
  } catch {
    // storage unavailable
  }
}

export function writeCache<T>(url: string, data: T) {
  try {
    localStorage.setItem(PREFIX + url, JSON.stringify({ data, timestamp: Date.now() } satisfies Entry<T>));
    evictOldest();
  } catch (e) {
    console.warn("Cache write error", e);
  }
}

export function invalidateCache(url: string) {
  try {
    localStorage.removeItem(PREFIX + url);
  } catch {
    // ignore
  }
}

/**
 * GET with a localStorage cache. Responses reporting `success: false` are never cached, and
 * `bypass` always goes to the network (refreshing the cached copy).
 */
export async function cachedFetch<T = any>(url: string, ttl = 3600000, { bypass = false } = {}): Promise<T> {
  if (!bypass) {
    try {
      const cached = localStorage.getItem(PREFIX + url);
      if (cached) {
        const { data, timestamp } = JSON.parse(cached) as Entry<T>;
        if (Date.now() - timestamp < ttl) return data;
      }
    } catch (e) {
      console.warn("Cache read error", e);
    }
  }

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Fetch failed with status: ${response.status}`);
  const data = (await response.json()) as T;
  if ((data as any)?.success !== false) writeCache(url, data);
  return data;
}
