/**
 * The overlay program in overlay/. Where the companion runs on the PC itself, its Settings page can download what the
 * program needs and start it. Nothing is downloaded until someone asks for it there.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { OverlayProgram } from "../shared/types.ts";
import { publish } from "./bus.ts";
import { errorText, HOST, log, OVERLAY_DIR } from "./config.ts";

const ELECTRON = path.join(OVERLAY_DIR, "node_modules/electron");
const LINUX = process.platform === "linux";
const EXE = path.join(ELECTRON, LINUX ? "dist/electron" : "dist/electron.exe");
/** A computer with a screen that the overlay can run on. */
const desktop = process.platform === "win32" || (LINUX && !!(process.env.DISPLAY || process.env.WAYLAND_DISPLAY));
/** Only when nobody but this computer can reach the companion: the buttons run a program on it. */
const here = desktop && ["127.0.0.1", "localhost", "::1"].includes(HOST) && fs.existsSync(path.join(OVERLAY_DIR, "package.json"));

let downloading = false;
let error = "";

const json = (file: string) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};
/** The whole download is there, in the version this companion asks for. */
function ready() {
  const version = json(path.join(ELECTRON, "package.json"))?.version;
  return !!version && version === json(path.join(OVERLAY_DIR, "package.json"))?.devDependencies.electron && fs.existsSync(path.join(ELECTRON, "path.txt")) && fs.existsSync(EXE);
}
export const overlayProgram = (): OverlayProgram => ({ here, state: !here ? "missing" : downloading ? "downloading" : ready() ? "ready" : "missing", error });

export class OverlayError extends Error {}

/** Runs one step in the overlay folder, and fails with the last thing it said. */
const step = (command: string, args: string[] = []) =>
  new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { cwd: OVERLAY_DIR, shell: !args.length, windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    let said = "";
    child.stderr!.on("data", (d) => (said = (said + d).slice(-2000)));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(said.trim() || `${command} stopped with ${code}`))));
  });

export function downloadOverlay() {
  if (!here) throw new OverlayError("The overlay runs on the PC you play on. Download it there.");
  if (downloading) return;
  downloading = true;
  error = "";
  publish("state");
  void (async () => {
    try {
      await step("npm ci --no-fund --no-audit"); // npm is a script on Windows, so this one goes through a shell
      await step(process.execPath, [path.join(ELECTRON, "install.js")]);
      if (!ready()) throw new Error("Electron is incomplete after the download.");
      log("overlay", "downloaded");
    } catch (e) {
      log("overlay", `download failed: ${errorText(e)}`);
      error = "The download didn't finish. Check your connection, close the overlay if it's open, and try again.";
    }
    downloading = false;
    publish("state");
  })();
}

/** `code` signs the overlay in once, so nobody has to type one on the same computer. */
export function startOverlay(url: string, code: string) {
  if (!here || downloading || !ready()) throw new OverlayError("Download the overlay first.");
  const env: NodeJS.ProcessEnv = { ...process.env, COMPANION_CODE: code };
  for (const k of ["APP_TOKEN", "CALENDAR_KEY", "ELECTRON_RUN_AS_NODE"]) delete env[k];
  // Wayland doesn't let a window stay on top or place itself, so on Linux it runs through X11.
  const child = spawn(EXE, [...(LINUX ? ["--ozone-platform=x11"] : []), ".", `--companion=${url}`], { cwd: OVERLAY_DIR, detached: true, stdio: "ignore", env });
  error = "";
  const failed = (why: string) => {
    log("overlay", `could not start: ${why}`);
    error = LINUX ? "It didn't start. Run start.sh in the companion's overlay folder once, which can fix what is missing." : "It didn't start. Download it again, or open start.cmd in the companion's overlay folder.";
    publish("state");
  };
  const began = Date.now();
  child.on("error", (e) => failed(errorText(e)));
  child.on("exit", (status, signal) => (status || signal) && Date.now() - began < 5000 && failed(`it stopped with ${status ?? signal}`));
  child.unref();
}
