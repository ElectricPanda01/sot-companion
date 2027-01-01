/** The frame around every page: sidebar, header, quick access and the phone's tab bar. */
import { useSignal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";
import { ago, stopwatchText } from "../../shared/time.ts";
import { SyncPanel } from "../pages/sync.tsx";
import { act, api, editing, fly, now, offline, phone, railOpen, route, settings, state, syncDialog } from "../store.ts";
import { panCount, watch } from "../timers.ts";
import { Dialog, n, signed } from "./bits.tsx";
import { FLYOUTS } from "./flyouts.tsx";
import { Icon, type IconName } from "./icons.tsx";
import { endSession, startSession } from "./session.tsx";

export const PAGES: Record<string, string> = {
  dashboard: "Dashboard", commendations: "Commendations", sessions: "Sessions", pirate: "Pirate",
  calendar: "Calendar", timers: "Timers", handbook: "Handbook", settings: "Settings",
};
const GROUPS = [["dashboard"], ["commendations", "sessions", "pirate"], ["calendar", "timers", "handbook"]];

const Link = ({ page, label = PAGES[page] }: { page: string; label?: string }) => (
  <a href={`#/${page}`} class={route.value.page === page ? "on" : ""} aria-current={route.value.page === page ? "page" : undefined} title={label}>
    <Icon name={page as IconName} />
    <span>{label}</span>
  </a>
);

function Rail() {
  const open = railOpen.value;
  return (
    <nav class="rail" aria-label="Main Menu">
      <button class="tog" aria-expanded={open} aria-label={open ? "Collapse Menu" : "Expand Menu"} title={open ? "Collapse Menu" : "Expand Menu"} onClick={() => (railOpen.value = !open)}>
        <Icon name="side" />
        <span>Collapse Menu</span>
      </button>
      {GROUPS.map((g) => (
        <div>
          {g.map((p) => (
            <Link page={p} />
          ))}
        </div>
      ))}
      <div class="end">
        <small class="ver">
          <span>Version </span>
          {__VERSION__}
        </small>
        <Link page="settings" />
      </div>
    </nav>
  );
}

function SessionStatus() {
  const s = state.value?.session;
  if (!s)
    return (
      <div class="sesh">
        <button class="btn" onClick={startSession}>
          Start Session
        </button>
      </div>
    );
  return (
    <div class="sesh">
      <button class="plain" title="Session Details" onClick={() => (fly.value = fly.value === "sessions" ? null : "sessions")}>
        <b class="num">
          <i class="dot" />
          {stopwatchText((now.value - Date.parse(s.startedAt)) / 1000)}
        </b>
        <small>Session</small>
      </button>
      <div class="hid">
        <b class="num">{signed(s.gold)}</b>
        <small>{s.gold < 0 ? "Gold Spent" : "Gold Earned"}</small>
      </div>
      <button class="btn hid" onClick={() => endSession(s)}>
        End Session
      </button>
    </div>
  );
}

const QUICK = ["cooking", "watch", "sessions", "goals", "calendar", "info"] as const;
function QuickAccess() {
  const menu = useSignal(false);
  const open = fly.value;
  const close = () => {
    fly.value = null;
    menu.value = false;
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("dialog[open]") && close();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  const badge = panCount.value;
  const F = open && FLYOUTS[open];
  return (
    <div class="qa">
      {phone.value && (menu.value || open) && <div class="scrim" onClick={close} />}
      {settings.value?.quickAccess !== false && (
        <div class={`quick ${menu.value ? "open" : ""}`}>
          {QUICK.map((id) => (
            <button
              class={id === open ? "on" : ""}
              aria-label={FLYOUTS[id].title}
              aria-expanded={id === open}
              title={FLYOUTS[id].title}
              onClick={() => {
                fly.value = id === open ? null : id;
                menu.value = false;
              }}
            >
              <em>{FLYOUTS[id].title}</em>
              <span>
                <Icon name={FLYOUTS[id].icon} />
                {id === "cooking" && badge > 0 && <i>{badge}</i>}
                {id === "watch" && watch.value.since !== null && <i class="run" />}
              </span>
            </button>
          ))}
          <button class="one" aria-label={menu.value ? "Close Quick Access" : "Quick Access"} aria-expanded={menu.value} onClick={() => (open ? close() : (menu.value = !menu.value))}>
            <span>
              <Icon name={menu.value || open ? "x" : "grid"} />
              {!menu.value && !open && badge > 0 && <i>{badge}</i>}
            </span>
          </button>
        </div>
      )}
      {F && (
        <div class="fly" role="dialog" aria-label={F.title}>
          <header>
            <h2>{F.title}</h2>
            <button class="ib" aria-label="Close" onClick={close}>
              <Icon name="x" />
            </button>
          </header>
          <F.Body />
        </div>
      )}
    </div>
  );
}

function Header() {
  const p = state.value?.profile;
  const helper = state.value?.helper;
  const busy = helper?.connected && helper.state === "syncing";
  const onSync = () => (helper?.connected ? act(api("POST", "/helper/sync"), "Sync Requested") : (syncDialog.value = true));
  const label = offline.value ? "Offline" : busy ? "Syncing" : p ? `Synced ${ago(p.syncedAt, now.value)}` : "Not Synced Yet";
  return (
    <header class="top">
      <div class="who">
        <b>{p?.name ?? "No Pirate Yet"}</b>
        {p?.title && <span class="mut">{p.title}</span>}
      </div>
      {p && (
        <div class="purse num">
          {([["gold.svg", "Gold", p.gold], ["doubloons.png", "Doubloons", p.doubloons], ["ancient-coins.png", "Ancient Coins", p.ancientCoins]] as const).map(([src, alt, v]) => (
            <span title={alt}>
              <img alt={alt} src={`/currency/${src}`} />
              {n(v)}
            </span>
          ))}
        </div>
      )}
      <button class={`sync ${offline.value ? "bad" : ""} ${busy ? "busy" : ""}`} title={`${label}. Sync Now`} onClick={onSync}>
        <Icon name="sync" />
        <span>{label}</span>
      </button>
      {route.value.page === "dashboard" && !phone.value && (
        <button class={`ib ${editing.value ? "on" : ""}`} title="Edit Layout" aria-label="Edit Layout" aria-pressed={editing.value} onClick={() => (editing.value = !editing.value)}>
          <Icon name="layout" />
        </button>
      )}
      <QuickAccess />
      <SessionStatus />
      {syncDialog.value && (
        <Dialog title="Sync Your Pirate" wide onClose={() => (syncDialog.value = false)}>
          <SyncPanel onDone={() => (syncDialog.value = false)} />
        </Dialog>
      )}
    </header>
  );
}

function Tabs() {
  const more = useSignal(false);
  const here = route.value.page;
  useEffect(() => void (more.value = false), [here]);
  const main = ["dashboard", "commendations", "sessions", "timers"];
  return (
    <>
      <nav class="tabs" aria-label="Main Menu">
        {main.map((p) => (
          <Link page={p} label={p === "commendations" ? "Tracker" : PAGES[p]} />
        ))}
        <button class={more.value || !main.includes(here) ? "on" : ""} aria-expanded={more.value} onClick={() => (more.value = !more.value)}>
          <Icon name="more" />
          <span>More</span>
        </button>
      </nav>
      {more.value && (
        <>
          <div class="scrim" onClick={() => (more.value = false)} />
          <nav class="more" aria-label="More Pages">
            {["pirate", "calendar", "handbook", "settings"].map((p) => (
              <Link page={p} />
            ))}
            <small class="ver">Version {__VERSION__}</small>
          </nav>
        </>
      )}
    </>
  );
}

export function Shell({ children }: { children: ComponentChildren }) {
  return (
    <div class={`app ${railOpen.value ? "wide" : ""}`}>
      {!phone.value && <Rail />}
      <div class="main">
        <Header />
        <main>{children}</main>
      </div>
      {phone.value && <Tabs />}
    </div>
  );
}
