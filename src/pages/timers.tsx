import { useEffect } from "preact/hooks";
import { CREWS } from "../../shared/facts.ts";
import { clockTime, stopwatchText } from "../../shared/time.ts";
import { act, api, ask, logs, want } from "../store.ts";
import { pans, toggleWatch } from "../timers.ts";
import { day } from "../ui/bits.tsx";
import { Icon } from "../ui/icons.tsx";
import { Burner, MuteButton, WatchFace, WatchForm } from "../ui/tools.tsx";

export function Timers() {
  want.logs();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat || (e.target as Element).closest("input, textarea, select, button, a, dialog, label")) return;
      e.preventDefault();
      toggleWatch();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  const free = pans.value.findIndex((p) => !p);
  const list = logs.value ?? [];
  const best = new Map<string, number>();
  for (const l of list) best.set(`${l.event}|${l.crew}`, Math.min(l.seconds, best.get(`${l.event}|${l.crew}`) ?? Infinity));
  return (
    <>
      <h1>Timers</h1>
      <div class="sh">
        <h2>Cooking</h2>
        <MuteButton />
      </div>
      <div class="stove">
        {/* What's cooking, plus the next free burner. */}
        {pans.value.map((p, k) => (p || k === free) && <Burner key={k} k={k} />)}
      </div>
      <section class="later">
        <div class="sh">
          <h2>Event Stopwatch</h2>
          <span class="mut hide-s">Press Space to Start or Stop</span>
        </div>
        <div class="stove">
          <WatchFace big />
          <WatchForm />
        </div>
      </section>
      <section class="later">
        <div class="sh">
          <h2>Saved Times</h2>
          {list.length > 0 && <span class="mut">{list.length} Saved</span>}
        </div>
        {logs.value && !list.length && <p class="mut">No Times Yet. Time an Event with the Stopwatch and Save It to Compare Later.</p>}
        {list.length > 0 && (
          <table class="log still">
            <thead>
              <tr>
                <th>Event</th>
                <th>Time</th>
                <th class="hide-s">Crew</th>
                <th class="hide-s">Notes</th>
                <th>Date</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((l) => (
                <tr key={l.id}>
                  <td>{l.event}</td>
                  <td class="num">
                    {stopwatchText(l.seconds)}
                    {best.get(`${l.event}|${l.crew}`) === l.seconds && <small class="tag">Best</small>}
                  </td>
                  <td class="hide-s">{CREWS[l.crew - 1]}</td>
                  <td class="hide-s wrap">{l.notes}</td>
                  <td title={clockTime(l.at)}>{day(l.at)}</td>
                  <td class="r">
                    <button
                      class="ib"
                      aria-label={`Delete ${l.event} Time`}
                      title="Delete"
                      onClick={async () => (await ask({ title: "Delete This Time?", text: `${l.event}, ${stopwatchText(l.seconds)}.`, yes: "Delete", danger: true })) && act(api("DELETE", `/logs/${l.id}`), "Deleted")}
                    >
                      <Icon name="bin" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
