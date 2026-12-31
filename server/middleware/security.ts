import crypto from "crypto";
import cors from "cors";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { APP_TOKEN } from "../config";

const SOT_HOSTS = new Set(["www.seaofthieves.com", "seaofthieves.com"]);
/** Routes the seaofthieves.com bookmarklet is allowed to call cross-origin. */
const BOOKMARKLET_ROUTES = new Set(["/api/import-profile"]);

function parseOrigin(origin?: string): URL | null {
  if (!origin || origin === "null") return null;
  try {
    return new URL(origin);
  } catch {
    return null;
  }
}

const isLoopback = (hostname: string) =>
  hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname.endsWith(".localhost");

const isSotOrigin = (url: URL) => url.protocol === "https:" && SOT_HOSTS.has(url.hostname);

/** Same origin as the app itself (works for LAN/NAS hostnames and any port). */
const isSameOrigin = (url: URL, req: Request) => url.host === req.headers.host;

function originAllowed(req: Request): boolean {
  const url = parseOrigin(req.headers.origin);
  if (!url) return false;
  return isSameOrigin(url, req) || isLoopback(url.hostname) || (isSotOrigin(url) && BOOKMARKLET_ROUTES.has(req.path));
}

/**
 * CORS: exact hostname matching (the old substring check accepted e.g. "seaofthieves.com.evil.io"
 * and any *.run.app site). Credentials are not needed by any client and are not allowed.
 */
export const corsMiddleware: RequestHandler = cors((req, cb) => {
  cb(null, {
    origin: originAllowed(req as Request),
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-App-Token"],
    credentials: false,
    maxAge: 600,
  });
});

/** Chrome's Private Network Access preflight, needed when the bookmarklet calls a LAN/NAS address. */
export function privateNetworkAccess(req: Request, res: Response, next: NextFunction) {
  if (req.method === "OPTIONS" && req.headers["access-control-request-private-network"] === "true" && originAllowed(req)) {
    res.setHeader("Access-Control-Allow-Private-Network", "true");
  }
  next();
}

/**
 * Blocks cross-site writes (CSRF). Browsers always send Origin on POST/DELETE; requests from other
 * sites are rejected even when they use CORS-"simple" content types that skip the preflight.
 * Non-browser clients (curl, scripts) send no Origin and fall through to the token check.
 */
export function csrfGuard(req: Request, res: Response, next: NextFunction) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  if (!req.path.startsWith("/api/")) return next();
  if (req.headers.origin && !originAllowed(req)) {
    return res.status(403).json({ success: false, error: "Cross-site request blocked" });
  }
  next();
}

function tokensMatch(given: string, expected: string) {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Optional shared-secret check for every non-GET API call, enabled by setting APP_TOKEN. */
export function tokenGuard(req: Request, res: Response, next: NextFunction) {
  if (!APP_TOKEN) return next();
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  if (!req.path.startsWith("/api/")) return next();
  const given = String(req.headers["x-app-token"] || "");
  if (!given || !tokensMatch(given, APP_TOKEN)) {
    return res.status(401).json({ success: false, error: "Missing or invalid app token", tokenRequired: true });
  }
  next();
}

/** Requires an application/json body (rejects empty and form/text posts to JSON endpoints). */
export function requireJson(req: Request, res: Response, next: NextFunction) {
  if (!req.is("application/json")) {
    return res.status(415).json({ success: false, error: "Content-Type must be application/json" });
  }
  next();
}
