# Game Overlay

Shows your companion on top of the game: money, session, Gold Rush, cooking pans, stopwatch, the current event and your closest pins. It runs on the Windows PC you play on, and works with a companion on that PC or on a NAS.

## Set Up

It needs Electron, a free download of about 160 MB that takes up about 375 MB. Nothing is downloaded until you ask for it.

**Companion on this PC:** open Settings, Game Overlay, and press **Download**. When that is done, press **Start overlay** there whenever you play.

**Companion on a NAS:**

1. Install [Node.js](https://nodejs.org) 24 or newer on the PC you play on.
2. In the companion, open Settings, Game Overlay, and press **Download**. Unzip it on the PC.
3. Open `start.cmd`. The first time, it asks before it downloads Electron.
4. Enter your companion's address, and a code from Settings, Add a Device, if it asks.

It sits in the system tray, where you can also move it, pick a screen, change the address or quit.

## Keys

| Key | What it does |
| --- | --- |
| `Ctrl+Alt+O` | Show or hide the overlay |
| `Ctrl+Alt+L` | Full or one line |
| `Ctrl+Alt+M` | Move it, and again when you're done |
| `Ctrl+Alt+1` to `6` | Start cooking fish, trophy fish, animal meat, Kraken or Megalodon, merfruit, or fruit and bait |
| `Ctrl+Alt+X` | Take off the pan closest to burning |
| `Ctrl+Alt+S` | Start or stop the stopwatch |

If another program already uses a key, the tray menu says which one.

## Good to Know

- It is a window of its own above the game. It doesn't read, change or hook into the game. Rare hasn't said whether overlays like this are allowed, so using it is your call.
- If it doesn't show over the game, set the game to windowed or borderless in its video settings.
- Money changes when your pirate syncs, not the moment you sell. Keep syncing during sessions on.
- Cooking alerts sound where the pan was started. **Mute cooking alerts** in Settings also mutes the Gold Rush sound.
- Your companion sign-in and the overlay's settings are in the `profile` folder here. Don't share that folder. Delete it to start over.
