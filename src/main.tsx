import { render } from "preact";
import { useEffect } from "preact/hooks";
import "@fontsource-variable/archivo/wdth.css";
import "./tokens.css";
import "./app.css";
import { Calendar } from "./pages/calendar.tsx";
import { Commendations } from "./pages/commendations.tsx";
import { Dashboard } from "./pages/dashboard.tsx";
import { Handbook } from "./pages/handbook.tsx";
import { Pirate } from "./pages/pirate.tsx";
import { Sessions } from "./pages/sessions.tsx";
import { Settings, Setup } from "./pages/settings.tsx";
import { Login, Receive } from "./pages/sync.tsx";
import { keepSubscribed } from "./notify.ts";
import { Overlay, overlaid } from "./overlay.tsx";
import { Timers } from "./pages/timers.tsx";
import { connect, needsLogin, offline, question, phone, route, settings, state, toast } from "./store.ts";
import { Dialog } from "./ui/bits.tsx";
import { PAGES, Shell } from "./ui/shell.tsx";

const VIEWS = { dashboard: Dashboard, commendations: Commendations, sessions: Sessions, pirate: Pirate, calendar: Calendar, timers: Timers, handbook: Handbook, settings: Settings };
const receiving = location.pathname === "/receive";

function Overlays() {
  const q = question.value;
  return (
    <>
      {q && (
        <Dialog title={q.title} onClose={() => q.done(false)}>
          <p>{q.text}</p>
          <div class="btns foot">
            <button class={`btn ${q.danger ? "bad" : "p"}`} autofocus onClick={() => q.done(true)}>
              {q.yes}
            </button>
            <button class="btn" onClick={() => q.done(false)}>
              Cancel
            </button>
          </div>
        </Dialog>
      )}
      <div class="toasts" role="status" popover="manual" ref={(el: HTMLElement | null) => void (el && toast.value && raise(el))}>
        {toast.value && <p class={toast.value.bad ? "bad" : ""}>{toast.value.text}</p>}
      </div>
    </>
  );
}
/** Popovers sit in the same top layer as dialogs; showing one again puts it above any opened since. */
function raise(el: HTMLElement) {
  if (el.matches(":popover-open")) el.hidePopover();
  el.showPopover();
}

function App() {
  const theme = settings.value?.theme;
  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
    // The colour behind a phone's status bar: that of the header.
    const bar = getComputedStyle(document.documentElement).getPropertyValue(phone.value ? "--deep" : "--sea").trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bar);
  }, [theme, phone.value]);
  if (overlaid) return <Overlay />;
  useEffect(() => void (state.value && keepSubscribed()), [!!state.value]);
  const page = route.value.page in VIEWS ? (route.value.page as keyof typeof VIEWS) : "dashboard";
  useEffect(() => void (document.title = receiving ? "Sync Your Pirate" : `${PAGES[page]}, Sea of Thieves Companion`), [page]);

  if (needsLogin.value)
    return (
      <Login
        onDone={() => {
          needsLogin.value = false;
          connect();
        }}
      />
    );
  if (!state.value)
    return (
      <div class="alone">
        <p class="mut">{offline.value ? "The server can't be reached. Trying again." : "Loading"}</p>
      </div>
    );
  if (receiving) return <Receive />;
  if (!state.value.settings.setupDone) return <Setup />;
  const View = VIEWS[page];
  return (
    <Shell>
      <View />
    </Shell>
  );
}

connect();
render(
  <>
    <App />
    <Overlays />
  </>,
  document.getElementById("app")!,
);
