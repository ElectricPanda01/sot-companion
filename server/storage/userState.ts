import fs from "fs";
import { FILES } from "../config";
import { readJson, writeJson } from "./jsonStore";

export function createDefaultState() {
  const now = new Date().toISOString();
  return {
    dailyGoals: [
      { id: "g1", text: "Dig up 3 Gold Hoarder Chests", completed: false, createdAt: now },
      { id: "g2", text: "Turn in 2 Stronghold Skulls", completed: false, createdAt: now },
      { id: "g3", text: "Deliver 5 Cargo Crates intact", completed: false, createdAt: now },
    ],
    pinnedAchievements: [],
    customGoals: [],
    notes: "Don't forget to raise the Emissary flag before voting on voyages!",
    sessionActive: false,
    sessionStartTime: "",
    baselineSnapshot: null,
    sessionHistory: [],
  };
}

/** One-time migration from the old session-tracker.json name, and first-run defaults. */
export function initUserState() {
  if (fs.existsSync(FILES.userData)) return;
  if (fs.existsSync(FILES.legacyTracker)) {
    fs.renameSync(FILES.legacyTracker, FILES.userData);
  } else {
    fs.writeFileSync(FILES.userData, JSON.stringify(createDefaultState(), null, 2), "utf8");
  }
}

const ARRAY_FIELDS = ["dailyGoals", "pinnedAchievements", "customGoals", "eventLogs", "sessionHistory", "sessionMedia"];

/** Returns an error message if the payload is not a plausible tracker state, else null. */
export function validateState(state: unknown): string | null {
  if (!state || typeof state !== "object" || Array.isArray(state)) return "State must be a JSON object";
  const s = state as Record<string, unknown>;
  if (!Array.isArray(s.dailyGoals)) return "State is missing the dailyGoals array";
  if (!Array.isArray(s.pinnedAchievements)) return "State is missing the pinnedAchievements array";
  for (const field of ARRAY_FIELDS) {
    if (s[field] !== undefined && s[field] !== null && !Array.isArray(s[field])) return `${field} must be an array`;
  }
  return null;
}

export async function loadUserState() {
  const state = await readJson<any>(FILES.userData, null);
  return state && typeof state === "object" ? state : createDefaultState();
}

export function saveUserState(state: unknown) {
  return writeJson(FILES.userData, state);
}
