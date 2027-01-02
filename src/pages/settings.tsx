import { useSignal } from "@preact/signals";
import { DEFAULT_LAYOUT } from "../../shared/layout.ts";
import { TOPICS } from "../../shared/notify.ts";
import { THEMES } from "../../shared/themes.ts";
import { ago, countdown } from "../../shared/time.ts";
import type { SourceStatus } from "../../shared/types.ts";
import { apple, installed, installer, secure, setTopic, supported, testNotification, topics } from "../notify.ts";
import { Hotkeys } from "../overlay-edit.tsx";
import { openPresets, PresetEditor } from "../overlay-presets.tsx";
import { act, api, ask, copyText, editing, go, now, saveSettings, say, settings, state } from "../store.ts";
import { n, Out, Panel, Switch } from "../ui/bits.tsx";
import { ZonePicker } from "./handbook.tsx";
import { SyncPanel } from "./sync.tsx";

export function Themes() {
  const on = settings.value!.theme;
  return (
    <div class="themes" role="group" aria-label="Theme">
      {THEMES.map((t) => (
        <button class={t.id === on ? "on" : ""} aria-pressed={t.id === on} onClick={() => saveSettings({ theme: t.id })}>
          <span class="swatch">
            {t.swatch.map((c) => (
              <i style={{ background: c }} />
            ))}
          </span>
          {t.name}
        </button>
      ))}
    </div>
  );
}

const SOURCES = { catalog: { name: "Commendation details", about: "Grades and rewards from sotdb.gg, updated weekly" }, calendar: { name: "Event calendar", about: "From Rare Thief, updated every 6 hours" } };
function Source({ s }: { s: SourceStatus }) {
  return (
    <div class="src">
      <div>
        <b>{SOURCES[s.name].name}</b>
        <small>{SOURCES[s.name].about}</small>
        <small>
          {s.lastSuccess ? `${n(s.count)} saved, updated ${ago(s.lastSuccess, now.value)}` : "Not downloaded yet"}
          {s.warnings.length > 0 && `, ${s.warnings.length} Skipped`}
        </small>
        {s.lastError && <small class="error">{s.lastError}</small>}
      </div>
      <button class="btn" disabled={s.running} onClick={() => act(api("POST", `/refresh/${s.name}`), "Update started")}>
        {s.running ? "Updating" : "Update now"}
      </button>
    </div>
  );
}

/** A code for signing in on a phone or another computer, so nobody has to type the long password there. */
function AddDevice() {
  const got = useSignal<{ code: string; until: string } | null>(null);
  const left = got.value ? Date.parse(got.value.until) - now.value : 0;
  const make = async () => {
    try {
      got.value = await api<{ code: string; until: string }>("POST", "/pair");
    } catch (e) {
      say((e as Error).message, true);
    }
  };
  const link = `${location.origin}/#/join/${got.value?.code}`;
  return (
    <Panel title="Add a Device">
      {left > 0 ? (
        <div class="form">
          <p>
            Open <code>{location.host}</code> on the other device and enter this code.
          </p>
          <p class="code6 num">
            {got.value!.code.slice(0, 3)} {got.value!.code.slice(3)}
          </p>
          <div class="btns">
            <button class="btn" onClick={async () => ((await copyText(link)) ? say("Copied. Open it on the other device") : say("Your browser blocked copying. Type the code instead.", true))}>
              Copy a sign-in link
            </button>
            <span class="mut">Works once, for {countdown(left, true)}</span>
          </div>
        </div>
      ) : (
        <div class="opt">
          <span>
            <b>Sign in with a code</b>
            <small>Six digits instead of the password, for a phone or another computer</small>
          </span>
          <button class="btn" onClick={make}>
            Get a code
          </button>
        </div>
      )}
    </Panel>
  );
}

function NotifyPanel() {
  const busy = useSignal(false);
  const during = async (work: Promise<unknown>, done?: string) => {
    busy.value = true;
    await act(work, done);
    busy.value = false;
  };
  const how = installed.value
    ? "You're using the installed app"
    : apple
      ? "In Safari, tap Share, then Add to Home Screen. Notifications need it there"
      : installer.value
        ? "Opens in its own window, like any other app"
        : "Use Install or Add to Home screen in your browser's menu";
  return (
    <Panel title="Notifications">
      {!secure && (
        <div class="need" role="note">
          <b>A valid SSL certificate is needed</b>
          <p>
            Notifications and installing the app only work over HTTPS, with a certificate this device trusts. On the computer that runs the companion, <code>http://localhost{location.port && `:${location.port}`}</code> works too.
          </p>
        </div>
      )}
      {secure && !supported && !apple && <p class="mut">This browser doesn't have notifications for websites.</p>}
      <div class={`opt ${secure ? "" : "off"}`}>
        <span>
          <b>Install the app</b>
          <small>{how}</small>
        </span>
        {(installer.value || !secure) && (
          <button class="btn" disabled={!secure} onClick={() => void installer.value?.prompt()}>
            Install
          </button>
        )}
      </div>
      {TOPICS.map((t) => (
        <Switch key={t.id} label={t.name} about={t.about} disabled={!supported || busy.value} on={topics.value.includes(t.id)} onChange={(on) => void during(setTopic(t.id, on))} />
      ))}
      {topics.value.length > 0 && (
        <div class="opt">
          <span>
            <b>Try it</b>
            <small>Sends one to this device</small>
          </span>
          <button class="btn" disabled={busy.value} onClick={() => void during(testNotification(), "Sent. It should show up in a few seconds")}>
            Send a test
          </button>
        </div>
      )}
    </Panel>
  );
}

/** Getting and starting the overlay program. On a NAS it is a download for the PC, because only that one runs the game. */
function GetOverlay() {
  const { here, state: step, error } = state.value!.overlayProgram;
  const about = !here
    ? "For the PC you play on. Unzip it there and open start.cmd, or start.sh on Linux"
    : step === "ready"
      ? "It sits in the system tray, where you can also quit it"
      : step === "downloading"
        ? "This can take a few minutes. You can leave this page"
        : "Needs Electron, a free download of up to 160 MB. It takes up about 375 MB in the companion's folder";
  return (
    <div class="opt">
      <span>
        <b>Overlay program</b>
        <small>{about}</small>
        {!here && state.value!.locked && <small>If it asks for a code, get one from Add a Device on this page. Type the six digits, not the sign-in link</small>}
        {error && <small class="error">{error}</small>}
      </span>
      {!here ? (
        <a class="btn" href="/api/overlay" download>
          Download
        </a>
      ) : step === "ready" ? (
        <button class="btn p" onClick={() => act(api("POST", "/overlay/start"), "Overlay starting")}>
          Start overlay
        </button>
      ) : (
        <button class="btn" disabled={step === "downloading"} onClick={() => act(api("POST", "/overlay/download"))}>
          {step === "downloading" ? "Downloading" : "Download"}
        </button>
      )}
    </div>
  );
}

/** What the overlay program shows over the game. All of it can be changed on the overlay itself too. */
function OverlayPanel() {
  const { keys, presets, use } = settings.value!.overlay;
  return (
    <Panel title="Game Overlay">
      <GetOverlay />
      <div class="opt">
        <span>
          <b>Presets</b>
          <small>Arrange what shows where, and switch between them in the game</small>
        </span>
        <button class="btn" onClick={openPresets}>
          Edit presets
        </button>
      </div>
      <ul class="lst">
        {presets.map((p) => (
          <li key={p.id}>
            <span>
              {p.name}
              {p.id === use && <span class="mut"> (on the overlay)</span>}
            </span>
            <b class={p.key ? "" : "mut"}>{p.key || "No hotkey"}</b>
          </li>
        ))}
      </ul>
      {keys.edit && (
        <p class="mut">
          Press <b>{keys.edit}</b> in the game to change any of this right there.
        </p>
      )}
      <details>
        <summary>Hotkeys</summary>
        <Hotkeys />
      </details>
      <PresetEditor />
    </Panel>
  );
}

function Unmatched() {
  const names = useSignal<string[] | null>(null);
  return (
    <details onToggle={() => !names.value && api<string[]>("GET", "/unmatched").then((v) => (names.value = v)).catch(() => {})}>
      <summary>Commendations without sotdb.gg details</summary>
      <p class="mut">{names.value ? (names.value.length ? names.value.join(", ") : "None") : "Loading"}</p>
    </details>
  );
}

export function Settings() {
  const s = settings.value!;
  const resetLayout = async () => {
    if (await ask({ title: "Reset Both Layouts?", text: "The desktop and phone Dashboard go back to how they started.", yes: "Reset layouts" })) await saveSettings({ layout: DEFAULT_LAYOUT });
  };
  return (
    <>
      <h1>Settings</h1>
      <div class="prefs">
        <div>
          <Panel title="Appearance">
            <Themes />
            <Switch label="Show quick access buttons" about="Cooking, stopwatch, session, goals, calendar and Quick Info on every page" on={s.quickAccess} onChange={(quickAccess) => saveSettings({ quickAccess })} />
            <div class="opt">
              <span>
                <b>Dashboard layout</b>
                <small>Desktop and phone are saved separately</small>
              </span>
              <span class="btns">
                <button class="btn" onClick={() => (go("dashboard"), (editing.value = true))}>
                  Edit layout
                </button>
                <button class="btn" onClick={resetLayout}>
                  Reset
                </button>
              </span>
            </div>
          </Panel>
          <Panel title="Alerts and Time">
            <Switch label="Mute cooking alerts" on={s.mute} onChange={(mute) => saveSettings({ mute })} />
            <div class="opt">
              <span>
                <b>Gold Rush time zone</b>
                <small>Used wherever Gold Rush hours are listed</small>
              </span>
              <ZonePicker />
            </div>
          </Panel>
          <NotifyPanel />
          <OverlayPanel />
          <Panel title="Data">
            {state.value!.sources.map((x) => (
              <Source s={x} />
            ))}
            <Unmatched />
            <div class="opt">
              <span>
                <b>Backup</b>
                <small>A copy is saved daily in the data folder. Pictures and videos are not in it.</small>
              </span>
              <a class="btn" href="/api/backup" download>
                Download
              </a>
            </div>
          </Panel>
        </div>
        <div>
          {state.value!.locked && <AddDevice />}
          <Panel title="Sync" side={state.value!.profile && <span class="mut">Last synced {ago(state.value!.profile.syncedAt, now.value)}</span>}>
            <SyncPanel />
          </Panel>
          <Panel title="About">
            <p class="mut">
              Version {__VERSION__}. A fan-made companion, not made or endorsed by Rare or Microsoft. Sea of Thieves, its emblems and its currencies belong to Rare. Details come from{" "}
              <Out class="link" href="https://sotdb.gg">
                sotdb.gg
              </Out>
              , the{" "}
              <Out class="link" href="https://seaofthieves.wiki.gg">
                Sea of Thieves Wiki
              </Out>{" "}
              and{" "}
              <Out class="link" href="https://calendar.seaofthieves.rarethief.com/">
                Rare Thief
              </Out>
              .
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}

export function Setup() {
  const synced = !!state.value!.profile;
  return (
    <div class="setup">
      <h1>Set Up Your Companion</h1>
      <p class="mut">Pick a look and bring in your pirate. Both can be changed later in Settings.</p>
      <Panel title="Theme">
        <Themes />
      </Panel>
      <Panel title="Your Pirate" side={synced ? <b class="good">Synced</b> : undefined}>
        {synced ? (
          <p>
            <b>{state.value!.profile!.name}</b>
            <br />
            <span class="mut">{state.value!.profile!.title}</span>
          </p>
        ) : (
          <SyncPanel />
        )}
      </Panel>
      <div class="btns">
        <button class="btn p" onClick={() => saveSettings({ setupDone: true })}>
          {synced ? "Open the Dashboard" : "Continue without syncing"}
        </button>
      </div>
    </div>
  );
}
