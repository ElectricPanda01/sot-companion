/** Pinned commendations on the Dashboard. Drag a row, or use the arrow keys on its handle, to put them in any order. */
import { useSignal } from "@preact/signals";
import { useEffect, useRef } from "preact/hooks";
import { progressOf } from "../../shared/progress.ts";
import type { Item } from "../../shared/types.ts";
import { orderPins, route, state } from "../store.ts";
import { About, CompanyTag, companyColor, Dialog, ItemBar } from "./bits.tsx";
import { Detail } from "./detail.tsx";
import { Icon } from "./icons.tsx";

const moved = (list: Item[], id: string, to: number) => {
  const out = list.filter((i) => i.id !== id);
  out.splice(Math.min(out.length, Math.max(0, to)), 0, list.find((i) => i.id === id)!);
  return out;
};

export function Pinned() {
  const draft = useSignal<Item[] | null>(null);
  const active = useSignal("");
  const open = useSignal<Item | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const page = route.value.page;
  useEffect(() => () => void (open.value = null), [page]);
  const pins = draft.value ?? state.value!.pins;
  if (!pins.length)
    return (
      <p class="mut">
        Nothing pinned yet. Use the pin next to any <a href="#/commendations">commendation</a> to follow it here.
      </p>
    );

  const drag = (e: PointerEvent, id: string) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const start = pins;
    // Places are measured once, from the top of the list, so rows changing places don't move the targets.
    const top = () => box.current!.getBoundingClientRect();
    const o = top();
    const places = [...box.current!.children].map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2 - o.left, y: r.top + r.height / 2 - o.top };
    });
    const stop = new AbortController();
    const end = (keep: boolean) => {
      stop.abort();
      active.value = "";
      if (keep && draft.value) void orderPins(draft.value);
      draft.value = null;
    };
    active.value = id;
    const on = { signal: stop.signal };
    addEventListener(
      "pointermove",
      (m) => {
        const t = top();
        const far = places.map((p) => Math.hypot((p.x - (m.clientX - t.left)) / 3, p.y - (m.clientY - t.top)));
        draft.value = moved(start, id, far.indexOf(Math.min(...far)));
        box.current?.querySelector(".drag")?.scrollIntoView({ block: "nearest" });
      },
      on,
    );
    addEventListener("pointerup", () => end(true), on);
    addEventListener("pointercancel", () => end(false), on);
    addEventListener("keydown", (k) => k.key === "Escape" && (k.stopPropagation(), end(false)), { ...on, capture: true });
  };
  const keys = (e: KeyboardEvent, id: string, at: number) => {
    const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const handle = e.currentTarget as HTMLElement;
    void orderPins(moved(pins, id, at + step));
    requestAnimationFrame(() => handle.focus());
  };

  return (
    <>
      <div class="pins" ref={box}>
        {pins.map((i, k) => {
          const v = progressOf(i);
          return (
            <div key={i.id} class={`pin ${active.value === i.id ? "drag" : ""}`} style={{ "--c": companyColor(i.company) }}>
              <button class="ib grip" aria-label={`Move ${i.name}`} title="Drag to reorder" onPointerDown={(e) => drag(e, i.id)} onKeyDown={(e) => keys(e, i.id, k)}>
                <Icon name="grip" />
              </button>
              <div class="tx">
                <button class="cover" aria-haspopup="dialog" onClick={() => (open.value = i)}>
                  {i.name}
                </button>
                <CompanyTag id={i.company} />
              </div>
              <span class="n num">
                {v.text}
                {v.countable && i.kind === "commendation" && <small>{v.percent}%</small>}
              </span>
              <About item={i} />
              <ItemBar item={i} />
            </div>
          );
        })}
      </div>
      {open.value && (
        <Dialog title={open.value.name} onClose={() => (open.value = null)}>
          <Detail id={open.value.id} popup />
        </Dialog>
      )}
    </>
  );
}
