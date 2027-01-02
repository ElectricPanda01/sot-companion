# Build Plan

The design was approved and built. This records what was decided and why.

## Customizable Dashboard

- Desktop: bento grid. Blocks can be dragged, resized, hidden and brought back. "Reset Layout" restores the default.
- Phone: blocks always stack full width. Only the order (and whether a block is hidden) can change.
- Editing happens in an "Edit Layout" mode, so blocks can't be moved by accident. Every move also works from the keyboard.
- Desktop and phone layouts are stored separately on the server, so each one follows you to any browser.
- Phone has a "Sync With Desktop" button. Current reading: it copies the desktop order and hidden blocks to the phone, after a confirmation, and never changes the desktop. To confirm: should it also go the other way?
- Each block has a smallest size at which nothing is cut off.
- Blocks: Trading Companies, Hourglass, Pinned Commendations, Events, Goals, Notes. Milestones and Last Session are not on the Dashboard.

## Design Decisions

- The default Dashboard fits in 80% of a 1080p screen (1536 x 864) without scrolling.
- Header on every page: pirate name, then money, then sync; session tracker at the top right. No cooking clock in the header.
- Cooking and the other tools open from round quick access buttons: in the header on desktop (flyouts drop down), one floating button on phone. Settings has "Show Quick Access Buttons", on by default.
- Trading companies: small distinction numeral inside the emblem, in one flat company color (no gradient); level and progress bar underneath. Maxed companies read "Max", glow in the company color and have no progress bar.
- Milestones live on the Pirate page.
- Sidebar: starts collapsed to icons with name tooltips, expands to full names with one button, and remembers the choice. No app name label. App version shows above Settings.
- One clean font throughout. Game-style numerals (drawn for this app) only for levels and distinctions on emblems.
- Title case for all app text. Commendation descriptions from the game and the user's own notes stay as written.
- Gold Rush stays small: a countdown and one marked hour.
- Overlay: blocks snap to eight spots (corners and the middle of each side), which can be shifted, or have a place of their own in percent of the screen. Money is mirrored on the right. The middle is left for the crosshair.
- Overlay presets: Adventure and Hourglass are always there, plus up to 5 of the player's own. Blocks, look, crosshair and one hotkey belong to a preset; the other hotkeys are shared.
- Presets are arranged in a pop-up in Settings with a true-to-size picture of the screen, which saves all at once. The window on the overlay itself saves as you go. Both use the parts in `src/overlay-parts.tsx`.
- Hourglass results count per session, from the totals in each sync. The game doesn't report single battles.
- Notifications are chosen per device and need HTTPS with a valid certificate. They are sent by the companion itself, without another service to sign up for.
