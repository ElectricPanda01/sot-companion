/** A made-up profile export with the same shape as the real one. Nothing here comes from a real account. */
const emblem = (DisplayName: string, rest: object) => ({ DisplayName, Description: `About ${DisplayName}`, image: "https://example.test/e.png", Grade: 1, MaxGrade: 1, ...rest });

const accolade = (ProgressId: string, LocalisedTitle: string, whose: string, Value: number, rest: object = {}) => ({ ProgressId: `${ProgressId}:x:0`, LocalisedTitle, MilestoneLevel: 4, CurrentProgress: 30, Threshold: 120, Stats: [{ LocalisedTitle: `Total ${LocalisedTitle} (${whose}):`, Value, SubStats: [] }], ...rest });

export const pirate = (gold = 1000, extra: object = {}, lifetimeGold = 50_000) => ({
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
    Guild_1: { IsGuild: true, GuildName: "Test Guild", Motto: "Onward", Level: 203, DistinctionLevel: 2, Progress: 0.4, Icon: { Description: "Skull with jester hat" }, ColourSwatch: { Description: "Light blue and navy blue" } },
  },
  captaincy: {
    Pirate: {
      Alignments: [
        { Title: "The Seeker", Accolades: [accolade("bc37df11-682e-44f5-8e3e-a78a3492a03b", "Gold Earned", "Crew", lifetimeGold)] },
        { Title: "The Voyager", Accolades: [accolade("miles", "Nautical Miles Sailed", "Me", 12414), accolade("rowboats", "Rowboats Docked", "Ship", 9)] },
      ],
    },
  },
  achievements: { sorted: [{ achievement: { Name: "Hoarder of Tests", Description: "Same feat on Xbox", Progress: 80, MediaUrl: "https://example.test/x.png" } }] },
  ...extra,
});
