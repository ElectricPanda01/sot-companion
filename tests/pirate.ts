/** A made-up profile export with the same shape as the real one. Nothing here comes from a real account. */
const emblem = (DisplayName: string, rest: object) => ({ DisplayName, Description: `About ${DisplayName}`, image: "https://example.test/e.png", Grade: 1, MaxGrade: 1, ...rest });

export const pirate = (gold = 1000, extra: object = {}) => ({
  v: 2,
  gamertag: "Test Pirate",
  avatarUrl: "https://example.test/a.png",
  balance: { gold, doubloons: 20, ancientCoins: 3, title: "Deckhand" },
  reputation: {
    GoldHoarders: {
      Level: 501, Progress: 0, DistinctionLevel: 5, Rank: "Hoarder", Motto: "",
      Emblems: { Emblems: [emblem("Hoarder of Tests", { Value: 40, Threshold: 50, Grade: 2, MaxGrade: 3 }), emblem("Finished &amp; Filed", { Completed: true, Value: 1, Threshold: 1 })] },
    },
    HuntersCall: { Level: 180, Progress: 0.25, DistinctionLevel: 1, Rank: "Hunter", Motto: "", Emblems: [emblem("One Off", { Value: 0, Threshold: 0 })] },
    BilgeRats: { Level: 0, Campaigns: { "the-test-tide": { Title: "1. The Test Tide", Emblems: [emblem("Tide Turner (Legacy)", { Value: 1, Threshold: 5 })] } } },
    PirateLord: { Level: 12, Progress: 0.5 },
    Flameheart: { Level: 7, Progress: 0.1 },
    Guild_1: { IsGuild: true, GuildName: "Test Guild", Level: 3, Progress: 0.4 },
  },
  achievements: { sorted: [{ achievement: { Name: "Hoarder of Tests", Description: "Same feat on Xbox", Progress: 80, MediaUrl: "https://example.test/x.png" } }] },
  ...extra,
});
