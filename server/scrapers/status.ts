import { FILES } from "../config";
import { readJsonSync, writeJson } from "../storage/jsonStore";

export interface ScrapeStatus {
  lastAttempt?: string;
  lastSuccess?: string;
  lastError?: string;
  itemCount?: number;
  warnings: string[];
  running?: boolean;
}

export type ScrapeSource = "catalog" | "adventures" | "tallTales" | "creatorCrew" | "milestones" | "grades" | "calendar";

const statuses: Record<string, ScrapeStatus> = readJsonSync(FILES.scrapeStatus, {});
for (const key of Object.keys(statuses)) statuses[key].running = false;

function persist() {
  writeJson(FILES.scrapeStatus, statuses).catch((err) => console.error("[Status] Failed to persist scrape status:", err.message));
}

export function markStarted(source: ScrapeSource) {
  statuses[source] = { ...(statuses[source] || { warnings: [] }), lastAttempt: new Date().toISOString(), running: true };
}

export function markSuccess(source: ScrapeSource, itemCount: number, warnings: string[] = []) {
  statuses[source] = {
    ...(statuses[source] || {}),
    lastSuccess: new Date().toISOString(),
    lastError: undefined,
    itemCount,
    warnings,
    running: false,
  };
  persist();
}

export function markFailure(source: ScrapeSource, error: unknown, warnings: string[] = []) {
  statuses[source] = {
    ...(statuses[source] || {}),
    lastError: error instanceof Error ? error.message : String(error),
    warnings,
    running: false,
  };
  persist();
}

export function getScrapeStatuses() {
  return statuses;
}
