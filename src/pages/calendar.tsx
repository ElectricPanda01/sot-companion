import { useSignal } from "@preact/signals";
import { monthWeeks } from "../../shared/month.ts";
import { ago, clockTime, countdown } from "../../shared/time.ts";
import type { CalendarEvent } from "../../shared/types.ts";
import { act, api, go, now, phone, route, state } from "../store.ts";
import { day, Dialog, Empty, Out, Panel } from "../ui/bits.tsx";
import { GoldRushLine } from "../ui/flyouts.tsx";
import { Icon } from "../ui/icons.tsx";

const stamp = (iso: string) => iso.replace(/[-:]|\.\d{3}/g, "");
const googleLink = (e: CalendarEvent) =>
  `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${stamp(e.start)}/${stamp(e.end)}`, details: e.link })}`;
const when = (t: string) => `${new Date(t).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}, ${clockTime(t)}`;

function EventDetail({ e }: { e: CalendarEvent }) {
  const s = Date.parse(e.start);
  const end = Date.parse(e.end);
  const t = now.value;
  return (
    <Dialog title={e.title} side onClose={() => go("calendar")}>
      <div class="event">
        {e.image && <img src={e.image} alt="" onError={(x) => x.currentTarget.remove()} />}
        <p>
          <b>{t < s ? `Starts in ${countdown(s - t)}` : t < end ? `Ends in ${countdown(end - t)}` : "Finished"}</b>
          <br />
          <span class="mut">
            {when(e.start)} to {when(e.end)}
          </span>
        </p>
        {e.description && <p class="body">{e.description}</p>}
        <div class="btns foot">
          <Out href={e.link}>Open event page</Out>
          <Out href={googleLink(e)}>Add to Google Calendar</Out>
        </div>
      </div>
    </Dialog>
  );
}

export function Calendar() {
  const today = new Date(now.value);
  const shown = useSignal({ y: today.getFullYear(), m: today.getMonth() });
  const { y, m } = shown.value;
  const events = state.value?.events ?? [];
  const source = state.value?.sources.find((s) => s.name === "calendar");
  const move = (by: number) => {
    const d = new Date(y, m + by, 1);
    shown.value = { y: d.getFullYear(), m: d.getMonth() };
  };
  const from = new Date(y, m, 1).getTime();
  const to = new Date(y, m + 1, 1).getTime();
  const month = events.filter((e) => Date.parse(e.end) > from && Date.parse(e.start) < to);
  const weeks = monthWeeks(y, m, events.map((e) => ({ id: e.id, start: Date.parse(e.start), end: Date.parse(e.end) })));
  const title = (id: string) => events.find((e) => e.id === id)!.title;
  const live = (id: string) => events.some((e) => e.id === id && Date.parse(e.start) <= now.value && Date.parse(e.end) > now.value);
  const chosen = events.find((e) => e.id === route.value.arg);
  return (
    <>
      <div class="head">
        <h1>Calendar</h1>
        <span class="mut">{source?.lastSuccess ? `Updated ${ago(source.lastSuccess, now.value)}` : (source?.lastError ?? "Not downloaded yet")}</span>
        <button class="btn" disabled={source?.running} onClick={() => act(api("POST", "/refresh/calendar"), "Updating the calendar")}>
          {source?.running ? "Updating" : "Update now"}
        </button>
      </div>
      <Panel
        title={new Date(y, m, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" })}
        class="flush"
        side={
          <div class="btns steps3">
            <button class="btn square" aria-label="Previous month" title="Previous month" onClick={() => move(-1)}>
              <Icon name="left" />
            </button>
            <button class="btn" onClick={() => (shown.value = { y: today.getFullYear(), m: today.getMonth() })}>
              Today
            </button>
            <button class="btn square" aria-label="Next month" title="Next month" onClick={() => move(1)}>
              <Icon name="right" />
            </button>
          </div>
        }
      >
        {!phone.value && (
          <div class="month">
            <div class="wd">
              {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d) => (
                <span>{d}</span>
              ))}
            </div>
            {weeks.map((w) => (
              <div class="week" style={{ "--lanes": Math.max(2, w.lanes) }}>
                {w.days.map((d) => (
                  <div class={`date ${d.getMonth() === m ? "" : "far"} ${d.toDateString() === today.toDateString() ? "today" : ""}`}>
                    <span class="num">{d.getDate()}</span>
                  </div>
                ))}
                {w.bars.map((b) => (
                  <a
                    href={`#/calendar/${encodeURIComponent(b.id)}`}
                    title={title(b.id)}
                    class={`${live(b.id) ? "live" : ""} ${b.opens ? "opens" : ""} ${b.closes ? "closes" : ""}`}
                    style={{ left: `calc(${(b.from / 7) * 100}% + 3px)`, width: `calc(${((b.to - b.from + 1) / 7) * 100}% - 6px)`, top: `${34 + b.lane * 29}px` }}
                  >
                    {title(b.id)}
                  </a>
                ))}
              </div>
            ))}
          </div>
        )}
        {phone.value &&
          (month.length ? (
            <ul class="agenda">
              {month.map((e) => (
                <li class={live(e.id) ? "live" : ""}>
                  <a href={`#/calendar/${encodeURIComponent(e.id)}`}>
                    <b>{e.title}</b>
                    <span class="mut">
                      {day(e.start)} to {day(e.end)}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>
              <p>No events listed this month.</p>
            </Empty>
          ))}
      </Panel>
      <Panel title="Gold Rush" class="after">
        <GoldRushLine />
      </Panel>
      {chosen && <EventDetail key={chosen.id} e={chosen} />}
    </>
  );
}
