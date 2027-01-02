#!/bin/sh
# Starts the companion on this computer, and opens it in the browser. The same as start.cmd on Windows.
cd "$(dirname "$0")" || exit 1
major=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
if [ "$major" -lt 24 ]; then
  echo "This needs Node.js 24 or newer: https://nodejs.org"
  exit 1
fi
[ -d node_modules/puppeteer-core ] || npm ci --no-fund --no-audit || exit 1
npm run build || exit 1
command -v xdg-open >/dev/null && (sleep 2; xdg-open http://localhost:5070 >/dev/null 2>&1) &
exec node dist/server.mjs
