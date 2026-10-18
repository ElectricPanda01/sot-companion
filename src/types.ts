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
  currentSessionStats?: any;
  dailyGoals: DailyGoal[];
  pinnedAchievements: PinnedAchievement[];
  customGoals: DailyGoal[];
  eventLogs?: EventLog[];
  sessionActive?: boolean;
  sessionStartTime?: string;
  sessionNotes?: string;
  sessionExcludeFromAverage?: boolean;
  baselineSnapshot?: any;
  sessionHistory?: any[];
  sessionMedia?: { url: string; type: "image"|"video" }[];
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
