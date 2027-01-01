# Sync Helper

Optional. It keeps your companion up to date on its own while you play. Without it, the **Sync Pirate** bookmark in Settings does the same job with one click.

It runs on the Windows PC you play on, not on the NAS, because signing in to Sea of Thieves needs a real browser window.

## Set Up

1. Install [Node.js](https://nodejs.org) 22 or newer.
2. Copy this `agent` folder to your PC.
3. Copy `.env.example` to `.env`. Set `COMPANION_URL`, and `APP_TOKEN` if your server uses one.
4. Double-click `start.cmd`. The first run downloads one small package.
5. A browser window opens. Sign in with your Xbox account. The window closes by itself and the first sync runs.

After that, start it whenever you play. Choose how often it syncs, pause it, or press **Sync Now** under Settings, Sync.

To test the connection without syncing, run `npm run check`.

## Good to Know

- It uses Edge or Chrome that is already on your PC, with its own separate browser profile.
- Your sign-in lives in the `profile` folder here. Treat that folder like a password: don't share it, back it up online or commit it. Delete it to sign out.
- The companion never sees your Microsoft password or cookies, only the profile data.
- It only reads your profile. If the site asks for a check that only a person can answer, a normal window opens so you can answer it.
