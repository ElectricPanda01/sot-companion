# Sea of Thieves Companion

Tracks your pirate: trading companies, commendations, sessions, events, cooking timers and goals. Runs on your own computer or NAS, and your data stays there.

## Run It on a NAS

You need Docker with Compose. On Synology that is Container Manager.

1. Copy this folder to the NAS, for example to `/volume1/docker/sot-companion`.
2. Copy `.env.example` to `.env` and fill it in. `APP_TOKEN` is required: without it, anyone on your network could read and change your data, so the app won't start.
3. To keep everything from the old app, pick one:
   - **From your PC:** if you already ran this version there, stop it and copy its `data` folder here.
   - **From the old container:** uncomment the `/old` line in `docker-compose.yml`, point it at the old `data` folder, and set `OLD_DATA_DIR=/old` in `.env`. It is read once, on the first start, and never changed.
4. In that folder, run `docker compose up -d --build`.
5. Open `http://your-nas:5070` and enter the token once.

**Another port:** set `APP_PORT` in `.env`, for example `APP_PORT=8090`, and run the command in step 4 again. Then open `http://your-nas:8090`. If you use the sync bookmark or helper, set them up again with the new address.

If the log says the data folder can't be written to, uncomment `user:` in `docker-compose.yml` and set it to the folder's owner.

**Update:** replace the files, keep `.env` and `data`, and run the same command again.

**HTTPS:** optional. Point your NAS's reverse proxy at that port. HTTPS also lets phones install the app to the home screen.

## Run It on Windows

Install [Node.js](https://nodejs.org) 24 or newer and double-click `start.cmd`. It opens `http://localhost:5070` and only this computer can reach it.

## Sync Your Pirate

Settings, Sync has three ways:

- **Bookmark:** one click on your Sea of Thieves profile page. Works with a NAS and needs nothing installed.
- **Sync helper:** syncs by itself while you play. See [agent/README.md](agent/README.md).
- **By hand:** paste or upload a profile export.

Session totals come from comparing syncs, so sync before you start and before you end a session.

## Event Calendar

Events come from Rare Thief's public Google calendar. `CALENDAR_ID` and `CALENDAR_KEY` are the two `RARE_THIEF_CALENDAR_*` values from the old app's `server/config.ts`.

## Your Data

| In `data/` | What it is |
| --- | --- |
| `companion.db` | Everything except pictures and videos (SQLite) |
| `media/` | Session pictures and videos |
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

`server/` is the API (Hono and SQLite), `shared/` is logic used by both sides, `src/` is the interface (Preact). The dev server opens at `http://localhost:5173`.

## Credits

A fan project, not made or endorsed by Rare or Microsoft. Artwork sources are in [public/emblems/SOURCES.md](public/emblems/SOURCES.md).
