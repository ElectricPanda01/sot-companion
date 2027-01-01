import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { CREWS, FOODS } from "../../shared/facts.ts";
import { clockTime, stopwatchText } from "../../shared/time.ts";
import { act, api, ask, logs, want } from "../store.ts";
import { cookNext, toggleWatch } from "../timers.ts";
import { day, Panel } from "../ui/bits.tsx";
import { Icon } from "../ui/icons.tsx";
import { Burners, Foods, MuteButton, Stopwatch } from "../ui/tools.tsx";

function Saved() {
  const only = useSignal("");
  const all = logs.value ?? [];
  const names = [...new Set(all.map((l) => l.event))].sort();
  const pick = names.includes(only.value) ? only.value : "";
  const list = pick ? all.filter((l) => l.event === pick) : all;
  const best = new Map<string, number>();
  for (const l of all) best.set(`${l.event}|${l.crew}`, Math.min(l.seconds, best.get(`${l.event}|${l.crew}`) ?? Infinity));
  return (
    <Panel
      title="Saved Times"
      side={
        names.length > 1 && (
          <select class="fld pickone" aria-label="Show times for" value={pick} onChange={(e) => (only.value = e.currentTarget.value)}>
            <option value="">All events</option>
            {names.map((v) => (
              <option value={v}>{v}</option>
            ))}
          </select>
        )
      }
    >
      {logs.value && !all.length && <p class="mut">No times yet. Time an event and save it, and the stopwatch will race you against your best.</p>}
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
                    aria-label={`Delete ${l.event} time`}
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
    </Panel>
  );
}

export function Timers() {
  want.logs();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || document.querySelector("dialog[open]")) return;
      const at = e.target as Element;
      if (at.closest("input, textarea, select")) return;
      const food = FOODS[Number(e.key) - 1];
      if (food) cookNext(food.id);
      else if (e.code === "Space" && !at.closest("button, a, label")) {
        e.preventDefault();
        toggleWatch();
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <h1>Timers</h1>
      <div class="timers">
        <Panel title="Cooking" class="kitchen" side={<MuteButton />}>
          <Foods keys />
          <Burners />
        </Panel>
        <Panel title="Event Stopwatch" side={<span class="mut hide-s">Space starts and stops it</span>}>
          <Stopwatch />
        </Panel>
        <Saved />
      </div>
    </>
  );
}
