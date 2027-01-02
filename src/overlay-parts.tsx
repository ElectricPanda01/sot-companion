/** What customizing on the overlay and the preset editor in Settings share: how blocks are laid out and dragged, and the fields. */
import { signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";
import { allKeys, type BlockId, BLOCKS, type Cross, CROSS_COLORS, CROSS_LIMITS, CROSSES, hotkeyOf, isShown, keyProblem, LIMITS, type Look, nearestSpot, type OverlayChange, type OverlaySettings, placeBlock, type Point, SHIFT, type Spot, spotOf, SPOTS, withKey } from "../shared/overlay.ts";
import { Crosshair } from "./crosshair.tsx";
import { stored } from "./store.ts";
import { Switch } from "./ui/bits.tsx";

/** Without `done` a change is only shown, while a slider is still moving. */
export type Change = (c: Partial<Look>, done?: boolean) => void;
interface Edits { look: Look; change: Change }
const nameOf = (b: BlockId) => BLOCKS.find((x) => x.id === b)!.name;

/* Layout */
type Draw = (b: BlockId, slim: boolean) => ComponentChildren;
const solid = (look: Look, b: BlockId) => `${look.own[b] ?? look.solid}%`;
/** Where text lines up: with the side of the screen it is on. */
const side = (to: Spot | Point | null) => (typeof to === "string" ? to[1] : to && to.x > 50 ? "r" : "l");

interface LayerProps { look: Look; draw: Draw; /** While customizing, empty spots show too. */ open?: boolean; picked?: string | null; onGrab?: (e: PointerEvent, b: BlockId) => void; onAim?: (e: PointerEvent) => void }
/** The crosshair and all blocks. It fills an `.over`, which has --size and --gap. */
export function Layer({ look, draw, open, picked, onGrab, onAim }: LayerProps) {
  const drag = held.value;
  const piece = (b: BlockId, shown: ComponentChildren) => (
    <div key={b} class={`piece ${drag?.block === b ? "away" : ""} ${picked === b ? "picked" : ""}`} data-block={b} style={{ "--solid": solid(look, b) }} onPointerDown={onGrab && ((e) => onGrab(e, b))}>
      {shown}
    </div>
  );
  const mode = `${look.slim ? "slim" : ""} ${open ? "open" : ""}`;
  return (
    <>
      {look.cross.on && (
        <div class={`aimed ${picked === "cross" ? "picked" : ""}`} style={{ marginLeft: `${look.cross.x}px`, marginTop: `${look.cross.y}px` }} onPointerDown={onAim}>
          <Crosshair cross={look.cross} />
        </div>
      )}
      {SPOTS.map(({ id }) => {
        const list = look.at[id].map((b) => [b, draw(b, look.slim)] as const).filter(([, shown]) => shown);
        if (!list.length && !open) return null;
        const by = look.shift[id];
        return (
          <div key={id} class={`ov at-${id[0]} at-${id[1]} ${mode} ${drag?.to === id ? "near" : ""}`} data-spot={id} style={{ "--nx": `${by?.x ?? 0}px`, "--ny": `${by?.y ?? 0}px` }}>
            {list.map(([b, shown]) => piece(b, shown))}
            {!list.length && <p class="drop">Drop a block here</p>}
          </div>
        );
      })}
      {BLOCKS.map(({ id }) => {
        const at = look.free[id];
        const shown = at && draw(id, look.slim);
        return at && shown ? (
          <div key={id} class={`ov free at-${side(at)} ${mode}`} style={{ left: `${at.x}%`, top: `${at.y}%`, "--cx": `${-at.x}%`, "--cy": `${-at.y}%` }}>
            {piece(id, shown)}
          </div>
        ) : null;
      })}
    </>
  );
}
/** The block being dragged, under the pointer. `zoom` is how large blocks are drawn. */
export function Ghost({ look, draw, zoom }: { look: Look; draw: Draw; zoom: number }) {
  const drag = held.value;
  if (!drag) return null;
  return (
    <div class={`ov ghost at-${side(drag.to)} ${look.slim ? "slim" : ""}`} style={{ left: `${drag.x / zoom}px`, top: `${drag.y / zoom}px`, "--size": zoom }}>
      <div class="piece" style={{ "--solid": solid(look, drag.block) }}>{draw(drag.block, look.slim)}</div>
    </div>
  );
}

/* Dragging */
interface Held { block: BlockId; to: Spot | Point | null; index: number; x: number; y: number }
export const held = signal<Held | null>(null);
/** Off, blocks stay exactly where they are dropped. Shift does the other one for a moment. */
export const snap = stored("overlaySnap", true);

/** Calls `move` until the pointer is let go, then `end`. */
export function follow(e: PointerEvent, move: (ev: PointerEvent) => void, end: (kept: boolean) => void) {
  e.preventDefault();
  const stop = (ev: PointerEvent) => {
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", stop);
    removeEventListener("pointercancel", stop);
    end(ev.type === "pointerup");
  };
  addEventListener("pointermove", move);
  addEventListener("pointerup", stop);
  addEventListener("pointercancel", stop);
}
const percent = (v: number, room: number) => (room > 0 ? Math.min(100, Math.max(0, (v / room) * 100)) : 0);
/** Where a box is, as a place of its own within `area`. */
const pointIn = (area: DOMRect, left: number, top: number, w: number, h: number): Point => ({ x: percent(left - area.left, area.width - w), y: percent(top - area.top, area.height - h) });

/** Drags a block within `area()`. Dropped outside of it, the block is hidden. */
export function grab(e: PointerEvent, block: BlockId, { area, look, change }: { area: () => DOMRect; look: () => Look; change: Change }) {
  if (e.button !== 0) return;
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
  // From a small chip, the block itself is larger than what was picked up.
  const [dx, dy] = [Math.min(e.clientX - box.left, 120), Math.min(e.clientY - box.top, 60)];
  const move = (ev: PointerEvent) => {
    if (!held.peek() && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return; // only a click
    const a = area();
    const [x, y] = [ev.clientX - dx, ev.clientY - dy];
    const inside = ev.clientX >= a.left && ev.clientX <= a.right && ev.clientY >= a.top && ev.clientY <= a.bottom;
    if (!inside) return void (held.value = { block, to: null, index: 0, x, y });
    if (snap.peek() === ev.shiftKey) {
      const g = document.querySelector(".ghost")?.getBoundingClientRect() ?? box;
      return void (held.value = { block, to: pointIn(a, x, y, g.width, g.height), index: 0, x, y });
    }
    const to = nearestSpot((ev.clientX - a.left) / a.width, (ev.clientY - a.top) / a.height);
    const { slim, at } = look();
    // Behind the last shown block whose middle has been passed. Blocks that show nothing keep their place.
    const before = [...document.querySelectorAll<HTMLElement>(`[data-spot="${to}"] [data-block]`)].filter((el) => {
      const b = el.getBoundingClientRect();
      return el.dataset.block !== block && (slim ? ev.clientX > b.left + b.width / 2 : ev.clientY > b.top + b.height / 2);
    });
    const last = before.at(-1)?.dataset.block as BlockId | undefined;
    held.value = { block, to, index: last ? at[to].filter((b) => b !== block).indexOf(last) + 1 : 0, x, y };
  };
  follow(e, move, (kept) => {
    const h = held.peek();
    held.value = null;
    if (h && kept) change(placeBlock(look(), block, h.to, h.index));
  });
}

/* Fields */
interface Slide { name: string; about?: string; value: number; limits: readonly [number, number]; step: number; unit: string; on: (v: number, done: boolean) => void; /** Buttons for one step at a time. */ fine?: boolean; children?: ComponentChildren }
export const Slider = ({ name, about, value, limits, step, unit, on, fine, children }: Slide) => (
  <div class="opt">
    <span>
      <b>{name}</b>
      {about && <small>{about}</small>}
      {children}
    </span>
    <span class="slide">
      {fine && (
        <button class="btn" aria-label={`${name}: less`} disabled={value <= limits[0]} onClick={() => on(Math.max(limits[0], value - step), true)}>
          −
        </button>
      )}
      <input type="range" aria-label={name} min={limits[0]} max={limits[1]} step={step} value={value} onInput={(e) => on(+e.currentTarget.value, false)} onChange={(e) => on(+e.currentTarget.value, true)} />
      {fine && (
        <button class="btn" aria-label={`${name}: more`} disabled={value >= limits[1]} onClick={() => on(Math.min(limits[1], value + step), true)}>
          +
        </button>
      )}
      <span class="num">
        {Math.round(value * 10) / 10}
        {unit}
      </span>
    </span>
  </div>
);

export const SnapSwitch = () => <Switch label="Snap to spots" about="Off, blocks stay exactly where you drop them. Hold Shift while dragging to switch for a moment" on={snap.value} onChange={(on) => (snap.value = on)} />;

/** Picks a spot, a place of its own, or nowhere. */
export function PlacePicker({ block, look, change }: Edits & { block: BlockId }) {
  const pick = (to: string) => {
    if (to !== "own") return change(placeBlock(look, block, (to || null) as Spot | null));
    // It stays where it is now, or starts in the middle.
    const el = document.querySelector(`.over [data-block="${block}"]`);
    const area = el?.closest(".over")?.getBoundingClientRect();
    const b = el?.getBoundingClientRect();
    change(placeBlock(look, block, area && b ? pointIn(area, b.left, b.top, b.width, b.height) : { x: 50, y: 30 }));
  };
  return (
    <select class="fld pickone" aria-label={`Where ${nameOf(block)} goes`} value={look.free[block] ? "own" : (spotOf(look.at, block) ?? "")} onChange={(e) => pick(e.currentTarget.value)}>
      {SPOTS.map((c) => (
        <option value={c.id}>{c.name}</option>
      ))}
      <option value="own">Manual</option>
      <option value="">Hidden</option>
    </select>
  );
}
const ACROSS = [0, 100] as const;
/** Moves a block that has a place of its own. */
export function PointFields({ block, look, change }: Edits & { block: BlockId }) {
  const at = look.free[block]!;
  const set = (p: Partial<Point>, done: boolean) => change({ free: { ...look.free, [block]: { ...at, ...p } } }, done);
  return (
    <>
      <Slider fine name={`${nameOf(block)}, across`} value={at.x} limits={ACROSS} step={0.5} unit="%" on={(x, done) => set({ x }, done)} />
      <Slider fine name={`${nameOf(block)}, down`} value={at.y} limits={ACROSS} step={0.5} unit="%" on={(y, done) => set({ y }, done)} />
    </>
  );
}
/** Moves everything in a spot together. */
export function ShiftFields({ spot, look, change }: Edits & { spot: Spot }) {
  const at = look.shift[spot] ?? { x: 0, y: 0 };
  const name = SPOTS.find((s) => s.id === spot)!.name;
  const set = (p: Partial<Point>, done = true) => change({ shift: { ...look.shift, [spot]: { ...at, ...p } } }, done);
  return (
    <>
      <Slider fine name={`${name}, sideways`} value={at.x} limits={SHIFT} step={1} unit=" px" on={(x, done) => set({ x }, done)} />
      <Slider fine name={`${name}, up or down`} value={at.y} limits={SHIFT} step={1} unit=" px" on={(y, done) => set({ y }, done)}>
        {(at.x !== 0 || at.y !== 0) && (
          <small>
            <button class="link" onClick={() => set({ x: 0, y: 0 })}>
              Back to where it was
            </button>
          </small>
        )}
      </Slider>
    </>
  );
}

const SLIDERS = [
  { id: "size", name: "Size", about: "Text and blocks together", unit: "%", step: 5 },
  { id: "solid", name: "Background opacity", about: "Lower lets more of the game show through. Text stays as it is", unit: "%", step: 5 },
  { id: "gap", name: "Distance from the edge", about: "The same on every side", unit: " px", step: 2 },
] as const;
export const LookFields = ({ look, change }: Edits) => (
  <>
    {SLIDERS.map((s) => (
      <Slider key={s.id} name={s.name} about={s.about} value={look[s.id]} limits={LIMITS[s.id]} step={s.step} unit={s.unit} on={(v, done) => change({ [s.id]: v }, done)} />
    ))}
    <Switch label="One line" about="A thin strip in each spot instead of a column" on={look.slim} onChange={(slim) => change({ slim })} />
  </>
);

/** Opacity for one block, which follows the others until it is changed. */
export function OwnOpacity({ block, name, look, change }: Edits & { block: BlockId; name: string }) {
  const follow = () => change({ own: Object.fromEntries(Object.entries(look.own).filter(([b]) => b !== block)) });
  return (
    <Slider name={name} value={look.own[block] ?? look.solid} limits={LIMITS.solid} step={5} unit="%" on={(v, done) => change({ own: { ...look.own, [block]: v } }, done)}>
      <small>
        {look.own[block] === undefined ? (
          "Follows the background opacity"
        ) : (
          <button class="link" aria-label={`Let ${nameOf(block)} follow the background opacity`} onClick={follow}>
            Follow the background opacity again
          </button>
        )}
      </small>
    </Slider>
  );
}
export const shownBlocks = (look: Look) => BLOCKS.filter((b) => isShown(look, b.id));

export function CrossFields({ look, change }: Edits) {
  const { cross } = look;
  const set = (c: Partial<Cross>, done = true) => change({ cross: { ...cross, ...c } }, done);
  return (
    <>
      <div class="styles" role="group" aria-label="Style">
        {CROSSES.map((c) => (
          <button key={c.id} class={cross.style === c.id ? "on" : ""} aria-pressed={cross.style === c.id} aria-label={c.name} title={c.name} onClick={() => set({ style: c.id })}>
            <Crosshair cross={{ ...cross, style: c.id, solid: 100 }} size={36} />
            <span>{c.name}</span>
          </button>
        ))}
      </div>
      <Slider name="Size" value={cross.size} limits={CROSS_LIMITS.size} step={2} unit=" px" on={(size, done) => set({ size }, done)} />
      <Slider name="Opacity" value={cross.solid} limits={CROSS_LIMITS.solid} step={5} unit="%" on={(solid, done) => set({ solid }, done)} />
      <Slider fine name="Left or right" value={cross.x} limits={CROSS_LIMITS.off} step={1} unit=" px" on={(x, done) => set({ x }, done)} />
      <Slider fine name="Up or down" value={cross.y} limits={CROSS_LIMITS.off} step={1} unit=" px" on={(y, done) => set({ y }, done)}>
        <small>
          {cross.x || cross.y ? (
            <button class="link" onClick={() => set({ x: 0, y: 0 })}>
              Back to the middle
            </button>
          ) : (
            "In the exact middle"
          )}
        </small>
      </Slider>
      <div class="opt">
        <span>
          <b>Color</b>
        </span>
        <span class="colors">
          {CROSS_COLORS.map((c) => (
            <button key={c.color} class={cross.color === c.color ? "on" : ""} style={{ background: c.color }} aria-label={c.name} title={c.name} aria-pressed={cross.color === c.color} onClick={() => set({ color: c.color })} />
          ))}
          <input type="color" aria-label="Another color" title="Another color" value={cross.color} onInput={(e) => set({ color: e.currentTarget.value }, false)} onChange={(e) => set({ color: e.currentTarget.value })} />
        </span>
      </div>
    </>
  );
}

/* Hotkeys */
/** The action that waits for its new keys, and why the last ones couldn't be used. */
export const waiting = signal<string | null>(null);
export const keyError = signal("");
interface KeyRow { id: string; does: string; note?: string; set: OverlaySettings; apply: (c: OverlayChange) => void; /** Called before and after the keys are pressed. */ hold?: (on: boolean) => void }
export function HotkeyRow({ id, does, note, set, apply, hold }: KeyRow) {
  const on = waiting.value === id;
  useEffect(() => {
    if (!on) return;
    const press = (e: KeyboardEvent) => {
      // Before anything else, or Esc would close the window around it.
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === "Escape") return void (waiting.value = null);
      const key = hotkeyOf(e);
      if (!key && e.key !== "Backspace") return void (/^(Control|Alt|Shift|Meta|AltGraph)/.test(e.key) || (keyError.value = "That key can't be used."));
      keyError.value = keyProblem(set, id, key);
      if (keyError.peek()) return;
      waiting.value = null;
      apply(withKey(set, id, key));
    };
    keyError.value = "";
    hold?.(true);
    addEventListener("keydown", press, true);
    return () => {
      removeEventListener("keydown", press, true);
      keyError.value = "";
      if (waiting.peek() === id) waiting.value = null;
      hold?.(false);
    };
  }, [on, set]);
  return (
    <div class="opt">
      <span>
        <b>{does}</b>
        {note && <small class="error">{note}</small>}
        {on && keyError.value && (
          <small class="error" role="alert">
            {keyError.value}
          </small>
        )}
      </span>
      <button class={`btn num hotkey ${on ? "on" : ""}`} aria-label={`Hotkey: ${does}`} onClick={() => (waiting.value = id)}>
        {on ? "Press keys" : allKeys(set).find((k) => k.id === id)?.key || "Off"}
      </button>
    </div>
  );
}
