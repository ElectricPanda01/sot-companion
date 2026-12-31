import fs from "fs";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { canonicalKey, decodeHtmlEntities } from "../lib/text";
import { resolveMediaPath, sanitizeBaseName } from "../routes/media";
import { mapHourglass, mapSotImportedData } from "../services/profileMapper";
import { analyzeSession, diffUnlocks } from "../services/sessionAnalysis";
import { readJson, writeJson } from "../storage/jsonStore";
import { clampInterval } from "../storage/settings";
import { validateState } from "../storage/userState";
import { hasProfileData } from "../storage/profileStore";

describe("text helpers", () => {
  it("decodes named and numeric entities", () => {
    expect(decodeHtmlEntities("Pirate&#x27;s &amp; &#10697; &quot;Life&quot;")).toBe("Pirate's & ⧉ \"Life\"");
  });
  it("canonicalKey ignores case, punctuation and entities", () => {
    expect(canonicalKey("A Pirate&#x27;s Life")).toBe(canonicalKey("a pirates life"));
  });
});

describe("session analysis", () => {
  it("diffs unlocks by canonical name in linear time", () => {
    const base = [{ name: "Hunter's Call", completed: false }, { name: "Done Before", completed: true }];
    const curr = [{ name: "Hunters Call", completed: true }, { name: "Done Before", completed: true }, { name: "Brand New", completed: true }];
    expect(diffUnlocks(curr, base)).toEqual(["Hunters Call", "Brand New"]);
  });

  it("counts gains from a faction level of 0", () => {
    const result = analyzeSession({
      baselineSnapshot: { gold: 100, factions: { "Gold Hoarders": 0 } },
      currentSnapshot: { gold: 250, factions: { "Gold Hoarders": 2 } },
      sessionStartTime: new Date(Date.now() - 30 * 60000).toISOString(),
    });
    expect(result.current_session.currencies_earned.gold).toBe(150);
    expect(result.current_session.faction_advancement).toEqual([{ faction: "Gold Hoarders", levels_gained: 2, new_level: 2 }]);
    expect(result.current_session.duration_minutes).toBe(30);
  });
});

describe("profile mapper", () => {
  const raw = {
    gamertag: "Test Pirate",
    balance: { gold: "1,234", doubloons: 5, ancientCoins: 7 },
    reputation: {
      GoldHoarders: {
        Level: 42,
        Emblems: {
          Emblems: [
            { DisplayName: "Chest Finder", Threshold: 10, Value: 4, Image: "ABC123.png", Description: "You found 10 chests" },
            { DisplayName: "Known Image", Threshold: 1, Value: 1, Image: "https://assets.example/2-0/Emblem/Unlocked/XYZ.png", Description: "x" },
          ],
        },
      },
    },
  };

  it("maps identity, currencies and stable ids", () => {
    const a = mapSotImportedData(raw);
    const b = mapSotImportedData(raw);
    expect(a.pirateName).toBe("Test Pirate");
    expect(a.stats).toMatchObject({ gold: 1234, doubloons: 5, ancientCoins: 7 });
    expect(a.achievements.map((x) => x.id)).toEqual(b.achievements.map((x) => x.id));
  });

  it("resolves bare emblem filenames against the payload's own asset path", () => {
    const chest = mapSotImportedData(raw).achievements.find((x) => x.name === "Chest Finder")!;
    expect(chest.image).toBe("https://assets.example/2-0/Emblem/Unlocked/ABC123.png");
    expect(chest).toMatchObject({ progress: 4, maxProgress: 10, completed: false, description: "Find 10 chests" });
  });
});

describe("xbox achievements", () => {
  const map = (name: string, description: string, progress: number) =>
    mapSotImportedData({ achievements: { sorted: [{ achievement: { Name: name, Description: description, Progress: progress } }] } }).achievements.find(
      (a) => a.name === name,
    )!;

  it("is simply completed or not when the description has no count", () => {
    expect(map("Get Wrecked", "The Merchants trade on many routes. Along each, you found sunken loot!", 92)).toMatchObject({
      progress: 0,
      maxProgress: 1,
      completed: false,
      isCommendation: false,
    });
  });

  it("counts a 100% countless achievement as completed", () => {
    expect(map("Got Wrecked", "You found sunken loot!", 100)).toMatchObject({ progress: 1, maxProgress: 1, completed: true });
  });

  it("scales to the stated count, rounding down", () => {
    expect(map("Chest Collector", "You sold 50 chests", 93)).toMatchObject({ progress: 46, maxProgress: 50, completed: false });
    expect(map("Done Deal", "You sold 50 chests", 100)).toMatchObject({ progress: 50, maxProgress: 50, completed: true });
  });
});

describe("hourglass stats", () => {
  const accolade = (id: string, title: string, value: number) => ({ ProgressId: `${id}:x:0`, LocalisedTitle: title, Stats: [{ LocalisedTitle: title, Value: value }] });

  it("maps level, ships sunk and win rate for both allegiances", () => {
    const h = mapHourglass({
      flameheart: { Stats: [{ Name: "FactionB_Ships_Sunk", Value: "57" }] },
      piratelord: { Stats: [{ Name: "FactionG_Ships_Sunk", Value: "48" }] },
      reputation: { Flameheart: { Level: 89, Progress: 0.045 }, PirateLord: { Level: 58, Progress: 0.18 } },
      captaincy: {
        Pirate: {
          Alignments: [
            {
              Id: "03e33e39-8833-406f-9560-c7cb417847c1",
              Title: "The Servant",
              Accolades: [
                accolade("a3325f7c-31a5-482d-a9e1-48a35a9bbc12", "Battles Completed (as Servants)", 118),
                accolade("4e2440ba-9472-4dfb-8ced-c884c4a6a036", "Battles Won Against Guardians by Seeking Foe", 67),
                accolade("fe1fad94-bb56-4c99-9d09-8a3331853318", "Battles Won Against Guardians by Repelling Foe", 2),
              ],
            },
            {
              // Unknown ids: falls back to matching the English titles.
              Id: "other",
              Title: "The Guardian",
              Accolades: [accolade("x", "Battles Completed (as Guardians)", 81), accolade("y", "Battles Won Against Servants by Seeking Foe", 49), accolade("z", "Battles Won Against Servants by Repelling Foe", 4)],
            },
          ],
        },
      },
    })!;
    expect(h.servants).toMatchObject({ level: 89, shipsSunk: 57, battles: 118, wins: 69 });
    expect(h.servants.winRate).toBeCloseTo(58.47, 1);
    expect(h.guardians).toMatchObject({ level: 58, progress: 0.18, shipsSunk: 48, battles: 81, wins: 53 });
  });

  it("reports no win rate when battle records are missing", () => {
    const h = mapHourglass({ reputation: { Flameheart: { Level: 3 } } })!;
    expect(h.servants.winRate).toBeNull();
  });

  it("returns null when the profile has no allegiance data", () => {
    expect(mapHourglass({ reputation: { GoldHoarders: { Level: 3 } } })).toBeNull();
  });
});

describe("storage", () => {
  it("writes JSON atomically and serializes concurrent writes (last call wins)", async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sot-store-")), "state.json");
    await Promise.all([writeJson(file, { n: 1 }), writeJson(file, { n: 2 }), writeJson(file, { n: 3 })]);
    expect(await readJson(file, null)).toEqual({ n: 3 });
    expect(fs.readdirSync(path.dirname(file)).filter((f) => f.endsWith(".tmp"))).toEqual([]);
  });

  it("rejects state payloads that would wipe user data", () => {
    expect(validateState({})).toMatch(/dailyGoals/);
    expect(validateState([])).toBeTruthy();
    expect(validateState({ dailyGoals: [], pinnedAchievements: [] })).toBeNull();
  });

  it("only accepts profile exports that contain game data", () => {
    expect(hasProfileData({ v: 2, gamertag: "x", avatarUrl: "" })).toBe(false);
    expect(hasProfileData({ v: 2, gamertag: "x", balance: {} })).toBe(true);
  });

  it("clamps the auto-sync interval below the setInterval overflow", () => {
    expect(clampInterval(999999)).toBe(1440);
    expect(clampInterval(0)).toBe(1);
    expect(clampInterval("abc")).toBe(15);
  });
});

describe("media path safety", () => {
  it("reduces client-supplied names to a single safe segment", () => {
    expect(sanitizeBaseName("../../user-state/user-data")).toBe("user-state_user-data");
    expect(sanitizeBaseName("20261114_session 3_attachment 1")).toBe("20261114_session_3_attachment_1");
  });
  it("refuses paths that escape the media folder", () => {
    expect(resolveMediaPath("../user-state/user-data.json")).toBeNull();
    expect(resolveMediaPath("..\\x.png")).toBeNull();
    expect(resolveMediaPath(".hidden.png")).toBeNull();
    expect(resolveMediaPath("ok_file-1.png")).toMatch(/ok_file-1\.png$/);
  });
});
