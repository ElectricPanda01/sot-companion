import fs from "node:fs";
import path from "node:path";
import { BACKUP_DIR, errorText, log } from "./config.ts";
import { run } from "./db.ts";

const KEEP = 7;
const NAME = /^companion-\d{4}-\d{2}-\d{2}\.db$/;

/** A complete, consistent copy of the database, safe to take while the app is running. */
export function backupTo(file: string) {
  fs.rmSync(file, { force: true });
  run("VACUUM INTO ?", file);
}

export function dailyBackup() {
  try {
    const file = path.join(BACKUP_DIR, `companion-${new Date().toISOString().slice(0, 10)}.db`);
    if (fs.existsSync(file)) return;
    backupTo(file);
    const old = fs.readdirSync(BACKUP_DIR).filter((f) => NAME.test(f)).sort().slice(0, -KEEP);
    old.forEach((f) => fs.rmSync(path.join(BACKUP_DIR, f)));
    log("backup", `wrote ${path.basename(file)}`);
  } catch (e) {
    log("backup", `failed: ${errorText(e)}`);
  }
}
