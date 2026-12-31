import { Router } from "express";
import { log } from "../config";
import { getCalendarEvents } from "../scrapers/calendar";
import { lookupRewards, refreshCatalogs } from "../scrapers/catalogs";
import { getScrapeStatuses } from "../scrapers/status";
import { getProfileMtimeIso } from "../storage/profileStore";
import { getAutoSyncStatus, startAutoSync, stopAutoSync } from "../sync/autoSync";

export const contentRouter = Router();

// --- Auto-sync -------------------------------------------------------------------------------

contentRouter.post("/auto-sync/start", async (_req, res) => {
  const result = await startAutoSync();
  res.status(result.status === "error" ? 500 : 200).json(result);
});

contentRouter.post("/auto-sync/stop", (_req, res) => {
  res.json(stopAutoSync());
});

contentRouter.get("/auto-sync/status", async (_req, res) => {
  const status = getAutoSyncStatus();
  res.json({ isRunning: status.isRunning, isSyncing: status.isSyncing, isStarting: status.isStarting, lastSyncedAt: await getProfileMtimeIso() });
});

// --- Calendar --------------------------------------------------------------------------------

contentRouter.get("/calendar", async (req, res) => {
  try {
    const { events, lastFetchedAt } = await getCalendarEvents(req.query.refresh === "true");
    res.json({ success: true, events, lastFetchedAt });
  } catch (err) {
    console.error("[Calendar] Route error:", err);
    res.status(500).json({ success: false, error: "Failed to load calendar events" });
  }
});

contentRouter.post("/calendar/sync", async (_req, res) => {
  try {
    const { events, lastFetchedAt } = await getCalendarEvents(true);
    res.json({ success: true, events, lastFetchedAt });
  } catch (err) {
    console.error("[Calendar] Sync route error:", err);
    res.status(500).json({ success: false, error: "Failed to sync calendar events" });
  }
});

// --- sotdb.gg --------------------------------------------------------------------------------

contentRouter.get("/sotdb/rewards", async (req, res) => {
  const q = String(req.query.q || req.query.name || "").trim();
  if (!q) return res.status(400).json({ success: false, error: "Missing search query parameter 'q'" });
  if (q.length > 200) return res.status(400).json({ success: false, error: "Query too long" });
  try {
    const id = parseInt(String(req.query.id || ""), 10);
    res.json({ success: true, data: await lookupRewards(q, Number.isFinite(id) && id > 0 ? id : undefined) });
  } catch (err) {
    console.error("[SoTDB] Rewards lookup failed:", err);
    res.status(500).json({ success: false, error: "Failed to fetch rewards" });
  }
});

contentRouter.get("/scrape-status", (_req, res) => {
  res.json({ success: true, sources: getScrapeStatuses() });
});

let recacheRunning: Promise<void> | null = null;

contentRouter.post("/admin/force-recache", async (_req, res) => {
  if (recacheRunning) return res.status(409).json({ success: false, error: "A re-cache is already running." });
  log.system("Forcing re-cache of Calendar and sotdb.gg catalogs…");
  recacheRunning = Promise.all([getCalendarEvents(true), refreshCatalogs(true)])
    .then(() => log.system("Re-cache complete."))
    .finally(() => (recacheRunning = null));
  try {
    await recacheRunning;
    res.json({ success: true, message: "Re-cache complete.", sources: getScrapeStatuses() });
  } catch (err) {
    console.error("[System] Re-cache failed:", err);
    res.status(500).json({ success: false, error: "Re-cache failed — see server log", sources: getScrapeStatuses() });
  }
});
