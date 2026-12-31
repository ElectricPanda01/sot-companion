import { FILES } from "../config";
import { catalogVersion } from "../scrapers/catalogs";
import { MappedProfile, mapSotImportedData } from "../services/profileMapper";
import { fileMtimeMs, readJson, writeJson } from "./jsonStore";

/** True when a raw profile export actually contains game data (not just the wrapper fields). */
export function hasProfileData(payload: any): boolean {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  const keys = ["achievements", "balance", "reputation", "overview", "captaincy", "seasons-progress"];
  return keys.some((k) => payload[k] !== undefined && payload[k] !== null);
}

export async function saveRawProfile(payload: unknown) {
  // Compact JSON: the pretty-printed export was ~9 MB on disk.
  await writeJson(FILES.pirateProfile, payload, false);
  cached = null;
}

let cached: { mtime: number; version: number; profile: MappedProfile } | null = null;

/**
 * Returns the mapped profile, re-running the (expensive) mapping only when the profile file or the
 * sotdb catalogs have changed since the last call.
 */
export async function getMappedProfile(): Promise<{ profile: MappedProfile; syncedAt: string } | null> {
  const mtime = await fileMtimeMs(FILES.pirateProfile);
  if (mtime === null) return null;
  if (cached && cached.mtime === mtime && cached.version === catalogVersion) {
    return { profile: cached.profile, syncedAt: new Date(mtime).toISOString() };
  }
  const raw = await readJson<any>(FILES.pirateProfile, null);
  if (!raw) return null;
  const profile = mapSotImportedData(raw);
  cached = { mtime, version: catalogVersion, profile };
  return { profile, syncedAt: new Date(mtime).toISOString() };
}

export async function getProfileMtimeIso(): Promise<string | null> {
  const mtime = await fileMtimeMs(FILES.pirateProfile);
  return mtime === null ? null : new Date(mtime).toISOString();
}
