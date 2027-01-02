// Uses the theme picked in the companion. The last one is kept at hand so the page doesn't flash in another.
const wear = (theme) => {
  if (theme) document.documentElement.dataset.theme = localStorage.theme = theme;
};
wear(localStorage.theme);
chrome.storage.local.get("view").then((s) => wear(s.view?.theme));
chrome.storage.onChanged.addListener((c) => wear(c.view?.newValue?.theme));
