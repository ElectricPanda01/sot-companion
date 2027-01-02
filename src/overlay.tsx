/** What the overlay program shows over the game, at /over-game. Settings decide which blocks it has. */
import { computed, signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { FOODS } from "../shared/facts.ts";
import { type BlockId, type Notice, rushNotice } from "../shared/overlay.ts";
import { progressOf } from "../shared/progress.ts";
import { ago, clockTime, countdown, goldRushStatus, stopwatchText } from "../shared/time.ts";
import "./overlay.css";
import { ding, unlock } from "./sound.ts";
import { logs, needsLogin, now, offline, rushZone, saveSettings, settings, state, stored, want } from "./store.ts";
import { cookNext, pans, takeOff, toggleWatch, watch, watchSeconds } from "./timers.ts";
import { n, signed } from "./ui/bits.tsx";
import { view } from "./ui/tools.tsx";

/** The overlay program's side, from overlay/preload.cjs. Missing when the page is open in a browser. */
interface Program { onKey: (fn: (key: string) => void) => void; onMove: (fn: (on: boolean) => void) => void; moved: () => void; signedOut: () => void }
const program = (window as { overlayProgram?: Program }).overlayProgram;

export const overlaid = location.pathname === "/over-game";
if (overlaid) document.documentElement.classList.add("overlay");

const MINUTE = 60_000;
/** Totals older than this during a session are worth a warning. */
const OLD = 20 * MINUTE;
const clock = (ms: number) => countdown(ms, true);

/* Notices */
const notice = signal<Notice | null>(null);
let noticeTimer = 0;
if (overlaid) {
  let looked = Date.now();
  setInterval(() => {
    const at = Date.now();
    const found = settings.peek()?.overlay.blocks.includes("rush") ? rushNotice(looked, at, state.peek()?.events ?? [], rushZone.peek()) : null;
    looked = at;
    if (!found) return;
    notice.value = found;
    clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => (notice.value = null), 8000);
    if (!settings.peek()?.mute) ding();
  }, 1000);
}

/* Keys pressed in the game */
const moving = signal(false);
if (overlaid && program) {
  unlock(); // the program allows sound without a click
  program.onMove((on) => (moving.value = on));
  program.onKey((key) => {
    const food = FOODS[Number(key) - 1];
    if (food) void cookNext(food.id);
    else if (key === "off") takeOff();
    else if (key === "watch") void toggleWatch();
    else if (key === "slim" && settings.peek()) void saveSettings({ overlay: { slim: !settings.peek()!.overlay.slim } });
  });
}

/* Blocks */
const purse = computed(() => {
  const p = state.value?.profile;
  const s = state.value?.session;
  return p ? ([["gold", p.gold, s?.gold], ["doubloons", p.doubloons, s?.doubloons], ["ancient-coins", p.ancientCoins, s?.ancientCoins]] as const) : [];
});
const Coin = ({ of }: { of: string }) => <img alt={of === "ancient-coins" ? "Ancient coins" : of === "gold" ? "Gold" : "Doubloons"} src={`/currency/${of}.svg`} />;
const Earned = ({ v }: { v?: number }) => (v ? <span class="up num">{signed(v)}</span> : null);

function SyncLine() {
  const p = state.value?.profile;
  const old = !!p && !!state.value?.session && now.value - Date.parse(p.syncedAt) > OLD;
  return <small class={offline.value || old ? "warn" : ""}>{offline.value ? "Can't reach the companion" : p ? `Synced ${ago(p.syncedAt, now.value)}` : "No pirate synced yet"}</small>;
}

/** Gold per hour, once there is enough of a session to say. */
const pace = computed(() => {
  const s = state.value?.session;
  const ms = s ? now.value - Date.parse(s.startedAt) : 0;
  return s && s.gold > 0 && ms > 5 * MINUTE ? `${n(Math.round((s.gold / ms) * 3600))}K an hour` : "";
});

function Money({ has }: { has: (b: BlockId) => boolean }) {
  const s = state.value?.session;
  if (!has("money") && !has("session")) return null;
  return (
    <div class="plate">
      {has("money") &&
        purse.value.map(([of, v, up]) => (
          <div class="pair coins">
            <span class="num">
              <Coin of={of} />
              {n(v)}
            </span>
            {has("session") && <Earned v={up} />}
          </div>
        ))}
      <div class={has("money") && purse.value.length ? "below" : ""}>
        {has("session") && s && (
          <div class="pair">
            <span class="num">
              <i class="dot" />
              {stopwatchText((now.value - Date.parse(s.startedAt)) / 1000)}
            </span>
            <span class="num">{pace.value}</span>
          </div>
        )}
        {has("session") && !has("money") && !!s?.gold && (
          <div class="pair">
            <span>Gold earned</span>
            <Earned v={s.gold} />
          </div>
        )}
        <SyncLine />
      </div>
    </div>
  );
}

const rush = computed(() => {
  const g = goldRushStatus(now.value, state.value?.events ?? []);
  const at = (t: number) => clockTime(t, rushZone.value);
  return {
    class: g.active ? "on" : g.next && !g.suspendedBy && g.ms <= 10 * MINUTE ? "soon" : "",
    time: g.next ? clock(g.ms) : "",
    left: `${(g.ms / 36_000).toFixed(2)}%`,
    text: g.suspendedBy ? `Off during ${g.suspendedBy}` : !g.next ? "None coming up" : g.active ? `1.5x until ${at(g.next.end)}` : `Starts at ${at(g.next.start)}`,
  };
});
function Rush({ slim }: { slim?: boolean }) {
  const r = rush.value;
  return (
    <div class={`plate goldrush ${r.class}`} style={{ "--p": r.left }}>
      {r.class === "on" && <i class="fill" />}
      <div class="pair">
        <b>Gold Rush</b>
        <b class="num time">{r.time}</b>
      </div>
      {!slim && <small>{r.text}</small>}
    </div>
  );
}

function Pans({ slim }: { slim?: boolean }) {
  const list = pans.value.flatMap((p, k) => (p ? [{ p, k, v: view(p) }] : []));
  if (!list.length) return null;
  const rows = list.map(({ p, k, v }) => {
    const held = p.since === null && v.stage !== "burnt";
    const late = !held && (v.stage === "burnt" || ((v.stage === "cooked" || v.toCook === null) && v.left <= 15));
    return { k, v, class: late ? "late" : v.stage === "cooked" ? "serve" : "", say: held ? "Paused" : v.say, time: v.stage === "burnt" ? "" : stopwatchText(v.next).replace(/^0/, "") };
  });
  if (slim)
    return (
      <>
        {rows.map((r) => (
          <div class={`plate pan ${r.class}`} key={r.k}>
            <b>{r.v.food.name}</b>
            <b class="num time">{r.time || "Burnt"}</b>
          </div>
        ))}
      </>
    );
  return (
    <div class="plate">
      {rows.map((r) => (
        <div class={`pan ${r.class}`} key={r.k}>
          <div class="pair">
            <b>{r.v.food.name}</b>
            <span class="say">
              <small>{r.say}</small> <b class="num time">{r.time}</b>
            </span>
          </div>
          <div class="zone" style={{ "--z": `${(1 - r.v.ready) * 100}%`, "--p": `${r.v.at * 100}%` }}>
            <i />
            <u />
          </div>
        </div>
      ))}
    </div>
  );
}

function Watch({ slim }: { slim?: boolean }) {
  const { event, crew, since } = watch.value;
  const sec = Math.floor(watchSeconds.value);
  if (since === null && sec === 0) return null;
  const time = <b class="num time">{stopwatchText(sec)}</b>;
  if (slim) return <div class="plate">{time}</div>;
  const runs = (logs.value ?? []).filter((l) => l.event === event && l.crew === crew);
  const best = runs.length ? Math.min(...runs.map((l) => l.seconds)) : 0;
  return (
    <div class="plate">
      <div class="pair">
        <b>{event || "Stopwatch"}</b>
        {time}
      </div>
      <small>{since === null ? "Stopped" : !best ? "Running" : sec > best ? `${stopwatchText(sec - best)} over your best` : `${stopwatchText(best - sec)} left to beat your best`}</small>
    </div>
  );
}

function Event() {
  const list = (state.value?.events ?? []).filter((e) => Date.parse(e.end) > now.value);
  const live = list.filter((e) => Date.parse(e.start) <= now.value).sort((a, b) => Date.parse(a.end) - Date.parse(b.end) || Date.parse(b.start) - Date.parse(a.start))[0];
  const e = live ?? list.sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
  if (!e) return null;
  const at = Date.parse(live ? e.end : e.start);
  return (
    <div class="plate">
      <div class="pair">
        <b>{e.title}</b>
        <b class="num">{countdown(at - now.value)}</b>
      </div>
      <small>
        {live ? "Ends" : "Starts"} {new Date(at).toLocaleString(undefined, { weekday: "long", hour: "numeric", minute: "2-digit" })}
      </small>
    </div>
  );
}

function Pins() {
  const list = (state.value?.pins ?? [])
    .map((i) => ({ i, p: progressOf(i) }))
    .filter((x) => x.p.countable)
    .sort((a, b) => b.p.percent - a.p.percent)
    .slice(0, 2);
  if (!list.length) return null;
  return (
    <div class="plate">
      {list.map(({ i, p }) => (
        <div class="aim" key={i.id}>
          <div class="pair">
            <span>{i.name}</span>
            <b class="num">{p.text}</b>
          </div>
          <div class="zone" style={{ "--p": `${p.percent}%` }}>
            <u />
          </div>
        </div>
      ))}
    </div>
  );
}

const Slim = ({ has }: { has: (b: BlockId) => boolean }) => (
  <>
    {has("money") &&
      purse.value.map(([of, v]) => (
        <div class="plate num">
          <Coin of={of} />
          {n(v)}
        </div>
      ))}
    {has("session") && !!state.value?.session?.gold && (
      <div class="plate">
        <Earned v={state.value.session.gold} />
      </div>
    )}
    {offline.value && (
      <div class="plate">
        <SyncLine />
      </div>
    )}
  </>
);

/* Place */
/** Measured from the nearest corner, so the overlay grows away from the edge of the screen. */
interface Place { side: "left" | "right"; end: "top" | "bottom"; x: number; y: number }
const place = stored<Place>("overlayPlace", { side: "right", end: "top", x: 20, y: 20 });

function Frame({ slim, children }: { slim: boolean; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  const grip = useRef<{ x: number; y: number } | null>(null);
  const p = place.value;
  const drag = (e: PointerEvent) => {
    if (!grip.current) return;
    const { width, height } = ref.current!.getBoundingClientRect();
    const left = Math.min(innerWidth - width, Math.max(0, e.clientX - grip.current.x));
    const top = Math.min(innerHeight - height, Math.max(0, e.clientY - grip.current.y));
    const right = innerWidth - width - left;
    const bottom = innerHeight - height - top;
    place.value = { side: left <= right ? "left" : "right", end: top <= bottom ? "top" : "bottom", x: Math.min(left, right), y: Math.min(top, bottom) };
  };
  return (
    <div
      ref={ref}
      class={`ov ${slim ? "slim" : ""} ${moving.value ? "moving" : ""}`}
      style={{ [p.side]: `min(${p.x}px, 100vw - 268px)`, [p.end]: `min(${p.y}px, 100vh - 60px)` }}
      onPointerDown={(e) => {
        if (!moving.value) return;
        const box = ref.current!.getBoundingClientRect();
        grip.current = { x: e.clientX - box.left, y: e.clientY - box.top };
        ref.current!.setPointerCapture(e.pointerId);
      }}
      onPointerMove={drag}
      onPointerUp={() => (grip.current = null)}
    >
      {children}
    </div>
  );
}

export function Overlay() {
  want.logs();
  const out = needsLogin.value;
  useEffect(() => void (out && program?.signedOut()), [out]);
  const set = settings.value?.overlay;
  if (out || !state.value || !set) return null;
  const has = (b: BlockId) => set.blocks.includes(b);
  const { slim } = set;
  return (
    <>
      <Frame slim={slim}>
        {slim ? <Slim has={has} /> : <Money has={has} />}
        {has("rush") && <Rush slim={slim} />}
        {has("cooking") && <Pans slim={slim} />}
        {has("watch") && <Watch slim={slim} />}
        {has("event") && !slim && <Event />}
        {has("pins") && !slim && <Pins />}
      </Frame>
      {moving.value && (
        <div class="mover">
          <p>Drag the overlay where you want it.</p>
          <button class="btn p" onClick={() => program?.moved()}>
            Done
          </button>
        </div>
      )}
      {notice.value && (
        <div class="notice" role="status">
          <b>{notice.value.title}</b>
          <span>{notice.value.text}</span>
        </div>
      )}
    </>
  );
}
