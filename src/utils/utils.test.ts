import { describe, expect, it } from "vitest";
import { getAchievementProgress, progressText, unlockName } from "./achievements";
import { getGoldRushStatus, isGoldRushActive, normalizeTimezone } from "./goldRush";
import { buildShareText, DEFAULT_SHARE_CONFIG } from "./share";
import { formatClock, formatDuration, getLedgerResetState } from "./time";

describe("gold rush", () => {
  it("is active 17:00–18:00 and 01:00–02:00 UTC only", () => {
    expect(isGoldRushActive(new Date("2026-11-14T17:30:00Z"))).toBe(true);
    expect(isGoldRushActive(new Date("2026-11-14T01:05:00Z"))).toBe(true);
    expect(isGoldRushActive(new Date("2026-11-14T18:00:00Z"))).toBe(false);
  });

  it("counts down to the next window", () => {
    const s = getGoldRushStatus(new Date("2026-11-14T16:00:00Z"), "utc");
    expect(s.isActive).toBe(false);
    expect(s.nextSessionMinutes).toBe(60);
    const late = getGoldRushStatus(new Date("2026-11-14T23:00:00Z"), "utc");
    expect(late.nextSessionMinutes).toBe(120);
    expect(late.nextSessionText).toMatch(/Tomorrow/);
  });

  it("maps legacy DST-specific values onto DST-aware zones", () => {
    expect(normalizeTimezone("pdt")).toBe("pst");
    expect(normalizeTimezone("edt")).toBe("est");
    expect(normalizeTimezone("nonsense")).toBe("local");
  });
});

describe("time", () => {
  it("formats durations and clocks", () => {
    expect(formatDuration(125)).toBe("2h 5m");
    expect(formatDuration(undefined)).toBe("0h 0m");
    expect(formatClock(65)).toBe("01:05");
    expect(formatClock(3725)).toBe("1:02:05");
  });
  it("computes the ledger reset", () => {
    expect(getLedgerResetState(new Date(2026, 10, 30, 12)).isLessThanDay).toBe(true);
    expect(getLedgerResetState(new Date(2026, 10, 1)).text).toBe("Ledger Resets in 30 days");
  });
});

describe("achievements", () => {
  it("uses the final grade for multi-grade progress", () => {
    const p = getAchievementProgress({ progress: 30, maxProgress: 1, grades: [{ name: "G1", requirement: "10" }, { name: "G2", requirement: "1,000" }] });
    expect(p).toMatchObject({ max: 1000, percent: 3, isMultiGrade: true, isComplete: false });
  });
  it("shows single-step items as completed / not completed only", () => {
    expect(progressText(0, 1, 0)).toBe("Not completed");
    expect(progressText(1, 1, 100)).toBe("Completed");
    expect(progressText(46, 50, 92)).toBe("46 / 50 (92%)");
  });
  it("reads unlock names from strings and objects", () => {
    expect(unlockName("A")).toBe("A");
    expect(unlockName({ name: "B" })).toBe("B");
    expect(unlockName({})).toBe("Unknown");
  });
});

describe("share text", () => {
  const session = {
    timestamp: "2026-11-14T12:00:00Z",
    currencies_earned: { gold: 12345, doubloons: 0, ancient_coins: 3 },
    faction_advancement: [{ faction: "Gold Hoarders", levels_gained: 2, new_level: 40 }],
    new_unlocks: { commendations: ["Chest Finder"], achievements: [] },
    notes: "Great run",
  };
  it("builds plain text with only the selected parts", () => {
    const text = buildShareText("plain", session, 95, { ...DEFAULT_SHARE_CONFIG, notes: false });
    expect(text).toContain("Duration: 1h 35m");
    expect(text).toContain("Gold: 12,345");
    expect(text).not.toContain("Doubloons");
    expect(text).toContain("Ancient Coins: 3");
    expect(text).toContain("- Gold Hoarders: +2 levels (Lvl. 40)");
    expect(text).toContain("- Chest Finder");
    expect(text).not.toContain("Great run");
  });
  it("wraps the Discord haul in an ANSI code block", () => {
    expect(buildShareText("discord", session, 10, DEFAULT_SHARE_CONFIG)).toContain("```ansi\n\u001b[2;33m12,345 Gold");
  });
});
