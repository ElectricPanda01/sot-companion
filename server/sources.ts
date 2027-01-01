import type { SourceStatus } from "../shared/types.ts";
import { publish } from "./bus.ts";
import { errorText, log } from "./config.ts";
import { all, get, run } from "./db.ts";

type Name = SourceStatus["name"];
const NAMES: Name[] = ["calendar", "catalog"];
const inFlight = new Map<Name, Promise<void>>();

interface Row { name: Name; last_attempt: string | null; last_success: string | null; last_error: string | null; count: number; warnings: string }

export function sourceStatuses(): SourceStatus[] {
  const rows = new Map(all<Row>("SELECT * FROM sources").map((r) => [r.name, r]));
  return NAMES.map((name) => {
    const r = rows.get(name);
    return {
      name,
      running: inFlight.has(name),
      lastAttempt: r?.last_attempt ?? null,
      lastSuccess: r?.last_success ?? null,
      lastError: r?.last_error ?? null,
      count: r?.count ?? 0,
      warnings: r ? JSON.parse(r.warnings) : [],
    };
  });
}

export function isStale(name: Name, maxAgeMs: number) {
  const r = get<Row>("SELECT * FROM sources WHERE name = ?", name);
  return !r?.last_success || Date.now() - Date.parse(r.last_success) > maxAgeMs;
}

/** Runs one refresh at a time per source and records how it went. A failure leaves the stored data alone. */
export function refreshSource(name: Name, job: () => Promise<{ count: number; warnings?: string[] }>): Promise<void> {
  const running = inFlight.get(name);
  if (running) return running;
  const now = new Date().toISOString();
  run("INSERT INTO sources (name, last_attempt) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET last_attempt = excluded.last_attempt", name, now);
  const p = job()
    .then(({ count, warnings = [] }) => {
      run("UPDATE sources SET last_success = ?, last_error = NULL, count = ?, warnings = ? WHERE name = ?", new Date().toISOString(), count, JSON.stringify(warnings.slice(0, 20)), name);
      log(name, `refreshed: ${count} entries, ${warnings.length} warnings`);
    })
    .catch((e) => {
      run("UPDATE sources SET last_error = ? WHERE name = ?", errorText(e), name);
      log(name, `refresh failed, keeping stored data: ${errorText(e)}`);
    })
    .finally(() => {
      inFlight.delete(name);
      publish("state");
    });
  inFlight.set(name, p);
  publish("state");
  return p;
}
