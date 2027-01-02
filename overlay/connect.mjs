/** Finding and signing in to the companion. Apart from the window code, so it can be tested without it. */

/** "nas:5070" as "http://nas:5070", or null when it can't be an address. */
export function address(given) {
  const text = String(given ?? "").trim();
  const full = /^[a-z]+:\/\//i.test(text) ? text : `http://${text}`;
  if (!text || !URL.canParse(full)) return null;
  const { protocol, origin } = new URL(full);
  return protocol === "http:" || protocol === "https:" ? origin : null;
}

/** Whether the overlay can use the companion at `url`, signing in first when a code is given. */
export async function check(fetcher, url, code = "") {
  const ask = (path, options) => fetcher(`${url}/api${path}`, { ...options, signal: AbortSignal.timeout(8000) });
  try {
    if (code) {
      const res = await ask("/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: code }) });
      if (!res.ok) return { signIn: true, error: (await res.json().catch(() => null))?.error ?? "Signing in didn't work." };
    }
    const res = await ask("/timers");
    const data = await res.json().catch(() => null);
    if (res.ok && Array.isArray(data?.pans)) return { ok: true };
    if (res.status === 401 && data?.signIn) return { signIn: true, error: code ? "Signing in didn't work." : "This companion needs a password or a code." };
    const health = await (await ask("/health")).json().catch(() => null);
    return health?.ok ? { old: true, error: "That companion is too old for the overlay. Update it, then try again." } : { error: "There is no companion at that address." };
  } catch {
    return { error: "The companion can't be reached. Check that it's running." };
  }
}
