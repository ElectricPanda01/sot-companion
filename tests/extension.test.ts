/** The extension is loaded as a plain folder, so it carries its own copies of the app's colors and coins. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

test("the extension's copies match the app", () => {
  const text = (file: string) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const copies = { "src/tokens.css": "tokens.css", "public/currency/gold.svg": "icons/gold.svg", "public/currency/doubloons.svg": "icons/doubloons.svg", "public/currency/ancient-coins.svg": "icons/ancient-coins.svg" };
  for (const [from, to] of Object.entries(copies)) assert.equal(text(`extension/${to}`), text(from), `Copy ${from} to extension/${to}`);
});
