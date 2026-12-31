# Sea of Thieves Companion Tracker

A comprehensive, full-stack local companion application designed for Sea of Thieves players. 
Track your voyage stats, manage trading company progression, pin high-priority commendations, and log world events seamlessly.

## Features

- **Setup Wizard**: Seamlessly configures your playstyle, focus, auto-sync schedules, and kicks off your first background auto-sync immediately on first launch.
- **Session Tracker**: Create sessions to track your gold, doubloons, ancient coins, faction levels, commendations, and achievements during your current voyage. Take session notes, upload media/screenshots, and share your haul with your crew via Discord formatting or plain text.
- **The Pirate Calendar**: A real-time events calendar synchronized directly from Rare Thief and official Sea of Thieves schedules. Never miss an in-game event!
- **Commendation Grade Tracking & Subcategories**: Automatically visualizes multi-grade commendations and accurately groups them into detailed subcategories. This includes pulling the latest Adventures at Sea content directly from sotdb.gg.
- **Live Profile Synchronization**: Import your Sea of Thieves pirate profile (using a bookmarklet) to automatically pull your current trading company levels, achievements, and gold/doubloons.
- **Background Auto-Sync**: Automatically checks and pulls new stats in the background so your dashboard is always up to date.
- **Gold Rush Notifications**: Real-time ticker alerting you when a Gold Rush hour is active. Configure your preferred Gold Rush timezone within the Information Companion.
- **Cooking Tracker**: Keep an eye on up to 4 stove burners with custom presets (Fish, Meat, Kraken, Megalodon, Trophy Fish). Get alerted right before your food burns!
- **Event Stopwatch**: Track world events and keep a history of durations and crews.
- **Commendation Pinning & Filtering**: Pin your most wanted commendations to the dashboard to track your grind at a glance. Easily filter your ledger by completion status or faction, and the app automatically remembers your preferences.
- **Information Companion**: A robust directory of useful external links (Fast Travel, Black Screens, Support, Storm Tracker), a weapon randomizer, and an interactive ledger reset simulator.
- **Installable PWA**: Can be installed directly via Chrome/Edge as a standalone desktop app.

## Getting Started

### Prerequisites
- Node.js (v20+)
- npm

### Installation & Running

1. Clone or download this repository.
2. Run the application:
   - **Windows**: Double-click `start-windows.bat`
   - **Mac**: Run `./start-mac.sh` in your terminal
   - **Linux**: Run `./start-linux.sh` in your terminal
3. Open the provided `localhost` URL in your browser if it doesn't open automatically.

### Configuration (optional)
Create a `.env` file next to `package.json` (or set environment variables):

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Port the companion listens on. |
| `HOST` | `0.0.0.0` | `0.0.0.0` makes it reachable from other devices on your network; `127.0.0.1` limits it to this computer. |
| `APP_TOKEN` | *(unset)* | Shared secret required for every change (saves, uploads, sync). **Recommended whenever the app is reachable from your network.** The browser asks for it once and remembers it, and the Sync Bookmarklet includes it automatically. |

### Syncing Your Pirate
Click the "Sync" button at the top of the app and follow the simple 2-step process to drag a bookmarklet to your browser bar. While logged into `seaofthieves.com`, click the bookmarklet to securely export your live data directly to this app.

## Development

| Command | What it does |
|---|---|
| `npm run dev` | Server + Vite dev middleware with hot reload (port 3000). |
| `npm run lint` | Type-checks client and server, then runs ESLint (incl. React Hooks rules). |
| `npm test` | Vitest unit tests, including sotdb.gg parser tests against saved HTML fixtures. |
| `npm run build` / `npm start` | Production build (`dist/client` + `dist/server.cjs`) and run it. |

If sotdb.gg changes its page layout, the **Information Companion → Syncing → Global Data Cache** panel shows which source failed, and `npm test` pinpoints the field that stopped parsing (refresh the HTML files in `server/__tests__/__fixtures__` to update the fixtures).

## Running with Docker (Synology NAS / any Docker host)

A `Dockerfile` and `docker-compose.yml` are included for running this as a long-lived service instead of a terminal process.

> Note: Container Manager (and Docker generally) is only available on Synology models DSM considers supported for it — check **Package Center** for "Container Manager" availability on your specific model before proceeding. The included Dockerfile supports both x86_64 and arm64 NAS CPUs.

### Synology DSM 7.2+ (Container Manager)
1. Copy this whole project folder onto your NAS (e.g. via File Station or a shared folder mount).
2. In **Container Manager → Project**, create a new project pointing at the folder, using the included `docker-compose.yml`.
3. Edit `docker-compose.yml` and set `APP_TOKEN` (strongly recommended — otherwise anyone on your network can change your data).
4. Build & start the project. The app will be reachable at `http://<nas-ip>:5070`.

### Any Docker host (CLI)
```bash
docker compose up -d --build
```

### What persists across restarts/updates
The `./data` folder (mapped to `/app/data` in the container) holds everything: daily goals, notes, pinned commendations, session history, the Pirate Calendar and SoTDB caches, and your imported pirate profile. Back this folder up like you would any other NAS share.

### Auto-Sync isn't supported in this Docker image — use the Sync Bookmarklet instead

The in-app "Auto-Sync" feature launches a real Chromium browser to log into Xbox Live, and the first-time login is interactive — it needs a visible browser window for you to sign into. That doesn't work on a headless NAS container, so this image doesn't install a browser for it at all (clicking "Start Auto-Sync" here will just fail cleanly).

Use the **Sync Bookmarklet** instead (same "Sync Setup" panel in the app) — it runs entirely in your own browser, requires no server-side browser at all, and works identically whether self-hosted on a NAS or run locally.

The app's port is configurable via the `PORT` environment variable in `docker-compose.yml` if `5070` conflicts with something else on your NAS.

## Architecture & Tech Stack

- **Frontend** (`src/`): React 19 + Vite, Tailwind CSS 4, Lucide icons.
  - `state/` — one tracker store (functional updates, debounced + serialized saves) and the confirm dialog.
  - `hooks/` — profile sync, calendar, session tracking, timers, persistence helpers.
  - `components/` — dashboard cards, session tracker, sync center, widgets; `utils/` — pure helpers (gold rush, sharing, factions…).
- **Backend** (`server/`): Express + TypeScript.
  - `scrapers/` — one polite sotdb.gg crawler (timeouts, retries, rate limiting, never overwrites a good cache with a bad crawl) and the Rare Thief calendar.
  - `services/` — profile mapping (cached until the profile or catalogs change) and session analysis.
  - `storage/` — atomic JSON persistence; `routes/` — API; `middleware/` — CORS, CSRF and token checks.
- **Data Storage**: Local JSON files in `/data` keep your notes and configuration on your machine. `data/system/puppeteer_profile` holds the Auto-Sync browser's Xbox login cookies — treat it as sensitive and never share it.

---
*Disclaimer: This is an unofficial companion application. Not affiliated with Microsoft or Rare Ltd.*
