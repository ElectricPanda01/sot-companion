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
- Node.js (v18+)
- npm

### Installation & Running

1. Clone or download this repository.
2. Run the application:
   - **Windows**: Double-click `start-windows.bat`
   - **Mac**: Run `./start-mac.sh` in your terminal
   - **Linux**: Run `./start-linux.sh` in your terminal
3. Open the provided `localhost` URL in your browser if it doesn't open automatically.

### Syncing Your Pirate
Click the "Sync" button at the top of the app and follow the simple 2-step process to drag a bookmarklet to your browser bar. While logged into `seaofthieves.com`, click the bookmarklet to securely export your live data directly to this app.

## Running with Docker (Synology NAS / any Docker host)

A `Dockerfile` and `docker-compose.yml` are included for running this as a long-lived service instead of a terminal process.

> Note: Container Manager (and Docker generally) is only available on Synology models DSM considers supported for it — check **Package Center** for "Container Manager" availability on your specific model before proceeding. The included Dockerfile supports both x86_64 and arm64 NAS CPUs.

### Synology DSM 7.2+ (Container Manager)
1. Copy this whole project folder onto your NAS (e.g. via File Station or a shared folder mount).
2. In **Container Manager → Project**, create a new project pointing at the folder, using the included `docker-compose.yml`.
3. Build & start the project. The app will be reachable at `http://<nas-ip>:5070`.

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

- **Frontend**: React (Vite), Tailwind CSS, Lucide React Icons
- **Backend**: Express.js, TypeScript, fetch (for headless API auto-syncs)
- **Data Storage**: Local JSON file persistence (`/data` directory) ensures your notes and configurations stay on your machine.

---
*Disclaimer: This is an unofficial companion application. Not affiliated with Microsoft or Rare Ltd.*
