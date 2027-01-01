import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { parseCards, parseCategories, rewardType } from "../server/catalog-parse.ts";
import { buildItems } from "../server/items.ts";
import { parseProfile, profileProblem } from "../server/profile-parse.ts";
import { matchKey } from "../server/text.ts";
import { buildBookmarklet } from "../src/bookmarklet.ts";
import { pirate } from "./pirate.ts";

const page = (name: string) => fs.readFileSync(new URL(`fixtures/${name}.html`, import.meta.url), "utf8");

test("reads companies, guilds, money and commendations", () => {
  const p = parseProfile(pirate());
  assert.deepEqual([p.name, p.title, p.gold, p.doubloons, p.ancientCoins], ["Test Pirate", "Deckhand", 1000, 20, 3]);
  assert.deepEqual(p.guilds, [{ name: "Test Guild", motto: "Onward", level: 203, distinction: 2, progress: 0.4, icon: "Skull with jester hat", colours: "Light blue and navy blue" }]);
  assert.equal(p.hourglass!.guardians.level, 12);
  const by = (n: string) => p.items.find((i) => i.name === n)!;
  assert.equal(by("Finished & Filed").completed, true);
  assert.equal(by("One Off").completed, false, "a missing Completed key means unfinished");
  assert.equal(by("Tide Turner (Legacy)").group, "The Test Tide");
});

test("only the pirate's own milestones are kept, in the game's groups", () => {
  const p = parseProfile(pirate());
  assert.deepEqual(p.milestones, [{ title: "The Voyager", items: [{ id: "miles", label: "Nautical Miles Sailed", value: 12414, level: 4, progress: 0.25, left: 90 }] }]);
  assert.equal(p.lifetimeGold, 50_000);
  assert.deepEqual(parseProfile(pirate(1, { captaincy: undefined })).milestones, []);
});

test("an export from an expired login is refused", () => {
  assert.match(profileProblem({ v: 2, gamertag: "X" })!, /gold balance/);
  assert.match(profileProblem({ balance: { gold: 1 }, reputation: {} })!, /trading company/);
  assert.equal(profileProblem(pirate()), null);
});

test("catalog details join by name, and Xbox twins are linked", () => {
  const steps = [10, 50, 90].map((need, k) => ({ grade: k + 1, need, unit: "" }));
  const row = { sotdbId: 1, key: matchKey("Hoarder of Tests"), name: "Hoarder of Tests", description: "", path: ["Gold Hoarders"], image: "https://example.test/s.png", url: "https://sotdb.gg/commendation/1/x/", steps, rewards: [] };
  const { items, unmatched } = buildItems(parseProfile(pirate()).items, [row]);
  const main = items.find((i) => i.id === "hoarderoftests")!;
  assert.equal(main.target, 90);
  assert.equal(main.twinId, "x-hoarderoftests");
  assert.equal(items.find((i) => i.name.startsWith("Tide Turner"))!.legacy, true);
  assert.equal(unmatched.length, 3);
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
});

test("sotdb.gg pages are read as saved", () => {
  const roots = parseCategories(page("home"));
  assert.ok(roots.length >= 8, `${roots.length} categories`);
  assert.ok(roots.every((r) => r.name && /^\/category\/\d+\//.test(r.url)));
  const cards = [...parseCards(page("category-gold-hoarders")), ...parseCards(page("category-sunken-curse"))];
  assert.ok(cards.length > 10, `${cards.length} cards`);
  assert.ok(cards.every((c) => c.sotdbId > 0 && c.name && c.url.startsWith("https://sotdb.gg/")));
  assert.ok(cards.some((c) => c.steps.length > 1) && cards.some((c) => c.rewards.length));
  assert.equal(parseCards(page("commendation-682"))[0].sotdbId, 682);
  assert.deepEqual(parseCards("<html>Moved</html>"), []);
});

test("rewards are typed by their last words", () => {
  assert.equal(rewardType("Test Eye of Reach"), "Weapon");
  assert.equal(rewardType("Captain's Hat"), "Clothing");
  assert.equal(rewardType("Something Odd"), "Cosmetic");
});

test("the bookmark is valid code and carries no secret", () => {
  const code = buildBookmarklet("http://nas.test:5070");
  assert.ok(code.startsWith("javascript:"));
  const source = decodeURIComponent(code.slice(11));
  assert.doesNotThrow(() => new Function(source));
  assert.match(source, /http:\/\/nas\.test:5070/);
  assert.doesNotMatch(source, /token/i);
});
