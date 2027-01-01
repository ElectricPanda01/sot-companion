import { useSignal } from "@preact/signals";
import type { ComponentType } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { companyById, companyStanding } from "../../shared/companies.ts";
import { type Block, BLOCKS, type BlockId, blockInfo, changeBlock, COLUMNS, DEFAULT_LAYOUT, movePhone, nudge, type PhoneBlock, phoneFromDesktop, setHidden } from "../../shared/layout.ts";
import { progressOf } from "../../shared/progress.ts";
import { countdown, goldRushStatus, goldRushWindows, ledgerReset } from "../../shared/time.ts";
import type { Allegiance } from "../../shared/types.ts";
import { act, api, ask, editing, now, phone, saveSettings, settings, state } from "../store.ts";
import { About, AutoText, Bar, companyColor, Emblem, ItemBar, n, Panel } from "../ui/bits.tsx";
import { EventRows } from "../ui/flyouts.tsx";
import { Icon } from "../ui/icons.tsx";
import { goalCount, Goals } from "../ui/tools.tsx";

const HOUR = 3_600_000;
const ROMAN = ["", "I", "II", "III", "IV", "V"];
const NoProfile = () => <p class="mut">Sync Your Pirate to Fill This In. The Round Arrows in the Header Start It.</p>;

function Companies() {
  const all = state.value!.companies.filter((c) => !companyById(c.id).hourglass);
  if (!all.length) return <NoProfile />;
  // Finished companies go last, so what's still being worked on comes first.
  const ranked = all.map((c) => ({ c, s: companyStanding(c) })).sort((a, b) => Number(a.s.maxed) - Number(b.s.maxed));
  return (
    <div class="ranks">
      {ranked.map(({ c, s }) => (
        <div class={`rank r-${c.id} ${s.maxed ? "maxed" : ""}`} style={{ "--c": companyColor(c.id) }} title={c.rank}>
          <div class="badge">
            <img alt="" src={`/emblems/rank/${c.id}.png`} />
            {s.distinction > 0 && <b aria-label={`Distinction ${s.distinction}`}>{ROMAN[s.distinction]}</b>}
          </div>
          <strong>{companyById(c.id).name}</strong>
          <em>{s.maxed ? "Max" : `Level ${s.level}`}</em>
          {!s.maxed && <Bar parts={[(s.level - 1 + c.progress) / s.of]} color={companyColor(c.id)} />}
        </div>
      ))}
    </div>
  );
}

const won = (wins: number, battles: number) => (battles ? Math.floor((wins / battles) * 100) : 0);
function Hourglass() {
  const h = state.value!.profile?.hourglass;
  if (!h) return <NoProfile />;
  const side = (id: string, a: Allegiance) => (
    <div>
      <Emblem id={id} />
      <b>Level {n(a.level)}</b>
      <small title={`${n(a.shipsSunk)} Ships Sunk, Best Streak ${a.bestStreak}`}>
        {won(a.wins, a.battles)}% Won, {n(a.wins)} of {n(a.battles)}
      </small>
      <Bar parts={[a.progress]} color={companyColor(id)} />
    </div>
  );
  return (
    <div class="duel">
      {side("servants-of-the-flame", h.servants)}
      {side("guardians-of-fortune", h.guardians)}
    </div>
  );
}
function HourglassSide() {
  const h = state.value!.profile?.hourglass;
  return h ? <span class="mut">{won(h.servants.wins + h.guardians.wins, h.servants.battles + h.guardians.battles)}% Won Overall</span> : null;
}

function Pinned() {
  const pins = state.value!.pins;
  if (!pins.length)
    return (
      <p class="mut">
        Nothing Pinned Yet. Open a <a href="#/commendations">Commendation</a> and Pin It to Follow It Here.
      </p>
    );
  return (
    <div class="pins">
      {pins.map((i) => {
        const v = progressOf(i);
        return (
          <a class="pin" href={`#/commendations/${encodeURIComponent(i.id)}`}>
            <Emblem id={i.company} />
            <b>{i.name}</b>
            <span class="n num">
              {v.text}
              {v.countable && i.kind === "commendation" && <small>{v.percent}%</small>}
            </span>
            <About item={i} />
            <ItemBar item={i} />
          </a>
        );
      })}
    </div>
  );
}

/** Twelve hours on a ruler, starting an hour ago. Gold Rush is the one gold hour. */
function Strip() {
  const hours = 12;
  const from = Math.floor(now.value / HOUR) * HOUR - HOUR;
  const to = from + hours * HOUR;
  const at = (t: number) => ((Math.min(to, Math.max(from, t)) - from) / (to - from)) * 100;
  const events = state.value!.events;
  const shown = events.filter((e) => Date.parse(e.end) > now.value && Date.parse(e.start) < to);
  const box = (s: number, e: number) => ({ left: `${at(s)}%`, width: `${at(e) - at(s)}%` });
  return (
    <div class="strip">
      <div class="hrs">
        {[0, 3, 6, 9].map((k) => (
          <span class={k ? "" : "a"} style={{ left: `${(k / hours) * 100}%` }}>
            {new Date(from + k * HOUR).toLocaleTimeString([], { hour: "numeric" })}
          </span>
        ))}
      </div>
      <div class="neat">
        {Array.from({ length: hours }, () => (
          <i />
        ))}
        {goldRushWindows(from, to, events)
          .filter((w) => !w.suspendedBy)
          .map((w) => (
            <u style={box(w.start, w.end)} title="Gold Rush" />
          ))}
      </div>
      <div class="lanes">
        {shown.map((e) => {
          const s = Date.parse(e.start);
          const left = at(Math.max(s, now.value));
          return (
            <div class="lane" title={e.title}>
              <div class={`ev ${s > now.value ? "soon" : ""}`} style={box(s, Date.parse(e.end))} />
              <span class="lb" style={100 - left < 25 ? { right: `${100 - left}%` } : { left: `${left}%` }}>
                {e.title}
              </span>
            </div>
          );
        })}
      </div>
      <div class="now" style={{ left: `${at(now.value)}%` }} />
    </div>
  );
}
const Events = () => (
  <>
    <Strip />
    <EventRows limit={4} />
  </>
);
function RushSide() {
  const g = goldRushStatus(now.value, state.value!.events);
  if (!g.next) return null;
  return (
    <span class="rush mut" title={g.suspendedBy ? `Gold Rush Is Off During ${g.suspendedBy}` : undefined}>
      <i />
      <span class="lbl">Gold Rush {g.active ? "Ends in" : "in"}</span> {countdown(g.ms)}
    </span>
  );
}

const Notes = () => <AutoText label="Notes" placeholder="Anything Worth Remembering" value={state.value!.notes} save={(text) => act(api("PUT", "/notes", { text }))} />;

const VIEWS: Record<BlockId, { Body: ComponentType; Side?: ComponentType }> = {
  companies: { Body: Companies, Side: () => <span class="mut">{ledgerReset(new Date(now.value)).text}</span> },
  hourglass: { Body: Hourglass, Side: HourglassSide },
  pinned: { Body: Pinned, Side: () => <span class="mut">{`${n(state.value!.totals.done)} of ${n(state.value!.totals.total)} Done`}</span> },
  events: { Body: Events, Side: RushSide },
  goals: { Body: Goals, Side: () => <span class="mut">{goalCount()}</span> },
  notes: { Body: Notes },
};
function BlockView({ id }: { id: BlockId }) {
  const { Body, Side } = VIEWS[id];
  return (
    <Panel title={blockInfo(id).title} class={`b-${id}`} side={Side && <Side />}>
      <Body />
    </Panel>
  );
}

const ROW = 28; // 12px row plus 16px gap, as in app.css
const GAP = 16;
const save = (desktop: Block[]) => saveSettings({ layout: { desktop } });

function DesktopGrid() {
  const grid = useRef<HTMLDivElement>(null);
  const draft = useSignal<Block[] | null>(null);
  const active = useSignal<BlockId | null>(null);
  const edit = editing.value;
  const blocks = draft.value ?? settings.value!.layout.desktop;
  const hidden = blocks.filter((b) => b.hidden);
  const shown = blocks.filter((b) => !b.hidden).sort((a, b) => a.y - b.y || a.x - b.x);

  const drag = (e: PointerEvent, b: Block, size: boolean) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const start = blocks;
    const column = (grid.current!.clientWidth + GAP) / COLUMNS;
    const origin = { x: e.pageX, y: e.pageY };
    const stop = new AbortController();
    const end = (keep: boolean) => {
      stop.abort();
      active.value = null;
      const next = draft.value;
      if (keep && next) void save(next);
      draft.value = null;
    };
    active.value = b.id;
    const on = { signal: stop.signal };
    addEventListener(
      "pointermove",
      (m) => {
        const dx = Math.round((m.pageX - origin.x) / column);
        const dy = Math.round((m.pageY - origin.y) / ROW);
        draft.value = changeBlock(start, b.id, size ? { w: b.w + dx, h: b.h + dy } : { x: b.x + dx, y: b.y + dy });
      },
      on,
    );
    addEventListener("pointerup", () => end(true), on);
    addEventListener("pointercancel", () => end(false), on);
    addEventListener("keydown", (k) => k.key === "Escape" && (k.stopPropagation(), end(false)), { ...on, capture: true });
  };
  const keys = (e: KeyboardEvent, b: Block, size: boolean) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault();
    void save(size ? changeBlock(blocks, b.id, { w: b.w + step[0], h: b.h + step[1] }) : nudge(blocks, b.id, step[0], step[1]));
  };
  useEffect(() => {
    if (!edit) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("dialog[open]") && (editing.value = false);
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [edit]);

  return (
    <>
      {edit && (
        <div class="editbar">
          <p>Drag a Block to Move It, or Pull Its Corner to Resize It. With a Keyboard, Select a Handle and Use the Arrow Keys.</p>
          {hidden.map((b) => (
            <button class="btn" onClick={() => save(setHidden(blocks, b.id, false))}>
              <Icon name="plus" />
              {blockInfo(b.id).title}
            </button>
          ))}
          <button class="btn" onClick={async () => (await ask({ title: "Reset the Desktop Layout?", text: "Every Block Goes Back to Its Original Place and Size. Your Phone Layout Stays as It Is.", yes: "Reset Layout" })) && save(DEFAULT_LAYOUT.desktop)}>
            Reset Layout
          </button>
          <button class="btn p" onClick={() => (editing.value = false)}>
            Done
          </button>
        </div>
      )}
      <div ref={grid} class={`bento ${edit ? "edit" : ""}`}>
        {shown.map((b) => (
          <div key={b.id} class={`cell ${active.value === b.id ? "drag" : ""}`} style={{ gridColumn: `${b.x + 1} / span ${b.w}`, gridRow: `${b.y + 1} / span ${b.h}` }}>
            <div class="hold" inert={edit}>
              <BlockView id={b.id} />
            </div>
            {edit && (
              <>
                <button class="move" aria-label={`Move ${blockInfo(b.id).title}`} title="Drag to Move" onPointerDown={(e) => drag(e, b, false)} onKeyDown={(e) => keys(e, b, false)} />
                <button class="hidebtn" aria-label={`Hide ${blockInfo(b.id).title}`} title="Hide" onClick={() => save(setHidden(blocks, b.id, true))}>
                  <Icon name="hide" />
                </button>
                <button class="size" aria-label={`Resize ${blockInfo(b.id).title}`} title="Drag to Resize" onPointerDown={(e) => drag(e, b, true)} onKeyDown={(e) => keys(e, b, true)} />
              </>
            )}
          </div>
        ))}
      </div>
      {!shown.length && !edit && (
        <p class="mut">
          Every Block Is Hidden.{" "}
          <button class="link" onClick={() => (editing.value = true)}>
            Edit Layout
          </button>
        </p>
      )}
    </>
  );
}

const PHONE_ROW = 60;
function PhoneStack() {
  const draft = useSignal<PhoneBlock[] | null>(null);
  const active = useSignal<BlockId | null>(null);
  const blocks = draft.value ?? settings.value!.layout.phone;
  const savePhone = (b: PhoneBlock[]) => saveSettings({ layout: { phone: b } });
  if (!editing.value)
    return (
      <div class="stack">
        {blocks.map((b) => !b.hidden && <BlockView key={b.id} id={b.id} />)}
        <button class="btn" onClick={() => ((editing.value = true), scrollTo(0, 0))}>
          <Icon name="layout" />
          Edit Layout
        </button>
      </div>
    );

  const drag = (e: PointerEvent, id: BlockId, from: number) => {
    e.preventDefault();
    const start = blocks;
    const y = e.pageY;
    const stop = new AbortController();
    const end = (keep: boolean) => {
      stop.abort();
      active.value = null;
      if (keep && draft.value) void savePhone(draft.value);
      draft.value = null;
    };
    active.value = id;
    addEventListener("pointermove", (m) => (draft.value = movePhone(start, id, from + Math.round((m.pageY - y) / PHONE_ROW))), { signal: stop.signal });
    addEventListener("pointerup", () => end(true), { signal: stop.signal });
    addEventListener("pointercancel", () => end(false), { signal: stop.signal });
  };
  const sync = async () => {
    const ok = await ask({ title: "Sync With Desktop?", text: "This Phone Layout Is Replaced by the Order and Hidden Blocks of Your Desktop Layout. The Desktop Stays as It Is.", yes: "Sync" });
    if (ok) await savePhone(phoneFromDesktop(settings.value!.layout.desktop));
  };
  return (
    <div class="order">
      <p class="mut">Drag Blocks Into the Order You Want on This Phone, or Use the Arrows. Your Desktop Layout Stays as It Is.</p>
      <ul>
        {blocks.map((b, k) => (
          <li key={b.id} class={`${active.value === b.id ? "drag" : ""} ${b.hidden ? "off" : ""}`}>
            <button class="ib grip" aria-label={`Drag ${blockInfo(b.id).title}`} onPointerDown={(e) => drag(e, b.id, k)}>
              <Icon name="grip" />
            </button>
            <b>{blockInfo(b.id).title}</b>
            <button class="ib" aria-label={`Move ${blockInfo(b.id).title} Up`} disabled={k === 0} onClick={() => savePhone(movePhone(blocks, b.id, k - 1))}>
              <Icon name="up" />
            </button>
            <button class="ib" aria-label={`Move ${blockInfo(b.id).title} Down`} disabled={k === BLOCKS.length - 1} onClick={() => savePhone(movePhone(blocks, b.id, k + 1))}>
              <Icon name="down" />
            </button>
            <button class="btn" onClick={() => savePhone(blocks.map((v) => (v.id === b.id ? { ...v, hidden: !v.hidden } : v)))}>
              {b.hidden ? "Show" : "Hide"}
            </button>
          </li>
        ))}
      </ul>
      <div class="btns">
        <button class="btn p" onClick={() => (editing.value = false)}>
          Done
        </button>
        <button class="btn" onClick={sync}>
          <Icon name="sync" />
          Sync With Desktop
        </button>
      </div>
    </div>
  );
}

export function Dashboard() {
  useEffect(() => () => void (editing.value = false), []);
  return phone.value ? <PhoneStack /> : <DesktopGrid />;
}
