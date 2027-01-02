/** A list put in order by dragging a row by its handle, or with the arrows. */
import { useSignal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { moveItem } from "../../shared/layout.ts";
import { Icon } from "./icons.tsx";

const ROW = 60; // 52px row plus 8px below it, as in app.css

export function SortList<T extends { id: string }>({ items, name, save, off, mark, extra }: { items: T[]; name: (i: T) => string; save: (items: T[]) => unknown; off?: (i: T) => boolean; mark?: (i: T) => ComponentChildren; extra?: (i: T) => ComponentChildren }) {
  const draft = useSignal<T[] | null>(null);
  const active = useSignal("");
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const list = draft.value ?? items;

  const drag = (e: PointerEvent, id: string, from: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const start = list;
    const y = e.pageY;
    const c = (stop.current = new AbortController());
    const end = (keep: boolean) => {
      c.abort();
      active.value = "";
      if (keep && draft.value) void save(draft.value);
      draft.value = null;
    };
    active.value = id;
    addEventListener("pointermove", (m) => (draft.value = moveItem(start, id, from + Math.round((m.pageY - y) / ROW))), { signal: c.signal });
    addEventListener("pointerup", () => end(true), { signal: c.signal });
    addEventListener("pointercancel", () => end(false), { signal: c.signal });
    addEventListener("keydown", (k) => k.key === "Escape" && (k.preventDefault(), k.stopPropagation(), end(false)), { signal: c.signal, capture: true });
  };

  return (
    <ul class="order">
      {list.map((i, k) => (
        <li key={i.id} class={`${active.value === i.id ? "drag" : ""} ${off?.(i) ? "off" : ""}`}>
          <button class="ib grip" aria-label={`Drag ${name(i)}`} title="Drag to reorder" onPointerDown={(e) => drag(e, i.id, k)}>
            <Icon name="grip" />
          </button>
          {mark?.(i)}
          <b>{name(i)}</b>
          <button class="ib" aria-label={`Move ${name(i)} up`} disabled={k === 0} onClick={() => save(moveItem(list, i.id, k - 1))}>
            <Icon name="up" />
          </button>
          <button class="ib" aria-label={`Move ${name(i)} down`} disabled={k === list.length - 1} onClick={() => save(moveItem(list, i.id, k + 1))}>
            <Icon name="down" />
          </button>
          {extra?.(i)}
        </li>
      ))}
    </ul>
  );
}
