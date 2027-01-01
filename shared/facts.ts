/** Game facts the app states. Each carries its source and the date it was checked. */
export const CHECKED = "2026-12-31";
const WIKI = "https://seaofthieves.wiki.gg/wiki";

export const GOLD_RUSH = {
  startHoursUtc: [1, 17],
  multiplier: 1.5,
  /** Gold Rush is switched off while these run. Matched against calendar titles. */
  suspendedBy: /gold\s*(&|and)\s*glory|community\s*(weekend|day)/i,
  source: `${WIKI}/Gold_Rush`,
};

export interface Food { id: string; name: string; cooked: number | null; burnt: number }
export const FOODS: Food[] = [
  { id: "fish", name: "Fish", cooked: 40, burnt: 80 },
  { id: "trophy", name: "Trophy Fish", cooked: 90, burnt: 180 },
  { id: "meat", name: "Animal Meat", cooked: 60, burnt: 120 },
  { id: "monster", name: "Kraken or Megalodon", cooked: 120, burnt: 240 },
  { id: "merfruit", name: "Merfruit", cooked: 20, burnt: 60 },
  { id: "bait", name: "Fruit or Bait", cooked: null, burnt: 10 },
];
export const FOODS_SOURCE = `${WIKI}/Cooked`;

export const EMISSARY = [1, 1.33, 1.67, 2, 2.5];
export const EMISSARY_SOURCE = `${WIKI}/Emissary`;

export const FAST_TRAVEL = [
  { region: "North West", tale: "Wild Rose", to: "Shores of Plenty, Sanctuary Outpost" },
  { region: "North East", tale: "Fate of the Morningstar", to: "The Wilds, Dagger Tooth and Galleon's Grave" },
  { region: "South West", tale: "Art of the Trickster", to: "Plunder Outpost and Discovery Ridge" },
  { region: "South East", tale: "Legendary Storyteller", to: "Ancient Spire Outpost and Devil's Ridge" },
  { region: "Centre", tale: "Stars of a Thief", to: "Ancient Isles, Middle of the Map" },
  { region: "The Devil's Roar", tale: "Heart of Fire", to: "Morrow's Peak Outpost" },
];

export const WEAPONS = ["Eye of Reach", "Flintlock", "Blunderbuss", "Cutlass", "Throwing Knives", "Double-Barrel Pistol", "Blowpipe", "Grapple Gun"];

/** Two different weapons, every pair equally likely. */
export function pickLoadout(random: () => number = Math.random): [string, string] {
  const a = Math.floor(random() * WEAPONS.length);
  let b = Math.floor(random() * (WEAPONS.length - 1));
  if (b >= a) b++;
  return [WEAPONS[a], WEAPONS[b]];
}

export const WORLD_EVENTS: { group: string; names: string[] }[] = [
  { group: "World Events", names: ["Fort of Fortune", "Fort of the Damned", "Legend of the Veil", "Ashen Winds", "Skeleton Fleet", "Ghost Fleet (Flameheart)", "Skeleton Fort", "Kraken", "Megalodon"] },
  { group: "Megalodons", names: ["Ancient Terror (Yellow)", "Shrouded Ghost (White)", "Shadowhanger (Blue)", "Crested Queen (Purple)", "The Hungering One (Blue-Green)"] },
  { group: "Encounters", names: ["Ancient Skeleton", "Box of Wondrous Secrets", "Emergent Skeleton Captain", "Emergent Megalodon", "Emergent Kraken", "Shipwreck Exploration", "Skeleton Sloop / Galleon"] },
];

export const CREWS = ["Solo Sloop", "Duo Sloop", "Brigantine", "Galleon"];

export const LINKS = [
  { name: "Storm Tracker Map", about: "Live Storm Position on Merfolk's Lullaby", url: "https://www.merfolkslullaby.com/map?tab=weather" },
  { name: "Submit a Support Ticket", about: "Crashes, Bugs, Account Issues and Missing Twitch Drops", url: "https://support.seaofthieves.com/requests/new" },
  { name: "Report a Player", about: "Toxicity, Harassment or Cheating. Rare Asks for Video Proof with the Gamertag Visible", url: "https://support.seaofthieves.com/hc/en-gb/articles/360016887200-How-to-report-a-player" },
  { name: "Code of Conduct", about: "The Pirate Code and Ban Policy", url: "https://www.seaofthieves.com/code-of-conduct" },
];
