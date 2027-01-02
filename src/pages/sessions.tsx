import { useSignal } from "@preact/signals";
import { bothSides, wonAndLost } from "../../shared/battles.ts";
import { companyById } from "../../shared/companies.ts";
import { duration } from "../../shared/time.ts";
import type { Session } from "../../shared/types.ts";
import { act, api, ask, go, route, sessions, state, stored, want } from "../store.ts";
import { day, Dialog, Emblem, Empty, n, Panel, signed, Switch } from "../ui/bits.tsx";
import { endSession, FixTime, SessionBody, ShareDialog, startSession } from "../ui/session.tsx";
import { HelperLine, SyncSettings } from "./sync.tsx";

/** A session this long was almost certainly left running by mistake. */
const TOO_LONG = 24 * 60;
const counted = (s: Session) => !s.excluded && s.minutes < TOO_LONG && s.minutes >= 1;
const rate = (s: Session) => (s.minutes >= 1 ? s.gold / (s.minutes / 60) : 0);
const short = (v: number) => (Math.abs(v) >= 1000 ? `${n(Math.round(v / 1000))}k` : n(Math.round(v)));

function Average({ list }: { list: Session[] }) {
  const fair = list.filter(counted);
  if (!fair.length)
    return (
      <Panel title="Your Average" class="avg">
        <p class="mut">What you earn in an hour shows up here after your first session.</p>
      </Panel>
    );
  const gold = fair.reduce((a, s) => a + s.gold, 0);
  const minutes = fair.reduce((a, s) => a + s.minutes, 0);
  const out = list.length - fair.length;
  return (
    <Panel
      title="Your Average"
      class="avg"
      side={
        <span class="mut">
          {fair.length} {fair.length === 1 ? "session" : "sessions"}
          {out > 0 && `, ${out} left out`}
        </span>
      }
    >
      <p class="big">{n(Math.round(gold / (minutes / 60)))} gold an hour</p>
      <div class="facts">
        <div>
          <b class="num">{n(Math.round(gold / fair.length))}</b>
          <span>Gold a session</span>
        </div>
        <div>
          <b class="num">{duration(minutes / fair.length)}</b>
          <span>Time played</span>
        </div>
      </div>
    </Panel>
  );
}

const order = stored("sessionOrder", "new");
/** What puts a session at the top. The best rate is labeled in every order. */
const FIRST: Record<string, string> = { new: "Newest", gold: "Most gold" };
/** One past session. The line along its bottom compares its gold an hour with the best session. */
function Voyage({ s, best, first, onFix }: { s: Session; best: number; first?: string; onFix: () => void }) {
  const at = new Date(s.startedAt);
  const long = s.minutes >= TOO_LONG;
  const fair = counted(s);
  const fought = bothSides(s.battles);
  return (
    <li style={{ "--p": `${fair ? Math.min(100, Math.max(0, (rate(s) / best) * 100)) : 0}%` }}>
      <span class="date">
        {at.toLocaleDateString("en-US", { month: "short" })}
        <b class="num">{at.getDate()}</b>
      </span>
      <div>
        <a class="cover num g" href={`#/sessions/${s.id}`} aria-label={`${day(s.startedAt, true)}, ${signed(s.gold)} gold`}>
          <img src="/currency/gold.svg" alt="" />
          {signed(s.gold)}
        </a>
        <span class="t">
          <span>
            {duration(s.minutes)}
            <span class="played"> played</span>
          </span>
          {fought.battles > 0 && (
            <small class="tag" title={`Hourglass: ${fought.percent}% won`}>
              {wonAndLost(fought)}
            </small>
          )}
          {first && <small class="tag">{first}</small>}
          {fair && rate(s) === best && <small class="tag best">Best rate</small>}
        </span>
        <span class="ups l">
          {s.levels.map((l) => (
            <span title={`${companyById(l.company).name} levels`}>
              <Emblem id={l.company} size={20} />
              <span class="num">+{l.gained}</span>
            </span>
          ))}
        </span>
        <span class="num d">
          {s.doubloons !== 0 && (
            <>
              <img src="/currency/doubloons.svg" alt="Doubloons" title="Doubloons" />
              {signed(s.doubloons)}
            </>
          )}
        </span>
        <span class="u">{s.unlocks.length > 0 && (s.unlocks.length === 1 ? "1 unlock" : `${s.unlocks.length} unlocks`)}</span>
        <span class="r">
          {fair ? (
            <>
              <b class="num">{short(rate(s))}</b> an hour
            </>
          ) : long ? (
            <button class="btn tiny" onClick={onFix}>
              Fix time
            </button>
          ) : (
            "Left out"
          )}
        </span>
      </div>
    </li>
  );
}

function Detail({ s, onFix, onShare }: { s: Session; onFix: () => void; onShare: () => void }) {
  const remove = async () => {
    const files = s.media.length ? ` Its ${s.media.length === 1 ? "picture or video goes" : `${s.media.length} pictures and videos go`} with it.` : "";
    if (await ask({ title: "Delete This Session?", text: `The session from ${day(s.startedAt, true)} can't be brought back.${files}`, yes: "Delete session", danger: true }))
      if (await act(api("DELETE", `/sessions/${s.id}`), "Session deleted")) go("sessions");
  };
  return (
    <Dialog title={day(s.startedAt, true)} side onClose={() => go("sessions")}>
      <SessionBody s={s} />
      {s.endedAt && <Switch label="Count toward the average" about={s.minutes >= TOO_LONG ? "Sessions over 24 hours are always left out" : ""} on={!s.excluded} onChange={(on) => act(api("PATCH", `/sessions/${s.id}`, { excluded: !on }))} />}
      <div class="btns foot">
        {!s.endedAt && (
          <button class="btn p" onClick={() => endSession(s)}>
            End session
          </button>
        )}
        <button class="btn" onClick={onShare}>
          Share
        </button>
        <button class="btn" onClick={onFix}>
          Fix time
        </button>
        <button class="btn bad" onClick={remove}>
          Delete
        </button>
      </div>
    </Dialog>
  );
}

export function Sessions() {
  want.sessions();
  const fix = useSignal(0);
  const share = useSignal(0);
  const all = sessions.value;
  const list = all?.filter((s) => s.endedAt) ?? [];
  const find = (id: number) => all?.find((s) => s.id === id);
  const open = find(Number(route.value.arg));
  const best = Math.max(1, ...list.filter(counted).map(rate));
  const sorted = [...list].sort((a, b) => (order.value === "gold" ? b.gold - a.gold : order.value === "rate" ? Number(counted(b)) - Number(counted(a)) || rate(b) - rate(a) : Date.parse(b.startedAt) - Date.parse(a.startedAt)));
  const fixing = find(fix.value);
  const sharing = find(share.value);
  return (
    <>
      <h1>Sessions</h1>
      <div class="blocks">
        <Average list={list} />
        <Panel
          title="Automatic Sync"
          side={
            <a class="link mut" href="#/settings">
              All settings
            </a>
          }
        >
          <HelperLine />
          {!state.value!.helper.connected && (
            <a class="link" href="#/settings">
              Set up automatic sync
            </a>
          )}
          <SyncSettings />
        </Panel>
        <Panel title="Past Sessions" class="wide" side={
            list.length > 1 && (
              <select class="fld pickone" aria-label="Sort sessions" value={order.value} onChange={(e) => (order.value = e.currentTarget.value)}>
                <option value="new">Newest first</option>
                <option value="gold">Most gold</option>
                <option value="rate">Best rate</option>
              </select>
            )
          }>
          {all && !list.length && (
            <Empty>
              <p>{state.value?.session ? "Your first session is running. It shows up here when you end it." : "No sessions yet. Start one before you set sail, and end it when you're done."}</p>
              {!state.value?.session && (
                <button class="btn p" onClick={startSession}>
                  Start session
                </button>
              )}
            </Empty>
          )}
          {list.length > 0 && (
            <ul class="voyages">
              {sorted.map((s, i) => (
                <Voyage key={s.id} s={s} best={best} first={i === 0 && sorted.length > 1 ? FIRST[order.value] : undefined} onFix={() => (fix.value = s.id)} />
              ))}
            </ul>
          )}
        </Panel>
      </div>
      {open && <Detail key={open.id} s={open} onFix={() => (fix.value = open.id)} onShare={() => (share.value = open.id)} />}
      {fixing && <FixTime s={fixing} onClose={() => (fix.value = 0)} />}
      {sharing && <ShareDialog s={sharing} onClose={() => (share.value = 0)} />}
    </>
  );
}
