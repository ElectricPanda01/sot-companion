/** The overlay's hotkeys. Apart from the window code, so it can be tested without it. */

/** Used until the companion sends its own. The same as HOTKEYS in the companion's shared/overlay.ts. */
export const DEFAULT_KEYS = {
  edit: "Ctrl+Alt+M", show: "Ctrl+Alt+O", slim: "Ctrl+Alt+L", next: "Ctrl+Alt+N", cross: "Ctrl+Alt+C", session: "Ctrl+Alt+E", watch: "Ctrl+Alt+S", off: "Ctrl+Alt+X",
  cook1: "Ctrl+Alt+1", cook2: "Ctrl+Alt+2", cook3: "Ctrl+Alt+3", cook4: "Ctrl+Alt+4", cook5: "Ctrl+Alt+5", cook6: "Ctrl+Alt+6",
};

const HOTKEY = /^(?:(?:Ctrl\+(?:Alt\+)?|Alt\+)(?:Shift\+)?(?:[A-Z\d]|F(?:[1-9]|1\d|2[0-4])|Num\d|Up|Down|Left|Right|PageUp|PageDown|Home|End|Insert|Space)|(?:Shift\+)?F(?:[1-9]|1\d|2[0-4]))$/;
/** "Ctrl+Alt+Num1" as Electron writes it, "Control+Alt+num1". Null for anything that would take a key the game needs. */
export const accelerator = (key) => (typeof key === "string" && HOTKEY.test(key) && key !== "Alt+F4" ? key.replace("Ctrl", "Control").replace(/Num(\d)$/, "num$1") : null);

/** Switching to a preset: "use-" and its id. There are only as many as the companion sends. */
const PRESET = /^use-(?:adventure|hourglass|[1-5])$/;
/** Keeps the actions that are known. One without usable keys is off. */
export const cleanKeys = (keys) =>
  Object.fromEntries(
    [...Object.entries(DEFAULT_KEYS), ...Object.keys(keys ?? {}).filter((id) => PRESET.test(id)).map((id) => [id, ""])].map(([id, key]) => [id, typeof keys?.[id] === "string" ? (accelerator(keys[id]) ? keys[id] : "") : key]),
  );
