/** Small pieces used all over the app. */
import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { companyById } from "../../shared/companies.ts";
import { gradeSegments, progressOf } from "../../shared/progress.ts";
import type { Item } from "../../shared/types.ts";
import { Icon } from "./icons.tsx";

export const n = (v: number) => v.toLocaleString("en-US");
export const signed = (v: number) => `${v > 0 ? "+" : ""}${n(v)}`;
export const day = (t: string | number, long = false) => new Date(t).toLocaleDateString("en-US", long ? { weekday: "long", month: "long", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" });

export function Emblem({ id, size }: { id: string; size?: number }) {
  const style = size ? { width: `${size}px`, height: `${size}px` } : undefined;
  return <img class="em" style={style} alt="" src={`/emblems/${id === "everything" ? "everything.svg" : companyById(id).emblem}`} />;
}

/** Which company something belongs to, as a small badge. */
export const CompanyTag = ({ id }: { id: string }) => (
  <span class="co" style={{ "--c": companyColor(id) }}>
    <Emblem id={id} size={16} />
    {companyById(id).name}
  </span>
);

/** `parts` are 0–1 each; `widths` sets how wide each part is compared with the others. */
export function Bar({ parts, widths, color, label }: { parts: number[]; widths?: number[]; color: string; label?: string }) {
  return (
    <div class={`bar ${parts.length === 1 ? "one" : ""}`} style={{ "--c": color }} role={label ? "img" : undefined} aria-label={label}>
      {parts.map((p, k) => (
        <span class="seg" style={{ flex: `${widths?.[k] ?? 1} 1 0` }}>
          <i style={{ "--p": `${(p * 100).toFixed(1)}%` }} />
        </span>
      ))}
    </div>
  );
}
export const companyColor = (id: string) => `var(--c-${id})`;

export function ItemBar({ item }: { item: Item }) {
  const steps = item.needs.map((need, k) => ({ grade: k + 1, need, unit: "" }));
  const widths = item.needs.length === item.maxGrade ? item.needs.map((v, k) => Math.max(1, v - (item.needs[k - 1] ?? 0))) : undefined;
  return <Bar parts={gradeSegments(item, steps)} widths={widths} color={companyColor(item.company)} label={`${progressOf(item).percent}% Done`} />;
}

/** The game's own description, plus the next target when more grades follow it. */
export const About = ({ item }: { item: Item }) => (
  <p>
    {item.description}
    {item.threshold > 0 && item.threshold < item.target && !item.completed && <span class="next"> Next grade at {n(item.threshold)}.</span>}
  </p>
);

export function Panel({ title, side, children, class: cls = "" }: { title: string; side?: ComponentChildren; children: ComponentChildren; class?: string }) {
  return (
    <section class={`panel ${cls}`}>
      <header>
        <h2>{title}</h2>
        {side}
      </header>
      <div class="in">{children}</div>
    </section>
  );
}

export function Seg<T extends string | number>({ value, options, onPick, label }: { value: T; options: { value: T; label: string }[]; onPick: (v: T) => void; label: string }) {
  return (
    <div class="seggy" role="group" aria-label={label}>
      {options.map((o) => (
        <button type="button" aria-pressed={o.value === value} class={o.value === value ? "on" : ""} onClick={() => onPick(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** It shows what `on` says, so a change that fails goes back by itself. */
export const Switch = ({ on, onChange, label, about, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; about?: string; disabled?: boolean }) => (
  <label class={`switch ${disabled ? "off" : ""}`}>
    <span>
      <b>{label}</b>
      {about && <small>{about}</small>}
    </span>
    <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.currentTarget.checked)} />
  </label>
);

/** A native dialog: focus stays inside, Escape and a click outside close it. */
export function Dialog({ title, onClose, children, wide, side }: { title: string; onClose: () => void; children: ComponentChildren; wide?: boolean; side?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      class={`${wide ? "wide" : ""} ${side ? "side" : ""}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (e.target === e.currentTarget) onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div class="sheet">
        <header>
          <h2>{title}</h2>
          <button class="ib" aria-label="Close" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** A text box that saves itself shortly after typing stops, and when it is left. */
export function AutoText({ value, save, label, placeholder, rows = 4 }: { value: string; save: (v: string) => unknown; label: string; placeholder?: string; rows?: number }) {
  const [text, setText] = useState(value);
  const dirty = useRef<string | null>(null);
  const timer = useRef(0);
  const saver = useRef(save);
  saver.current = save;
  const flush = () => {
    clearTimeout(timer.current);
    if (dirty.current !== null) void saver.current(dirty.current);
    dirty.current = null;
  };
  // Text saved elsewhere shows up here, unless something is being typed.
  useEffect(() => {
    if (dirty.current === null) setText(value);
  }, [value]);
  useEffect(() => flush, []);
  return (
    <textarea
      class="fld"
      aria-label={label}
      placeholder={placeholder}
      rows={rows}
      value={text}
      onInput={(e) => {
        setText((dirty.current = e.currentTarget.value));
        clearTimeout(timer.current);
        timer.current = window.setTimeout(flush, 800);
      }}
      onBlur={flush}
    />
  );
}

export const Empty = ({ children }: { children: ComponentChildren }) => <div class="empty">{children}</div>;
export const Out = ({ href, children, class: cls = "btn" }: { href: string; children: ComponentChildren; class?: string }) => (
  <a class={cls} href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);
