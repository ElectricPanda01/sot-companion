/** One session: what it earned, its notes and its media. Used by the flyout and the Sessions page. */
import { useSignal } from "@preact/signals";
import { bothSides, record, SIDES, wonAndLost } from "../../shared/battles.ts";
import { companyById } from "../../shared/companies.ts";
import { type ShareFormat, shareText, spentText } from "../../shared/share.ts";
import { ago, clockTime, duration, stopwatchText } from "../../shared/time.ts";
import type { Media, Session } from "../../shared/types.ts";
import { act, api, ask, checkIn, copyText, fly, go, logs, now, say, state, want } from "../store.ts";
import { AutoText, day, Dialog, Emblem, n, Seg, signed, Switch } from "./bits.tsx";
import { Icon } from "./icons.tsx";

export const startSession = () => act(api("POST", "/sessions").then(checkIn), "Session started");
export async function endSession(s: Session) {
  const synced = state.peek()?.profile?.syncedAt;
  const auto = state.peek()?.helper.connected && state.peek()?.settings.syncEnabled;
  const fresh = synced && Date.parse(synced) >= Date.now() - 5 * 60_000;
  const ok = await ask({
    title: "End This Session?",
    text: `${duration((Date.now() - Date.parse(s.startedAt)) / 60_000)} played. ${auto ? "One last sync follows, so everything you earned is counted." : fresh ? "Your last sync is recent, so the totals are up to date." : `Totals count up to your last sync (${ago(synced)}). Sync first to include everything you earned since.`}`,
    yes: "End session",
  });
  if (ok && (await act(api("POST", `/sessions/${s.id}/end`).then(checkIn), auto ? "Session saved. Getting your last earnings." : "Session saved"))) {
    fly.value = null;
    go("sessions", String(s.id));
  }
}

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime" };

function Gallery({ s }: { s: Session }) {
  const busy = useSignal("");
  const shown = useSignal<Media | null>(null);
  const add = async (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    for (const [k, f] of files.entries()) {
      busy.value = files.length > 1 ? `Adding ${k + 1} of ${files.length}` : "Adding";
      const type = f.type || TYPES[f.name.split(".").pop()!.toLowerCase()] || "application/octet-stream";
      if (!(await act(api("PUT", `/sessions/${s.id}/media`, f, type)))) break;
    }
    busy.value = "";
    input.value = "";
  };
  const remove = async (m: Media) => {
    if (await ask({ title: `Delete This ${m.type === "video" ? "Video" : "Picture"}?`, text: "The file is removed from the server and can't be brought back.", yes: "Delete", danger: true })) {
      shown.value = null;
      await act(api("DELETE", `/media/${m.id}`), "Deleted");
    }
  };
  return (
    <section>
      <h3>Pictures and Videos</h3>
      <div class="media">
        {s.media.map((m) => (
          <button aria-label={m.type === "video" ? "Play video" : "Open picture"} onClick={() => (shown.value = m)}>
            {m.type === "video" ? <video src={`${m.url}#t=0.1`} preload="metadata" muted /> : <img src={m.url} alt="" loading="lazy" />}
          </button>
        ))}
        <label class="btn">
          <Icon name="plus" />
          {busy.value || "Add files"}
          <input type="file" multiple accept="image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,video/quicktime,.mov" disabled={!!busy.value} onChange={(e) => add(e.currentTarget)} />
        </label>
      </div>
      {shown.value && (
        <Dialog title={day(s.startedAt, true)} wide onClose={() => (shown.value = null)}>
          <div class="light">{shown.value.type === "video" ? <video src={shown.value.url} controls autoplay /> : <img src={shown.value.url} alt="" />}</div>
          <div class="btns">
            <a class="btn" href={shown.value.url} download>
              Download
            </a>
            <button class="btn bad" onClick={() => remove(shown.value!)}>
              Delete
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

export function SessionBody({ s, short }: { s: Session; short?: boolean }) {
  want.logs();
  const end = s.endedAt ? Date.parse(s.endedAt) : now.value;
  const timed = (logs.value ?? []).filter((l) => Date.parse(l.at) >= Date.parse(s.startedAt) && Date.parse(l.at) <= end);
  const bought = spentText(s);
  const fought = bothSides(s.battles);
  const open = (id: string | null) => {
    if (!id) return;
    fly.value = null;
    go("commendations", id);
  };
  return (
    <div class={`session ${short ? "short" : ""}`}>
      <div class="facts">
        {!short && (
          <div>
            <b class="num">{s.endedAt ? duration(s.minutes) : stopwatchText((end - Date.parse(s.startedAt)) / 1000)}</b>
            <span>
              {clockTime(s.startedAt)} to {s.endedAt ? clockTime(s.endedAt) : "now"}
            </span>
          </div>
        )}
        <div>
          <b class="num">{signed(s.gold)}</b>
          <span>Gold earned</span>
        </div>
        <div>
          <b class="num">{signed(s.doubloons)}</b>
          <span>Doubloons</span>
        </div>
        {s.ancientCoins !== 0 && (
          <div>
            <b class="num">{signed(s.ancientCoins)}</b>
            <span>Ancient coins</span>
          </div>
        )}
      </div>
      {bought.length > 0 && (
        <p class="spent" title="Things you bought don't lower what you earned">
          Spent <b>{bought.join(", ")}</b>
        </p>
      )}
      {fought.battles > 0 && (
        <section>
          <h3>Hourglass</h3>
          {SIDES.filter((x) => s.battles[x.key].battles > 0).map((x) => (
            <div class="line" key={x.id}>
              <Emblem id={x.id} size={24} />
              <span>{companyById(x.id).name}</span>
              <b class="num">{record(s.battles[x.key]).percent}%</b>
              <span class="mut">{wonAndLost(s.battles[x.key])}</span>
            </div>
          ))}
          {SIDES.every((x) => s.battles[x.key].battles > 0) && (
            <div class="line">
              <span>Both sides</span>
              <b class="num">{fought.percent}%</b>
              <span class="mut">{wonAndLost(fought)}</span>
            </div>
          )}
        </section>
      )}
      {s.levels.length > 0 && (
        <section>
          <h3>Levels Gained</h3>
          {s.levels.map((l) => (
            <div class="line">
              <Emblem id={l.company} size={24} />
              <span>{companyById(l.company).name}</span>
              <b class="num">+{l.gained}</b>
              <span class="mut">Level {n(l.level)}</span>
            </div>
          ))}
        </section>
      )}
      {s.unlocks.length > 0 && (
        <section>
          <h3>Unlocked</h3>
          {s.unlocks.map((u) => (
            <div class="line">
              <button class="link" disabled={!u.id} onClick={() => open(u.id)}>
                {u.name}
              </button>
              <span class="mut">{u.kind === "achievement" ? "Achievement" : "Commendation"}</span>
              <button class="ib" aria-label={`Remove ${u.name} from this session`} title="Remove from this session" onClick={() => act(api("PATCH", `/sessions/${s.id}`, { removeUnlock: u.id ?? u.name }))}>
                <Icon name="x" />
              </button>
            </div>
          ))}
        </section>
      )}
      {timed.length > 0 && (
        <section>
          <h3>Event Times</h3>
          {timed.map((l) => (
            <div class="line">
              <span>{l.event}</span>
              <b class="num">{stopwatchText(l.seconds)}</b>
            </div>
          ))}
        </section>
      )}
      <section>
        <h3>Notes</h3>
        <AutoText key={s.id} label="Session notes" placeholder="What happened out there?" rows={short ? 3 : 5} value={s.notes} save={(notes) => act(api("PATCH", `/sessions/${s.id}`, { notes }))} />
      </section>
      {!short && <Gallery s={s} />}
    </div>
  );
}

const local = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
export function FixTime({ s, onClose }: { s: Session; onClose: () => void }) {
  const start = useSignal(local(s.startedAt));
  const end = useSignal(s.endedAt ? local(s.endedAt) : "");
  const mins = (Date.parse(end.value) - Date.parse(start.value)) / 60_000;
  const patch = async (body: object, done: string) => (await act(api("PATCH", `/sessions/${s.id}`, body), done)) && onClose();
  const save = (e: Event) => {
    e.preventDefault();
    // Only what changed is sent, so an untouched time keeps its seconds.
    const body: { startedAt?: string; endedAt?: string } = {};
    if (start.value !== local(s.startedAt)) body.startedAt = new Date(start.value).toISOString();
    if (s.endedAt && end.value !== local(s.endedAt)) body.endedAt = new Date(end.value).toISOString();
    if (Object.keys(body).length) void patch(body, "Time fixed");
    else onClose();
  };
  return (
    <Dialog title="Fix Time" onClose={onClose}>
      <form class="form" onSubmit={save}>
        <label>
          Started
          <input class="fld" type="datetime-local" required value={start.value} onInput={(e) => (start.value = e.currentTarget.value)} />
        </label>
        {s.endedAt && (
          <label>
            Ended
            <input class="fld" type="datetime-local" required value={end.value} onInput={(e) => (end.value = e.currentTarget.value)} />
          </label>
        )}
        {s.endedAt && <p class="mut">{mins > 0 ? `${duration(mins)} played` : "The end has to be after the start."}</p>}
        <div class="btns">
          <button class="btn p" disabled={!!s.endedAt && !(mins > 0)}>
            Save
          </button>
          {s.edited && (
            <button type="button" class="btn" onClick={() => patch({ undoTimes: true }, "Original times restored")}>
              Restore original times
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

export function ShareDialog({ s, onClose }: { s: Session; onClose: () => void }) {
  const format = useSignal<ShareFormat>("discord");
  const parts = useSignal({ money: true, battles: true, levels: true, unlocks: true, notes: false });
  const text = shareText(s, format.value, parts.value);
  const toggle = (k: keyof typeof parts.value, label: string) => <Switch label={label} on={parts.value[k]} onChange={(v) => (parts.value = { ...parts.value, [k]: v })} />;
  return (
    <Dialog title="Share Session" wide onClose={onClose}>
      <div class="form">
        <Seg label="Format" value={format.value} options={[{ value: "discord", label: "Discord" }, { value: "markdown", label: "Markdown" }, { value: "plain", label: "Plain text" }]} onPick={(v) => (format.value = v)} />
        <div class="two">
          {toggle("money", "Money")}
          {bothSides(s.battles).battles > 0 && toggle("battles", "Hourglass")}
          {toggle("levels", "Levels")}
          {toggle("unlocks", "Unlocks")}
          {toggle("notes", "Notes")}
        </div>
        {/* Discord's colour codes are invisible characters, so the preview leaves them out. */}
        <textarea class="fld code" aria-label="Preview" readOnly rows={12} value={text.replace(/\u001b\[[\d;]*m/g, "")} />
        <div class="btns">
          <button class="btn p" onClick={async () => ((await copyText(text)) ? say("Copied") : say("Your browser blocked copying. Select the text and copy it.", true))}>
            Copy
          </button>
        </div>
      </div>
    </Dialog>
  );
}
