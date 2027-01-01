import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

const at = (f: string) => new URL(`../extension/${f}`, import.meta.url);
const text = (f: string) => fs.readFileSync(at(f), "utf8");

// The image is built without the extension, so there is nothing to check there.
test("every file the extension names is there, and it asks for no more than it needs", { skip: !fs.existsSync(at("manifest.json")) }, () => {
  const m = JSON.parse(text("manifest.json"));
  const files = [...Object.values<string>(m.icons), ...Object.values<string>(m.action.default_icon), m.action.default_popup, m.options_ui.page, m.background.service_worker, "bridge.js"];
  for (const page of [m.action.default_popup, m.options_ui.page]) files.push(...[...text(page).matchAll(/(?:src|href)="([^":]+)"/g)].map((x) => x[1]));
  for (const f of files) assert.ok(fs.existsSync(at(f)), f);
  assert.deepEqual(m.permissions, ["alarms", "scripting", "storage"]);
  assert.deepEqual(m.host_permissions, ["https://www.seaofthieves.com/*"]);
});
