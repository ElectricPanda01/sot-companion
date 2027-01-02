# Sea of Thieves Companion

Tracks your pirate: trading companies, commendations, sessions, events, cooking timers and goals. Runs on your own computer or NAS, and your data stays there.

## Run It on a NAS

You need Docker with Compose. On Synology that is Container Manager.

1. Copy this folder to the NAS, for example to `/volume1/docker/sot-companion-app`.
2. Create the data folder, or pick the old app's `data` folder to keep everything in it. What the old app saved there is read once, on the first start, and never changed.
3. Put your settings in a file named `.env` next to `docker-compose.yml`, or change the values in `docker-compose.yml` itself:

   | Setting | Suggested value | What it is |
   | --- | --- | --- |
   | `APP_TOKEN` | none, required | A long random password. Each browser asks for it once, and a signed-in one can hand out a 6-digit code for the next (Settings, Add a Device). |
   | `DATA_DIR` | `/volume1/docker/sot-companion/data` | The data folder on the NAS |
   | `APP_PORT` | `5070` | The port you open in the browser |
   | `PUID`, `PGID` | `1026`, `100` | The user and group that own the data folder. These are usual for the first user on a Synology. |
   | `TZ` | empty | Time zone for Gold Rush hours, such as `America/Los_Angeles`. It replaces the one picked in Settings. |
   | `CALENDAR_ID`, `CALENDAR_KEY` | empty | For the event calendar, see below |

4. Stop the old app's container if it is running.
5. In this folder, run `docker compose up -d --build`. In Container Manager, create a project from this folder instead.
6. Open `http://your-nas:5070` and enter the token.

**If it doesn't start:** the container's log says what is missing. If the data folder can't be written to, it names the `PUID` and `PGID` to use.

**Moving from your PC:** stop the app there and copy what is in its `data` folder into the NAS data folder before the first start.

**Changing the port later:** set up the sync bookmark, extension or helper again, because they remember the address.

**Update:** replace the files, keep `.env`, and run the same command again.

**HTTPS:** optional for using the companion in a browser. Point your NAS's reverse proxy at that port.

> **Installing the app (PWA) needs a valid SSL certificate.** Browsers only allow it over HTTPS, with a certificate the device trusts. Notifications need the same. A page that opens with a certificate warning doesn't count. Synology can get a free certificate from Let's Encrypt under Control Panel, Security, Certificate. The one exception is `http://localhost` on the computer that runs the companion.

## Run It on Windows

Install [Node.js](https://nodejs.org) 24 or newer and double-click `start.cmd`. It opens `http://localhost:5070` and only this computer can reach it.

## Run It on Linux

Install [Node.js](https://nodejs.org) 24 or newer, then run `sh start.sh` in this folder. It opens `http://localhost:5070` and only this computer can reach it.

On both systems this can be the PC you play on. The overlay, notifications and installing the app all work there without a NAS or a certificate.

## Sync Your Pirate

Under Settings, Sync:

- **Bookmark:** one click on your Sea of Thieves profile page. Works with a NAS and needs nothing installed.
- **Hidden browser:** syncs by itself during your sessions, without the extension. Only offered when the companion runs on your PC, with Edge or Chrome installed. You sign in once, in a window that opens. If it isn't found, set `BROWSER_PATH` to the browser's program file.
- **Browser extension:** syncs by itself during your sessions, while Edge or Chrome is open on your PC. Download it from the same page. See [extension/README.md](extension/README.md).
- **Sync helper:** the hidden browser for when the companion runs on a NAS, as a small program with its own sign-in. See [agent/README.md](agent/README.md).
- **By hand:** paste or upload a profile export.

Session totals, Hourglass wins and losses among them, come from comparing syncs. The extension, the hidden browser and the helper sync at the start and end of a session by themselves. With the bookmark or by hand, do it yourself before you start and before you end.

## Show It Over the Game

A small program for Windows and Linux puts your money, Gold Rush, cooking pans, stopwatch, Hourglass results and more on top of the game. Arrange presets for it under Settings, Game Overlay, and switch between them with a hotkey, or press `Ctrl+Alt+M` in the game to change it right there. See [overlay/README.md](overlay/README.md).

## Event Calendar

Events come from Rare Thief's public Google calendar. `CALENDAR_ID` and `CALENDAR_KEY` are the two `RARE_THIEF_CALENDAR_*` values from the old app's `server/config.ts`.

## Your Data

| In `data/` | What it is |
| --- | --- |
| `companion.db` | Everything except pictures and videos (SQLite) |
| `media/` | Session pictures and videos |
| `browser-sign-in/` | The hidden browser's Xbox sign-in, if you use it. Treat it like a password: don't share or back it up online. **Sign out of Xbox** in Settings deletes it. |
| `backups/` | One database copy a day, for the last 7 days |

To restore a backup: stop the app, delete `companion.db-wal` and `companion.db-shm`, put the backup in place of `companion.db`, and start it again.

Commendation details refresh from sotdb.gg once a week, two requests at a time. Events refresh every 6 hours. If either site fails, the last good copy stays.

## Develop

```
npm install
npm run dev
npm run typecheck
npm test
```

`server/` is the API (Hono and SQLite), `shared/` is logic used by both sides, `src/` is the interface (Preact). `overlay/` is the program that shows `src/overlay.tsx` over the game. The dev server opens at `http://localhost:5173`.

## Credits

A fan project, not made or endorsed by Rare or Microsoft. Artwork sources are in [public/emblems/SOURCES.md](public/emblems/SOURCES.md).
