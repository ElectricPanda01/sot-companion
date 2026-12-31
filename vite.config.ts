import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // The server bundle is written to dist/server.cjs; only dist/client is ever served over HTTP.
    outDir: "dist/client",
    emptyOutDir: true,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks: {
          markdown: ["react-markdown", "remark-gfm"],
        },
      },
    },
  },
  server: {
    hmr: process.env.DISABLE_HMR !== "true",
    watch: {
      ignored: ["**/data/**", "**/node_modules/**", "**/dist/**"],
    },
  },
});
