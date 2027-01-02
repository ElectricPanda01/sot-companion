/** The extension is loaded as a plain folder, so nothing else checks it. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

const at = (f: string) => new URL(`../${f}`, import.meta.url);
const text = (f: string) => fs.readFileSync(at(f), "utf8").replace(/\r\n/g, "\n");

test("every file the extension names is there, and it asks for no more than it needs", () => {
  const m = JSON.parse(text("extension/manifest.json"));
  const files = [...Object.values<string>(m.icons), ...Object.values<string>(m.action.default_icon), m.action.default_popup, m.options_ui.page, m.background.service_worker, "bridge.js"];
  for (const page of [m.action.default_popup, m.options_ui.page]) files.push(...[...text(`extension/${page}`).matchAll(/(?:src|href)="([^":]+)"/g)].map((x) => x[1]));
  for (const f of files) assert.ok(fs.existsSync(at(`extension/${f}`)), f);
  assert.deepEqual(m.permissions, ["alarms", "scripting", "storage"]);
  assert.deepEqual(m.host_permissions, ["https://www.seaofthieves.com/*"]);
});

test("the extension's copies of the app's colors and coins match", () => {
  const copies = { "src/tokens.css": "tokens.css", "public/currency/gold.svg": "icons/gold.svg", "public/currency/doubloons.svg": "icons/doubloons.svg", "public/currency/ancient-coins.svg": "icons/ancient-coins.svg" };
  for (const [from, to] of Object.entries(copies)) assert.equal(text(`extension/${to}`), text(from), `Copy ${from} to extension/${to}`);
});
