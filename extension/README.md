# Browser Extension

Keeps your companion up to date by itself during your sessions, while Edge or Chrome is open. It uses the sign-in you already have on the Sea of Thieves site.

## Set Up

1. In your companion, open Settings, Sync and choose **Download extension**. Unzip it somewhere permanent on your PC. The browser loads it from there.
2. Open `edge://extensions` or `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and pick this folder. A setup page opens.
4. Enter your companion's address, for example `http://your-nas:5070`, and your `APP_TOKEN`. Choose **Connect** and allow the address when the browser asks.
5. If you aren't signed in to the Sea of Thieves site, sign in when asked. The first sync then runs by itself.

Pin the extension to see its icon. Click it for a small version of the companion: your pirate, your money, the last sync and your session, in the theme you picked. You can start and end a session there, change how often it syncs, and sync at once with the round arrows. The icon shows a mark when it needs you, such as when the game's site wants you to sign in again.

## Good to Know

- It only syncs by itself while a session is running in the companion, plus once when the session starts and once when it ends.
- Connecting turns on **Sync during sessions**. If you turn it off later, it stays off until you connect again.
- How often it syncs, and whether it does, can be set in its popup, or in the companion under Sessions and Settings. Both share the same setting, and a change in the companion reaches the extension within 30 seconds.
- It normally reads your profile without showing anything. The first time, and when that doesn't work, it opens your profile in a background tab for a few seconds.
- While you need to sign in, scheduled syncs don't open tabs.
- It only reads your profile. Your Xbox password and sign-in stay with the browser. The companion gets only your game progress.
- Your access token is stored in this browser. **Disconnect** on the setup page removes it.
- **To update:** download it again, replace the files in the folder, then choose Reload on the extensions page.
