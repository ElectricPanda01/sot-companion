/** Shows notifications while the companion is closed, and opens the right page when one is clicked. It keeps no copy of the app. */
addEventListener("install", () => skipWaiting());
addEventListener("activate", (e) => e.waitUntil(clients.claim()));

addEventListener("push", (e) => {
  const note = e.data?.json() ?? {};
  e.waitUntil(registration.showNotification(note.title ?? "Sea of Thieves Companion", { body: note.text ?? "", tag: note.tag, renotify: !!note.tag, icon: "/icon-192.png", data: { open: note.open } }));
});

addEventListener("notificationclick", (e) => {
  e.notification.close();
  // Only ever a page of the companion itself.
  const wanted = new URL(e.notification.data?.open ?? "/", location.origin);
  const url = wanted.origin === location.origin ? wanted.href : location.origin;
  e.waitUntil(
    (async () => {
      const open = (await clients.matchAll({ type: "window", includeUncontrolled: true })).find((c) => new URL(c.url).pathname === "/");
      if (!open) return clients.openWindow(url);
      open.postMessage({ type: "open", url });
      return open.focus();
    })(),
  );
});
