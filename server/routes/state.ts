import { Router } from "express";
import { log } from "../config";
import { requireJson } from "../middleware/security";
import { getMappedProfile, getProfileMtimeIso, hasProfileData, saveRawProfile } from "../storage/profileStore";
import { getSettings, updateSettings } from "../storage/settings";
import { loadUserState, saveUserState, validateState } from "../storage/userState";
import { mapSotImportedData } from "../services/profileMapper";
import { analyzeSession } from "../services/sessionAnalysis";
import { isCatalogReady } from "../scrapers/catalogs";
import { createEmptyProfile } from "../services/profileMapper";

export const stateRouter = Router();

const isLegacyPin = (a: any) =>
  (a?.description && String(a.description).toLowerCase().includes("automatically discovered commendation")) ||
  (a?.name && String(a.name).endsWith(" Commendation"));

stateRouter.get("/load", async (_req, res) => {
  try {
    const state = await loadUserState();
    // Hide placeholder pins created by very old versions. This no longer removes Adventures at Sea
    // pins: the client re-saves the loaded state, so filtering them here silently deleted them.
    if (Array.isArray(state.pinnedAchievements)) {
      state.pinnedAchievements = state.pinnedAchievements.filter((a: any) => !isLegacyPin(a));
    }
    res.json({ state, hasProfile: (await getProfileMtimeIso()) !== null });
  } catch (err) {
    console.error("[State] Load failed:", err);
    res.status(500).json({ error: "Failed to load tracker state" });
  }
});

stateRouter.post("/save", requireJson, async (req, res) => {
  const problem = validateState(req.body);
  if (problem) return res.status(400).json({ success: false, error: problem });
  try {
    await saveUserState(req.body);
    res.json({ success: true });
  } catch (err) {
    console.error("[State] Save failed:", err);
    res.status(500).json({ success: false, error: "Failed to save tracker state" });
  }
});

stateRouter.get("/settings", (_req, res) => {
  res.json(getSettings());
});

stateRouter.post("/settings", requireJson, async (req, res) => {
  try {
    const settings = await updateSettings(req.body);
    res.json({ success: true, settings });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

stateRouter.post("/import-profile", requireJson, async (req, res) => {
  const payload = req.body;
  if (!hasProfileData(payload)) {
    return res.status(400).json({ success: false, error: "The profile payload contained no Sea of Thieves data." });
  }
  try {
    await saveRawProfile(payload);
    const pirateName = mapSotImportedData({ gamertag: payload.gamertag, overview: payload.overview }).pirateName;
    log.import(`Received and saved imported profile for ${pirateName}.`);
    res.json({ success: true, message: `Successfully imported profile for ${pirateName}!`, pirateName });
  } catch (err) {
    console.error("[Import] Failed to store imported profile:", err);
    res.status(500).json({ success: false, error: "Failed to store imported profile" });
  }
});

stateRouter.get("/sot-sync", async (_req, res) => {
  try {
    const result = await getMappedProfile();
    if (result) {
      return res.json({
        success: true,
        source: "imported_profile",
        message: "Successfully loaded custom imported Sea of Thieves profile data.",
        data: result.profile,
        syncedAt: result.syncedAt,
        hasProfile: true,
        catalogReady: isCatalogReady(),
      });
    }
  } catch (err) {
    console.error("[Sync] Failed to read the stored profile:", err);
    return res.status(500).json({ success: false, error: "The stored profile could not be read." });
  }
  res.json({
    success: false,
    source: "offline_mock",
    message: "No manual sync profile found. Use the Live Bookmarklet method above to sync your Sea of Thieves data.",
    data: mapSotImportedData(createEmptyProfile()),
    hasProfile: false,
    catalogReady: isCatalogReady(),
  });
});

stateRouter.post("/analyze-session", requireJson, (req, res) => {
  try {
    res.json(analyzeSession(req.body || {}));
  } catch (err) {
    console.error("[Session] Analysis failed:", err);
    res.status(500).json({ error: "Error running session analysis" });
  }
});
