// Runs the API server (restarting on change) and the Vite dev server together.
import { spawn } from "node:child_process";
const run = (args) => spawn(process.execPath, args, { stdio: "inherit" });
const children = [run(["--watch-path=server", "--watch-path=shared", "server/main.ts"]), run(["node_modules/vite/bin/vite.js"])];
const stop = () => children.forEach((c) => c.kill());
children.forEach((c) => c.on("exit", stop));
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
