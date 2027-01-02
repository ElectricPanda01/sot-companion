/** Customizing the overlay, on the overlay itself. The preset editor in Settings can do the same with more room. */
import { computed, signal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { allKeys, type BlockId, BLOCKS, changeOverlay, DEFAULT_OVERLAY, firstLook, inUse, isOwn, MOST_PRESETS, type OverlayChange, type OverlaySettings, type Preset, SPOTS } from "../shared/overlay.ts";
import { Crosshair } from "./crosshair.tsx";
import { type Change, CrossFields, grab, HotkeyRow, LookFields, OwnOpacity, PlacePicker, PointFields, ShiftFields, shownBlocks, SnapSwitch, waiting } from "./overlay-parts.tsx";
import { ask, question, saveSettings, settings, state } from "./store.ts";
import { Seg, Switch } from "./ui/bits.tsx";

interface Screen { id: number; name: string; on: boolean }
/** The overlay program's side, from overlay/preload.cjs. Missing when the page is open in a browser. Older programs lack the last four. */
interface Program {
  onKey: (fn: (key: string) => void) => void;
  onMove: (fn: (on: boolean) => void) => void;
  moved: () => void;
  signedOut: () => void;
  /** Registers these hotkeys, and answers with the actions whose keys another program already has. */
  setKeys?: (keys: Record<string, string>) => Promise<string[]>;
  /** Lets go of all hotkeys while a new one is being pressed, because the system would keep it from this page. */
  holdKeys?: (on: boolean) => void;
  screens?: () => Promise<Screen[]>;
  setScreen?: (id: number) => void;
}
export const program = (window as { overlayProgram?: Program }).overlayProgram;

export const customizing = signal(false);
const taken = signal<string[]>([]);
export const takeKeys = (s: OverlaySettings) => void program?.setKeys?.(Object.fromEntries(allKeys(s).map((k) => [k.id, k.key]))).then((t) => (taken.value = t), () => {});

/** The preset in use, which is the one that gets changed here. */
export const look = computed(() => (settings.value ? inUse(settings.value.overlay) : null));
const apply = (overlay: OverlayChange) => void saveSettings({ overlay });
const change: Change = (c, done = true) => {
  const overlay = { preset: { id: look.peek()!.id, ...c } };
  if (done) return apply(overlay);
  const s = state.peek()!;
  state.value = { ...s, settings: { ...s.settings, overlay: changeOverlay(s.settings.overlay, overlay) } };
};
export const pickUp = (e: PointerEvent, block: BlockId) => customizing.peek() && grab(e, block, { area: () => new DOMRect(0, 0, innerWidth, innerHeight), look: () => look.peek()!, change });

/* Presets */
const naming = signal<string | null>(null);
export const contents = (p: Preset) => [...shownBlocks(p).map((b) => b.name), ...(p.cross.on ? ["Crosshair"] : [])].join(", ") || "Nothing yet";
function NameForm({ name, yes, onSave }: { name: string; yes: string; onSave: (name: string) => void }) {
  const submit = (e: Event) => {
    e.preventDefault();
    const box = (e.currentTarget as HTMLFormElement).elements.namedItem("name") as HTMLInputElement;
    if (box.value.trim()) onSave(box.value);
    box.value = "";
  };
  return (
    <form class="naming" onSubmit={submit}>
      <input class="fld" name="name" aria-label="Name of the preset" placeholder="Name" maxLength={24} autocomplete="off" required defaultValue={name} ref={(el) => void (name && el?.select())} />
      <button class="btn">{yes}</button>
    </form>
  );
}
function Presets() {
  const { presets, use } = settings.value!.overlay;
  const own = presets.filter((s) => isOwn(s.id)).length;
  const remove = async (s: Preset) => {
    if (await ask({ title: "Delete This Preset?", text: `${s.name} can't be brought back.`, yes: "Delete preset", danger: true })) apply({ remove: s.id });
  };
  return (
    <>
      {presets.map((s) => (
        <div class="opt" key={s.id}>
          {naming.value === s.id ? (
            <NameForm name={s.name} yes="Rename" onSave={(name) => ((naming.value = null), apply({ preset: { id: s.id, name } }))} />
          ) : (
            <>
              <span>
                <b>{s.name}</b>
                <small>{s.key && `${s.key}. `}{contents(s)}</small>
              </span>
              <span class="btns">
                {isOwn(s.id) && (
                  <>
                    <button class="btn" aria-label={`Rename ${s.name}`} onClick={() => (naming.value = s.id)}>
                      Rename
                    </button>
                    <button class="btn" aria-label={`Delete ${s.name}`} onClick={() => void remove(s)}>
                      Delete
                    </button>
                  </>
                )}
                <button class={`btn use ${s.id === use ? "on" : ""}`} aria-pressed={s.id === use} aria-label={`Use ${s.name}`} onClick={() => apply({ use: s.id })}>
                  {s.id === use ? "In use" : "Use"}
                </button>
              </span>
            </>
          )}
        </div>
      ))}
      <div class="opt newsave">
        <span>
          <b>New preset</b>
          <small>{own < MOST_PRESETS ? `Starts as a copy of ${look.value!.name}. ${own} of ${MOST_PRESETS} used` : `All ${MOST_PRESETS} are used. Delete one to make room`}</small>
        </span>
        {own < MOST_PRESETS && <NameForm name="" yes="Add" onSave={(add) => apply({ add })} />}
      </div>
    </>
  );
}

function Blocks() {
  const now = look.value!;
  return (
    <>
      <SnapSwitch />
      {BLOCKS.map((b) => (
        <div class="opt" key={b.id}>
          <span>
            <b>{b.name}</b>
            <small>{b.about}</small>
          </span>
          <PlacePicker block={b.id} look={now} change={change} />
        </div>
      ))}
      {shownBlocks(now).length > 0 && <h3>Fine-Tune</h3>}
      {SPOTS.filter((s) => now.at[s.id].length).map((s) => (
        <ShiftFields key={s.id} spot={s.id} look={now} change={change} />
      ))}
      {BLOCKS.filter((b) => now.free[b.id]).map((b) => (
        <PointFields key={b.id} block={b.id} look={now} change={change} />
      ))}
    </>
  );
}

const screens = signal<Screen[]>([]);
function ScreenPicker() {
  useEffect(() => void program?.screens?.().then((s) => (screens.value = s), () => {}), []);
  if (screens.value.length < 2) return null;
  const pick = (id: number) => {
    screens.value = screens.value.map((s) => ({ ...s, on: s.id === id }));
    program!.setScreen!(id);
  };
  return (
    <div class="opt">
      <span>
        <b>Screen</b>
        <small>Where the overlay shows</small>
      </span>
      <select class="fld pickone" aria-label="Screen" value={screens.value.find((s) => s.on)?.id} onChange={(e) => pick(+e.currentTarget.value)}>
        {screens.value.map((s) => (
          <option value={s.id}>{s.name}</option>
        ))}
      </select>
    </div>
  );
}

/** On the overlay and in Settings. The overlay picks up what is changed in Settings by itself. */
export function Hotkeys() {
  const set = settings.value!.overlay;
  return (
    <>
      <p class="mut">Click a hotkey, then press the new one. Backspace turns it off, Esc keeps the old one.</p>
      {allKeys(set).map(({ id, does }) => (
        <HotkeyRow key={id} id={id} does={does} set={set} apply={apply} hold={program?.holdKeys} note={taken.value.includes(id) ? "Another program uses these keys. Pick others" : ""} />
      ))}
    </>
  );
}

const TABS = [{ value: "presets", label: "Presets" }, { value: "blocks", label: "Blocks" }, { value: "look", label: "Look" }, { value: "cross", label: "Crosshair" }, { value: "keys", label: "Hotkeys" }] as const;
type Tab = (typeof TABS)[number]["value"];
const tab = signal<Tab>("presets");

/** The window in the middle of the screen. Changes are saved as they are made. */
export function Customize() {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || question.peek()) return; // or its own dialog is open
      if (naming.peek()) naming.value = null;
      else program?.moved();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  const now = look.value!;
  const reset = async () => {
    if (tab.peek() === "keys") {
      if (await ask({ title: "Reset the Hotkeys?", text: "All of them go back to how they started, except the ones of presets.", yes: "Reset hotkeys" })) apply({ keys: DEFAULT_OVERLAY.keys });
    } else if (await ask({ title: "Reset This Preset?", text: `The blocks, look and crosshair of ${now.name} go back to how they started.`, yes: "Reset preset" })) change(firstLook(now.id));
  };
  const keys = settings.value!.overlay.keys;
  return (
    <div class={`custom ${tab.value === "cross" ? "aside" : ""}`} role="dialog" aria-label="Customize the Overlay">
      <header>
        <h2>Customize the Overlay</h2>
        <button class="btn p" onClick={() => program?.moved()}>
          Done
        </button>
      </header>
      <div class="pick">
        <Seg label="What to customize" value={tab.value} options={[...TABS]} onPick={(t) => ((waiting.value = null), (tab.value = t))} />
      </div>
      <div class="list" key={tab.value}>
        {tab.value === "presets" ? (
          <>
            <p class="mut">Each preset has its own blocks, places, look and crosshair. {keys.next && `${keys.next} goes to the next one in the game.`}</p>
            <Presets />
          </>
        ) : tab.value === "blocks" ? (
          <>
            <p class="mut">Changing {now.name}. Drag a block, or pick its place here.</p>
            <Blocks />
          </>
        ) : tab.value === "look" ? (
          <>
            <p class="mut">Changing {now.name}.</p>
            <ScreenPicker />
            <LookFields look={now} change={change} />
            <h3>Opacity of Each Block</h3>
            {shownBlocks(now).map((b) => (
              <OwnOpacity key={b.id} block={b.id} name={b.name} look={now} change={change} />
            ))}
          </>
        ) : tab.value === "cross" ? (
          <>
            <p class="mut">Changing {now.name}.</p>
            <Switch label="Show a crosshair" about="In the middle of the screen, so it lines up when the game fills it" on={now.cross.on} onChange={(on) => change({ cross: { ...now.cross, on } })} />
            <div class={`try ${now.cross.on ? "" : "off"}`}>
              <Crosshair cross={now.cross} />
            </div>
            <CrossFields look={now} change={change} />
          </>
        ) : program?.setKeys ? (
          <Hotkeys />
        ) : (
          <p class="mut">Changing hotkeys needs the newest overlay program. Download it again from Settings, Game Overlay, in your companion.</p>
        )}
      </div>
      {tab.value !== "presets" && (
        <footer>
          <span />
          <button class="btn" onClick={reset}>
            {tab.value === "keys" ? "Reset hotkeys" : `Reset ${now.name}`}
          </button>
        </footer>
      )}
    </div>
  );
}
