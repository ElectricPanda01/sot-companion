import { serve } from "@hono/node-server";
import { app } from "./app.ts";
import { dailyBackup } from "./backup.ts";
import { startBrowserSync } from "./browser.ts";
import { refreshCalendarIfStale } from "./calendar.ts";
import { refreshCatalogIfStale } from "./catalog.ts";
import { APP_TOKEN, errorText, HOST, log, OLD_DATA_DIR, PORT } from "./config.ts";
import { db, isNewDatabase } from "./db.ts";
import { startNotifying } from "./notify.ts";
import { importOldData } from "./old-data.ts";
import { rereadProfile } from "./profile.ts";

// Other devices can only reach this app when a token protects it.
if (!["127.0.0.1", "localhost", "::1"].includes(HOST) && !APP_TOKEN) {
  log("server", "Not started: APP_TOKEN is not set. The companion is open to your network here, so it needs one. Set APP_TOKEN in .env to any long random text.");
  process.exit(1);
}

if (isNewDatabase && OLD_DATA_DIR) {
  try {
    log("import", `old data imported: ${JSON.stringify(await importOldData(OLD_DATA_DIR))}`);
  } catch (e) {
    log("import", `nothing brought in: ${errorText(e)}`);
  }
}

rereadProfile();

const server = serve({ fetch: app.fetch, hostname: HOST, port: PORT }, () => {
  log("server", `listening on http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
  void refreshCalendarIfStale();
  void refreshCatalogIfStale();
  dailyBackup();
  startBrowserSync();
  startNotifying();
});
server.on("error", (e: NodeJS.ErrnoException) => {
  log("server", e.code === "EADDRINUSE" ? `port ${PORT} is already in use; set PORT to another one` : errorText(e));
  process.exit(1);
});

setInterval(() => {
  void refreshCalendarIfStale();
  void refreshCatalogIfStale();
  dailyBackup();
}, 1_800_000).unref();

// Docker stops containers with SIGTERM. Closing the database folds its write-ahead log back in.
let stopping = false;
for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    log("server", "stopping");
    server.close();
    db.close();
    process.exit(0);
  });
