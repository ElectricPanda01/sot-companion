import type { Battles } from "./battles.ts";
import type { Layout } from "./layout.ts";
import type { OverlaySettings } from "./overlay.ts";

export interface GradeStep { grade: number; need: number; unit: string }
export interface Reward { name: string; type: string; image?: string; link?: string }

export type ItemKind = "commendation" | "achievement";

/** One commendation or Xbox achievement, as every screen uses it. */
export interface Item {
  id: string;
  kind: ItemKind;
  name: string;
  description: string;
  company: string;
  /** Campaign inside the company, e.g. "The Sunken Curse" or "Wild Rose". */
  group: string;
  /** Wider arc a Tall Tale belongs to, e.g. "The Shores of Gold". */
  arc: string;
  image: string;
  completed: boolean;
  /** Counted progress. For achievements this is a percentage, which is all Xbox reports. */
  value: number;
  /** Target of the grade being worked on. 0 means the game gives no number. */
  threshold: number;
  /** Target of the last grade. Equals `threshold` when no further grades are known. */
  target: number;
  grade: number;
  maxGrade: number;
  legacy: boolean;
  /** False when no profile has been synced, so progress is unknown. */
  known: boolean;
  rewardCount: number;
  /** What each grade needs, for drawing the bar. Empty for single-grade items. */
  needs: number[];
}

export interface ItemDetail extends Item {
  steps: GradeStep[];
  rewards: Reward[];
  officialImage: string;
  sotdbUrl: string | null;
  unlockedAt: string | null;
  /** The matching Xbox achievement or commendation, when both exist. */
  twinId: string | null;
}

export interface Company {
  id: string;
  level: number;
  /** 0–1 towards the next level. */
  progress: number;
  distinction: number;
  rank: string;
  motto: string;
  done: number;
  total: number;
}

export interface Allegiance { level: number; progress: number; shipsSunk: number; bestStreak: number; battles: number; wins: number }
export interface Hourglass { servants: Allegiance; guardians: Allegiance }
/** One of the pirate's own milestones, which the game marks "(Me)". */
export interface Milestone {
  id: string;
  label: string;
  value: number;
  level: number;
  /** 0–1 towards the next level, and how much is still missing. */
  progress: number;
  left: number;
}
export interface MilestoneGroup { title: string; items: Milestone[] }
export interface Guild {
  name: string;
  motto: string;
  /** All levels together; the emblem shows the levels since the last distinction. */
  level: number;
  distinction: number;
  progress: number;
  /** What the guild's emblem shows, and its colours, in the game's own words. */
  icon: string;
  colours: string;
}

export interface Profile {
  name: string;
  title: string;
  avatar: string;
  gold: number;
  doubloons: number;
  ancientCoins: number;
  /** All gold ever earned, which spending doesn't lower. Null when the export has no such counter. */
  lifetimeGold: number | null;
  syncedAt: string;
  source: string;
  hourglass: Hourglass | null;
  milestones: MilestoneGroup[];
  guilds: Guild[];
}

export interface Unlock { id: string | null; kind: ItemKind; name: string }
export interface LevelGain { company: string; gained: number; level: number }
export interface Media { id: number; url: string; type: "image" | "video" }

export interface Money { gold: number; doubloons: number; ancientCoins: number }

export interface Session {
  id: number;
  startedAt: string;
  endedAt: string | null;
  minutes: number;
  notes: string;
  excluded: boolean;
  edited: boolean;
  /** Earned between the first and last sync. Anything bought is counted in `spent`, never taken off. */
  gold: number;
  doubloons: number;
  ancientCoins: number;
  spent: Money;
  levels: LevelGain[];
  unlocks: Unlock[];
  /** Hourglass battles fought during the session. */
  battles: Battles;
  media: Media[];
}

export interface EventLog { id: number; event: string; crew: number; seconds: number; notes: string; at: string }
export interface Goal { id: number; text: string; done: boolean }

export interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  description: string;
  image: string | null;
  link: string;
}

export interface SourceStatus {
  name: "catalog" | "calendar";
  running: boolean;
  lastAttempt: string | null;
  lastSuccess: string | null;
  lastError: string | null;
  count: number;
  warnings: string[];
}

export interface HelperStatus { connected: boolean; state: string; message: string; lastSeen: string | null }

/** The overlay program. `here` when the companion can download and start it on its own computer. */
export interface OverlayProgram { here: boolean; state: "missing" | "downloading" | "ready"; error: string }

export interface Settings {
  theme: string;
  goldRushZone: string;
  setupDone: boolean;
  syncMinutes: number;
  syncEnabled: boolean;
  /** Sync with a hidden browser on the computer that runs the companion, instead of the extension. */
  browserSync: boolean;
  mute: boolean;
  quickAccess: boolean;
  layout: Layout;
  overlay: OverlaySettings;
  /** Trading companies in the player's own order. Empty: unfinished ones first. */
  companyOrder: string[];
  ledger: { status: "open" | "done" | "all"; kinds: string[]; sort: string };
}

export interface AppState {
  profile: Profile | null;
  companies: Company[];
  pins: Item[];
  goals: Goal[];
  notes: string;
  settings: Settings;
  session: Session | null;
  events: CalendarEvent[];
  sources: SourceStatus[];
  helper: HelperStatus;
  /** Whether the companion runs on a computer where it can use a hidden browser. */
  canBrowse: boolean;
  overlayProgram: OverlayProgram;
  itemsVersion: number;
  /** Commendations only. */
  totals: { done: number; total: number };
  /** Time zone set with TZ on the server. It replaces the one picked in Settings. */
  zone: string | null;
  /** Whether a password is needed, so other devices can be added with a code. */
  locked: boolean;
}

/** What changed, pushed to open browsers so they only refetch when needed. */
export type Topic = "state" | "items" | "sessions" | "logs" | "timers";
