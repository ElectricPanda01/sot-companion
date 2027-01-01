/** Cooking burners, event stopwatch and goals. Shown on their own pages and in the flyouts. */
import { useSignal } from "@preact/signals";
import { CREWS, FOODS, WORLD_EVENTS } from "../../shared/facts.ts";
import { stopwatchText } from "../../shared/time.ts";
import { act, api, logs, now, saveSettings, settings, state, want } from "../store.ts";
import { cookNext, freeBurner, type Pan, pans, panView, recook, resetWatch, takeOff, togglePan, toggleWatch, watch, watchForm, watchSeconds } from "../timers.ts";
import { Seg } from "./bits.tsx";
import { Icon } from "./icons.tsx";

export function MuteButton() {
  const mute = !!settings.value?.mute;
  return (
    <button class="btn" aria-pressed={mute} onClick={() => saveSettings({ mute: !mute })}>
      <Icon name={mute ? "mute" : "sound"} />
      {mute ? "Alerts muted" : "Alerts on"}
    </button>
  );
}

const brief = (seconds: number) => stopwatchText(seconds).replace(/^0/, "");
/** One press puts the food on the next free burner. */
export function Foods({ keys }: { keys?: boolean }) {
  const full = freeBurner.value < 0;
  return (
    <div class="foods">
      {FOODS.map((f, k) => (
        <button disabled={full} title={full ? "Every burner is in use" : `Start ${f.name}`} onClick={() => cookNext(f.id)}>
          <b>{f.name}</b>
          <small>{f.cooked === null ? `Burns at ${brief(f.burnt)}` : `${brief(f.cooked)} to ${brief(f.burnt)}`}</small>
          {keys && <kbd class="hide-s">{k + 1}</kbd>}
        </button>
      ))}
    </div>
  );
}

function view(p: Pan) {
  const v = panView(p, now.value);
  const burning = v.stage === "cooked" || v.toCook === null;
  return {
    ...v,
    /** What to do about it, and how long until that changes. */
    say: v.stage === "burnt" ? "Burnt" : v.stage === "cooked" ? "Take it off" : burning ? "Burns in" : "Cooked in",
    next: v.stage === "burnt" ? 0 : Math.ceil(burning ? v.left : v.toCook!),
    ready: v.food.cooked === null ? 1 : v.food.cooked / v.food.burnt,
    at: v.sec / v.food.burnt,
  };
}

/** A dial from raw at the top, through the green part where the food is cooked, to burnt. */
const Dial = ({ v }: { v: ReturnType<typeof view> }) => (
  <svg class="dial" viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="52" pathLength="100" class="track" />
    {v.ready < 1 && <circle cx="60" cy="60" r="52" pathLength="100" class="ready" stroke-dasharray={`${(1 - v.ready) * 100} 100`} stroke-dashoffset={-v.ready * 100} />}
    <circle cx="60" cy="60" r="52" pathLength="100" class="done" stroke-dasharray={`${v.at * 100} 100`} />
  </svg>
);

const PanButtons = ({ k, p, v }: { k: number; p: Pan; v: ReturnType<typeof view> }) => (
  <div class="btns">
    {v.stage !== "burnt" && (
      <button class="btn square" aria-label={p.since === null ? "Resume" : "Pause"} title={p.since === null ? "Resume" : "Pause"} onClick={() => togglePan(k)}>
        <Icon name={p.since === null ? "play" : "pause"} />
      </button>
    )}
    <button class="btn square" aria-label="Start again" title={`Start another ${v.food.name}`} onClick={() => recook(k)}>
      <Icon name="redo" />
    </button>
    <button class={`btn ${v.stage === "cooked" ? "p" : ""}`} onClick={() => takeOff(k)}>
      {v.stage === "burnt" ? "Clear" : "Take off"}
    </button>
  </div>
);

export function Burners({ small }: { small?: boolean }) {
  const shown = pans.value.map((p, k) => ({ p, k })).filter((b) => b.p || !small);
  if (!shown.length) return <p class="mut pick">Nothing is cooking. Pick a food to start it.</p>;
  return (
    <div class={`burners ${small ? "small" : ""}`}>
      {shown.map(({ p, k }) => {
        if (!p)
          return (
            <div key={k} class="burner idle">
              <div class="face">
                <svg class="dial" viewBox="0 0 120 120" aria-hidden="true">
                  <circle cx="60" cy="60" r="52" class="track" />
                </svg>
                <span>
                  <Icon name="fire" />
                </span>
              </div>
              <b>Burner {k + 1}</b>
              <small>Free</small>
            </div>
          );
        const v = view(p);
        return (
          <div key={k} class={`burner ${v.stage} ${p.since === null && v.stage !== "burnt" ? "held" : ""}`}>
            <div class="face">
              <Dial v={v} />
              <span>
                <b class="num">{v.stage === "burnt" ? <Icon name="x" /> : stopwatchText(v.next)}</b>
              </span>
            </div>
            <b>{v.food.name}</b>
            <small>{p.since === null && v.stage !== "burnt" ? "Paused" : v.say}</small>
            <PanButtons k={k} p={p} v={v} />
          </div>
        );
      })}
    </div>
  );
}

export const CookingFly = () => (
  <>
    <Foods />
    <Burners small />
    <div class="btns foot">
      <MuteButton />
    </div>
  </>
);

const OTHER = "other";
/** Pick an event, time it, and see how it compares with the best run by the same crew size. */
export function Stopwatch({ short }: { short?: boolean }) {
  want.logs();
  const f = watchForm.value;
  const set = (patch: Partial<typeof f>) => (watchForm.value = { ...watchForm.peek(), ...patch });
  const event = f.event === OTHER ? f.other.trim() : f.event;
  const running = watch.value.since !== null;
  const seconds = Math.floor(watchSeconds.value);
  const runs = (logs.value ?? []).filter((l) => l.event === event && l.crew === f.crew);
  const best = runs.length ? Math.min(...runs.map((l) => l.seconds)) : 0;
  const over = best > 0 && seconds > best;
  const save = async () => {
    if (watch.peek().since !== null) toggleWatch();
    if (await act(api("POST", "/logs", { event, crew: f.crew, seconds: Math.floor(watchSeconds.peek()), notes: f.notes }), best && seconds < best ? "Saved. That's your new best" : "Time saved")) {
      resetWatch();
      set({ notes: "" });
    }
  };
  return (
    <div class="form watch">
      <select class="fld" aria-label="Event" value={f.event} onChange={(e) => set({ event: e.currentTarget.value })}>
        <option value="">Choose an event</option>
        {WORLD_EVENTS.map((g) => (
          <optgroup label={g.group}>
            {g.names.map((name) => (
              <option value={name}>{name}</option>
            ))}
          </optgroup>
        ))}
        <option value={OTHER}>Something else</option>
      </select>
      {f.event === OTHER && <input class="fld" aria-label="Event name" placeholder="Event name" maxLength={120} value={f.other} onInput={(e) => set({ other: e.currentTarget.value })} />}
      <Seg label="Crew size" value={f.crew} options={CREWS.map((label, k) => ({ value: k + 1, label: short ? label.replace(" Sloop", "") : label }))} onPick={(crew) => set({ crew })} />
      <div class="clock">
        <b class={`num ${running ? "run" : ""}`}>{stopwatchText(watchSeconds.value)}</b>
        <div class="btns">
          <button class={`btn ${running ? "" : "p"}`} onClick={toggleWatch}>
            <Icon name={running ? "pause" : "play"} />
            {running ? "Stop" : seconds > 0 ? "Resume" : "Start"}
          </button>
          <button class="btn square" aria-label="Reset" title="Reset" disabled={!running && seconds === 0} onClick={resetWatch}>
            <Icon name="redo" />
          </button>
        </div>
      </div>
      {event && (
        <div class={`race ${over ? "over" : ""}`}>
          <i style={{ "--p": `${best ? Math.min(100, (seconds / best) * 100) : 0}%` }} />
          <span class="mut">
            {!best ? "No saved time for this crew size yet" : `Best ${stopwatchText(best)} from ${runs.length} ${runs.length === 1 ? "run" : "runs"}`}
            {best > 0 && seconds > 0 && <b>{over ? `${stopwatchText(seconds - best)} over` : `${stopwatchText(best - seconds)} left to beat it`}</b>}
          </span>
        </div>
      )}
      <div class="inline">
        <input class="fld" aria-label="Notes" placeholder="Notes" value={f.notes} onInput={(e) => set({ notes: e.currentTarget.value })} />
        <button class="btn" disabled={!event || seconds < 1} title={event ? "" : "Choose an event first"} onClick={save}>
          Save time
        </button>
      </div>
    </div>
  );
}

export const goalCount = () => {
  const goals = state.value?.goals ?? [];
  return goals.length ? `${goals.filter((g) => g.done).length} of ${goals.length} done` : "";
};
export function Goals() {
  const text = useSignal("");
  const goals = state.value?.goals ?? [];
  const add = async (e: Event) => {
    e.preventDefault();
    if (text.value.trim() && (await act(api("POST", "/goals", { text: text.value })))) text.value = "";
  };
  return (
    <div class="goals">
      <form onSubmit={add}>
        <input class="fld" aria-label="Add a goal" placeholder="Add a goal" maxLength={300} value={text.value} onInput={(e) => (text.value = e.currentTarget.value)} />
        <button class="btn square" aria-label="Add goal" title="Add goal" disabled={!text.value.trim()}>
          <Icon name="plus" />
        </button>
      </form>
      {goals.map((g) => (
        <div class={`ck ${g.done ? "d" : ""}`}>
          <label>
            <input type="checkbox" checked={g.done} onChange={(e) => act(api("PATCH", `/goals/${g.id}`, { done: e.currentTarget.checked }))} />
            <span>{g.text}</span>
          </label>
          <button class="ib" aria-label={`Delete goal: ${g.text}`} title="Delete goal" onClick={() => act(api("DELETE", `/goals/${g.id}`))}>
            <Icon name="x" />
          </button>
        </div>
      ))}
      {goals.some((g) => g.done) && (
        <button class="link" onClick={() => act(api("DELETE", "/goals/done"))}>
          Clear finished goals
        </button>
      )}
    </div>
  );
}
