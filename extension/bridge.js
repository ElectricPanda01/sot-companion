// Runs on the companion's own page. It passes on one thing: "check in with the companion now".
addEventListener("message", (e) => {
  if (e.source === window && e.origin === location.origin && e.data?.type === "sot-check-in") chrome.runtime.sendMessage({ type: "beat" }).catch(() => {});
});
