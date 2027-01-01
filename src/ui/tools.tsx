/** Cooking burners, event stopwatch and goals. Shown on their own pages and in the flyouts. */
import { useSignal } from "@preact/signals";
import { CREWS, FOODS, WORLD_EVENTS } from "../../shared/facts.ts";
import { stopwatchText } from "../../shared/time.ts";
import { act, api, now, saveSettings, settings, state } from "../store.ts";
import { cook, type Pan, pans, panView, resetWatch, takeOff, togglePan, toggleWatch, watch, watchForm, watchSeconds } from "../timers.ts";
import { Seg } from "./bits.tsx";
import { Icon } from "./icons.tsx";

export function MuteButton() {
  const mute = !!settings.value?.mute;
  return (
    <button class="btn" aria-pressed={mute} onClick={() => saveSettings({ mute: !mute })}>
      <Icon name={mute ? "mute" : "sound"} />
      {mute ? "Alerts Muted" : "Alerts On"}
    </button>
  );
}

const Foods = ({ onPick }: { onPick: (id: string) => void }) => (
  <div class="foods">
    {FOODS.map((f) => (
      <button class="btn" onClick={() => onPick(f.id)}>
        {f.name}
      </button>
    ))}
  </div>
);

function view(p: Pan) {
  const v = panView(p, now.value);
  const text =
    v.stage === "burnt" ? "Burnt"
    : v.stage === "cooked" ? `Cooked. Burns in ${stopwatchText(Math.ceil(v.left))}`
    : v.toCook === null ? `Burns in ${stopwatchText(Math.ceil(v.left))}`
    : `Cooked in ${stopwatchText(Math.ceil(v.toCook))}`;
  return { ...v, text, ready: v.food.cooked === null ? 0 : v.food.cooked / v.food.burnt };
}
const Track = ({ v, marks }: { v: ReturnType<typeof view>; marks?: boolean }) => (
  <div class="cook">
    <div class="z1" style={{ width: `${(v.ready || 1) * 100}%` }} />
    {v.ready > 0 && <div class="z2" />}
    <u style={{ left: `${(v.sec / v.food.burnt) * 100}%` }} />
    {marks && v.food.cooked !== null && <span style={{ left: `${v.ready * 100}%` }}>{stopwatchText(v.food.cooked)}</span>}
    {marks && <span class="last">{stopwatchText(v.food.burnt)}</span>}
  </div>
);

export function Burner({ k }: { k: number }) {
  const p = pans.value[k];
  if (!p)
    return (
      <div class="burner">
        <header>
          <b>Burner {k + 1}</b>
        </header>
        <p class="mut pick">Pick What's on the Stove to Start It.</p>
        <Foods onPick={(f) => cook(k, f)} />
      </div>
    );
  const v = view(p);
  return (
    <div class="burner">
      <header>
        <span>
          <b>Burner {k + 1}</b> <span class="mut">{v.food.name}</span>
        </span>
        <span class={v.stage}>{v.text}</span>
      </header>
      <div class="t">{stopwatchText(v.sec)}</div>
      <Track v={v} marks />
      <div class="btns">
        {v.stage === "burnt" ? (
          <button class="btn" onClick={() => cook(k, p.food)}>
            Cook Again
          </button>
        ) : (
          <button class="btn" onClick={() => togglePan(k)}>
            {p.since === null ? "Resume" : "Pause"}
          </button>
        )}
        <button class="btn" onClick={() => takeOff(k)}>
          {v.stage === "burnt" ? "Clear" : "Take Off"}
        </button>
      </div>
    </div>
  );
}

export function CookingFly() {
  const free = pans.value.findIndex((p) => !p);
  return (
    <>
      {pans.value.map((p, k) => {
        if (!p) return null;
        const v = view(p);
        return (
          <div class="mini">
            <div>
              <b class="num">{stopwatchText(v.sec)}</b>
              <span>
                {v.food.name}
                <br />
                <small class={v.stage}>{v.text}</small>
              </span>
              <button class="btn" onClick={() => takeOff(k)}>
                {v.stage === "burnt" ? "Clear" : "Take Off"}
              </button>
            </div>
            <Track v={v} />
          </div>
        );
      })}
      {free >= 0 && (
        <>
          <p class="mut pick">Start Burner {free + 1}</p>
          <Foods onPick={(f) => cook(free, f)} />
        </>
      )}
      <div class="btns foot">
        <MuteButton />
      </div>
    </>
  );
}

export function WatchFace({ big }: { big?: boolean }) {
  const running = watch.value.since !== null;
  return (
    <div>
      <div class={`num face ${big ? "big" : ""}`}>{stopwatchText(watchSeconds.value)}</div>
      <div class="btns">
        <button class="btn p" onClick={toggleWatch}>
          {running ? "Stop" : watchSeconds.value > 0 ? "Resume" : "Start"}
        </button>
        <button class="btn" disabled={!running && watchSeconds.value === 0} onClick={resetWatch}>
          Reset
        </button>
      </div>
    </div>
  );
}

const OTHER = "other";
export function WatchForm({ short }: { short?: boolean }) {
  const f = watchForm.value;
  const set = (patch: Partial<typeof f>) => (watchForm.value = { ...watchForm.peek(), ...patch });
  const event = f.event === OTHER ? f.other.trim() : f.event;
  const seconds = Math.floor(watchSeconds.value);
  const save = async () => {
    if (await act(api("POST", "/logs", { event, crew: f.crew, seconds, notes: f.notes }), "Time Saved")) {
      resetWatch();
      set({ notes: "" });
    }
  };
  return (
    <div class="form">
      <select class="fld" aria-label="Event" value={f.event} onChange={(e) => set({ event: e.currentTarget.value })}>
        <option value="">Choose an Event</option>
        {WORLD_EVENTS.map((g) => (
          <optgroup label={g.group}>
            {g.names.map((name) => (
              <option value={name}>{name}</option>
            ))}
          </optgroup>
        ))}
        <option value={OTHER}>Something Else</option>
      </select>
      {f.event === OTHER && <input class="fld" aria-label="Event Name" placeholder="Event Name" maxLength={120} value={f.other} onInput={(e) => set({ other: e.currentTarget.value })} />}
      <Seg label="Crew Size" value={f.crew} options={CREWS.map((label, k) => ({ value: k + 1, label: short ? label.replace(" Sloop", "") : label }))} onPick={(crew) => set({ crew })} />
      <input class="fld" aria-label="Notes" placeholder="Notes" value={f.notes} onInput={(e) => set({ notes: e.currentTarget.value })} />
      <button class="btn start" disabled={!event || seconds < 1} onClick={save}>
        Save Time
      </button>
    </div>
  );
}

export const goalCount = () => {
  const goals = state.value?.goals ?? [];
  return goals.length ? `${goals.filter((g) => g.done).length} of ${goals.length} Done` : "";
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
      {goals.map((g) => (
        <div class={`ck ${g.done ? "d" : ""}`}>
          <label>
            <input type="checkbox" checked={g.done} onChange={(e) => act(api("PATCH", `/goals/${g.id}`, { done: e.currentTarget.checked }))} />
            <span>{g.text}</span>
          </label>
          <button class="ib" aria-label={`Delete Goal: ${g.text}`} title="Delete Goal" onClick={() => act(api("DELETE", `/goals/${g.id}`))}>
            <Icon name="x" />
          </button>
        </div>
      ))}
      <form onSubmit={add}>
        <input class="fld" aria-label="Add a Goal" placeholder="Add a Goal" maxLength={300} value={text.value} onInput={(e) => (text.value = e.currentTarget.value)} />
      </form>
      {goals.some((g) => g.done) && (
        <button class="link" onClick={() => act(api("DELETE", "/goals/done"))}>
          Clear Finished Goals
        </button>
      )}
    </div>
  );
}
