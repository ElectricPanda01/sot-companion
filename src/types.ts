export interface DailyGoal {
  id: string;
  text: string;
  completed: boolean;
  createdAt: string;
  completedAt?: string;
}

export interface SotdbRewardItem {
  name: string;
  image?: string;
  type?: string;
  link?: string;
}

export interface PinnedAchievement {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
  faction?: string;
  subCategory?: string;
  tallTaleGroup?: string;
  progress?: number;
  maxProgress?: number;
  completed?: boolean;
  isCommendation?: boolean;
  image?: string;
  rewards?: string[];
  rewardItems?: SotdbRewardItem[];
  grades?: { name: string; requirement: string }[];
  sotdbId?: number;
  /** Direct sotdb.gg commendation page, when the catalog crawl found one. */
  url?: string;
}

export interface MediaItem {
  url: string;
  type: "image" | "video";
}

/** An unlock is stored as a plain name; very old sessions stored objects. */
export type UnlockItem = string | { name?: string; completed?: boolean };

export interface SnapshotUnlock {
  name: string;
  progress: number;
  maxProgress: number;
  completed?: boolean;
}

export interface SessionSnapshot {
  gold: number;
  doubloons: number;
  ancient_coins: number;
  factions: Record<string, number>;
  commendations: SnapshotUnlock[];
  achievements: SnapshotUnlock[];
}

export interface FactionAdvancement {
  faction: string;
  levels_gained: number;
  new_level: number;
}

export interface SessionSummary {
  status?: string;
  timestamp?: string;
  duration_minutes?: number;
  notes?: string;
  exclude_from_average?: boolean;
  currencies_earned?: { gold?: number; doubloons?: number; ancient_coins?: number };
  faction_advancement?: FactionAdvancement[];
  new_unlocks?: { commendations?: UnlockItem[]; achievements?: UnlockItem[] };
  media?: MediaItem[];
  eventLogs?: EventLog[];
}

export interface SessionAnalysis {
  current_session?: SessionSummary;
  error?: string;
}

export interface EventLog {
  id: string;
  eventName: string;
  crewSize: number;
  durationSeconds: number;
  notes: string;
  timestamp: string;
}

export interface CustomSettings {
  autoSync: {
    autoStart: boolean;
    intervalMinutes: number;
  };
}

export interface TrackerState {
  currentSessionStats?: SessionAnalysis | null;
  dailyGoals: DailyGoal[];
  pinnedAchievements: PinnedAchievement[];
  customGoals: DailyGoal[];
  eventLogs?: EventLog[];
  sessionActive?: boolean;
  sessionStartTime?: string;
  sessionNotes?: string;
  sessionExcludeFromAverage?: boolean;
  baselineSnapshot?: SessionSnapshot | null;
  sessionHistory?: SessionAnalysis[];
  sessionMedia?: MediaItem[];
  sessionRemovedUnlocks?: {
    commendations?: string[];
    achievements?: string[];
  };
  collapsedSections?: Record<string, boolean>;
  hasCompletedSetupWizard?: boolean;
  skippedSetupSync?: boolean;
  defaultLedgerFilters?: { statuses: string[], types?: string[] };
  notes?: string;
}

export interface FactionProgress {
  id: string;
  name: string;
  level: number;
  xp: number;
  rank: string;
  motto: string;
  color: string;
  icon: string;
  distinction?: number;
  maxLevel?: number;
}

export interface SotProfileData {
  pirateName: string;
  pirateTitle: string;
  avatarUrl?: string;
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
  factions: FactionProgress[];
  achievements: PinnedAchievement[];
  hourglass?: HourglassStats | null;
}

export interface HourglassAllegiance {
  level: number;
  /** 0–1 progress towards the next level. */
  progress: number;
  shipsSunk: number;
  battles: number;
  wins: number;
  /** 0–100, or null when no battles are recorded. */
  winRate: number | null;
}

export interface HourglassStats {
  servants: HourglassAllegiance;
  guardians: HourglassAllegiance;
}

export interface SotCalendarEvent {
  id: string;
  title: string;
  summary?: string;
  start: string;
  end: string;
  description: string;
  imageUrl?: string;
  type?: string;
  link?: string;
}

export interface CalendarResponse {
  success: boolean;
  events: SotCalendarEvent[];
  lastFetchedAt?: string;
  message?: string;
}
