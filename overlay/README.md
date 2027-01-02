# Game Overlay

Shows your companion on top of the game: money, session, Gold Rush, cooking pans, stopwatch, Hourglass results, the current event, your closest pins and more, with a crosshair if you want one. It runs on the Windows or Linux PC you play on, and works with a companion on that PC or on a NAS.

## Set Up

It needs Electron, a free download of about 160 MB that takes up about 375 MB. Nothing is downloaded until you ask for it.

**Companion on this PC:** open Settings, Game Overlay, and press **Download**. When that is done, press **Start overlay** there whenever you play.

**Companion on a NAS:**

1. Install [Node.js](https://nodejs.org) 24 or newer on the PC you play on.
2. In the companion, open Settings, Game Overlay, and press **Download**. Unzip it on the PC.
3. Open `start.cmd`. On Linux, run `sh start.sh` in that folder. The first time, it asks before it downloads Electron.
4. Enter your companion's address, and a code from Settings, Add a Device, if it asks.

It sits in the system tray, where you can also customize it, pick a screen, change the address or quit.

**Updating:** changing hotkeys, the keys for presets and the crosshair and picking a screen while customizing need the newest program. Quit the overlay, then on a NAS download it again from Settings and replace the files. Keep the `profile` folder to stay signed in.

## Customize It

Press `Ctrl+Alt+M` in the game. The overlay takes your mouse and keys until you press **Done** or `Esc`. Changes are saved as you make them.

- **Presets:** Adventure and Hourglass are always there, and you can add up to 5 of your own. Each has its own blocks, places, look and crosshair. `Ctrl+Shift+1` to `7` jump to one, and `Ctrl+Alt+N` goes to the next.
- **Blocks:** drag them to a corner or the middle of a side, or hide them. With **Snap to spots** off, or Shift held, they stay exactly where you drop them. Each spot can also be moved by a number of pixels. On the right side of the screen, money lines up with the right.
- **Look:** size, background opacity for all blocks or for each one, distance from the edge, and one line instead of a column.
- **Crosshair:** eight styles with their own size, opacity, color and offset from the middle. Off until you turn it on.
- **Hotkeys:** any key with Ctrl or Alt, or an F key.

**Before you play:** Settings, Game Overlay, **Edit presets** does the same with more room. It shows a picture of your screen at the resolution and display scaling you pick, where you drag everything into place and save all presets at once. Once the overlay has run, it knows your screen by itself.

The Hourglass block counts the battles of the running session, so start one first. The game only reports battles in a sync, so the numbers change then, not when a battle ends.

## Keys

These are the ones it starts with.

| Key | What it does |
| --- | --- |
| `Ctrl+Alt+O` | Show or hide the overlay |
| `Ctrl+Alt+L` | Full or one line |
| `Ctrl+Alt+M` | Customize it, and again when you're done |
| `Ctrl+Shift+1` to `7` | Jump to a preset: Adventure, Hourglass, then your own |
| `Ctrl+Alt+N` | Go to the next preset |
| `Ctrl+Alt+C` | Crosshair on or off |
| `Ctrl+Alt+E` | Start a session. Press it twice to end one |
| `Ctrl+Alt+1` to `6` | Start cooking fish, trophy fish, animal meat, Kraken or Megalodon, merfruit, or fruit and bait |
| `Ctrl+Alt+X` | Take off the pan closest to burning |
| `Ctrl+Alt+S` | Start or stop the stopwatch |

If another program already uses a key, the tray menu says which one.

## On Linux

- It runs through X11, also on a Wayland desktop, because Wayland doesn't let a window stay on top or place itself.
- The keys work while the game or another X11 window is in front. Some desktops use `Ctrl+Alt+L` to lock the screen; pick another key for it.
- Ubuntu and some others need one change before Electron's sandbox works. `start.sh` checks, shows the two commands, and asks before it runs them.
- No system tray, as on GNOME? `sh start.sh --quit` closes it and `sh start.sh --setup` changes the address.
- It doesn't show in the Steam Deck's Game Mode, which decides by itself what appears over a game. Use Desktop Mode.

## Good to Know

- It is a window of its own above the game. It doesn't read, change or hook into the game. Check Rare's current rules before you use it, above all the crosshair in battles: using it is your call.
- If it doesn't show over the game, set the game to windowed or borderless in its video settings.
- Money changes when your pirate syncs, not the moment you sell. Keep syncing during sessions on.
- Cooking alerts sound where the pan was started. **Mute cooking alerts** in Settings also mutes the Gold Rush sound.
- Your companion sign-in and the overlay's settings are in the `profile` folder here. Don't share that folder. Delete it to start over.
