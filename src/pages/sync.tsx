/** Every way to bring a profile in, and the small window the bookmark opens. */
import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { ago } from "../../shared/time.ts";
import { buildBookmarklet, GAME, PROFILE_URL } from "../bookmarklet.ts";
import { act, api, copyText, go, loadState, now, requestSync, route, saveSettings, say, settings, state } from "../store.ts";
import { n, Out, Switch } from "../ui/bits.tsx";
import { Icon } from "../ui/icons.tsx";

const send = (data: unknown, source: string) => api<{ name: string; items: number }>("POST", `/import?source=${encodeURIComponent(source)}`, data);

function Paste({ onDone }: { onDone?: () => void }) {
  const text = useSignal("");
  const busy = useSignal(false);
  const error = useSignal("");
  const use = async (raw: string, source: string) => {
    error.value = "";
    busy.value = true;
    try {
      let data: unknown;
      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error("That isn't complete profile data. Copy it again, from the first { to the last }.");
      }
      const r = await send(data, source);
      say(`Synced ${r.name}, ${n(r.items)} commendations and achievements`);
      text.value = "";
      onDone?.();
    } catch (e) {
      error.value = (e as Error).message;
    }
    busy.value = false;
  };
  return (
    <div class="form">
      <textarea class="fld code" aria-label="Profile data" rows={3} placeholder="Paste profile data here" value={text.value} onInput={(e) => (text.value = e.currentTarget.value)} />
      {error.value && (
        <p class="error" role="alert">
          {error.value}
        </p>
      )}
      <div class="btns">
        <button class="btn" disabled={busy.value || !text.value.trim()} onClick={() => use(text.value, "Paste")}>
          {busy.value ? "Importing" : "Import"}
        </button>
        <label class="btn">
          Choose a file
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy.value}
            onChange={async (e) => {
              const input = e.currentTarget;
              const file = input.files?.[0];
              if (file) await use(await file.text(), "File");
              input.value = "";
            }}
          />
        </label>
      </div>
    </div>
  );
}

/** Whether and how often it syncs by itself. On the Sessions page and in Settings. */
export function SyncSettings() {
  const s = settings.value!;
  return (
    <>
      <Switch label="Sync during sessions" about="Also once when a session starts and once when it ends" on={s.syncEnabled} onChange={(syncEnabled) => saveSettings({ syncEnabled })} />
      <div class="btns">
        <label class="inline">
          Every
          <input
            class="fld count4"
            type="number"
            inputMode="numeric"
            min={1}
            max={1440}
            required
            value={s.syncMinutes}
            onChange={(e) => {
              // An empty or impossible number goes back to what was saved.
              const v = Math.round(e.currentTarget.valueAsNumber);
              if (v >= 1 && v <= 1440) void saveSettings({ syncMinutes: v });
              else e.currentTarget.value = String(s.syncMinutes);
            }}
          />
          {s.syncMinutes === 1 ? "minute" : "minutes"}
        </label>
        <button class="btn" disabled={!state.value!.helper.connected} onClick={() => requestSync()}>
          Sync now
        </button>
      </div>
      {!(state.value!.canBrowse && s.browserSync) && <p class="mut note">Shared with the extension connected to this address. Changes reach it within 30 seconds.</p>}
    </>
  );
}

export function HelperLine() {
  const h = state.value!.helper;
  const s = settings.value!;
  const rest = !s.syncEnabled ? "Off" : state.value!.session ? "Waiting for the next sync" : "Waiting for a session to start";
  const STATES: Record<string, string> = { idle: rest, paused: rest, syncing: "Syncing now", "sign-in": "Sign in needed", window: "Sign in needed", error: "Needs attention" };
  return (
    <p>
      <b class={!h.connected ? "" : ["sign-in", "window", "error"].includes(h.state) ? "bad" : "good"}>{h.connected ? (STATES[h.state] ?? "Connected") : "Not connected"}</b>
      {h.connected && h.message && <span class="mut"> {h.message}</span>}
      {!h.connected && h.lastSeen && <span class="mut"> Last seen {ago(h.lastSeen, now.value)}</span>}
    </p>
  );
}

const Download = ({ main }: { main?: boolean }) => (
  <a class={`btn ${main ? "p" : ""}`} href="/api/extension" download>
    Download extension
  </a>
);

/** The companion's own browser. Only offered when it runs on a computer that has one. */
function HiddenBrowser() {
  const h = state.value!.helper;
  const on = settings.value!.browserSync;
  const busy = useSignal(false);
  const signOut = async () => {
    busy.value = true;
    await act(api("POST", "/browser/sign-out"), "Signed out");
    busy.value = false;
  };
  return (
    <>
      <Switch
        label="Use a hidden browser"
        about="Syncs from the computer running the companion, without the extension. A window opens there when you need to sign in."
        on={on}
        onChange={(browserSync) => saveSettings(browserSync ? { browserSync, syncEnabled: true } : { browserSync })}
      />
      {on && (
        <>
          <HelperLine />
          {h.state === "sign-in" && (
            <div class="btns">
              <button class="btn p" onClick={() => requestSync()}>
                Sign in
              </button>
            </div>
          )}
          <SyncSettings />
          <p class="mut">Your Xbox sign-in stays on that computer, in the companion's data folder.</p>
          <div class="btns">
            <button class="btn" disabled={busy.value} onClick={signOut}>
              Sign out of Xbox
            </button>
          </div>
        </>
      )}
    </>
  );
}

function Extension() {
  const h = state.value!.helper;
  return (
    <>
      <HelperLine />
      {h.connected ? (
        <div class="btns">
          <Download />
        </div>
      ) : (
        <>
          <p class="mut">An extension for Edge or Chrome syncs for you while a session is running and your browser is open. It uses the sign-in you already have on the game's site.</p>
          <ol>
            <li>
              <span>Download the extension and unzip it into a folder you'll keep.</span>
              <div class="btns">
                <Download main />
              </div>
            </li>
            <li>
              <span>
                Open <code>edge://extensions</code> or <code>chrome://extensions</code> and turn on Developer mode.
              </span>
            </li>
            <li>
              <span>
                Choose Load unpacked and pick the <code>sot-companion-extension</code> folder.
              </span>
            </li>
            <li>
              <span>
                Connect it to <code>{location.origin}</code>{state.value!.locked ? <> with your password, the <code>APP_TOKEN</code> set on your server.</> : ". Leave the password empty."}
              </span>
            </li>
          </ol>
        </>
      )}
      {h.connected && h.state === "sign-in" && (
        <div class="btns">
          <Out href={PROFILE_URL}>Sign in on the game's site</Out>
        </div>
      )}
      {(h.connected || h.lastSeen) && <SyncSettings />}
    </>
  );
}

export function SyncPanel({ onDone }: { onDone?: () => void }) {
  const code = buildBookmarklet(location.origin);
  const before = useSignal(state.peek()?.profile?.syncedAt);
  const at = state.value?.profile?.syncedAt;
  // The bookmark's own window does the import, so a new sync time here means it worked.
  useEffect(() => {
    if (at !== before.value) {
      before.value = at;
      onDone?.();
    }
  }, [at]);
  return (
    <div class="sync-ways">
      <section>
        <h3>With a Bookmark</h3>
        <ol>
          <li>
            <span>Drag this button to your bookmarks bar. You only do this once.</span>
            <div class="btns">
              <a class="btn p" href={code} draggable onClick={(e) => (e.preventDefault(), say("Drag it to your bookmarks bar instead of clicking it"))}>
                <Icon name="sync" />
                Sync pirate
              </a>
              <button class="btn" onClick={async () => ((await copyText(code)) ? say("Copied. Paste it as the address of a new bookmark.") : say("Your browser blocked copying. Drag the button instead.", true))}>
                Copy instead
              </button>
            </div>
          </li>
          <li>
            <span>Open your profile and sign in with your Xbox account if it asks.</span>
            <div class="btns">
              <Out href={PROFILE_URL}>Open my profile</Out>
            </div>
          </li>
          <li>
            <span>Click the bookmark there. Everything you earned is brought in within a few seconds.</span>
          </li>
        </ol>
      </section>
      {state.value!.canBrowse && (
        <section>
          <h3>Automatically With a Hidden Browser</h3>
          <HiddenBrowser />
        </section>
      )}
      {!(state.value!.canBrowse && settings.value!.browserSync) && (
        <section>
          <h3>Automatically With an Extension</h3>
          <Extension />
        </section>
      )}
      <section>
        <h3>By Hand</h3>
        <Paste onDone={onDone} />
      </section>
    </div>
  );
}

/** Opened by the bookmark. Takes a profile only from seaofthieves.com. */
export function Receive() {
  const text = useSignal("Waiting for your profile");
  const stage = useSignal<"wait" | "done" | "failed">("wait");
  const opener = window.opener as Window | null;
  useEffect(() => {
    let busy = false;
    const onMessage = async (e: MessageEvent) => {
      if (e.origin !== GAME || e.data?.type !== "sot-profile" || busy) return;
      busy = true;
      text.value = "Importing";
      try {
        const r = await send(e.data.data, "Bookmark");
        text.value = `Synced ${r.name}, ${n(r.items)} commendations and achievements`;
        stage.value = "done";
        opener?.postMessage({ type: "sot-done" }, GAME);
        setTimeout(() => close(), 2500);
      } catch (err) {
        text.value = (err as Error).message;
        stage.value = "failed";
      }
    };
    addEventListener("message", onMessage);
    opener?.postMessage({ type: "sot-ready" }, GAME);
    return () => removeEventListener("message", onMessage);
  }, []);
  return (
    <div class="alone">
      <h1>Sync Your Pirate</h1>
      <p class={stage.value === "failed" ? "error" : ""} role="status">
        {opener || stage.value !== "wait" ? text.value : "Your browser kept this window apart from the game's page. Use Copy Data there, then paste it here."}
      </p>
      {(!opener || stage.value === "failed") && (
        <Paste
          onDone={() => {
            stage.value = "done";
            text.value = "Synced. You can close this window.";
          }}
        />
      )}
      {stage.value === "done" && (
        <a class="btn p" href="/">
          Open the companion
        </a>
      )}
    </div>
  );
}

/** The password is APP_TOKEN on the server. A device that is already signed in can hand out a short code instead. */
export function Login({ onDone }: { onDone: () => void }) {
  const given = useSignal("");
  const show = useSignal(false);
  const busy = useSignal(false);
  const error = useSignal("");
  const signIn = async (token: string) => {
    busy.value = true;
    error.value = "";
    try {
      await api("POST", "/login", { token });
      onDone();
      await loadState();
    } catch (err) {
      error.value = (err as Error).message;
    }
    busy.value = false;
  };
  useEffect(() => {
    const { page, arg } = route.peek();
    if (page !== "join") return;
    go("dashboard");
    void signIn(arg);
  }, []);
  return (
    <form
      class="alone"
      onSubmit={(e) => {
        e.preventDefault();
        void signIn(given.value);
      }}
    >
      <img src="/icon.svg" alt="" width="64" height="64" />
      <h1>Sign In</h1>
      {/* Lets password managers save and fill this in like any other account. */}
      <input type="text" name="username" value="companion" autocomplete="username" hidden readOnly />
      <div class="inline">
        <input class="fld" name="password" type={(show.value ? "text" : "password") as "text"} aria-label="Password or code" placeholder="Password or 6-digit code" autocomplete="current-password" autofocus value={given.value} onInput={(e) => (given.value = e.currentTarget.value)} />
        <button type="button" class="btn" aria-pressed={show.value} onClick={() => (show.value = !show.value)}>
          {show.value ? "Hide" : "Show"}
        </button>
      </div>
      {error.value && (
        <p class="error" role="alert">
          {error.value}
        </p>
      )}
      <button class="btn p" disabled={busy.value || !given.value.trim()}>
        {busy.value ? "Signing in" : "Sign in"}
      </button>
      <p class="mut">You only do this once per browser. Signed in somewhere else? Get a code there under Settings, Add a Device. The password is the APP_TOKEN set on your server.</p>
    </form>
  );
}
