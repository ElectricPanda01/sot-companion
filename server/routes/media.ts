import express, { Router } from "express";
import fs from "fs";
import multer from "multer";
import path from "path";
import { MEDIA_DIR } from "../config";

const ALLOWED: Record<string, string[]> = {
  ".png": ["image/png"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".gif": ["image/gif"],
  ".webp": ["image/webp"],
  ".mp4": ["video/mp4"],
  ".webm": ["video/webm"],
  ".mov": ["video/quicktime"],
};
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const SAFE_FILENAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,150}$/;

/** Reduces any client-supplied name to a safe single path segment (no separators, no "..", no dotfiles). */
export function sanitizeBaseName(name: unknown): string {
  return String(name ?? "")
    .replace(/[^A-Za-z0-9_-]+/g, "_")
    .replace(/^[_-]+/, "")
    .slice(0, 120);
}

/** Resolves a filename inside MEDIA_DIR, or null if it would escape it. */
export function resolveMediaPath(filename: string): string | null {
  if (!SAFE_FILENAME.test(filename) || filename !== path.basename(filename)) return null;
  const resolved = path.resolve(MEDIA_DIR, filename);
  return resolved.startsWith(path.resolve(MEDIA_DIR) + path.sep) ? resolved : null;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, MEDIA_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const custom = sanitizeBaseName(req.query.customName ?? (req.body as any)?.customName);
    const base = custom || `file-${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, base + ext);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED[ext]?.includes(file.mimetype)) return cb(null, true);
    cb(new Error(`Unsupported file type (${ext || "no extension"}). Allowed: ${Object.keys(ALLOWED).join(", ")}`));
  },
});

export const mediaStatic = express.static(MEDIA_DIR, {
  dotfiles: "deny",
  setHeaders: (res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'");
  },
});

export const mediaRouter = Router();

mediaRouter.post("/upload-media", (req, res) => {
  upload.single("file")(req, res, (err: unknown) => {
    if (err) {
      const message = err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE"
        ? `File is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB`
        : (err as Error).message;
      return res.status(400).json({ success: false, error: message });
    }
    if (!req.file) return res.status(400).json({ success: false, error: "No file uploaded" });
    res.json({ url: `/media/${req.file.filename}`, type: req.file.mimetype.startsWith("video/") ? "video" : "image" });
  });
});

mediaRouter.delete("/media/:filename", async (req, res) => {
  const target = resolveMediaPath(req.params.filename);
  if (!target) return res.status(400).json({ success: false, error: "Invalid filename" });
  try {
    await fs.promises.unlink(target);
    res.json({ success: true });
  } catch (err: any) {
    if (err?.code === "ENOENT") return res.status(404).json({ success: false, error: "File not found" });
    console.error("[Media] Delete failed:", err.message);
    res.status(500).json({ success: false, error: "Failed to delete file" });
  }
});
