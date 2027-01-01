import { useSignal } from "@preact/signals";
import type { ComponentType } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { companyById, companyStanding } from "../../shared/companies.ts";
import { type Block, BLOCKS, type BlockId, blockInfo, changeBlock, COLUMNS, DEFAULT_LAYOUT, movePhone, nudge, type PhoneBlock, phoneFromDesktop, setHidden } from "../../shared/layout.ts";
import { countdown, goldRushStatus, goldRushWindows, ledgerReset } from "../../shared/time.ts";
import type { Allegiance } from "../../shared/types.ts";
import { act, api, ask, editing, now, phone, saveSettings, settings, state } from "../store.ts";
import { AutoText, companyColor, n, Panel } from "../ui/bits.tsx";
import { CompanyCrest } from "../ui/crests.tsx";
import { EventRows } from "../ui/flyouts.tsx";
import { Icon } from "../ui/icons.tsx";
import { Pinned } from "../ui/pins.tsx";
import { goalCount, Goals } from "../ui/tools.tsx";

const HOUR = 3_600_000;
const NoProfile = () => <p class="mut">Sync your pirate to fill this in. The round arrows in the header start it.</p>;

function Companies() {
  const all = state.value!.companies.filter((c) => !companyById(c.id).hourglass);
  if (!all.length) return <NoProfile />;
  // Finished companies go last, so what's still being worked on comes first.
  const ranked = all.map((c) => ({ c, s: companyStanding(c) })).sort((a, b) => Number(a.s.maxed) - Number(b.s.maxed));
  return (
    <div class="ranks">
      {ranked.map(({ c, s }) => (
        <div class="rank" style={{ "--c": companyColor(c.id) }} title={c.rank}>
          <CompanyCrest id={c.id} level={s.level} distinction={s.distinction} progress={c.progress} maxed={s.maxed} />
          <strong>{companyById(c.id).name}</strong>
          <small>{s.maxed ? "Finished" : `${Math.floor(c.progress * 100)}% to level ${s.level === s.of ? "1" : s.level + 1}`}</small>
        </div>
      ))}
    </div>
  );
}

const won = (wins: number, battles: number) => (battles ? Math.floor((wins / battles) * 100) : 0);
function Hourglass() {
  const h = state.value!.profile?.hourglass;
  if (!h) return <NoProfile />;
  const side = (id: string, name: string, a: Allegiance) => (
    <div class="rank" style={{ "--c": companyColor(id) }} title={`${companyById(id).name}: ${n(a.shipsSunk)} ships sunk, best streak ${a.bestStreak}`}>
      <CompanyCrest id={id} level={a.level} distinction={0} progress={a.progress} maxed={a.level >= 1000} />
      <strong>{name}</strong>
      <small>
        {n(a.wins)} of {n(a.battles)} won
      </small>
    </div>
  );
  return (
    <div class="duel">
      {side("servants-of-the-flame", "Servants", h.servants)}
      {side("guardians-of-fortune", "Guardians", h.guardians)}
    </div>
  );
}
function HourglassSide() {
  const h = state.value!.profile?.hourglass;
  return h ? <span class="mut">{won(h.servants.wins + h.guardians.wins, h.servants.battles + h.guardians.battles)}% won</span> : null;
}

/** How much of every commendation is finished. */
function DoneMeter() {
  const { done, total } = state.value!.totals;
  if (!total) return null;
  const p = Math.floor((done / total) * 100);
  return (
    <a class="meter" href="#/commendations" title={`${n(total - done)} commendations left`}>
      <span>
        <b class="num">{n(done)}</b> of {n(total)} done
      </span>
      <b class="num">{p}%</b>
    </a>
  );
}

/** The Gold Rush hours of the next half day on a ruler. Left out when there are none, such as while an event has them switched off. */
function Strip() {
  const hours = 12;
  const from = Math.floor(now.value / HOUR) * HOUR - HOUR;
  const to = from + hours * HOUR;
  const at = (t: number) => ((Math.min(to, Math.max(from, t)) - from) / (to - from)) * 100;
  const events = state.value!.events;
  const rushes = goldRushWindows(from, to, events).filter((w) => !w.suspendedBy && w.end > now.value);
  if (!rushes.length) return null;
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
        {rushes.map((w) => (
          <u style={box(w.start, w.end)} title="Gold Rush" />
        ))}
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
    <span class="rush mut" title={g.suspendedBy ? `Gold Rush is off during ${g.suspendedBy}` : undefined}>
      <i />
      <span class="lbl">Gold Rush {g.active ? "ends in" : "in"}</span> <b>{countdown(g.ms)}</b>
    </span>
  );
}

const Notes = () => <AutoText label="Notes" placeholder="Anything worth remembering" value={state.value!.notes} save={(text) => act(api("PUT", "/notes", { text }))} />;

const LedgerSide = () => (
  <span class="mut">
    Ledgers close <b class="chip">{ledgerReset(new Date(now.value)).when}</b>
  </span>
);

const VIEWS: Record<BlockId, { Body: ComponentType; Side?: ComponentType }> = {
  companies: { Body: Companies, Side: LedgerSide },
  hourglass: { Body: Hourglass, Side: HourglassSide },
  pinned: { Body: Pinned, Side: DoneMeter },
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
          <p>Drag a block to move it, or pull its corner to resize it. With a keyboard, select a handle and use the arrow keys.</p>
          {hidden.map((b) => (
            <button class="btn" onClick={() => save(setHidden(blocks, b.id, false))}>
              <Icon name="plus" />
              {blockInfo(b.id).title}
            </button>
          ))}
          <button class="btn" onClick={async () => (await ask({ title: "Reset the Desktop Layout?", text: "Every block goes back to its original place and size. Your phone layout stays as it is.", yes: "Reset layout" })) && save(DEFAULT_LAYOUT.desktop)}>
            Reset layout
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
                <button class="move" aria-label={`Move ${blockInfo(b.id).title}`} title="Drag to move" onPointerDown={(e) => drag(e, b, false)} onKeyDown={(e) => keys(e, b, false)} />
                <button class="hidebtn" aria-label={`Hide ${blockInfo(b.id).title}`} title="Hide" onClick={() => save(setHidden(blocks, b.id, true))}>
                  <Icon name="hide" />
                </button>
                <button class="size" aria-label={`Resize ${blockInfo(b.id).title}`} title="Drag to resize" onPointerDown={(e) => drag(e, b, true)} onKeyDown={(e) => keys(e, b, true)} />
              </>
            )}
          </div>
        ))}
      </div>
      {!shown.length && !edit && (
        <p class="mut">
          Every block is hidden.{" "}
          <button class="link" onClick={() => (editing.value = true)}>
            Edit layout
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
          Edit layout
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
    const ok = await ask({ title: "Sync With Desktop?", text: "This phone layout is replaced by the order and hidden blocks of your desktop layout. The desktop stays as it is.", yes: "Sync" });
    if (ok) await savePhone(phoneFromDesktop(settings.value!.layout.desktop));
  };
  return (
    <div class="order">
      <p class="mut">Drag blocks into the order you want on this phone, or use the arrows. Your desktop layout stays as it is.</p>
      <ul>
        {blocks.map((b, k) => (
          <li key={b.id} class={`${active.value === b.id ? "drag" : ""} ${b.hidden ? "off" : ""}`}>
            <button class="ib grip" aria-label={`Drag ${blockInfo(b.id).title}`} onPointerDown={(e) => drag(e, b.id, k)}>
              <Icon name="grip" />
            </button>
            <b>{blockInfo(b.id).title}</b>
            <button class="ib" aria-label={`Move ${blockInfo(b.id).title} up`} disabled={k === 0} onClick={() => savePhone(movePhone(blocks, b.id, k - 1))}>
              <Icon name="up" />
            </button>
            <button class="ib" aria-label={`Move ${blockInfo(b.id).title} down`} disabled={k === BLOCKS.length - 1} onClick={() => savePhone(movePhone(blocks, b.id, k + 1))}>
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
          Sync with desktop
        </button>
      </div>
    </div>
  );
}

export function Dashboard() {
  useEffect(() => () => void (editing.value = false), []);
  return phone.value ? <PhoneStack /> : <DesktopGrid />;
}
