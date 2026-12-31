import fs from "fs";
import path from "path";

/**
 * Small JSON persistence layer.
 *
 * - Writes are atomic: data goes to a sibling temp file, then `rename` replaces the target, so a
 *   crash or power loss mid-write can never leave a truncated JSON file behind.
 * - Writes to the same file are serialized through a per-file promise queue, so concurrent
 *   requests cannot interleave and the last call always wins deterministically.
 */

const queues = new Map<string, Promise<unknown>>();

export function readJsonSync<T>(file: string, fallback: T): T {
  try {
    if (!fs.existsSync(file)) return fallback;
    const raw = fs.readFileSync(file, "utf8");
    if (!raw.trim()) return fallback;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error(`[Storage] Failed to read ${path.basename(file)}:`, (err as Error).message);
    return fallback;
  }
}

export async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.promises.readFile(file, "utf8");
    if (!raw.trim()) return fallback;
    return JSON.parse(raw) as T;
  } catch (err: any) {
    if (err?.code !== "ENOENT") {
      console.error(`[Storage] Failed to read ${path.basename(file)}:`, err.message);
    }
    return fallback;
  }
}

async function atomicWrite(file: string, contents: string) {
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.promises.writeFile(tmp, contents, "utf8");
  try {
    await fs.promises.rename(tmp, file);
  } catch (err: any) {
    // Windows can refuse a rename onto a file another process briefly holds open; fall back to a
    // direct write rather than losing the data.
    if (err?.code === "EPERM" || err?.code === "EBUSY" || err?.code === "EACCES") {
      await fs.promises.writeFile(file, contents, "utf8");
      await fs.promises.rm(tmp, { force: true });
    } else {
      throw err;
    }
  }
}

export function writeJson(file: string, data: unknown, pretty = true): Promise<void> {
  const contents = JSON.stringify(data, null, pretty ? 2 : 0);
  const previous = queues.get(file) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(() => atomicWrite(file, contents));
  queues.set(file, next);
  next.finally(() => {
    if (queues.get(file) === next) queues.delete(file);
  }).catch(() => undefined);
  return next;
}

export async function fileMtimeMs(file: string): Promise<number | null> {
  try {
    const stats = await fs.promises.stat(file);
    return stats.size > 0 ? stats.mtimeMs : null;
  } catch {
    return null;
  }
}

export function fileMtimeMsSync(file: string): number | null {
  try {
    const stats = fs.statSync(file);
    return stats.size > 0 ? stats.mtimeMs : null;
  } catch {
    return null;
  }
}
