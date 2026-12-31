/**
 * Maps a raw Sea of Thieves profile export (bookmarklet or auto-sync) plus the sotdb catalogs into
 * the dashboard shape the client renders.
 */
import {
  adventuresAtSeaCache,
  CatalogItem,
  creatorCrewCache,
  isSotdbMilestone,
  sotdbRewardsCache,
  tallTalesCache,
} from "../scrapers/catalogs";
import { canonicalKey, parseNum } from "../lib/text";

export interface MappedFaction {
  id: string;
  name: string;
  level: number;
  xp: number;
  rank: string;
  motto: string;
  color: string;
  icon: string;
  distinction: number;
  maxLevel: number;
}

export interface MappedAchievement {
  id: string;
  name: string;
  description: string;
  progress: number;
  maxProgress: number;
  completed: boolean;
  faction: string;
  isCommendation: boolean;
  image: string;
  grades?: { name: string; requirement: string }[];
  rewardItems?: { name: string; image?: string; type: string; link?: string }[];
  subCategory?: string;
  tallTaleGroup?: string;
  sotdbId?: number;
  url?: string;
}

export interface HourglassAllegiance {
  level: number;
  /** 0–1 progress towards the next level. */
  progress: number;
  shipsSunk: number;
  /** Hourglass battles fought as this allegiance. */
  battles: number;
  /** Battles won (by seeking or repelling a foe). */
  wins: number;
  /** wins / battles as a 0–100 percentage, or null when no battles are recorded. */
  winRate: number | null;
}

export interface HourglassStats {
  servants: HourglassAllegiance;
  guardians: HourglassAllegiance;
}

export interface MappedProfile {
  hourglass?: HourglassStats | null;
  pirateName: string;
  pirateTitle: string;
  avatarUrl: string;
  stats: {
    gold: number;
    doubloons: number;
    ancientCoins: number;
    treasureSold: number;
    provisionsEaten: number;
    repairsMade: number;
    trapsDisarmed: number;
    skeletonsKilled: number;
    enemyMimicked: number;
  };
  factions: MappedFaction[];
  achievements: MappedAchievement[];
}

export function createEmptyProfile(): MappedProfile {
  return {
    pirateName: "Pirate",
    pirateTitle: "Sailor",
    avatarUrl: "https://compass.xboxlive.com/assets/26/dc/26dc31db-a14a-4e20-b8f3-8f0a6d053272.png?n=SOT_Avatar_8.png",
    stats: { gold: 0, doubloons: 0, ancientCoins: 0, treasureSold: 0, provisionsEaten: 0, repairsMade: 0, trapsDisarmed: 0, skeletonsKilled: 0, enemyMimicked: 0 },
    factions: [
      { id: "gold_hoarders", name: "Gold Hoarders", level: 1, xp: 0, rank: "Gold Hoarder", motto: "For Gold and Glory!", color: "from-amber-600 to-yellow-500", icon: "Coins", distinction: 0, maxLevel: 100 },
      { id: "order_of_souls", name: "Order of Souls", level: 1, xp: 0, rank: "Mystic", motto: "Omniscience Through Omens.", color: "from-purple-800 to-indigo-900", icon: "Skull", distinction: 0, maxLevel: 100 },
      { id: "merchant_alliance", name: "Merchant Alliance", level: 1, xp: 0, rank: "Merchant Cadet", motto: "Safe travels, swift sales!", color: "from-blue-600 to-cyan-500", icon: "Compass", distinction: 0, maxLevel: 100 },
      { id: "reapers_bones", name: "Reaper's Bones", level: 1, xp: 0, rank: "Follower", motto: "Be More Pirate!", color: "from-red-800 to-amber-900", icon: "Flame", distinction: 0, maxLevel: 100 },
      { id: "athenas_fortune", name: "Athena's Fortune", level: 1, xp: 0, rank: "Pirate Legend", motto: "We Shall Sail Together.", color: "from-emerald-700 to-teal-500", icon: "Crown", distinction: 0, maxLevel: 100 },
      { id: "hunters_call", name: "The Hunter's Call", level: 1, xp: 0, rank: "Novice Hunter", motto: "Freshly caught, finely cooked!", color: "from-blue-800 to-emerald-950", icon: "Fish", distinction: 0, maxLevel: 100 },
      { id: "guardians_of_fortune", name: "Guardians of Fortune", level: 1, xp: 0, rank: "Defender", motto: "For the Pirate Lord!", color: "from-blue-500 to-blue-800", icon: "Shield", distinction: 0, maxLevel: 100 },
      { id: "servants_of_the_flame", name: "Servants of the Flame", level: 1, xp: 0, rank: "Servant", motto: "For the Flame!", color: "from-orange-500 to-red-600", icon: "Swords", distinction: 0, maxLevel: 100 },
      { id: "guilds", name: "Guilds", level: 1, xp: 0, rank: "Sailor", motto: "Strength in numbers.", color: "from-gray-500 to-gray-700", icon: "Users", distinction: 0, maxLevel: 100 },
    ],
    achievements: [],
  };
}

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

const MILESTONE_KEYS = new Set([
  "thegoldseeker", "thevoyager", "theemissary", "thehunter", "thefeared", "therogue",
  "theillfated", "thecaptain", "theguild", "guildmilestones", "shipmilestones", "piratemilestones",
]);

const isMilestoneKey = (key: string) => {
  const k = key.toLowerCase().replace(/[^a-z]/g, "");
  return k.includes("milestone") || MILESTONE_KEYS.has(k);
};

const MILESTONE_NAME_BLACKLIST = new Set([
  "provisions eaten", "provisions cooked", "nautical miles sailed", "times sunk",
  "skeletons defeated", "gold earned", "doubloons earned", "days at sea",
  "islands visited", "voyages completed", "treasures sold", "treasure sold",
  "quests completed", "sea forts conquered", "ghost ships defeated",
  "phantoms defeated", "shanties played", "grogs poured", "minutes spent sleeping",
  "minutes spent sitting", "damage repaired", "minutes spent in storms", "minutes spent in fires",
  "fish caught", "megalodons defeated", "krakens defeated", "skeleton ships defeated",
  "rowboats moored", "sirens defeated", "ocean crawlers defeated", "shark meat cooked",
  "kraken meat cooked", "megalodon meat cooked", "pork cooked", "chicken cooked",
  "snake cooked", "bounties completed", "cargo runs completed", "captains defeated",
  "tall tales completed", "cannons fired", "emissary value earned", "gold earned as an emissary",
]);

function looksLikeStatistic(name: string, faction: string): boolean {
  const cf = faction.toLowerCase();
  if (!(cf === "general" || cf === "" || cf.endsWith("_milestones"))) return false;
  const cn = name.toLowerCase().trim();
  return (
    MILESTONE_NAME_BLACKLIST.has(cn) ||
    /^(minutes spent |times sunk|nautical miles |ships sunk|skeletons defeated)/.test(cn) ||
    cn.includes("provisions") ||
    cn.includes("days at sea") ||
    cn.includes("islands visited")
  );
}

/** Commendations whose in-game grouping differs from the profile API's. */
function factionOverride(name: string): string | null {
  if (name.includes("Merchant Forager") || name.includes("Black Powder Merchant") || name.includes("Get Wrecked")) return "Merchant Alliance";
  if (name.includes("Veil Seeker")) return "Athenas Fortune";
  if (name.includes("Blessing of Athena's Fortune")) return "Guardians of Fortune";
  if (name.includes("Ritual of the Flame")) return "Servants of the Flame";
  return null;
}

const FACTION_KEY_NAMES: Record<string, string> = {
  ReapersBones: "Reapers Bones",
  GoldHoarders: "Gold Hoarders",
  MerchantAlliance: "Merchant Alliance",
  OrderOfSouls: "Order of Souls",
  AthenasFortune: "Athenas Fortune",
  HuntersCall: "Hunters Call",
};

function cleanFactionName(parentKey: string): string {
  const lower = parentKey.toLowerCase();
  if (!parentKey || lower === "sorted" || lower === "achievements" || lower === "reputation") return "General";
  if (FACTION_KEY_NAMES[parentKey]) return FACTION_KEY_NAMES[parentKey];
  if (lower === "bilgerats") return "Adventures at Sea";
  if (lower === "flameheart") return "Servants of the Flame";
  if (lower === "piratelord") return "Guardians of Fortune";
  return parentKey;
}

const VERB_MAP: Record<string, string> = {
  used: "Use", defeated: "Defeat", sold: "Sell", completed: "Complete", completing: "Complete",
  dived: "Dive", travelled: "Travel", traveled: "Travel", killed: "Kill", hit: "Hit",
  attempted: "Attempt", found: "Find", earned: "Earn", earning: "Earn", sailed: "Sail",
  sailing: "Sail", reached: "Reach", unlocked: "Unlock", become: "Become", bought: "Buy",
  delivered: "Deliver", delivering: "Deliver", discovered: "Discover", discovering: "Discover",
  captured: "Capture", capturing: "Capture", handed: "Hand", purchased: "Purchase", spent: "Spend",
  vomited: "Vomit", fired: "Fire", played: "Play", voted: "Vote", met: "Meet", gained: "Gain",
};

export function formatAchievementDescription(desc: string): string {
  if (!desc) return "";
  let clean = desc.trim();
  const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  const prefix = /^received\s+(?:the|a)\s+commendation\s+(?:for|of)\s+/i;
  if (prefix.test(clean)) clean = capitalize(clean.replace(prefix, ""));

  if (/^you\s+/i.test(clean)) {
    clean = capitalize(clean.replace(/^you\s+/i, ""));
  } else if (/^as\s+an\s+emissary,\s+you\s+/i.test(clean)) {
    clean = "As an Emissary, " + clean.replace(/^as\s+an\s+emissary,\s+you\s+/i, "");
  } else if (/^as\s+emissaries,\s+you\s+/i.test(clean)) {
    clean = "As Emissaries, " + clean.replace(/^as\s+emissaries,\s+you\s+/i, "");
  }

  const words = clean.split(/\s+/);
  const replacement = VERB_MAP[words[0]?.toLowerCase()];
  if (replacement) {
    words[0] = replacement;
    clean = words.join(" ");
  }
  return clean;
}

function parseTargetCount(titleText: string, descText: string): number {
  const fullText = `${titleText} ${descText}`.toLowerCase();
  if (fullText.includes("three trading companies") || fullText.includes("three companies")) return 3;
  if (fullText.includes("five times") || fullText.includes("five players") || fullText.includes("5 times")) return 5;
  if (fullText.includes("ten times") || fullText.includes("10 times")) return 10;
  const matches = descText.replace(/,/g, "").match(/\b\d+\b/g);
  if (matches) {
    const common = [1000, 500, 250, 100, 50, 25, 10, 5, 3, 2];
    for (const m of matches) {
      const num = parseInt(m, 10);
      if (common.includes(num)) return num;
    }
    for (const m of matches) {
      const num = parseInt(m, 10);
      if (num > 1 && num < 5000) return num;
    }
  }
  return 1;
}

/**
 * The profile API returns most emblem images as bare filenames ("AE12…B.png"). They live next to
 * the absolute emblem URLs the same payload contains, under a versioned asset path that changes
 * with site releases, so the base is discovered from the payload rather than hard-coded.
 */
const FALLBACK_EMBLEM_BASE = "https://athenawebsiteassets-a9awftf5fyfxandj.b01.azurefd.net/2-153-100-0/Emblem/Unlocked/";
function findEmblemBase(raw: unknown): string {
  try {
    const match = JSON.stringify(raw).match(/https:\/\/[^"\\]+\/Emblem\/Unlocked\//);
    return match ? match[0] : FALLBACK_EMBLEM_BASE;
  } catch {
    return FALLBACK_EMBLEM_BASE;
  }
}

/**
 * Battle records live in the captaincy section, as accolades on the "The Servant" / "The Guardian"
 * alignments. Accolades are matched by their stable ProgressId GUID first and their English title as a
 * fallback, so a non-English profile still works as long as the ids don't change.
 */
const BATTLE_ACCOLADES = {
  servants: {
    alignmentId: "03e33e39-8833-406f-9560-c7cb417847c1",
    alignmentTitle: /servant/i,
    completed: { id: "a3325f7c-31a5-482d-a9e1-48a35a9bbc12", title: /battles completed/i },
    wins: [
      { id: "4e2440ba-9472-4dfb-8ced-c884c4a6a036", title: /battles won .*seeking foe/i },
      { id: "fe1fad94-bb56-4c99-9d09-8a3331853318", title: /battles won .*repelling foe/i },
    ],
  },
  guardians: {
    alignmentId: "7938ad38-9a3b-430a-b9f7-6e23a27eded4",
    alignmentTitle: /guardian/i,
    completed: { id: "2e160334-b56a-4db6-afcc-9b035e281d32", title: /battles completed/i },
    wins: [
      { id: "156c78bb-d64a-4fda-95fd-79ff052049d0", title: /battles won .*seeking foe/i },
      { id: "3aee8fe6-93ec-4945-ae0b-a874020dd040", title: /battles won .*repelling foe/i },
    ],
  },
} as const;

function battleRecord(importData: any, side: keyof typeof BATTLE_ACCOLADES): { battles: number; wins: number } | null {
  const spec = BATTLE_ACCOLADES[side];
  const alignments: any[] = importData?.captaincy?.Pirate?.Alignments || [];
  const alignment = alignments.find((a) => a?.Id === spec.alignmentId) || alignments.find((a) => spec.alignmentTitle.test(String(a?.Title || "")));
  const accolades: any[] = alignment?.Accolades || [];
  const valueOf = (match: { id: string; title: RegExp }) => {
    const acc =
      accolades.find((a) => String(a?.ProgressId || "").startsWith(match.id)) || accolades.find((a) => match.title.test(String(a?.LocalisedTitle || "")));
    return acc ? parseNum(acc.Stats?.[0]?.Value) : null;
  };
  const battles = valueOf(spec.completed);
  if (battles === null) return null;
  const wins = spec.wins.reduce((sum, w) => sum + (valueOf(w) ?? 0), 0);
  return { battles, wins: Math.min(wins, battles) };
}

/**
 * Hourglass (allegiance PvP) stats. Ships sunk come from the profile's `flameheart` (Servants of the
 * Flame) and `piratelord` (Guardians of Fortune) stat lists, levels from `reputation.Flameheart` /
 * `reputation.PirateLord`, and battles/wins from the captaincy accolades above.
 */
function mapAllegiance(importData: any, side: keyof typeof BATTLE_ACCOLADES, statsNode: any, repNode: any): HourglassAllegiance | null {
  const stats: any[] = Array.isArray(statsNode?.Stats) ? statsNode.Stats : [];
  const record = battleRecord(importData, side);
  if (stats.length === 0 && !repNode && !record) return null;
  const progress = Number(repNode?.Progress);
  return {
    level: typeof repNode?.Level === "number" ? repNode.Level : parseNum(repNode?.Level),
    progress: Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0,
    shipsSunk: parseNum(stats.find((s) => /ships_sunk$/i.test(String(s?.Name || "")))?.Value),
    battles: record?.battles ?? 0,
    wins: record?.wins ?? 0,
    winRate: record && record.battles > 0 ? (record.wins / record.battles) * 100 : null,
  };
}

export function mapHourglass(importData: any): HourglassStats | null {
  const rep = importData?.reputation?.factions || importData?.reputation || {};
  const servants = mapAllegiance(importData, "servants", importData?.flameheart, rep.Flameheart);
  const guardians = mapAllegiance(importData, "guardians", importData?.piratelord, rep.PirateLord);
  if (!servants && !guardians) return null;
  const empty: HourglassAllegiance = { level: 0, progress: 0, shipsSunk: 0, battles: 0, wins: 0, winRate: null };
  return { servants: servants || empty, guardians: guardians || empty };
}

/** Generates ids that are stable across requests (no Date.now()/Math.random()). */
function createIdAllocator() {
  const used = new Set<string>();
  return (base: string) => {
    let id = base || "item";
    let n = 2;
    while (used.has(id)) id = `${base}_${n++}`;
    used.add(id);
    return id;
  };
}

// ---------------------------------------------------------------------------------------------
// Mapper
// ---------------------------------------------------------------------------------------------

export function mapSotImportedData(rawImportData: any): MappedProfile {
  const mapped = createEmptyProfile();
  if (!rawImportData) return mapped;

  const importData: any = { ...rawImportData };
  for (const key in importData) {
    if (importData[key] && typeof importData[key] === "object" && "data" in importData[key]) {
      importData[key] = importData[key].data;
    }
  }

  // --- Identity ---------------------------------------------------------------------------
  if (importData.avatarUrl) mapped.avatarUrl = importData.avatarUrl;
  const gamertag = importData.gamertag || importData.overview?.gamertag || importData.overview?.player?.gamertag || importData.overview?.pirateName;
  if (gamertag) mapped.pirateName = String(gamertag).trim();

  const titleRaw =
    importData.balance?.title ?? importData.overview?.balance?.title ?? importData.overview?.title ??
    importData.overview?.player?.title ?? importData.player?.title ?? importData.title ??
    importData.reputation?.title ?? importData.overview?.pirateTitle;
  if (titleRaw) {
    if (typeof titleRaw === "object") {
      const resolved = titleRaw.LocalisedTitle || titleRaw.name || titleRaw.title || titleRaw.Title || titleRaw.Name || "";
      if (resolved) mapped.pirateTitle = resolved;
    } else {
      mapped.pirateTitle = String(titleRaw);
    }
  }

  // --- Currencies -------------------------------------------------------------------------
  const b = importData.balance || importData.overview?.balance;
  if (b) {
    if (Array.isArray(b)) {
      b.forEach((item: any) => {
        const name = String(item.currency || item.Currency || item.name || item.Name || "").toLowerCase();
        const val = item.amount || item.balance || item.value || item.Amount || item.Balance || item.Value || 0;
        if (name.includes("gold")) mapped.stats.gold = parseNum(val);
        if (name.includes("doubloon")) mapped.stats.doubloons = parseNum(val);
        if (name.includes("ancient")) mapped.stats.ancientCoins = parseNum(val);
      });
    } else {
      const pick = (...vals: unknown[]) => vals.find((v) => v !== undefined);
      const gold = pick(b.gold, b.Gold);
      const doubloons = pick(b.doubloons, b.Doubloons);
      const ancient = pick(b.ancientCoins, b.AncientCoins, b.ancientcoins);
      if (gold !== undefined) mapped.stats.gold = parseNum(gold);
      if (doubloons !== undefined) mapped.stats.doubloons = parseNum(doubloons);
      if (ancient !== undefined) mapped.stats.ancientCoins = parseNum(ancient);
    }
  }

  // --- Statistics (single walk of the tree) -----------------------------------------------
  const STAT_TITLES: [keyof MappedProfile["stats"], string[]][] = [
    ["treasureSold", ["treasures sold", "treasure sold"]],
    ["provisionsEaten", ["provisions eaten", "food eaten", "provisions consumed"]],
    ["repairsMade", ["repairs made"]],
    ["trapsDisarmed", ["traps disarmed", "enemy traps disarmed"]],
    ["skeletonsKilled", ["skeletons vanquished", "skeletons defeated", "skeletons killed"]],
    ["enemyMimicked", ["enemies mimicked", "enemy mimicked"]],
  ];
  const STAT_KEYS: Record<string, keyof MappedProfile["stats"]> = {
    treasuresold: "treasureSold", treasures_sold: "treasureSold", treasure_sold: "treasureSold",
    provisionseaten: "provisionsEaten", provisions_eaten: "provisionsEaten", food_eaten: "provisionsEaten", provisionsconsumed: "provisionsEaten",
    repairsmade: "repairsMade", repairs_made: "repairsMade",
    trapsdisarmed: "trapsDisarmed", traps_disarmed: "trapsDisarmed", enemytrapsdisarmed: "trapsDisarmed",
    skeletonsdefeated: "skeletonsKilled", skeletons_defeated: "skeletonsKilled", skeletonskilled: "skeletonsKilled", skeletons_killed: "skeletonsKilled",
    enemiesmimicked: "enemyMimicked", enemies_mimicked: "enemyMimicked", enemymimicked: "enemyMimicked", enemy_mimicked: "enemyMimicked",
  };
  const statMax: Partial<Record<keyof MappedProfile["stats"], number>> = {};
  const bump = (stat: keyof MappedProfile["stats"], raw: unknown) => {
    const val = parseInt(String(raw).replace(/[^0-9]/g, ""), 10);
    if (!isNaN(val)) statMax[stat] = Math.max(statMax[stat] || 0, val);
  };
  const scanStats = (node: any) => {
    if (!node || typeof node !== "object") return;
    if (typeof node.LocalisedTitle === "string" && node.Value !== undefined) {
      const title = node.LocalisedTitle.toLowerCase();
      for (const [stat, phrases] of STAT_TITLES) if (phrases.some((p) => title.includes(p))) bump(stat, node.Value);
    }
    for (const key of Object.keys(node)) {
      const child = node[key];
      const stat = STAT_KEYS[key.toLowerCase()];
      if (stat && (typeof child === "number" || typeof child === "string")) bump(stat, child);
      if (child && typeof child === "object") scanStats(child);
    }
  };
  scanStats(importData);
  for (const [stat, value] of Object.entries(statMax)) if (value && value > 0) mapped.stats[stat as keyof MappedProfile["stats"]] = value;

  mapped.hourglass = mapHourglass(importData);

  // --- Factions ---------------------------------------------------------------------------
  const repSource = importData.reputation?.factions || importData.reputation;
  if (repSource && typeof repSource === "object") {
    const rawFactions: any[] = Array.isArray(repSource)
      ? repSource
      : Object.entries(repSource).map(([key, val]: [string, any]) => ({ id: key, ...(val && typeof val === "object" ? val : {}) }));

    mapped.factions = mapped.factions.map((fac) => {
      const facId = fac.id.toLowerCase().replace(/[\s_]/g, "");
      const match = rawFactions.find((rf) => {
        if (!rf) return false;
        const rfId = String(rf.id || rf.name || "").toLowerCase().replace(/[\s_]/g, "");
        if (fac.id === "guardians_of_fortune" && (rfId === "piratelord" || rfId.includes("guardian"))) return true;
        if (fac.id === "servants_of_the_flame" && (rfId === "flameheart" || rfId.includes("servant"))) return true;
        return (rfId && (rfId.includes(facId) || facId.includes(rfId))) || String(rf.name || "").toLowerCase() === fac.name.toLowerCase();
      });
      if (!match) return fac;

      const level = match.Level ?? match.level ?? match.currentLevel ?? fac.level;
      const progressVal = match.Progress ?? match.progress ?? match.xp ?? match.currentXp;
      const xp = progressVal !== undefined && progressVal <= 1 && progressVal >= 0 ? Math.round(progressVal * 100) : progressVal ?? fac.xp;
      const distinction = match.DistinctionLevel ?? match.distinctionLevel ?? match.Distinction ?? match.distinction ?? 0;

      let maxLevel: number;
      if (fac.id === "hunters_call") maxLevel = distinction > 0 ? 100 : 50;
      else if (fac.id === "guardians_of_fortune" || fac.id === "servants_of_the_flame") maxLevel = 100;
      else if (distinction > 0) maxLevel = 100;
      else if (fac.id === "athenas_fortune") maxLevel = level > 30 ? 100 : 30;
      else maxLevel = level > 75 ? 100 : 75;

      return {
        ...fac,
        level,
        xp,
        rank: match.Rank ?? match.rank ?? match.rankName ?? fac.rank,
        motto: match.Motto ?? match.motto ?? fac.motto,
        distinction,
        maxLevel,
      };
    });
  }

  // --- Commendations & achievements from the profile ---------------------------------------
  const emblemBase = findEmblemBase(importData);
  const resolveImage = (img: unknown) => {
    const s = typeof img === "string" ? img.trim() : "";
    return !s || /^https?:\/\//i.test(s) ? s : emblemBase + s.replace(/^\/+/, "");
  };
  const found: MappedAchievement[] = [];
  const collect = (node: any, parentKey = "") => {
    if (!node || typeof node !== "object") return;
    if (isMilestoneKey(parentKey)) return;

    const displayName = node.DisplayName ?? node.displayName ?? node.LocalisedTitle ?? node.localisedTitle;
    const threshold = node.Threshold ?? node.threshold ?? node.Target ?? node.target ?? node.ThresholdValue ?? node.thresholdValue;
    const value = node.Value ?? node.value ?? node.CurrentProgress ?? node.currentProgress ?? node.Progress ?? node.progress;
    const isEmblem = typeof displayName === "string" && threshold !== undefined;
    const isXboxAch = (typeof node.Name === "string" || typeof node.name === "string") && (node.Progress !== undefined || node.progress !== undefined);

    let faction = cleanFactionName(parentKey);

    if (isEmblem) {
      faction = factionOverride(displayName) ?? faction;
      const p = parseFloat(String(value ?? 0));
      const t = parseFloat(String(threshold ?? 100));
      let progress = isNaN(p) ? 0 : p;
      let maxProgress = isNaN(t) ? 100 : t;
      const explicitlyCompleted = Boolean(
        node.Completed ?? node.completed ?? node.HasCompleted ?? node.hasCompleted ?? (node.State === "Completed" || node.state === "Completed"),
      );
      if (maxProgress === 0) maxProgress = explicitlyCompleted || progress > 0 ? Math.max(1, progress) : 1;
      if (maxProgress === 1 && explicitlyCompleted) progress = 1;

      const key = canonicalKey(displayName);
      const cached = sotdbRewardsCache.get(key);
      found.push({
        id: node.id || key,
        name: displayName,
        description: formatAchievementDescription(node.Description ?? node.description ?? ""),
        progress,
        maxProgress,
        completed: explicitlyCompleted || (progress >= maxProgress && maxProgress > 0),
        faction,
        isCommendation: true,
        image: resolveImage(node.Image ?? node.image),
        grades: cached?.grades || [],
        rewardItems: cached?.rewardItems || [],
        subCategory: cached?.subCategory || undefined,
        sotdbId: cached?.sotdbId,
        url: cached?.url,
      });
    } else if (isXboxAch) {
      const name = String(node.Name ?? node.name);
      const description = formatAchievementDescription(node.Description ?? node.description ?? "");
      // Xbox reports achievement progress only as a percentage. When the description names a count,
      // show it on that scale (rounded down, so it never claims more than was earned). Without a
      // count it is simply completed (1/1) or not (0/1) — no partial progress or percentage.
      const rawPercent = parseFloat(String(node.Progress ?? node.progress ?? 0));
      const percent = Number.isFinite(rawPercent) ? Math.min(100, Math.max(0, rawPercent)) : 0;
      const target = parseTargetCount(name, description);
      const done = percent >= 100;
      const maxProgress = target > 1 ? target : 1;
      const progress = done ? maxProgress : target > 1 ? Math.floor((percent / 100) * target) : 0;
      found.push({
        id: node.id || name.toLowerCase().replace(/[^a-z0-9]/g, "_"),
        name,
        description,
        progress,
        maxProgress,
        completed: done,
        faction,
        isCommendation: false,
        image: node.MediaUrl ?? node.mediaUrl ?? node.Media ?? node.media ?? "",
      });
    }

    for (const key of Object.keys(node)) {
      if (isMilestoneKey(key)) continue;
      const child = node[key];
      if (child && typeof child === "object") {
        let nextParent = parentKey;
        const lk = key.toLowerCase();
        if (lk === "factions" || lk === "reputation" || lk === "achievements") nextParent = key;
        else if (parentKey === "factions" || parentKey === "reputation" || parentKey === "achievements") nextParent = child.name || child.id || key;
        collect(child, nextParent);
      }
    }
  };
  collect(importData);

  // Dedupe by name, keeping the most complete entry.
  const byName = new Map<string, MappedAchievement>();
  for (const c of found) {
    const key = c.name.toLowerCase().trim();
    const existing = byName.get(key);
    if (!existing || (c.completed && !existing.completed) || c.progress > existing.progress) byName.set(key, c);
  }

  // --- Merge with catalogs -----------------------------------------------------------------
  const catalogByKey = new Map<string, CatalogItem>();
  for (const item of tallTalesCache) catalogByKey.set(canonicalKey(item.name), item);
  for (const item of adventuresAtSeaCache) catalogByKey.set(canonicalKey(item.name), item); // Adventures take precedence

  const allocateId = createIdAllocator();
  const seenNames = new Set<string>();
  const achievements: MappedAchievement[] = [];
  const push = (a: MappedAchievement) => {
    const nameKey = a.name.toLowerCase().trim();
    if (seenNames.has(nameKey)) return;
    seenNames.add(nameKey);
    achievements.push({ ...a, id: allocateId(a.id) });
  };

  for (const c of byName.values()) {
    if (isSotdbMilestone(c.name, c.id, c.faction) || looksLikeStatistic(c.name, c.faction)) continue;
    // Only commendations are enriched from the sotdb catalog. An Xbox achievement that happens to share a
    // name with a commendation is a different thing and must not borrow its target, rewards or category.
    const source = c.isCommendation ? catalogByKey.get(canonicalKey(c.name)) : undefined;
    push({
      id: c.id,
      name: source?.name || c.name,
      description: source?.description || c.description,
      progress: c.progress,
      // The profile's own threshold is authoritative for the player's progress.
      maxProgress: c.maxProgress,
      completed: c.completed,
      faction: source?.faction || c.faction,
      isCommendation: c.isCommendation,
      image: source?.image || c.image,
      grades: c.grades?.length ? c.grades : source?.grades || [],
      rewardItems: c.rewardItems?.length ? c.rewardItems : source?.rewardItems || [],
      subCategory: source?.subCategory ?? c.subCategory,
      tallTaleGroup: source?.tallTaleGroup,
      sotdbId: c.sotdbId ?? source?.sotdbId,
      url: c.url ?? source?.url,
    });
  }

  for (const c of [...creatorCrewCache, ...adventuresAtSeaCache, ...tallTalesCache]) {
    push({ ...c, grades: c.grades || [], rewardItems: c.rewardItems || [] });
  }

  mapped.achievements = achievements.filter((a) => {
    const n = (a.name || "").toLowerCase();
    if (a.description && a.description.toLowerCase().includes("automatically discovered commendation")) return false;
    if (a.name.endsWith(" Commendation")) return false;
    return !n.includes("sailor of the shores of gold");
  });

  // --- Post-processing ---------------------------------------------------------------------
  const finalByName = new Map(mapped.achievements.map((a) => [a.name.toLowerCase().trim(), a]));
  for (const ach of mapped.achievements) {
    const override = factionOverride(ach.name);
    if (override) ach.faction = override;

    if (!ach.completed && ach.description?.includes("Earn the '")) {
      const target = ach.description.match(/Earn the '([^']+)' commendation/i)?.[1];
      const targetAch = target ? finalByName.get(target.toLowerCase().trim()) : undefined;
      if (targetAch?.completed) {
        ach.completed = true;
        ach.progress = ach.maxProgress || 1;
      } else if (targetAch && typeof targetAch.progress === "number") {
        ach.progress = targetAch.progress;
        ach.maxProgress = targetAch.maxProgress || ach.maxProgress;
        if (ach.progress >= ach.maxProgress) ach.completed = true;
      }
    }
  }

  return mapped;
}
