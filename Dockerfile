# --- Build stage: full toolchain (dev dependencies) to build the client and bundle the server ---
FROM node:20-bookworm-slim AS build
WORKDIR /app
# Auto-Sync's headless browser isn't used in this image (use the Sync Bookmarklet instead), so
# skip Puppeteer's Chromium download to keep the build small and fast.
ENV PUPPETEER_SKIP_DOWNLOAD=true
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

# --- Runtime stage: production dependencies + built output only ---
FROM node:20-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates dumb-init \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    PUPPETEER_SKIP_DOWNLOAD=true \
    HOST=0.0.0.0 \
    PORT=5070
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

EXPOSE 5070
VOLUME ["/app/data"]
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/server.cjs"]
