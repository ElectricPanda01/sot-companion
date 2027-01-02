/** Notifications and installing, on this device. Both need an address the browser trusts: HTTPS with a valid certificate, or localhost. */
import { signal } from "@preact/signals";
import type { NoteTopic } from "../shared/notify.ts";
import { api, stored } from "./store.ts";

export const secure = isSecureContext;
/** iPhones and iPads only have notifications in an installed app. */
export const apple = "standalone" in navigator;
export const installed = signal(matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);
export const supported = secure && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** What this device wants to hear about. Kept here too, so it can sign up again by itself. */
export const topics = stored<NoteTopic[]>("notifyTopics", []);

interface InstallPrompt extends Event { prompt: () => Promise<unknown> }
export const installer = signal<InstallPrompt | null>(null);
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installer.value = e as InstallPrompt;
});
addEventListener("appinstalled", () => ((installer.value = null), (installed.value = true)));

async function worker() {
  try {
    await navigator.serviceWorker.register("/sw.js");
    return await navigator.serviceWorker.ready;
  } catch {
    throw new Error("The browser refused to set up notifications. That happens when this address has no valid SSL certificate.");
  }
}
async function subscription() {
  const { pushManager } = await worker();
  const { key } = await api<{ key: string }>("GET", "/push");
  const old = await pushManager.getSubscription();
  const same = old?.options.applicationServerKey && btoa(String.fromCharCode(...new Uint8Array(old.options.applicationServerKey))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "") === key;
  if (old && same) return old;
  await old?.unsubscribe(); // from a companion whose data was replaced
  try {
    return await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  } catch {
    throw new Error("This browser couldn't sign up for notifications. Check that it's online and that they're allowed for it in your system settings.");
  }
}
const put = async (wanted: NoteTopic[]) => {
  const sub = await subscription();
  await api("PUT", "/push", { subscription: sub.toJSON(), topics: wanted, zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  return sub;
};

/** Call it from a click: browsers only ask for permission then. */
export async function setTopic(id: NoteTopic, on: boolean) {
  if (on && (await Notification.requestPermission()) !== "granted") throw new Error("Notifications are blocked for this address. Allow them in the browser's site settings, then try again.");
  const wanted = on ? [...topics.peek().filter((t) => t !== id), id] : topics.peek().filter((t) => t !== id);
  await put(wanted);
  topics.value = wanted;
}
export async function testNotification() {
  const sub = await put(topics.peek());
  await api("POST", "/push/test", { endpoint: sub.endpoint });
}

/** Browsers can replace a sign-up at any time, so it is confirmed whenever the app opens. */
export function keepSubscribed() {
  if (!supported) return;
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.type === "open" && new URL(e.data.url).origin === location.origin) location.href = e.data.url;
  });
  if (!topics.peek().length) return;
  if (Notification.permission === "granted") void put(topics.peek()).catch(() => {});
  else topics.value = [];
}
