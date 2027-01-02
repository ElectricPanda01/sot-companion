/** What the overlay program shows over the game, at /over-game. Blocks sit where the preset in use puts them. */
import { computed, signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";
import { bothSides, wonAndLost } from "../shared/battles.ts";
import { companyById, companyStanding } from "../shared/companies.ts";
import { FOODS } from "../shared/facts.ts";
import { type BlockId, BLOCKS, isShown, nextPreset, type Notice, type OverlaySettings, places, rushNotice } from "../shared/overlay.ts";
import { floorPercent, progressOf } from "../shared/progress.ts";
import { ago, clockTime, countdown, goldRushStatus, stopwatchText } from "../shared/time.ts";
import { Customize, customizing, look, pickUp, program, takeKeys } from "./overlay-edit.tsx";
import { Ghost, Layer } from "./overlay-parts.tsx";
import "./overlay.css";
import { ding, unlock } from "./sound.ts";
import { act, api, logs, needsLogin, now, offline, rushZone, saveSettings, settings, state, want } from "./store.ts";
import { cookNext, pans, takeOff, toggleWatch, watch, watchSeconds } from "./timers.ts";
import { n, signed } from "./ui/bits.tsx";
import { view } from "./ui/tools.tsx";

export const overlaid = location.pathname === "/over-game";
if (overlaid) document.documentElement.classList.add("overlay");

const MINUTE = 60_000;
/** Totals older than this during a session are worth a warning. */
const OLD = 20 * MINUTE;
const clock = (ms: number) => countdown(ms, true);

/* Notices */
const notice = signal<Notice | null>(null);
let noticeTimer = 0;
function tell(what: Notice, ms = 8000) {
  notice.value = what;
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => (notice.value = null), ms);
}
const shows = (b: BlockId) => !!look.peek() && isShown(look.peek()!, b);
if (overlaid) {
  let looked = Date.now();
  setInterval(() => {
    const at = Date.now();
    const found = shows("rush") ? rushNotice(looked, at, state.peek()?.events ?? [], rushZone.peek()) : null;
    looked = at;
    if (!found) return;
    tell(found);
    if (!settings.peek()?.mute) ding();
  }, 1000);
}

/* Keys pressed in the game */
let sure = 0;
/** Ending can't be undone, so it takes two presses. */
async function flipSession() {
  const s = state.peek()?.session;
  if (!s) {
    if (await act(api("POST", "/sessions"))) tell({ title: "Session Started", text: "Good luck out there" }, 4000);
  } else if (Date.now() - sure > 5000) {
    sure = Date.now();
    tell({ title: "End the Session?", text: "Press the same keys again" }, 5000);
  } else {
    sure = 0;
    if (await act(api("POST", `/sessions/${s.id}/end`))) tell({ title: "Session Ended", text: s.gold ? `${signed(s.gold)} gold so far` : "Its totals are on the Sessions page" }, 5000);
  }
}
if (overlaid && program) {
  unlock(); // the program allows sound without a click
  program.onMove((on) => (customizing.value = on));
  program.onKey((key) => {
    const food = FOODS[Number(key) - 1];
    if (food) void cookNext(food.id);
    else if (key === "off") takeOff();
    else if (key === "watch") void toggleWatch();
    else if (key === "session") void flipSession();
    else if (!look.peek()) return;
    else if (key === "slim") void saveSettings({ overlay: { preset: { id: look.peek()!.id, slim: !look.peek()!.slim } } });
    else if (key === "cross") void saveSettings({ overlay: { preset: { id: look.peek()!.id, cross: { ...look.peek()!.cross, on: !look.peek()!.cross.on } } } });
    else if (key === "next" || key.startsWith("use-")) {
      const { overlay } = settings.peek()!;
      const to = key === "next" ? nextPreset(overlay) : overlay.presets.find((p) => `use-${p.id}` === key);
      if (!to) return;
      if (to.id !== overlay.use) void saveSettings({ overlay: { use: to.id } });
      tell({ title: to.name, text: "Overlay switched" }, 2000);
    }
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

function Money() {
  const s = state.value?.session;
  return (
    <div class="plate money">
      {purse.value.map(([of, v, up]) => (
        <div class="pair coins" key={of}>
          <span class="num">
            <Coin of={of} />
            {n(v)}
          </span>
          <Earned v={up} />
        </div>
      ))}
      <div class={purse.value.length ? "below" : ""}>
        {s && (
          <div class="pair">
            <span class="num clock">
              <i class="dot" />
              {stopwatchText((now.value - Date.parse(s.startedAt)) / 1000)}
            </span>
            <span class="num">{pace.value}</span>
          </div>
        )}
        <SyncLine />
      </div>
    </div>
  );
}
const SlimMoney = () => (
  <>
    {purse.value.map(([of, v]) => (
      <div class="plate num" key={of}>
        <Coin of={of} />
        {n(v)}
      </div>
    ))}
    {!!state.value?.session?.gold && (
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
function Rush(slim: boolean) {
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

function Pans(slim: boolean) {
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

function Watch(slim: boolean) {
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

/** The company that needs the least for its next level. */
function Level() {
  const c = (state.value?.companies ?? []).filter((x) => companyById(x.id).levelled && x.level > 0 && !companyStanding(x).maxed).sort((a, b) => b.progress - a.progress)[0];
  if (!c) return null;
  const percent = floorPercent(c.progress, 1);
  const [is, next] = [companyStanding(c), companyStanding({ ...c, level: c.level + 1 })];
  return (
    <div class="plate">
      <div class="pair">
        <b>{companyById(c.id).name}</b>
        <b class="num">{percent}%</b>
      </div>
      <div class="zone" style={{ "--p": `${percent}%` }}>
        <u />
      </div>
      <small class="under">{next.distinction > is.distinction ? `Next is distinction ${next.distinction}` : `Next is level ${n(next.level)}`}</small>
    </div>
  );
}

const MOST_GOALS = 6;
function Goals() {
  const all = state.value?.goals ?? [];
  const list = all.length > MOST_GOALS ? [...all].sort((a, b) => Number(a.done) - Number(b.done)).slice(0, MOST_GOALS) : all;
  if (!list.length) return null;
  return (
    <div class="plate">
      {list.map((g) => (
        <div class={`tick ${g.done ? "ok" : ""}`} key={g.id}>
          <span>{g.text}</span>
        </div>
      ))}
      {all.length > list.length && <small class="under">{all.length - list.length} more</small>}
    </div>
  );
}

const MOST_UNLOCKS = 4;
function Unlocks() {
  const list = (state.value?.session?.unlocks ?? []).filter((u) => u.kind === "commendation");
  if (!list.length) return null;
  return (
    <div class="plate">
      <b>{list.length === 1 ? "1 Commendation" : `${list.length} Commendations`}</b>
      {list.slice(0, MOST_UNLOCKS).map((u) => (
        <small class="name" key={u.id}>{u.name}</small>
      ))}
      {list.length > MOST_UNLOCKS && <small class="name">{list.length - MOST_UNLOCKS} more</small>}
    </div>
  );
}

/** Battles of the running session. The game only reports them in a sync, so its age is shown too. */
function Hourglass(slim: boolean) {
  const s = state.value?.session;
  const start = settings.value?.overlay.keys.session;
  const f = s && bothSides(s.battles);
  const rate = f?.battles ? <b class="num time">{f.percent}%</b> : null;
  if (slim)
    return (
      <div class="plate">
        <b>Hourglass</b>
        {rate}
        <span class="num">{!f ? "No session" : f.battles ? wonAndLost(f) : "No battles yet"}</span>
      </div>
    );
  return (
    <div class="plate">
      <div class="pair">
        <b>Hourglass</b>
        {rate}
      </div>
      {f ? (
        <div class="pair">
          <span class="num">{f.battles ? wonAndLost(f) : "No battles yet"}</span>
          <SyncLine />
        </div>
      ) : (
        <small>Start a session to count battles{start && `: ${start}`}</small>
      )}
    </div>
  );
}

/** What a block shows right now. Null when it has nothing to show. */
const DRAW: Record<BlockId, (slim: boolean) => ComponentChildren> = {
  money: (slim) => (slim ? <SlimMoney /> : <Money />),
  rush: Rush,
  cooking: Pans,
  watch: Watch,
  event: (slim) => !slim && Event(),
  pins: (slim) => !slim && Pins(),
  level: (slim) => !slim && Level(),
  goals: (slim) => !slim && Goals(),
  unlocks: (slim) => !slim && Unlocks(),
  hourglass: Hourglass,
};
/** While customizing, a block with nothing to show still has to be there to pick up. */
const draw = (b: BlockId, slim: boolean) =>
  DRAW[b](slim) ||
  (customizing.value && (
    <div class="plate blank">
      <b>{BLOCKS.find((x) => x.id === b)!.name}</b>
      {!slim && <small>{b === "cooking" || b === "watch" ? "Shows up when you use it" : "Nothing to show right now"}</small>}
    </div>
  ));

/** The overlay used to be one column that could be dragged anywhere. It keeps the corner it was nearest to. */
function keepOldPlace({ presets: [first] }: OverlaySettings) {
  try {
    const was = JSON.parse(localStorage.getItem("overlayPlace") ?? "null");
    localStorage.removeItem("overlayPlace");
    const spot = `${was?.end === "bottom" ? "b" : "t"}${was?.side === "left" ? "l" : "r"}` as const;
    if (was && spot !== "tr" && !first.at[spot].length) void saveSettings({ overlay: { preset: { id: first.id, at: places({ ...first.at, tr: [], [spot]: first.at.tr }) } } });
  } catch {
    // blocked or damaged storage: it stays where it is
  }
}
/** Remembers the screen the overlay is on, so the preset editor can show it the same size. */
function reportScreen() {
  const on = { w: Math.round(innerWidth * devicePixelRatio), h: Math.round(innerHeight * devicePixelRatio), scale: Math.round(devicePixelRatio * 100) };
  if (JSON.stringify(on) !== JSON.stringify(settings.peek()?.overlay.screen)) void saveSettings({ overlay: { screen: on } });
}

export function Overlay() {
  want.logs();
  const out = needsLogin.value;
  useEffect(() => void (out && program?.signedOut()), [out]);
  const set = look.value;
  const all = settings.value?.overlay;
  useEffect(() => void (all && takeKeys(all)), [JSON.stringify([all?.keys, all?.presets.map((p) => [p.id, p.key])])]);
  useEffect(() => {
    if (!all) return;
    keepOldPlace(all);
    if (!program) return;
    reportScreen();
    addEventListener("resize", reportScreen);
    return () => removeEventListener("resize", reportScreen);
  }, [!!all]);
  if (out || !state.value || !set) return null;
  return (
    <div class="over" style={{ "--size": set.size / 100, "--gap": `${set.gap}px` }}>
      {customizing.value && <div class="dim" />}
      <Layer look={set} draw={draw} open={customizing.value} onGrab={pickUp} />
      <Ghost look={set} draw={draw} zoom={set.size / 100} />
      {customizing.value && <Customize />}
      {notice.value && (
        <div class="notice" role="status">
          <b>{notice.value.title}</b>
          <span>{notice.value.text}</span>
        </div>
      )}
    </div>
  );
}
