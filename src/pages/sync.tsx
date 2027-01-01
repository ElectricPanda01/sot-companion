/** Every way to bring a profile in, and the small window the bookmark opens. */
import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { ago } from "../../shared/time.ts";
import { buildBookmarklet, GAME, PROFILE_URL } from "../bookmarklet.ts";
import { api, copyText, loadState, now, requestSync, saveSettings, say, settings, state } from "../store.ts";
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
        throw new Error("That Isn't Complete Profile Data. Copy It Again, from the First { to the Last }.");
      }
      const r = await send(data, source);
      say(`Synced ${r.name}, ${n(r.items)} Commendations and Achievements`);
      text.value = "";
      onDone?.();
    } catch (e) {
      error.value = (e as Error).message;
    }
    busy.value = false;
  };
  return (
    <div class="form">
      <textarea class="fld code" aria-label="Profile Data" rows={3} placeholder="Paste Profile Data Here" value={text.value} onInput={(e) => (text.value = e.currentTarget.value)} />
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
          Choose a File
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

function Helper() {
  const h = state.value!.helper;
  const s = settings.value!;
  const STATES: Record<string, string> = { idle: "Waiting for the Next Sync", syncing: "Syncing Now", "sign-in": "Sign In Needed", paused: "Paused", error: "Needs Attention" };
  return (
    <>
      <p>
        <b class={h.connected ? "good" : ""}>{h.connected ? (STATES[h.state] ?? "Connected") : "Not Connected"}</b>
        {h.connected && h.message && <span class="mut"> {h.message}</span>}
        {!h.connected && h.lastSeen && <span class="mut"> Last Seen {ago(h.lastSeen, now.value)}</span>}
      </p>
      {!h.connected && (
        <>
          <p class="mut">An Extension for Edge or Chrome Syncs for You While Your Browser Is Open. It Uses the Sign-In You Already Have on the Game's Site.</p>
          <ol>
            <li>
              <span>
                Open <code>edge://extensions</code> or <code>chrome://extensions</code> and Turn On Developer Mode.
              </span>
            </li>
            <li>
              <span>
                Choose Load Unpacked and Pick the <code>extension</code> Folder from the App's Files.
              </span>
            </li>
            <li>
              <span>
                Connect It to <code>{location.origin}</code> with Your Access Token.
              </span>
            </li>
          </ol>
        </>
      )}
      {h.connected && h.state === "sign-in" && (
        <div class="btns">
          <Out href={PROFILE_URL}>Sign In on the Game's Site</Out>
        </div>
      )}
      {(h.connected || h.lastSeen) && (
        <>
          <Switch label="Sync Automatically" on={s.syncEnabled} onChange={(syncEnabled) => saveSettings({ syncEnabled })} />
          <div class="btns">
            <label class="inline">
              Every
              <select class="fld pickone" value={s.syncMinutes} onChange={(e) => saveSettings({ syncMinutes: Number(e.currentTarget.value) })}>
                {[...new Set([5, 10, 15, 30, 60, s.syncMinutes])].sort((a, b) => a - b).map((m) => (
                  <option value={m}>{m} Minutes</option>
                ))}
              </select>
            </label>
            <button class="btn" disabled={!h.connected} onClick={() => requestSync()}>
              Sync Now
            </button>
          </div>
        </>
      )}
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
            <span>Drag This Button to Your Bookmarks Bar. You Only Do This Once.</span>
            <div class="btns">
              <a class="btn p" href={code} draggable onClick={(e) => (e.preventDefault(), say("Drag It to Your Bookmarks Bar Instead of Clicking It"))}>
                <Icon name="sync" />
                Sync Pirate
              </a>
              <button class="btn" onClick={async () => ((await copyText(code)) ? say("Copied. Paste It as the Address of a New Bookmark.") : say("Your Browser Blocked Copying. Drag the Button Instead.", true))}>
                Copy Instead
              </button>
            </div>
          </li>
          <li>
            <span>Open Your Profile and Sign In with Your Xbox Account If It Asks.</span>
            <div class="btns">
              <Out href={PROFILE_URL}>Open My Profile</Out>
            </div>
          </li>
          <li>
            <span>Click the Bookmark There. Everything You Earned Is Brought in Within a Few Seconds.</span>
          </li>
        </ol>
      </section>
      <section>
        <h3>Automatically</h3>
        <Helper />
      </section>
      <section>
        <h3>By Hand</h3>
        <Paste onDone={onDone} />
      </section>
    </div>
  );
}

/** Opened by the bookmark. Takes a profile only from seaofthieves.com. */
export function Receive() {
  const text = useSignal("Waiting for Your Profile");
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
        text.value = `Synced ${r.name}, ${n(r.items)} Commendations and Achievements`;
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
        {opener || stage.value !== "wait" ? text.value : "Your Browser Kept This Window Apart from the Game's Page. Use Copy Data There, Then Paste It Here."}
      </p>
      {(!opener || stage.value === "failed") && (
        <Paste
          onDone={() => {
            stage.value = "done";
            text.value = "Synced. You Can Close This Window.";
          }}
        />
      )}
      {stage.value === "done" && (
        <a class="btn p" href="/">
          Open the Companion
        </a>
      )}
    </div>
  );
}

export function Login({ onDone }: { onDone: () => void }) {
  const token = useSignal("");
  const error = useSignal("");
  const submit = async (e: Event) => {
    e.preventDefault();
    try {
      await api("POST", "/login", { token: token.value });
      onDone();
      await loadState();
    } catch (err) {
      error.value = (err as Error).message;
    }
  };
  return (
    <form class="alone" onSubmit={submit}>
      <h1>Sign In</h1>
      <p class="mut">Enter the Access Token You Set as APP_TOKEN on the Server. This Browser Remembers It.</p>
      <input class="fld" type="password" aria-label="Access Token" autocomplete="current-password" autofocus value={token.value} onInput={(e) => (token.value = e.currentTarget.value)} />
      {error.value && (
        <p class="error" role="alert">
          {error.value}
        </p>
      )}
      <button class="btn p" disabled={!token.value.trim()}>
        Sign In
      </button>
    </form>
  );
}
