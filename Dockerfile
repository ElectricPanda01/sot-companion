FROM node:20-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    dumb-init \
    && rm -rf /var/lib/apt/lists/*

# The in-app Auto-Sync (headless browser) feature isn't used in this deployment — use the Sync
# Bookmarklet instead (see README). Skip downloading Puppeteer's bundled Chromium during npm ci
# so the build stays smaller/faster; clicking "Start Auto-Sync" here will just fail cleanly.
ENV PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    NODE_ENV=production

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

EXPOSE 3000
VOLUME ["/app/data"]

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/server.cjs"]
