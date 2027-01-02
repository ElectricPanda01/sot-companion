/** The frame around every page: sidebar, header, quick access and the phone's tab bar. */
import { useSignal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";
import { ago, stopwatchText } from "../../shared/time.ts";
import { SyncPanel } from "../pages/sync.tsx";
import { editing, fly, now, offline, phone, railOpen, requestSync, route, settings, state, syncDialog } from "../store.ts";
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
    <nav class="rail" aria-label="Main menu">
      <button class="tog" aria-expanded={open} aria-label={open ? "Collapse menu" : "Expand menu"} title={open ? "Collapse menu" : "Expand menu"} onClick={() => (railOpen.value = !open)}>
        <Icon name="side" />
        <span>Collapse menu</span>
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
          <Icon name="play" />
          <span>Start session</span>
        </button>
      </div>
    );
  return (
    <div class="sesh">
      <button class="plain" title="Session details" onClick={() => (fly.value = fly.value === "sessions" ? null : "sessions")}>
        <b class="num">
          <i class="dot" />
          {stopwatchText((now.value - Date.parse(s.startedAt)) / 1000)}
        </b>
        <small>Session</small>
      </button>
      <div class="earned">
        <b class="num">{signed(s.gold)}</b>
        <small>Gold earned</small>
      </div>
      <button class="btn stop" title="End session" aria-label="End session" onClick={() => endSession(s)}>
        <Icon name="stop" />
        <span>End session</span>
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
          <button class="one" aria-label={menu.value ? "Close quick access" : "Quick access"} aria-expanded={menu.value} onClick={() => (open ? close() : (menu.value = !menu.value))}>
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

/** 91818152 as "91.8M", for narrow windows. */
const brief = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${Math.floor(v / 1e3)}K` : n(v));

function Header() {
  const p = state.value?.profile;
  const helper = state.value?.helper;
  const busy = helper?.connected && helper.state === "syncing";
  const onSync = () => (helper?.connected ? requestSync() : (syncDialog.value = true));
  const last = !offline.value && !busy && p ? ago(p.syncedAt, now.value) : "";
  const label = last ? `Synced ${last}` : offline.value ? "Offline" : busy ? "Syncing" : "Not synced yet";
  return (
    <header class="top">
      <div class="bar1">
      <div class="who">
        <b>{p?.name ?? "No pirate yet"}</b>
        {p?.title && <span class="mut">{p.title}</span>}
        <span class="mut when" aria-hidden="true">{label}</span>
      </div>
      {p && (
        <div class="purse num">
          {([["gold.svg", "Gold", p.gold], ["doubloons.svg", "Doubloons", p.doubloons], ["ancient-coins.svg", "Ancient Coins", p.ancientCoins]] as const).map(([src, alt, v]) => (
            <span class="coin" title={`${n(v)} ${alt}`}>
              <img alt={alt} src={`/currency/${src}`} />
              <span class="all">{n(v)}</span>
              <span class="brief" aria-hidden="true">
                {brief(v)}
              </span>
            </span>
          ))}
        </div>
      )}
      <button class={`sync ${offline.value ? "bad" : ""} ${busy ? "busy" : ""}`} title={`${label}. Sync now`} aria-label={`${label}. Sync now`} onClick={onSync}>
        <Icon name="sync" />
        <span>
          {last ? (
            <>
              <i>Synced </i>
              {last}
            </>
          ) : (
            label
          )}
        </span>
      </button>
      {route.value.page === "dashboard" && !phone.value && (
        <button class={`ib ${editing.value ? "on" : ""}`} title="Edit layout" aria-label="Edit layout" aria-pressed={editing.value} onClick={() => (editing.value = !editing.value)}>
          <Icon name="layout" />
        </button>
      )}
      <QuickAccess />
      <SessionStatus />
      </div>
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
      <nav class="tabs" aria-label="Main menu">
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
          <nav class="more" aria-label="More pages">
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
