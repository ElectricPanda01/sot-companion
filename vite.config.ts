import preact from "@preact/preset-vite";
import fs from "node:fs";
import { defineConfig } from "vite";

// Keeps the address the browser used, because the server refuses changes that seem to come from another site.
const api = { target: `http://127.0.0.1:${process.env.PORT || 5070}`, changeOrigin: false };

export default defineConfig({
  plugins: [preact()],
  define: { __VERSION__: JSON.stringify(JSON.parse(fs.readFileSync("package.json", "utf8")).version) },
  build: { outDir: "dist/client", emptyOutDir: true },
  server: {
    port: Number(process.env.WEB_PORT) || 5173,
    proxy: { "/api": api, "/media": api },
    watch: { ignored: ["**/data/**", "**/overlay/**"] },
  },
});
