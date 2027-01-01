import { useSignal } from "@preact/signals";
import { DEFAULT_LAYOUT } from "../../shared/layout.ts";
import { THEMES } from "../../shared/themes.ts";
import { ago } from "../../shared/time.ts";
import type { SourceStatus } from "../../shared/types.ts";
import { act, api, ask, editing, go, now, saveSettings, settings, state } from "../store.ts";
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

const SOURCES = { catalog: { name: "Commendation Details", about: "Grades and Rewards From sotdb.gg, Updated Weekly" }, calendar: { name: "Event Calendar", about: "From Rare Thief, Updated Every 6 Hours" } };
function Source({ s }: { s: SourceStatus }) {
  return (
    <div class="src">
      <div>
        <b>{SOURCES[s.name].name}</b>
        <small>{SOURCES[s.name].about}</small>
        <small>
          {s.lastSuccess ? `${n(s.count)} Saved, Updated ${ago(s.lastSuccess, now.value)}` : "Not Downloaded Yet"}
          {s.warnings.length > 0 && `, ${s.warnings.length} Skipped`}
        </small>
        {s.lastError && <small class="error">{s.lastError}</small>}
      </div>
      <button class="btn" disabled={s.running} onClick={() => act(api("POST", `/refresh/${s.name}`), "Update Started")}>
        {s.running ? "Updating" : "Update Now"}
      </button>
    </div>
  );
}

function Unmatched() {
  const names = useSignal<string[] | null>(null);
  return (
    <details onToggle={() => !names.value && api<string[]>("GET", "/unmatched").then((v) => (names.value = v)).catch(() => {})}>
      <summary>Commendations Without sotdb.gg Details</summary>
      <p class="mut">{names.value ? (names.value.length ? names.value.join(", ") : "None") : "Loading"}</p>
    </details>
  );
}

export function Settings() {
  const s = settings.value!;
  const resetLayout = async () => {
    if (await ask({ title: "Reset Both Layouts?", text: "The Desktop and Phone Dashboard Go Back to How They Started.", yes: "Reset Layouts" })) await saveSettings({ layout: DEFAULT_LAYOUT });
  };
  return (
    <>
      <h1>Settings</h1>
      <div class="prefs">
        <div>
          <Panel title="Appearance">
            <Themes />
            <Switch label="Show Quick Access Buttons" about="Cooking, Stopwatch, Session, Goals, Calendar and Quick Info on Every Page" on={s.quickAccess} onChange={(quickAccess) => saveSettings({ quickAccess })} />
            <div class="opt">
              <span>
                <b>Dashboard Layout</b>
                <small>Desktop and Phone Are Saved Separately</small>
              </span>
              <span class="btns">
                <button class="btn" onClick={() => (go("dashboard"), (editing.value = true))}>
                  Edit Layout
                </button>
                <button class="btn" onClick={resetLayout}>
                  Reset
                </button>
              </span>
            </div>
          </Panel>
          <Panel title="Alerts and Time">
            <Switch label="Mute Cooking Alerts" on={s.mute} onChange={(mute) => saveSettings({ mute })} />
            <div class="opt">
              <span>
                <b>Gold Rush Time Zone</b>
                <small>Used Wherever Gold Rush Hours Are Listed</small>
              </span>
              <ZonePicker />
            </div>
          </Panel>
          <Panel title="Data">
            {state.value!.sources.map((x) => (
              <Source s={x} />
            ))}
            <Unmatched />
            <div class="opt">
              <span>
                <b>Backup</b>
                <small>A Copy Is Saved Daily in the Data Folder. Pictures and Videos Are Not in It.</small>
              </span>
              <a class="btn" href="/api/backup" download>
                Download
              </a>
            </div>
          </Panel>
        </div>
        <div>
          <Panel title="Sync" side={state.value!.profile && <span class="mut">Last Synced {ago(state.value!.profile.syncedAt, now.value)}</span>}>
            <SyncPanel />
          </Panel>
          <Panel title="About">
            <p class="mut">
              Version {__VERSION__}. A Fan-Made Companion, Not Made or Endorsed by Rare or Microsoft. Sea of Thieves, Its Emblems and Its Currency Icons Belong to Rare. Details Come from{" "}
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
      <p class="mut">Pick a Look and Bring in Your Pirate. Both Can Be Changed Later in Settings.</p>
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
          {synced ? "Open the Dashboard" : "Continue Without Syncing"}
        </button>
      </div>
    </div>
  );
}
