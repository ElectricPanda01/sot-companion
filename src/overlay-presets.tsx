/** The preset editor: a pop-up with a picture of the screen, where every preset can be arranged before playing. Nothing changes until it is saved. */
import { signal, useSignal } from "@preact/signals";
import { useEffect, useLayoutEffect, useRef } from "preact/hooks";
import { type BlockId, BLOCKS, changeOverlay, isOwn, isShown, MOST_PRESETS, type OverlayChange, type OverlaySettings, placeBlock, type ScreenSize, spotOf } from "../shared/overlay.ts";
import { type Change, CrossFields, follow, Ghost, grab, held, HotkeyRow, Layer, LookFields, OwnOpacity, PlacePicker, PointFields, ShiftFields, snap } from "./overlay-parts.tsx";
import { sample } from "./overlay-sample.tsx";
import "./overlay-presets.css";
import { ask, saveSettings, say, settings, stored } from "./store.ts";

/* What is being edited. Its own copy, so leaving without saving changes nothing. */
const draft = signal<OverlaySettings | null>(null);
const editing = signal("");
const picked = signal<BlockId | "cross" | null>(null);
export const openPresets = () => {
  draft.value = settings.peek()!.overlay;
  editing.value = draft.peek()!.use;
  picked.value = null;
};
const preset = () => draft.value!.presets.find((p) => p.id === editing.value) ?? draft.value!.presets[0];
const apply = (c: OverlayChange) => void (draft.value = changeOverlay(draft.peek()!, c));
const change: Change = (c) => apply({ preset: { id: preset().id, ...c } });
const edit = (id: string) => ((editing.value = id), (picked.value = null));
const edited = () => {
  const now = settings.value!.overlay;
  // The overlay may have been changed in the game meanwhile. Then saving puts these back.
  return JSON.stringify([now.use, now.presets]) !== JSON.stringify([draft.value!.use, draft.value!.presets]);
};

/* The screen it is shown for */
const SIZES = ["1280 x 720", "1280 x 800", "1600 x 900", "1920 x 1080", "1920 x 1200", "2560 x 1080", "2560 x 1440", "3440 x 1440", "3840 x 1600", "3840 x 2160", "5120 x 1440"];
const KNOWN: Record<string, string> = { "1280 x 800": "Steam Deck", "1920 x 1080": "Full HD", "2560 x 1440": "QHD", "3440 x 1440": "ultrawide", "3840 x 2160": "4K", "5120 x 1440": "super ultrawide" };
const SCALES = [100, 125, 150, 175, 200, 225, 250, 300];
const chosen = stored<ScreenSize | null>("overlayScreen", null);
/** The screen the overlay runs on, once it has. Until then the one that was picked, or the one this page is on if a game would fit it. */
function firstScreen(): ScreenSize {
  const here = { w: Math.round(screen.width * devicePixelRatio), h: Math.round(screen.height * devicePixelRatio), scale: Math.round(devicePixelRatio * 100) };
  return settings.peek()!.overlay.screen ?? chosen.peek() ?? (here.w >= 1280 && here.w > here.h ? here : { w: 1920, h: 1080, scale: 100 });
}
const night = signal(false);

function ScreenBar({ size, set, onFull }: { size: ScreenSize; set: (s: ScreenSize) => void; onFull: () => void }) {
  const named = `${size.w} x ${size.h}`;
  const own = useSignal(!SIZES.includes(named));
  const scales = SCALES.includes(size.scale) ? SCALES : [...SCALES, size.scale].sort((a, b) => a - b);
  const pick = (v: string) => {
    own.value = v === "own";
    const [w, h] = v.split(" x ").map(Number);
    if (h) set({ ...size, w, h });
  };
  // While typing, a number that is too small or large is left alone.
  const type = (side: "w" | "h", low: number, high: number, name: string) => (
    <input class="fld" type="number" aria-label={name} min={low} max={high} value={size[side]} onInput={(e) => e.currentTarget.valueAsNumber >= low && e.currentTarget.valueAsNumber <= high && set({ ...size, [side]: e.currentTarget.valueAsNumber })} />
  );
  return (
    <div class="pe-top">
      <label>
        Your screen
        <select class="fld pickone" value={own.value ? "own" : named} onChange={(e) => pick(e.currentTarget.value)}>
          {SIZES.map((s) => (
            <option value={s}>{KNOWN[s] ? `${s}, ${KNOWN[s]}` : s}</option>
          ))}
          <option value="own">Custom</option>
        </select>
      </label>
      {own.value && (
        <span class="pe-own">
          {type("w", 800, 7680, "Width in pixels")} x {type("h", 600, 4320, "Height in pixels")}
        </span>
      )}
      <label title="From your computer's display settings. It makes everything bigger, the overlay too">
        Display scaling
        <select class="fld pickone" value={size.scale} onChange={(e) => set({ ...size, scale: +e.currentTarget.value })}>
          {scales.map((s) => (
            <option value={s}>{s}%</option>
          ))}
        </select>
      </label>
      <span class="btns">
        <button class="btn" aria-pressed={snap.value} onClick={() => (snap.value = !snap.value)} title="Snapping puts blocks in spots along the edges. Without it they stay exactly where you drop them. Hold Shift to switch for a moment">
          {snap.value ? "Snap: on" : "Snap: off"}
        </button>
        <button class="btn" onClick={() => (night.value = !night.value)}>
          {night.value ? "Day" : "Night"}
        </button>
        {document.fullscreenEnabled && (
          <button class="btn" onClick={onFull}>
            Full screen
          </button>
        )}
      </span>
    </div>
  );
}

const CENTERED = 6;
function Picture() {
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const size = useSignal(firstScreen());
  const fit = useSignal(0.4);
  const p = preset();
  const [w, h] = [(size.value.w / size.value.scale) * 100, (size.value.h / size.value.scale) * 100];
  useLayoutEffect(() => {
    // The rest of the window needs about this much height.
    const measure = () => (fit.value = Math.max(0.05, document.fullscreenElement ? Math.min(innerWidth / w, innerHeight / h) : Math.min(box.current!.clientWidth / w, Math.max(200, innerHeight - 290) / h)));
    const watch = new ResizeObserver(measure);
    watch.observe(box.current!);
    addEventListener("resize", measure);
    measure();
    return () => {
      watch.disconnect();
      removeEventListener("resize", measure);
    };
  }, [w, h]);

  const pickUp = (e: PointerEvent, b: BlockId) => {
    if (isShown(preset(), b)) picked.value = b;
    grab(e, b, { area: () => view.current!.getBoundingClientRect(), look: preset, change });
  };
  const aim = (e: PointerEvent) => {
    picked.value = "cross";
    const { x, y } = preset().cross;
    const moved = (from: number, by: number) => {
      const v = Math.round(from + by / fit.peek());
      return Math.abs(v) < CENTERED ? 0 : v;
    };
    follow(e, (ev) => change({ cross: { ...preset().cross, x: moved(x, ev.clientX - e.clientX), y: moved(y, ev.clientY - e.clientY) } }), () => {});
  };
  const off = BLOCKS.filter((b) => !isShown(p, b.id));
  const drag = held.value;
  return (
    <section class="pe-mid">
      <ScreenBar size={size.value} set={(s) => (size.value = chosen.value = s)} onFull={() => void box.current!.requestFullscreen().catch(() => say("This browser can't show it in full screen.", true))} />
      <div ref={box} class="pe-hold">
        <div ref={view} class={`pe-view ${night.value ? "night" : ""}`} style={{ width: `${w * fit.value}px`, height: `${h * fit.value}px` }} onPointerDown={(e) => e.target === e.currentTarget && (picked.value = null)}>
          <div class="over" style={{ width: `${w}px`, height: `${h}px`, transform: `scale(${fit.value})`, "--size": p.size / 100, "--gap": `${p.gap}px` }}>
            <Layer look={p} draw={(b, slim) => sample(b, slim) ?? <div class="plate blank"><b>{BLOCKS.find((x) => x.id === b)!.name}</b></div>} open picked={picked.value} onGrab={pickUp} onAim={aim} />
          </div>
        </div>
        <Ghost look={p} draw={(b) => sample(b, p.slim) ?? sample(b, false)} zoom={(p.size / 100) * fit.value} />
      </div>
      <div class={`pe-tray ${drag?.to === null ? "near" : ""}`}>
        <b>Not shown</b>
        {off.map((b) => (
          <button key={b.id} class="pe-chip" title={b.about} onPointerDown={(e) => pickUp(e, b.id)} onClick={(e) => e.detail === 0 && (change(placeBlock(p, b.id, "tr")), (picked.value = b.id))}>
            {b.name}
          </button>
        ))}
        {!p.cross.on && (
          <button class="pe-chip" onClick={() => (change({ cross: { ...p.cross, on: true } }), (picked.value = "cross"))}>
            Crosshair
          </button>
        )}
        {!off.length && p.cross.on && <span class="mut">Everything is on the screen</span>}
      </div>
    </section>
  );
}

/** What is picked on the picture, or else the whole preset. Each has its own element: a browser may not measure new buttons in a reused one. */
function Side() {
  const p = preset();
  const b = picked.value;
  if (b === "cross" && p.cross.on)
    return (
      <aside key="cross" class="pe-side">
        <h3>Crosshair</h3>
        <p class="mut">Drag it on the picture to move it.</p>
        <CrossFields look={p} change={change} />
        <div class="btns">
          <button class="btn" onClick={() => (change({ cross: { ...p.cross, on: false } }), (picked.value = null))}>
            Take it off
          </button>
        </div>
      </aside>
    );
  if (b && b !== "cross" && isShown(p, b)) {
    const { name, about } = BLOCKS.find((x) => x.id === b)!;
    const spot = spotOf(p.at, b);
    return (
      <aside key={b} class="pe-side">
        <h3>{name}</h3>
        <p class="mut">{about}</p>
        <div class="opt">
          <b>Place</b>
          <PlacePicker block={b} look={p} change={change} />
        </div>
        {spot ? <ShiftFields spot={spot} look={p} change={change} /> : <PointFields block={b} look={p} change={change} />}
        {spot && p.at[spot].length > 1 && <p class="mut">Moves everything in this spot. Pick Manual to move only this block.</p>}
        <OwnOpacity block={b} name="Opacity of this block" look={p} change={change} />
        <div class="btns">
          <button class="btn" onClick={() => (change(placeBlock(p, b, null)), (picked.value = null))}>
            Take it off
          </button>
        </div>
      </aside>
    );
  }
  const remove = async () => {
    if (!(await ask({ title: "Delete This Preset?", text: `${p.name} is gone once you save.`, yes: "Delete preset", danger: true }))) return;
    apply({ remove: p.id });
    edit(draft.peek()!.use);
  };
  return (
    <aside key={`preset-${p.id}`} class="pe-side">
      <h3>{p.name}</h3>
      {isOwn(p.id) && (
        <label class="opt">
          <b>Name</b>
          <input class="fld" maxLength={24} defaultValue={p.name} onInput={(e) => apply({ preset: { id: p.id, name: e.currentTarget.value } })} />
        </label>
      )}
      <HotkeyRow id={`use-${p.id}`} does="Hotkey" set={draft.value!} apply={apply} />
      <LookFields look={p} change={change} />
      <p class="mut">Pick a block or the crosshair on the picture to change only that.</p>
      <div class="btns">
        {draft.value!.use !== p.id && (
          <button class="btn" onClick={() => apply({ use: p.id })}>
            Put it on the overlay
          </button>
        )}
        {isOwn(p.id) && (
          <button class="btn bad" onClick={() => void remove()}>
            Delete
          </button>
        )}
      </div>
    </aside>
  );
}

export function PresetEditor() {
  const open = !!draft.value;
  const ref = useRef<HTMLDialogElement>(null);
  const busy = useSignal(false);
  useLayoutEffect(() => {
    if (open) ref.current!.showModal();
  }, [open]);
  const changed = open && edited();
  // Closing the tab would lose the changes as well.
  useEffect(() => {
    if (!changed) return;
    const stay = (e: Event) => e.preventDefault();
    addEventListener("beforeunload", stay);
    return () => removeEventListener("beforeunload", stay);
  }, [changed]);
  if (!open) return null;
  const { presets, use } = draft.value!;
  const own = presets.filter((p) => isOwn(p.id)).length;
  const leave = async () => {
    if (!changed || (await ask({ title: "Leave Without Saving?", text: "The changes to your presets are lost.", yes: "Leave", danger: true }))) draft.value = null;
  };
  const save = async () => {
    busy.value = true;
    if (await saveSettings({ overlay: { presets, use } })) {
      draft.value = null;
      say("Presets saved");
    }
    busy.value = false;
  };
  const add = () => {
    apply({ add: "", from: preset().id });
    edit(draft.peek()!.use);
    apply({ use }); // a new one is edited first, not shown in the game right away
  };
  return (
    <dialog
      ref={ref}
      class="presets"
      aria-label="Overlay Presets"
      onCancel={(e) => {
        e.preventDefault();
        if (e.target === e.currentTarget) void leave();
      }}
    >
      <header>
        <h2>Overlay Presets</h2>
        <div class="btns">
          {changed && <span class="mut">Not saved yet</span>}
          <button class="btn" onClick={() => void leave()}>
            {changed ? "Cancel" : "Close"}
          </button>
          <button class="btn p" disabled={!changed || busy.value} onClick={() => void save()}>
            Save all
          </button>
        </div>
      </header>
      <div class="pe-cols">
        <nav aria-label="Presets">
          {presets.map((p) => (
            <button key={p.id} class={`pe-one ${p.id === preset().id ? "on" : ""}`} aria-pressed={p.id === preset().id} onClick={() => edit(p.id)}>
              <b>{p.name}</b>
              <small>{p.key || "No hotkey"}</small>
              {use === p.id && <small class="pe-now">On the overlay</small>}
            </button>
          ))}
          {own < MOST_PRESETS ? (
            <button class="btn" onClick={add}>
              New preset
            </button>
          ) : (
            <small>All {MOST_PRESETS} of your own are used</small>
          )}
        </nav>
        <Picture />
        <Side />
      </div>
    </dialog>
  );
}
