import express from "express";
import fs from "fs";
import path from "path";
import { CLIENT_DIST_DIR, IS_PRODUCTION, ROOT_DIR, log } from "./config";
import { corsMiddleware, csrfGuard, privateNetworkAccess, tokenGuard } from "./middleware/security";
import { contentRouter } from "./routes/content";
import { mediaRouter, mediaStatic } from "./routes/media";
import { stateRouter } from "./routes/state";

export async function createApp() {
  const app = express();
  app.disable("x-powered-by");

  app.use(privateNetworkAccess);
  app.use(corsMiddleware);
  app.use(csrfGuard);
  app.use(tokenGuard);
  // Profile exports are ~5–10 MB; nothing else comes close.
  app.use(express.json({ limit: "25mb" }));

  app.use("/media", mediaStatic);
  app.use("/api", mediaRouter);
  app.use("/api", stateRouter);
  app.use("/api", contentRouter);

  // Unknown API routes must not fall through to the SPA's index.html.
  app.use("/api", (_req, res) => res.status(404).json({ success: false, error: "Not found" }));

  // Malformed JSON and other middleware errors → JSON instead of Express's HTML error page.
  app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(err);
    const status = err?.status || err?.statusCode || 500;
    if (status >= 500) console.error("[Server] Unhandled error:", err);
    res.status(status).json({ success: false, error: status >= 500 ? "Internal server error" : err.message });
  });

  if (!IS_PRODUCTION) {
    log.server("Setting up Vite middleware for development…");
    const { createServer } = await import("vite");
    const vite = await createServer({
      root: ROOT_DIR,
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    if (!fs.existsSync(path.join(CLIENT_DIST_DIR, "index.html"))) {
      throw new Error(`Client build not found in ${CLIENT_DIST_DIR}. Run "npm run build" first.`);
    }
    log.server("Serving production assets from dist/client…");
    // Only the client build is served: the server bundle and its source map live one level up.
    app.use(express.static(CLIENT_DIST_DIR, { index: false }));
    // SPA fallback for app routes only; a missing file (anything with an extension) is a real 404.
    app.get("*", (req, res) => {
      if (path.extname(req.path)) return res.status(404).type("text/plain").send("Not found");
      res.sendFile(path.join(CLIENT_DIST_DIR, "index.html"));
    });
  }

  return app;
}
