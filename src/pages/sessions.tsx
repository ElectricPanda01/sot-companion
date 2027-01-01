import { useSignal } from "@preact/signals";
import { duration } from "../../shared/time.ts";
import type { Session } from "../../shared/types.ts";
import { act, api, ask, go, route, sessions, state, want } from "../store.ts";
import { day, Dialog, Emblem, Empty, n, signed, Switch } from "../ui/bits.tsx";
import { endSession, FixTime, SessionBody, ShareDialog, startSession } from "../ui/session.tsx";

/** A session this long was almost certainly left running by mistake. */
const TOO_LONG = 24 * 60;
const counted = (s: Session) => !s.excluded && s.minutes < TOO_LONG && s.minutes >= 1;
const rate = (s: Session) => (s.minutes >= 1 ? s.gold / (s.minutes / 60) : 0);
const short = (v: number) => (Math.abs(v) >= 1000 ? `${n(Math.round(v / 1000))}k` : n(Math.round(v)));

function Average({ list }: { list: Session[] }) {
  const fair = list.filter(counted);
  if (!fair.length) return null;
  const gold = fair.reduce((a, s) => a + s.gold, 0);
  const minutes = fair.reduce((a, s) => a + s.minutes, 0);
  const out = list.length - fair.length;
  return (
    <div class="say">
      <div>
        <div class="big">{n(Math.round(gold / (minutes / 60)))} Gold an Hour</div>
        <p class="mut">
          Average of {fair.length} {fair.length === 1 ? "Session" : "Sessions"}
          {out > 0 && `. ${out} Left Out`}
        </p>
      </div>
      <div class="r">
        <b>{n(Math.round(gold / fair.length))} Gold</b>
        <p class="mut">In an Average Session of {duration(minutes / fair.length)}</p>
      </div>
    </div>
  );
}

function Detail({ s, onFix, onShare }: { s: Session; onFix: () => void; onShare: () => void }) {
  const remove = async () => {
    const files = s.media.length ? ` Its ${s.media.length === 1 ? "Picture or Video Goes" : `${s.media.length} Pictures and Videos Go`} with It.` : "";
    if (await ask({ title: "Delete This Session?", text: `The Session from ${day(s.startedAt, true)} Can't Be Brought Back.${files}`, yes: "Delete Session", danger: true }))
      if (await act(api("DELETE", `/sessions/${s.id}`), "Session Deleted")) go("sessions");
  };
  return (
    <Dialog title={day(s.startedAt, true)} side onClose={() => go("sessions")}>
      <SessionBody s={s} />
      {s.endedAt && <Switch label="Count Toward the Average" about={s.minutes >= TOO_LONG ? "Sessions Over 24 Hours Are Always Left Out" : ""} on={!s.excluded} onChange={(on) => act(api("PATCH", `/sessions/${s.id}`, { excluded: !on }))} />}
      <div class="btns foot">
        {!s.endedAt && (
          <button class="btn p" onClick={() => endSession(s)}>
            End Session
          </button>
        )}
        <button class="btn" onClick={onShare}>
          Share
        </button>
        <button class="btn" onClick={onFix}>
          Fix Time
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
  const max = Math.max(1, ...list.filter(counted).map(rate));
  const fixing = find(fix.value);
  const sharing = find(share.value);
  return (
    <>
      <h1>Sessions</h1>
      {all && !list.length && (
        <Empty>
          <p>{state.value?.session ? "Your First Session Is Running. It Shows Up Here When You End It." : "No Sessions Yet. Start One Before You Set Sail, and End It When You're Done."}</p>
          {!state.value?.session && (
            <button class="btn p" onClick={startSession}>
              Start Session
            </button>
          )}
        </Empty>
      )}
      <Average list={list} />
      {list.length > 0 && (
        <table class="log">
          <thead>
            <tr>
              <th>Date</th>
              <th class="hide-s">Time Played</th>
              <th class="r">Gold</th>
              <th class="gap rate">Gold an Hour</th>
              <th class="r hide-s">Doubloons</th>
              <th class="gap hide-s">Levels</th>
              <th class="r hide-s">Unlocks</th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id} onClick={(e) => !(e.target as Element).closest("button, a") && go("sessions", String(s.id))}>
                <td>
                  <a href={`#/sessions/${s.id}`}>{day(s.startedAt)}</a>
                </td>
                <td class="num hide-s">
                  {duration(s.minutes)}
                  {s.minutes >= TOO_LONG && (
                    <button class="btn tiny" onClick={() => (fix.value = s.id)}>
                      Fix Time
                    </button>
                  )}
                </td>
                <td class="r num">{signed(s.gold)}</td>
                <td class="gap">
                  <div class="speed">
                    <div>
                      <i style={{ width: `${Math.min(100, Math.max(0, (rate(s) / max) * 100))}%` }} />
                    </div>
                    <span class="num">{short(rate(s))}</span>
                  </div>
                </td>
                <td class="r num hide-s">{signed(s.doubloons)}</td>
                <td class="gap hide-s">
                  <span class="ups">
                    {s.levels.map((l) => (
                      <span>
                        <Emblem id={l.company} size={20} />
                        <span class="num">+{l.gained}</span>
                      </span>
                    ))}
                  </span>
                </td>
                <td class="r num hide-s">{s.unlocks.length || ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {open && <Detail key={open.id} s={open} onFix={() => (fix.value = open.id)} onShare={() => (share.value = open.id)} />}
      {fixing && <FixTime s={fixing} onClose={() => (fix.value = 0)} />}
      {sharing && <ShareDialog s={sharing} onClose={() => (share.value = 0)} />}
    </>
  );
}
