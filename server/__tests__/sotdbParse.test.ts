import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { checkParseHealth, classifyCosmetic, computeTarget, parseBreadcrumb, parseCategoryCards, parseCommendationCards } from "../scrapers/sotdbParse";

// Real sotdb.gg pages captured 2026-11-14. If sotdb changes its markup, refresh these fixtures and
// these tests will show exactly which field stopped parsing.
const fixture = (name: string) => fs.readFileSync(path.join(__dirname, "__fixtures__", name), "utf8");

describe("parseCommendationCards", () => {
  const sunken = parseCommendationCards(fixture("category-sunken-curse.html"));

  it("finds every card on a category page with stable ids and permalinks", () => {
    expect(sunken).toHaveLength(7);
    expect(sunken.map((c) => c.sotdbId)).toEqual([681, 682, 683, 684, 685, 686, 687]);
    expect(sunken[1].url).toBe("https://sotdb.gg/commendation/682/master-sapphire-curse-breaker/");
  });

  it("strips the permalink glyph from names (no '&#x29C9;' / '⧉')", () => {
    expect(sunken[1].name).toBe("Master Sapphire Curse Breaker");
    expect(sunken.every((c) => !/[⧉&#]/.test(c.name))).toBe(true);
  });

  it("derives the target from the description when 'Total Required' is absent", () => {
    expect(sunken[1].maxProgress).toBe(15);
    expect(sunken[0].maxProgress).toBe(3);
  });

  it("parses description, image and rewards", () => {
    const card = sunken[1];
    expect(card.description).toBe("Destroy 15 Sapphire Cursed Mermaid Statues.");
    expect(card.image).toMatch(/^https:\/\/sotdb\.gg\/media\/commendation_images\//);
    expect(card.rewardItems).toEqual([
      expect.objectContaining({ name: "Sovereign Eyepatch", type: "Clothing & Vanity", link: "https://sotdb.gg/cosmetic/8836/" }),
    ]);
  });

  it("parses multi-grade commendations and uses the final grade as the target", () => {
    const warChest = parseCommendationCards(fixture("category-war-chest.html"));
    expect(warChest.length).toBeGreaterThan(30);
    const graded = warChest.find((c) => c.grades.length >= 2)!;
    expect(graded.grades[0]).toEqual({ name: "Grade 1", requirement: "1 times" });
    expect(graded.maxProgress).toBe(parseInt(graded.grades[graded.grades.length - 1].requirement, 10));
  });

  it("parses a single commendation detail page (h1 title, id from links)", () => {
    const [card] = parseCommendationCards(fixture("commendation-682.html"));
    expect(card).toMatchObject({ sotdbId: 682, name: "Master Sapphire Curse Breaker", maxProgress: 15 });
    expect(card.rewardItems[0].name).toBe("Sovereign Eyepatch");
  });

  it("ends the last card at its own closing tag (doesn't swallow the faction's level-unlock grid)", () => {
    const gh = parseCommendationCards(fixture("category-gold-hoarders.html"));
    const last = gh[gh.length - 1];
    expect(last.sotdbId).toBe(28);
    expect(last.rewardItems.length).toBeGreaterThan(0);
    expect(last.rewardItems.every((r) => !/^LVL \d+$/i.test(r.name))).toBe(true);
    expect(gh.flatMap((c) => c.rewardItems).some((r) => /Measly Hoarder Shovel/.test(r.name))).toBe(false);
  });

  it("reports healthy parses as ok", () => {
    expect(checkParseHealth("sunken", sunken)).toEqual({ ok: true, warnings: [] });
  });
});

describe("parseCategoryCards", () => {
  it("lists the top-level categories on the home page", () => {
    const roots = parseCategoryCards(fixture("home.html"));
    expect(roots.map((r) => r.url)).toEqual(expect.arrayContaining(["/category/10/adventures-at-sea/", "/category/8/tall-tales/", "/category/85/milestones/"]));
  });

  it("decodes sub-category names", () => {
    const groups = parseCategoryCards(fixture("category-tall-tales.html"));
    expect(groups.map((g) => g.name)).toContain("A Pirate's Life");
  });
});

describe("parseBreadcrumb", () => {
  it("returns the category path from JSON-LD", () => {
    expect(parseBreadcrumb(fixture("commendation-682.html"))).toEqual(["Adventures At Sea", "The Sunken Curse", "Master Sapphire Curse Breaker"]);
  });
});

describe("computeTarget", () => {
  it("does not mistake an amount of gold for a count", () => {
    expect(computeTarget("", [], "Sell a chest worth 10,000 gold")).toBe(1);
  });
  it("prefers an explicit Total Required", () => {
    expect(computeTarget("<strong>Total Required:</strong> 1,250", [], "Kill 5 things")).toBe(1250);
  });
});

describe("classifyCosmetic", () => {
  it("classifies by the item noun at the end of the name", () => {
    expect(classifyCosmetic("Admiral Double Barrel Pistol")).toBe("Weapon");
    expect(classifyCosmetic("Sovereign Sails")).toBe("Ship Customization");
    expect(classifyCosmetic("Sovereign Eyepatch")).toBe("Clothing & Vanity");
    expect(classifyCosmetic("Legendary Capstan")).toBe("Ship Customization");
    expect(classifyCosmetic("Legendary Compass")).toBe("Equipment");
    expect(classifyCosmetic("Mystery Thing")).toBe("Cosmetic");
  });

  it("does not match fragments inside other words", () => {
    expect(classifyCosmetic("Scarlet Sails")).toBe("Ship Customization"); // used to be clothing ("scar")
    expect(classifyCosmetic("Cursed Sails")).toBe("Ship Customization"); // used to be clothing ("curse")
    expect(classifyCosmetic("Shattered Hull")).toBe("Ship Customization"); // used to be clothing ("hat")
    expect(classifyCosmetic("Legendary Treasure Seeker Costume")).toBe("Clothing & Vanity");
    expect(classifyCosmetic("Whatever Bucket")).toBe("Equipment");
  });
});
