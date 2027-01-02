import assert from "node:assert/strict";
import { test } from "node:test";
import { companyStanding } from "../shared/companies.ts";
import { pickLoadout, WEAPONS } from "../shared/facts.ts";
import { type Filter, filterItems, groupsOf } from "../shared/filter.ts";
import { type Block, BLOCKS, changeBlock, cleanLayout, COLUMNS, DEFAULT_LAYOUT, moveItem, nudge, phoneFromDesktop, setHidden } from "../shared/layout.ts";
import { monthWeeks } from "../shared/month.ts";
import { floorPercent, gradeSegments, progressOf } from "../shared/progress.ts";
import { shareText } from "../shared/share.ts";
import { clockTime, countdown, duration, goldRushStatus, ledgerReset, stopwatchText } from "../shared/time.ts";
import type { Item, Session } from "../shared/types.ts";

const D = DEFAULT_LAYOUT.desktop;
const find = (l: Block[], id: string) => l.find((b) => b.id === id)!;
/** No two visible blocks touch the same cell, and none sits outside the grid. */
function sound(list: Block[]) {
  const cells = new Set<string>();
  for (const b of list.filter((v) => !v.hidden)) {
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= COLUMNS, `${b.id} is outside the grid`);
    for (let x = b.x; x < b.x + b.w; x++)
      for (let y = b.y; y < b.y + b.h; y++) {
        assert.ok(!cells.has(`${x},${y}`), `${b.id} overlaps at ${x},${y}`);
        cells.add(`${x},${y}`);
      }
  }
}

test("the default layout is sound and fits 864 pixels", () => {
  sound(D);
  assert.deepEqual(cleanLayout(DEFAULT_LAYOUT), DEFAULT_LAYOUT);
  assert.ok(Math.max(...D.map((b) => b.y + b.h)) * 28 - 16 + 70 + 16 <= 864);
});

test("dragging a block past half of its neighbour trades places", () => {
  const moved = changeBlock(D, "companies", { y: 7 });
  assert.equal(find(moved, "pinned").y, 0);
  assert.equal(find(moved, "companies").y, 13);
  assert.equal(find(changeBlock(D, "companies", { y: 6 }), "companies").y, 0, "a small drag changes nothing");
  sound(moved);
});

test("sizes stop at the grid edge and at what the content needs", () => {
  assert.equal(find(changeBlock(D, "goals", { w: 99 }), "goals").w, 3);
  assert.equal(find(changeBlock(D, "goals", { h: 1 }), "goals").h, 5);
  const narrow = find(changeBlock(D, "companies", { w: 4 }), "companies");
  assert.ok(narrow.h >= 17, "two rows of emblems need more height");
});

test("any run of moves leaves a sound layout", () => {
  let seed = 7;
  const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  let list = D;
  for (let k = 0; k < 2000; k++) {
    const id = BLOCKS[random(BLOCKS.length)].id;
    const kind = random(4);
    if (kind === 0) list = changeBlock(list, id, { x: random(14) - 1, y: random(50) - 2 });
    else if (kind === 1) list = changeBlock(list, id, { w: random(15), h: random(30) });
    else if (kind === 2) list = setHidden(list, id, random(2) === 0);
    else list = nudge(list, id, random(3) - 1, random(2) ? 1 : -1);
    sound(list);
    assert.equal(list.length, BLOCKS.length);
  }
});

test("one key press moves a block past its neighbour", () => {
  const up = nudge(D, "goals", 0, -1);
  assert.ok(find(up, "goals").y < find(up, "events").y);
  const down = nudge(D, "companies", 0, 1);
  assert.ok(find(down, "companies").y > find(down, "pinned").y);
  assert.equal(nudge(D, "companies", 0, -1), D, "nothing above it");
});

test("hidden blocks leave no gap and come back at the bottom", () => {
  const hidden = setHidden(D, "companies", true);
  assert.equal(find(hidden, "pinned").y, 0);
  const back = setHidden(hidden, "companies", false);
  assert.ok(find(back, "companies").y > 0);
  sound(back);
});

test("phone order follows the desktop, hidden blocks last", () => {
  const phone = phoneFromDesktop(setHidden(D, "hourglass", true));
  assert.equal(phone[0].id, "companies");
  assert.deepEqual(phone.at(-1), { id: "hourglass", hidden: true });
  assert.equal(moveItem(phone, "notes", 0)[0].id, "notes");
  assert.equal(moveItem(phone, "notes", 99).at(-1)!.id, "notes");
});

test("a damaged layout is repaired", () => {
  for (const bad of [null, 5, {}, { desktop: "x", phone: [1] }, { desktop: [{ id: "goals", x: -4, y: 1e9, w: "a", h: null }, { id: "evil" }], phone: [{ id: "goals" }, { id: "goals" }, { id: "evil" }] }]) {
    const l = cleanLayout(bad);
    sound(l.desktop);
    assert.deepEqual(l.desktop.map((b) => b.id).sort(), BLOCKS.map((b) => b.id).sort());
    assert.deepEqual(l.phone.map((b) => b.id).sort(), BLOCKS.map((b) => b.id).sort());
  }
});

const item = (o: Partial<Item>): Item => ({
  id: "a", kind: "commendation", name: "A", description: "", company: "gold-hoarders", group: "", arc: "", image: "", completed: false, value: 0, threshold: 10, target: 10,
  grade: 1, maxGrade: 1, legacy: false, known: true, rewardCount: 0, needs: [], ...o,
});

test("only finished items read 100%", () => {
  assert.equal(floorPercent(999, 1000), 99);
  assert.equal(floorPercent(1000, 1000), 99);
  assert.equal(floorPercent(5, 0), 0);
  assert.equal(progressOf(item({ completed: true })).percent, 100);
  assert.equal(progressOf(item({ target: 0, threshold: 0 })).text, "Not completed");
});

test("grade bars fill earlier grades and part of the current one", () => {
  const steps = [10, 20, 50].map((need, k) => ({ grade: k + 1, need, unit: "" }));
  assert.deepEqual(gradeSegments(item({ value: 15, threshold: 20, target: 50, grade: 2, maxGrade: 3 }), steps), [1, 0.5, 0]);
});

test("filters combine, and the closest to finished comes first", () => {
  const list = [
    item({ id: "far", name: "Far", value: 1 }),
    item({ id: "near", name: "Near", value: 9, description: "Sell the Chest’s loot" }),
    item({ id: "done", name: "Done", completed: true }),
    item({ id: "old", name: "Old", legacy: true, value: 5 }),
    item({ id: "x", name: "Xbox", kind: "achievement", value: 50 }),
    item({ id: "tale", name: "Tale", company: "tall-tales", arc: "Shores", group: "Wild Rose", value: 2 }),
  ];
  const f: Filter = { company: "", group: "", status: "open", kinds: ["commendation"], sort: "closest", search: "" };
  const ids = (p: Partial<Filter>) => filterItems(list, { ...f, ...p }).map((i) => i.id);
  assert.deepEqual(ids({}), ["near", "tale", "far"]);
  assert.deepEqual(ids({ sort: "furthest" }), ["far", "tale", "near"]);
  assert.deepEqual(ids({ kinds: ["commendation", "legacy"] }), ["near", "old", "tale", "far"]);
  assert.deepEqual(ids({ status: "done" }), ["done"]);
  assert.deepEqual(ids({ company: "tall-tales", group: "Shores" }), ["tale"]);
  assert.deepEqual(ids({ search: "chest's SELL" }), ["near"]);
  assert.deepEqual(groupsOf(list, "tall-tales", ["commendation"]).map((g) => [g.name, g.total, [...g.inside]]), [["Shores", 1, ["Wild Rose"]]]);
});

test("Gold Rush runs at 01:00 and 17:00 UTC and pauses for Gold & Glory", () => {
  const at = Date.parse("2026-03-10T17:30:00Z");
  assert.deepEqual([goldRushStatus(at).active, goldRushStatus(at).ms], [true, 1_800_000]);
  const blocked = goldRushStatus(at, [{ title: "Gold & Glory", start: "2026-03-10T10:00:00Z", end: "2026-03-12T10:00:00Z" }]);
  assert.equal(blocked.active, false);
  assert.equal(blocked.suspendedBy, "Gold & Glory");
  assert.equal(new Date(blocked.next!.start).toISOString(), "2026-03-12T17:00:00.000Z");
});

test("times read clearly", () => {
  assert.equal(countdown(26 * 3_600_000), "1 d 2 h");
  assert.equal(stopwatchText(3725), "1:02:05");
  assert.equal(duration(125), "2 h 05 m");
  assert.equal(ledgerReset(new Date(2026, 1, 28)).when, "today");
  assert.equal(ledgerReset(new Date(2026, 1, 27)).when, "tomorrow");
});

test("the month shows each event once per week without collisions", () => {
  const t = (d: number, h = 0) => new Date(2026, 2, d, h).getTime();
  const weeks = monthWeeks(2026, 2, [
    { id: "long", start: t(5, 10), end: t(12, 10) },
    { id: "one", start: t(6), end: t(7) },
    { id: "late", start: t(31, 20), end: t(33) },
  ]);
  assert.equal(weeks[0].days[0].getDay(), 0);
  assert.equal(weeks.length, 5);
  assert.deepEqual(weeks[0].bars.map((b) => [b.id, b.from, b.to, b.lane]), [["long", 4, 6, 0], ["one", 5, 5, 1]]);
  assert.deepEqual(weeks[1].bars.map((b) => [b.id, b.from, b.to, b.opens, b.closes]), [["long", 0, 4, false, true]]);
  assert.equal(weeks[4].bars[0].id, "late");
});

test("distinctions are 100 levels each and stop at five", () => {
  const at = (level: number) => companyStanding({ id: "gold-hoarders", level, progress: 0 });
  assert.deepEqual([at(100).distinction, at(101).distinction, at(501).distinction], [0, 1, 5]);
  assert.equal(at(445).level, 45);
  assert.ok(at(501).maxed && !at(500).maxed);
});

test("shared sessions say what was spent and leave out what isn't ticked", () => {
  const s: Session = { id: 1, startedAt: "2026-03-10T17:30:00Z", endedAt: "2026-03-10T19:30:00Z", minutes: 120, notes: "Secret", excluded: false, edited: false, gold: 500, doubloons: 0, ancientCoins: 0, spent: { gold: 1200, doubloons: 0, ancientCoins: 0 }, levels: [{ company: "gold-hoarders", gained: 2, level: 12 }], unlocks: [], battles: { servants: { battles: 5, wins: 4 }, guardians: { battles: 2, wins: 1 } }, media: [] };
  const text = shareText(s, "plain", { money: true, battles: true, levels: true, unlocks: true, notes: false });
  assert.match(text, /\+500/);
  assert.match(text, /Spent 1,200 gold/);
  assert.match(text, /Gold Hoarders \+2/);
  assert.match(text, /Hourglass: 5 won, 2 lost \(71%\)/);
  assert.doesNotMatch(text, /Secret/);
});

test("a time zone set on the server is used as it is", () => {
  const t = "2026-07-01T17:00:00Z";
  assert.match(clockTime(t, "America/Los_Angeles"), /10:00/);
  assert.match(clockTime(t, "utc"), /5:00|17:00/);
});

test("two different weapons, whatever the dice say", () => {
  for (const a of [0, 0.5, 0.999]) for (const b of [0, 0.5, 0.999]) {
    const rolls = [a, b];
    const [x, y] = pickLoadout(() => rolls.shift()!);
    assert.notEqual(x, y);
    assert.ok(WEAPONS.includes(x) && WEAPONS.includes(y));
  }
});
