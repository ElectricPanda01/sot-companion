/** What each quick access button opens. */
import { useSignal } from "@preact/signals";
import type { ComponentType } from "preact";
import { EMISSARY, FAST_TRAVEL, GOLD_RUSH, LINKS, pickLoadout } from "../../shared/facts.ts";
import { clockTime, countdown, goldRushStatus, goldRushWindows } from "../../shared/time.ts";
import { type FlyId, fly, now, rushZone, state } from "../store.ts";
import { day, Out } from "./bits.tsx";
import { Pennant } from "./crests.tsx";
import type { IconName } from "./icons.tsx";
import { endSession, SessionBody, startSession } from "./session.tsx";
import { CookingFly, Goals, Stopwatch } from "./tools.tsx";

const More = ({ page, children }: { page: string; children: string }) => (
  <a class="link foot" href={`#/${page}`} onClick={() => (fly.value = null)}>
    {children}
  </a>
);

function SessionFly() {
  const s = state.value?.session;
  if (!s)
    return (
      <>
        <p class="mut pick">Start a session to track the gold, levels and commendations you earn while you play.</p>
        <button class="btn p" onClick={startSession}>
          Start session
        </button>
        <More page="sessions">Past sessions</More>
      </>
    );
  return (
    <>
      <SessionBody s={s} short />
      <div class="btns foot">
        <button class="btn p" onClick={() => endSession(s)}>
          End session
        </button>
        <a class="btn" href={`#/sessions/${s.id}`} onClick={() => (fly.value = null)}>
          Full details
        </a>
      </div>
    </>
  );
}

export function EventRows({ limit = 5 }: { limit?: number }) {
  const events = (state.value?.events ?? []).filter((e) => Date.parse(e.end) > now.value);
  const live = events.filter((e) => Date.parse(e.start) <= now.value);
  const next = events.filter((e) => Date.parse(e.start) > now.value).slice(0, Math.max(1, limit - live.length));
  if (!events.length) return <p class="mut">No events listed.</p>;
  return (
    <ul class="evs">
      {[...live, ...next].map((e) => {
        const start = Date.parse(e.start);
        const end = Date.parse(e.end);
        const on = start <= now.value;
        return (
          <li key={e.id} class={on ? "live" : ""}>
            <a href={`#/calendar/${encodeURIComponent(e.id)}`} onClick={() => (fly.value = null)}>
              <span class="date1" aria-hidden="true">
                <small>{day(on ? end : start).split(" ")[0]}</small>
                <b class="num">{new Date(on ? end : start).getDate()}</b>
              </span>
              <span class="what">
                <b>{e.title}</b>
                <small>
                  {on ? "Ends in" : "Starts in"} <b class="num">{countdown((on ? end : start) - now.value)}</b>
                </small>
              </span>
              {on && <i style={{ "--p": `${((now.value - start) / (end - start)) * 100}%` }} />}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** Today's remaining and tomorrow's Gold Rush hours, in the time zone chosen in Settings. */
export function GoldRushLine() {
  const events = state.value?.events ?? [];
  const g = goldRushStatus(now.value, events);
  const zone = rushZone.value;
  const next = goldRushWindows(now.value, now.value + 21 * 86_400_000, events).filter((w) => !w.suspendedBy).slice(0, 2);
  return (
    <p>
      <b>{g.active ? `Ends in ${countdown(g.ms)}` : g.next ? `Starts in ${countdown(g.ms)}` : "None coming up"}</b>
      <br />
      <span class="mut">
        {g.suspendedBy ? `Off during ${g.suspendedBy}` : `${GOLD_RUSH.multiplier}x gold and reputation for one hour, at ${next.map((w) => clockTime(w.start, zone)).join(" and ")}${next[0] && next[0].start - now.value > 86_400_000 ? `, Next on ${day(next[0].start)}` : ""}`}
      </span>
    </p>
  );
}

const CalendarFly = () => (
  <>
    <EventRows limit={6} />
    <h3>Gold Rush</h3>
    <GoldRushLine />
    <More page="calendar">Full calendar</More>
  </>
);

export function Loadout() {
  const pick = useSignal<[string, string] | null>(null);
  return (
    <div class="loadout">
      {pick.value && (
        <p>
          <b>{pick.value[0]}</b> and <b>{pick.value[1]}</b>
        </p>
      )}
      <button class="btn" onClick={() => (pick.value = pickLoadout())}>
        {pick.value ? "Pick again" : "Pick my weapons"}
      </button>
    </div>
  );
}

/** What treasure is worth at each emissary grade, next to the pennant that grade flies. */
export const Grades = () => (
  <ol class="grades">
    {EMISSARY.map((v, k) => (
      <li aria-label={`Grade ${k + 1}: ${v} times the value`}>
        <span>Grade {k + 1}</span>
        <Pennant grade={k + 1} />
        <b class="num">{v}x</b>
      </li>
    ))}
  </ol>
);

const InfoFly = () => (
  <>
    <h3>Tall Tale Fast Travel</h3>
    <ul class="lst">
      {FAST_TRAVEL.map((f) => (
        <li>
          <span>{f.region}</span>
          <span class="mut">{f.tale}</span>
        </li>
      ))}
    </ul>
    <h3>Emissary Value</h3>
    <Grades />
    <h3>Random Weapons</h3>
    <Loadout />
    <h3>Links</h3>
    <div class="links">
      {LINKS.map((l) => (
        <Out class="link" href={l.url}>
          {l.name}
        </Out>
      ))}
    </div>
    <More page="handbook">Open the Handbook</More>
  </>
);

export const FLYOUTS: Record<FlyId, { title: string; icon: IconName; Body: ComponentType }> = {
  cooking: { title: "Cooking", icon: "fire", Body: CookingFly },
  watch: {
    title: "Stopwatch",
    icon: "watch",
    Body: () => (
      <>
        <Stopwatch short />
        <More page="timers">Saved times</More>
      </>
    ),
  },
  sessions: { title: "Session", icon: "sessions", Body: SessionFly },
  goals: { title: "Goals", icon: "goal", Body: Goals },
  calendar: { title: "Calendar", icon: "calendar", Body: CalendarFly },
  info: { title: "Quick Info", icon: "info", Body: InfoFly },
};
