# Browser Extension

Keeps your companion up to date by itself during your sessions, while Edge or Chrome is open. It uses the sign-in you already have on the Sea of Thieves site.

## Set Up

1. Keep this `extension` folder somewhere permanent on your PC. The browser loads it from there.
2. Open `edge://extensions` or `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and pick this folder. A setup page opens.
4. Enter your companion's address, for example `http://your-nas:5070`, and your `APP_TOKEN`. Choose **Connect** and allow the address when the browser asks.
5. If you aren't signed in to the Sea of Thieves site, sign in when asked. The first sync then runs by itself.

Pin the extension to see its icon. It shows a mark when it needs you, such as when the game's site wants you to sign in again.

## Good to Know

- It only syncs by itself while a session is running in the companion, plus once when the session starts and once when it ends.
- How often it syncs, and whether it does, is set in the companion under Settings, Sync. **Sync Now** works from there and from the icon.
- It normally reads your profile without showing anything. The first time, and when that doesn't work, it opens your profile in a background tab for a few seconds.
- While you need to sign in, scheduled syncs don't open tabs.
- It only reads your profile. Your Xbox password and sign-in stay with the browser. The companion gets only your game progress.
- Your access token is stored in this browser. **Disconnect** on the setup page removes it.
- **To update:** replace the files in the folder, then choose Reload on the extensions page.
