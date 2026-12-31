import "dotenv/config";
import { APP_TOKEN, HOST, PORT, ensureDataDirs, log } from "./server/config";
import { initCatalogs, refreshCatalogs } from "./server/scrapers/catalogs";
import { getCalendarEvents } from "./server/scrapers/calendar";
import { getSettings } from "./server/storage/settings";
import { initUserState } from "./server/storage/userState";
import { startAutoSync } from "./server/sync/autoSync";
import { createApp } from "./server/app";

process.on("unhandledRejection", (reason) => {
  console.error("[Server] Unhandled promise rejection:", reason);
});

async function main() {
  ensureDataDirs();
  initUserState();
  initCatalogs();

  const app = await createApp();
  const server = app.listen(PORT, HOST, () => {
    console.log(`\x1b[32m[Success]\x1b[0m Sea of Thieves Companion running at http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
    if (HOST === "0.0.0.0" && !APP_TOKEN) {
      log.server("Listening on all network interfaces without APP_TOKEN — anyone on your network can change your data. Set APP_TOKEN (or HOST=127.0.0.1) to restrict access.");
    }

    // Background jobs start only once the port is bound, so a failed start doesn't leave scrapers running.
    refreshCatalogs().catch((err) => console.error("[SoTDB] Startup catalog refresh failed:", err));
    getCalendarEvents().catch((err) => console.error("[Calendar] Startup fetch failed:", err));
    if (getSettings().autoSync.autoStart) {
      log.server("Auto-start is enabled. Launching Auto-Sync in the background…");
      startAutoSync().catch((err) => console.error("[Auto-Sync] Auto-start failed:", err));
    }
  });

  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(`[Server] Port ${PORT} is already in use. Close the other instance or set PORT to a different value.`);
    } else {
      console.error("[Server] Failed to start:", err);
    }
    process.exit(1);
  });
}

main().catch((err) => {
  console.error("[Server] Failed to start:", err);
  process.exit(1);
});
