import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { CommendationLightboxModal } from "./components/widgets/CommendationLightboxModal";
import { SetupWizard } from "./components/widgets/SetupWizard";
import {
  Hash,
  FileText,
  MessageSquare,
  Camera,
  Coins,
  Skull,
  Compass,
  Flame,
  Crown,
  Anchor,
  BookOpen,
  Pin,
  Trash2,
  Plus,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  HelpCircle,
  Info,
  Clock,
  ExternalLink,
  Lock,
  ChevronRight,
  Sparkles,
  Award,
  Trophy,
  Share2,
  Search,
  X,
  Check,
  ChevronDown,
  Timer,
  Image as ImageIcon,
  Video,
  Paperclip,
  Play,
  Pause,
  RotateCcw,
  Square,
  Users,
  Fish,
  Shield,
  Swords,
  Beer,
  Activity,
  History,
  Pencil
} from "lucide-react";
import { DailyGoal, PinnedAchievement, TrackerState,
  CustomSettings, FactionProgress, SotProfileData, EventLog, SotCalendarEvent } from "./types";
import EventStopwatch from "./components/EventStopwatch";
import CookingTracker from "./components/CookingTracker";
import InfoModal from "./components/InfoModal";
import { useResize } from "./hooks/useResize";
import AchievementIcon from "./components/ui/AchievementIcon";
import SingleSelectDropdown from "./components/ui/SingleSelectDropdown";
import MultiSelectDropdown from "./components/ui/MultiSelectDropdown";
import AchievementLedger from "./components/widgets/AchievementLedger";
import AddGoalForm from "./components/forms/AddGoalForm";
import CaptainsLogbook from "./components/widgets/CaptainsLogbook";
import { CurrentEventBanner } from "./components/widgets/CurrentEventBanner";
import { PirateCalendarModal } from "./components/widgets/PirateCalendarModal";
import { QuickInfoWidget } from "./components/widgets/QuickInfoWidget";
import { CalendarWidgetButton } from "./components/widgets/CalendarWidgetButton";
import { TimeAgo } from "./components/ui/TimeAgo";
import { cachedFetch } from "./utils/cache";
import { decodeHtmlEntities } from "./utils/html";

const formatUtcTimeForTimezone = (utcHour: number, utcMin: number, tz: string) => {
  if (tz === "local") {
    const d = new Date();
    d.setUTCHours(utcHour, utcMin, 0, 0);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  
  let offset = 0;
  let suffix = "UTC";
  if (tz === "utc") { offset = 0; suffix = "UTC"; }
  else if (tz === "pst") { offset = -8; suffix = "PST"; }
  else if (tz === "pdt") { offset = -7; suffix = "PDT"; }
  else if (tz === "est") { offset = -5; suffix = "EST"; }
  else if (tz === "edt") { offset = -4; suffix = "EDT"; }
  else if (tz === "gmt") { offset = 1; suffix = "BST"; }

  let adjustedHour = (utcHour + offset + 24) % 24;
  const ampm = adjustedHour >= 12 ? "PM" : "AM";
  const displayHour = adjustedHour % 12 === 0 ? 12 : adjustedHour % 12;
  const displayMin = String(utcMin).padStart(2, "0");
  return `${displayHour}:${displayMin} ${ampm} ${suffix}`;
};

const isLegacyAchievement = (ach: { name: string; description?: string }) => {
  const name = ach.name.toLowerCase();
  const desc = (ach.description || "").toLowerCase();
  return name.includes("(legacy)") || name.includes("[legacy]") || desc.includes("legacy");
};

// navigator.clipboard is only available in "secure contexts" (HTTPS, or localhost) — it's
// silently undefined when this app is accessed over plain HTTP from a NAS/LAN IP, which made
// every "Copy" button a no-op with zero feedback. Falls back to the older execCommand trick,
// which works in that case too.
const copyTextToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {
    console.warn("navigator.clipboard.writeText failed, falling back:", e);
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const success = document.execCommand("copy");
    document.body.removeChild(textarea);
    return success;
  } catch (e) {
    console.warn("execCommand('copy') fallback failed:", e);
    return false;
  }
};

interface AddGoalFormProps {
  onAddGoal: (text: string) => void;
}

interface CaptainsLogbookProps {
  initialNotes: string;
  onSaveNotes: (notes: string) => void;
  isCollapsed: boolean;
  onToggle: () => void;
}

const formatSyncedTime = (isoString: string | undefined) => {
  if (!isoString) return "NOT SYNCED";
  try {
    const d = new Date(isoString);
    return d.toLocaleString(undefined, {
      month: "short",
      day: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    }).toUpperCase();
  } catch (e) {
    return "NOT SYNCED";
  }
};

export default function App() {
  const { size: syncWidgetSize, startResize: startSyncResize } = useResize('sync_widget_size', 512);
  const { size: goldRushSize, startResize: startGoldRushResize } = useResize('gold_rush_size', 280, 160);

  const [customSettings, setCustomSettings] = useState<CustomSettings>({
    autoSync: { autoStart: false, intervalMinutes: 15 }
  });

  const [trackerState, setTrackerState] = useState<TrackerState>({
    dailyGoals: [],
    pinnedAchievements: [],
    customGoals: [],
    eventLogs: [],
    sessionActive: false,
    sessionStartTime: "",
    baselineSnapshot: null,
    hasCompletedSetupWizard: false,
  });

  const [calendarEvents, setCalendarEvents] = useState<SotCalendarEvent[]>([]);
  const [isCalendarLoading, setIsCalendarLoading] = useState(true);
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false);
  const [selectedCommendationModal, setSelectedCommendationModal] = useState<PinnedAchievement | null>(null);
  const [calendarLastFetchedAt, setCalendarLastFetchedAt] = useState("");
  const [lastFetchTimestamp, setLastFetchTimestamp] = useState<number>(0);

  const fetchCalendarEvents = async (refresh = false) => {
    const now = Date.now();

    if (refresh && now - lastFetchTimestamp < 60000) {
      console.log("Calendar refresh throttled (1 minute cooldown active).");
      return;
    }

    setIsCalendarLoading(true);
    try {
      const url = refresh ? "/api/calendar?refresh=true" : "/api/calendar";
      const data = await cachedFetch(url, 3600000); 
      if (data.success && Array.isArray(data.events)) {
        setCalendarEvents(data.events);
        if (data.lastFetchedAt) setCalendarLastFetchedAt(data.lastFetchedAt);
        setLastFetchTimestamp(Date.now());
      }
    } catch (err) {
      console.error("Failed to fetch calendar events:", err);
    } finally {
      setIsCalendarLoading(false);
    }
  };

  const handleSyncCalendar = async () => {
    setIsCalendarLoading(true);
    try {
      const res = await fetch("/api/calendar/sync", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.events)) {
          setCalendarEvents(data.events);
          if (data.lastFetchedAt) setCalendarLastFetchedAt(data.lastFetchedAt);
          setLastFetchTimestamp(Date.now());
        }
      }
    } catch (err) {
      console.error("Failed to sync calendar:", err);
    } finally {
      setIsCalendarLoading(false);
    }
  };

  useEffect(() => {
    fetchCalendarEvents();
  }, []);

  const [isStopwatchOpen, setIsStopwatchOpen] = useState(false);
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [sessionTab, setSessionTab] = useState<'current' | 'history'>('current');
  const [activeSessionDuration, setActiveSessionDuration] = useState<number>(0);
  const [shareSessionInfo, setShareSessionInfo] = useState<{sessionData: any, duration: number} | null>(null);
  const [screenshotOS, setScreenshotOS] = useState<string | null>(null);
  const [shareConfig, setShareConfig] = useState(() => {
    try {
      const saved = localStorage.getItem('sot-share-config');
      return saved ? JSON.parse(saved) : {
        gold: true,
        doubloons: true,
        ancientCoins: true,
        emissary: true,
        unlocks: true,
        notes: true
      };
    } catch {
      return { gold: true, doubloons: true, ancientCoins: true, emissary: true, unlocks: true, notes: true };
    }
  });

  const handleShareConfigChange = (key: string, val: boolean) => {
    const next = { ...shareConfig, [key]: val };
    setShareConfig(next);
    localStorage.setItem('sot-share-config', JSON.stringify(next));
  };

  const [currentTheme, setCurrentTheme] = useState<string>(() => {
    return localStorage.getItem('sot-theme') || 'theme-default';
  });

  useEffect(() => {
    document.body.className = currentTheme;
    localStorage.setItem('sot-theme', currentTheme);

    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      setTimeout(() => {
        const bgAppColor = getComputedStyle(document.body).getPropertyValue('--bg-app').trim();
        if (bgAppColor) {
          metaThemeColor.setAttribute('content', bgAppColor);
        }
      }, 10);
    }
  }, [currentTheme]);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({ isOpen: false, title: "", message: "", onConfirm: () => {} });

  const confirmAction = (title: string, message: string, onConfirm: () => void) => {
    setConfirmDialog({
      isOpen: true,
      title,
      message,
      onConfirm
    });
  };

  useEffect(() => {
    let interval: any;
    if (trackerState.sessionActive && trackerState.sessionStartTime) {
      const updateDuration = () => {
        const start = new Date(trackerState.sessionStartTime!).getTime();
        const now = Date.now();
        setActiveSessionDuration(Math.max(0, Math.floor((now - start) / 60000)));
      };
      updateDuration();
      interval = setInterval(updateDuration, 10000);
    } else {
      setActiveSessionDuration(0);
    }
    return () => clearInterval(interval);
  }, [trackerState.sessionActive, trackerState.sessionStartTime]);

  const [sotData, setSotData] = useState<SotProfileData | null>(null);
  const [showSetupWizard, setShowSetupWizard] = useState(false);
  const [missingCommendations, setMissingCommendations] = useState<PinnedAchievement[]>([]);
  const [syncStatus, setSyncStatus] = useState<{
    success: boolean;
    source: string;
    message: string;
    syncedAt?: string;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const isSyncingRef = useRef(false);
  const lastSyncedAtRef = useRef<string | null>(null);
  const trackerStateRef = useRef(trackerState);
  const sotDataRef = useRef(sotData);
  const catalogRetryScheduledRef = useRef(false);

  useEffect(() => {
    trackerStateRef.current = trackerState;
  }, [trackerState]);

  useEffect(() => {
    sotDataRef.current = sotData;
  }, [sotData]);

  useEffect(() => {
    isSyncingRef.current = isSyncing;
  }, [isSyncing]);

  useEffect(() => {
    const checkAutoSync = async () => {
      try {
        const res = await fetch('/api/auto-sync/status');
        if (res.ok) {
          const data = await res.json();
          setIsAutoSyncRunning(data.isRunning);
          
          if (data.lastSyncedAt) {
             if (lastSyncedAtRef.current !== data.lastSyncedAt) {
                 await syncSotProfile(true);
             }
             lastSyncedAtRef.current = data.lastSyncedAt;
          }
        }
      } catch (e) {

      }
    };
    checkAutoSync();
    const interval = setInterval(checkAutoSync, 10000);
    return () => clearInterval(interval);
  }, []);
  const [newGoalText, setNewGoalText] = useState("");
  const [showHowToSync, setShowHowToSync] = useState(false);
  const [showManualSyncMethods, setShowManualSyncMethods] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editingGoalText, setEditingGoalText] = useState<string>("");
  const [isAutoSyncRunning, setIsAutoSyncRunning] = useState(false);
  const [autoStartSync, setAutoStartSync] = useState(false);
  const [autoSyncInterval, setAutoSyncInterval] = useState<number>(() => {
    const cached = localStorage.getItem('sot_auto_sync_interval');
    return cached ? parseInt(cached, 10) : 5;
  });

  useEffect(() => {
    const fetchAutoSyncConfig = async () => {
      try {
        const res = await fetch('/api/settings');
        if (res.ok) {
          const data = await res.json();
          setAutoStartSync(data.autoSync?.autoStart);
          if (data.autoSync?.intervalMinutes) setAutoSyncInterval(data.autoSync.intervalMinutes);
          if (data.autoSync?.autoStart) {
            console.log('%c[Sync] Starting auto-sync with ' + data.autoSync?.intervalMinutes + 'm interval', 'color: #3b82f6; font-weight: bold;');
          } else {
            console.log('%c[Sync] Auto-sync is currently disabled. Configured interval is ' + data.autoSync?.intervalMinutes + 'm.', 'color: #64748b; font-weight: bold;');
          }
        }
      } catch (e) {

      }
    };
    fetchAutoSyncConfig();
  }, []);

  const [pasteValue, setPasteValue] = useState("");
  const [pasteStatus, setPasteStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);
  // Shown when copyTextToClipboard fails entirely (very old browser, clipboard permission
  // denied, etc.) so there's always a way to get the text out, even without a working clipboard.
  const [manualCopyText, setManualCopyText] = useState<string | null>(null);
  const collapsedSections = trackerState.collapsedSections || {};

  const toggleSection = async (section: string) => {
    const nextCollapsed = {
      ...collapsedSections,
      [section]: !collapsedSections[section]
    };
    const updatedState = { ...trackerState, collapsedSections: nextCollapsed };
    setTrackerState(updatedState);
    try {
      await fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedState)
      });
    } catch (err) {
      console.error("Failed to save collapse state", err);
    }
  };
  const [isImporting, setIsImporting] = useState(false);

  const syncBannerTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const triggerLiveSyncBanner = () => {
    
    if (syncBannerTimeoutRef.current) {
      clearTimeout(syncBannerTimeoutRef.current);
    }
    syncBannerTimeoutRef.current = setTimeout(() => {
      
    }, 15000);
  };

  const [lightboxImage, setLightboxImage] = useState<{ src: string; name: string; type?: string } | null>(null);

  useEffect(() => {
    if (showHowToSync || isStopwatchOpen || isInfoModalOpen || showSessionModal || selectedCommendationModal || isCalendarModalOpen || lightboxImage) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [showHowToSync, isStopwatchOpen, isInfoModalOpen, showSessionModal, selectedCommendationModal, isCalendarModalOpen, lightboxImage]);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadingHistoryIdx, setUploadingHistoryIdx] = useState<number | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [goldRushTimezone, setGoldRushTimezone] = useState<string>(() => {
    return localStorage.getItem("goldRushTimezone") || "local";
  });

  const handleSetGoldRushTimezone = (tz: string) => {
    setGoldRushTimezone(tz);
    localStorage.setItem("goldRushTimezone", tz);
  };

  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  const isWithinGoldRushRange = (date: Date) => {

    const utcHour = date.getUTCHours();
    return utcHour === 17 || utcHour === 1;
  };

  const [isGoldRushDismissed, setIsGoldRushDismissed] = useState<boolean>(() => !isWithinGoldRushRange(new Date()));
  const goldRushWidgetRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isGoldRushDismissed) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (goldRushWidgetRef.current && !goldRushWidgetRef.current.contains(e.target as Node)) {
        setIsGoldRushDismissed(true);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isGoldRushDismissed]);

  useEffect(() => {
    let lastInWindow = isWithinGoldRushRange(new Date());
    const timer = setInterval(() => {
      const now = new Date();
      setCurrentTime(now);
      const currentInWindow = isWithinGoldRushRange(now);
      if (currentInWindow && !lastInWindow) {

        setIsGoldRushDismissed(false);
      } else if (!currentInWindow && lastInWindow) {

        setIsGoldRushDismissed(true);
      }
      lastInWindow = currentInWindow;
    }, 1000);

    return () => {
      clearInterval(timer);
      if (syncBannerTimeoutRef.current) {
        clearTimeout(syncBannerTimeoutRef.current);
      }
    };
  }, []);

  const getGoldRushStatus = (date: Date, timezone: string) => {
    const utcHour = date.getUTCHours();
    const utcMin = date.getUTCMinutes();
    const utcSec = date.getUTCSeconds();

    const isSession1Active = (utcHour === 17);
    const isSession2Active = (utcHour === 1);
    const isActive = isSession1Active || isSession2Active;

    const minutesRemaining = isActive ? (59 - utcMin) : 0;
    const secondsRemaining = isActive ? (59 - utcSec) : 0;

    const currentUtcMinutesInDay = utcHour * 60 + utcMin;
    const s2Start = 1 * 60;  
    const s1Start = 17 * 60; 
    
    let nextSessionMinutes = 0;
    let nextSessionHourUtc = 0;
    let nextSessionDayOffset = 0;
    
    if (currentUtcMinutesInDay < s2Start) {
      nextSessionMinutes = s2Start - currentUtcMinutesInDay;
      nextSessionHourUtc = 1;
      nextSessionDayOffset = 0;
    } else if (currentUtcMinutesInDay >= s2Start && currentUtcMinutesInDay < s1Start) {
      nextSessionMinutes = s1Start - currentUtcMinutesInDay;
      nextSessionHourUtc = 17;
      nextSessionDayOffset = 0;
    } else {
      nextSessionMinutes = (24 * 60 - currentUtcMinutesInDay) + s2Start;
      nextSessionHourUtc = 1;
      nextSessionDayOffset = 1;
    }

    let formattedNextSession = formatUtcTimeForTimezone(nextSessionHourUtc, 0, timezone);
    if (nextSessionDayOffset === 1) {
      formattedNextSession += " (Tomorrow)";
    }

    const t1 = formatUtcTimeForTimezone(17, 0, timezone);
    const t2 = formatUtcTimeForTimezone(1, 0, timezone);
    const localTimeString = `${t1.replace(" UTC", "").replace(" PST", "").replace(" PDT", "").replace(" EST", "").replace(" EDT", "").replace(" BST", "")} & ${t2}`;

    return {
      isActive,
      minutesRemaining,
      secondsRemaining,
      nextSessionText: formattedNextSession,
      nextSessionMinutes,
      localTimeString
    };
  };

  const goldRush = getGoldRushStatus(currentTime, goldRushTimezone);

  const getLedgerResetState = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const nextMonth = new Date(year, month + 1, 1, 0, 0, 0, 0);
    const diffTime = nextMonth.getTime() - date.getTime();
    const diffDays = diffTime / (1000 * 60 * 60 * 24);
    
    const isWeekAway = diffDays <= 7;
    const isLessAndDay = diffDays < 1;
    
    let text = "";
    if (isLessAndDay) {
      text = "Ledger Resets in less than a day";
    } else {
      text = `Ledger Resets in ${Math.ceil(diffDays)} days`;
    }
    
    return {
      text,
      isWeekAway,
      isLessAndDay
    };
  };

  const ledgerReset = getLedgerResetState(currentTime);

  const handlePasteSubmit = async () => {
    if (!pasteValue.trim()) return;
    setPasteStatus(null);
    setIsImporting(true);
    try {
      const parsed = JSON.parse(pasteValue.trim());
      const response = await fetch("/api/import-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed)
      });
      if (response.ok) {
        const result = await response.json();
        setPasteStatus({ type: "success", text: `✓ Successfully imported profile for ${result.pirateName || "Pirate"}!` });
        setPasteValue("");

        await syncSotProfile();

        setShowHowToSync(false);
      } else {
        const errJson = await response.json();
        setPasteStatus({ type: "error", text: `✗ Failed: ${errJson.error || "Unknown server response."}` });
      }
    } catch (e: any) {
      setPasteStatus({ type: "error", text: `✗ Invalid JSON format: ${e.message}` });
    } finally {
      setIsImporting(false);
    }
  };

  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      try {
        const [loadRes, settingsRes] = await Promise.all([
          fetch("/api/load"),
          fetch("/api/settings")
        ]);
        if (settingsRes.ok) {
          const s = await settingsRes.json();
          setCustomSettings(s);
        }
        let wizardOpen = false;
        if (loadRes.ok) {
          const loadJson = await loadRes.json();
          const stateJson = loadJson.state || loadJson;
          const hasProfile = loadJson.hasProfile;
          
          setTrackerState({
            ...stateJson,
            eventLogs: stateJson.eventLogs || []
          });
          
          if (hasProfile === false && !stateJson.hasCompletedSetupWizard) {
             setShowSetupWizard(true);
             wizardOpen = true;
          }
        }
        
        if (wizardOpen) {
          setIsLoading(false);
          syncSotProfile(true);
        } else {
          await syncSotProfile();
        }
      } catch (err) {
        console.error("Error loading application state:", err);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, []);

  const syncSotProfile = async (isSilent = false) => {
    setIsSyncing(true);
    try {
      const res = await fetch("/api/sot-sync");
      if (res.ok) {
        const syncResult = await res.json();

        let newSotData = syncResult.data;
        if (newSotData && newSotData.achievements) {
          const newIds = new Set(newSotData.achievements.map((a: any) => a.id));
          const knownRaw = localStorage.getItem('sot_known_achievements');
          const prefsRaw = localStorage.getItem('sot_missing_prefs');
          const prefs = prefsRaw ? JSON.parse(prefsRaw) : {};
          
          let missing: PinnedAchievement[] = [];
          if (knownRaw) {
             const knownArr = JSON.parse(knownRaw) as PinnedAchievement[];
             knownArr.forEach(ach => {
                if ((ach.description && ach.description.toLowerCase().includes("automatically discovered commendation")) || (ach.name && ach.name.endsWith(" Commendation"))) return;
                if (!newIds.has(ach.id)) {
                   if (prefs[ach.id] === 'keep') {
                      newSotData.achievements.push(ach);
                   } else if (prefs[ach.id] !== 'remove') {
                      missing.push(ach);
                      newSotData.achievements.push(ach);
                   }
                }
             });
          }
          
          newSotData.achievements = newSotData.achievements.filter((a: any) => {
             if (a.description && a.description.toLowerCase().includes("automatically discovered commendation")) return false;
             if (a.name && a.name.endsWith(" Commendation")) return false;
             return true;
          });
          
          if (missing.length > 0) {
             setMissingCommendations(missing.filter(a => !a.name?.endsWith(" Commendation")));
          }
          
          localStorage.setItem('sot_known_achievements', JSON.stringify(newSotData.achievements));
        }
        
        if (trackerStateRef.current.sessionActive) {
          handleAnalyzeSession(undefined, newSotData);
        }

        setSotData(newSotData);
        setSyncStatus({
          success: syncResult.success,
          source: syncResult.source,
          message: syncResult.message,
          syncedAt: syncResult.syncedAt
        });
        if (syncResult.success && !isSilent) {
          triggerLiveSyncBanner();
        }
        if (syncResult.success && trackerStateRef.current.skippedSetupSync) {
          const nextState = { ...trackerStateRef.current, skippedSetupSync: false };
          setTrackerState(nextState);
          saveTrackerState(nextState);
        }
        // The SoTDB catalog caches (grades/rewards/subcategories) warm up a few seconds after
        // server start. If this sync landed before they were ready, the merge above is missing
        // that enrichment data — schedule one follow-up sync instead of treating this as final.
        if (syncResult.catalogReady === false && !catalogRetryScheduledRef.current) {
          catalogRetryScheduledRef.current = true;
          setTimeout(() => {
            catalogRetryScheduledRef.current = false;
            syncSotProfile(true);
          }, 6000);
        }
      }
    } catch (err) {
      console.error("SoT sync error:", err);
      setSyncStatus({
        success: false,
        source: "offline_mock",
        message: "Failed to connect to backend proxy."
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const saveTrackerState = async (updatedState: TrackerState) => {
    try {
      await fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedState)
      });
    } catch (err) {
      console.error("Failed to save tracker state to local JSON file:", err);
    }
  };

  const prevSotDataRef = useRef<SotProfileData | null>(null);

  useEffect(() => {
    if (!sotData || !sotData.achievements || sotData.achievements.length === 0) return;

    if (trackerState.sessionActive && prevSotDataRef.current) {
      let newLogs: EventLog[] = [];
      sotData.achievements.forEach(latest => {
        const prev = prevSotDataRef.current?.achievements.find(a => a.id === latest.id);
          if (prev) {
            const getProgressPercent = (ach: any) => {
              const currentProgress = ach.progress ?? 0;
              const isMultiGrade = ach.grades && ach.grades.length >= 2;
              let maxProgress = ach.maxProgress ?? 1;
              if (isMultiGrade) {
                maxProgress = parseInt(String(ach.grades![ach.grades!.length - 1].requirement).replace(/,/g, ""));
                if (isNaN(maxProgress) || maxProgress === 0) maxProgress = ach.maxProgress ?? 1;
              }
              return currentProgress >= maxProgress;
            };
            const latestCompleted = getProgressPercent(latest);
            const prevCompleted = getProgressPercent(prev);
            
            if (latestCompleted && !prevCompleted) {
              newLogs.push({
                id: "log_" + Date.now() + "_" + Math.random(),
              eventName: `Completed Commendation: ${latest.name}`,
              crewSize: 1,
              durationSeconds: 0,
              notes: `Automatically tracked from sync.`,
              timestamp: new Date().toISOString()
            });
          }
        }
      });
      
      if (newLogs.length > 0) {
        setTrackerState(ts => {
          const nextState = {
            ...ts,
            eventLogs: [...(ts.eventLogs || []), ...newLogs]
          };
          saveTrackerState(nextState);
          return nextState;
        });
      }
    }
    prevSotDataRef.current = sotData;

    if (trackerState.pinnedAchievements.length === 0) return;

    let needsUpdate = false;
    const updatedPins = trackerState.pinnedAchievements.map((pinned) => {
      const latest = sotData.achievements.find(
        (a) => a.id === pinned.id || a.name.toLowerCase() === pinned.name.toLowerCase()
      );
      if (latest) {
        if (
          pinned.progress !== latest.progress ||
          pinned.maxProgress !== latest.maxProgress ||
          pinned.completed !== latest.completed ||
          pinned.description !== latest.description ||
          pinned.image !== latest.image
        ) {
          needsUpdate = true;
          return {
            ...pinned,
            progress: latest.progress,
            maxProgress: latest.maxProgress,
            completed: latest.completed,
            description: latest.description ?? pinned.description,
            image: latest.image ?? pinned.image
          };
        }
      }
      return pinned;
    });

    if (needsUpdate) {
      setTrackerState((prev) => {
        const nextState = {
          ...prev,
          pinnedAchievements: updatedPins
        };
        saveTrackerState(nextState);
        return nextState;
      });
    }
  }, [sotData]);

  const handleAddGoalDirect = (text: string) => {
    const newGoal: DailyGoal = {
      id: "goal_" + Date.now(),
      text: text,
      completed: false,
      createdAt: new Date().toISOString()
    };

    const updatedState = {
      ...trackerState,
      dailyGoals: [...trackerState.dailyGoals, newGoal]
    };

    setTrackerState(updatedState);
    saveTrackerState(updatedState);
  };

  const handleToggleGoal = (id: string) => {
    const updatedGoals = trackerState.dailyGoals.map(g =>
      g.id === id ? { ...g, completed: !g.completed, completedAt: !g.completed ? new Date().toISOString() : undefined } : g
    );

    const updatedState = {
      ...trackerState,
      dailyGoals: updatedGoals
    };

    setTrackerState(updatedState);
    saveTrackerState(updatedState);
  };

  const handleDeleteGoal = (id: string) => {
    confirmAction("Delete Log Entry", "Are you sure you want to discard this log entry?", () => {
      const updatedGoals = trackerState.dailyGoals.filter(g => g.id !== id);
      const updatedState = { ...trackerState, dailyGoals: updatedGoals };
      setTrackerState(updatedState);
      saveTrackerState(updatedState);
    });
  };

  const handleSaveEditGoal = (id: string) => {
    if (!editingGoalText.trim()) {
      handleDeleteGoal(id);
      setEditingGoalId(null);
      return;
    }
    
    const updatedGoals = trackerState.dailyGoals.map(g =>
      g.id === id ? { ...g, text: editingGoalText.trim() } : g
    );

    const updatedState = {
      ...trackerState,
      dailyGoals: updatedGoals
    };

    setTrackerState(updatedState);
    saveTrackerState(updatedState);
    setEditingGoalId(null);
  };

  const handleSaveNotesDirect = async (newNotes: string) => {
    const updatedState = { ...trackerState, notes: newNotes };
    setTrackerState(updatedState);
    try {
      await fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedState)
      });
    } catch(err) {
      console.error(err);
    }
  };

  const handleTogglePinAchievement = (ach: PinnedAchievement) => {
    const isAlreadyPinned = trackerState.pinnedAchievements.some(p => p.id === ach.id);
    let updatedPinned: PinnedAchievement[];

    if (isAlreadyPinned) {
      updatedPinned = trackerState.pinnedAchievements.filter(p => p.id !== ach.id);
    } else {
      updatedPinned = [...trackerState.pinnedAchievements, ach];
    }

    const updatedState = {
      ...trackerState,
      pinnedAchievements: updatedPinned
    };

    setTrackerState(updatedState);
    saveTrackerState(updatedState);
  };

  const handleSaveEventLog = (newLog: EventLog) => {
    const updatedState = {
      ...trackerState,
      eventLogs: [newLog, ...(trackerState.eventLogs || [])]
    };
    setTrackerState(updatedState);
    saveTrackerState(updatedState);
  };

  const handleDeleteEventLog = (id: string) => {
    confirmAction("Delete Action Log", "Are you sure you want to delete this log event? This cannot be undone.", () => {
      const updatedLogs = (trackerState.eventLogs || []).filter(log => log.id !== id);
      const updatedState = { ...trackerState, eventLogs: updatedLogs };
      setTrackerState(updatedState);
      saveTrackerState(updatedState);
    });
  };

  const isCommendation = (name: string, id: string) => {

    const achievementNames = new Set([
      "become pirate legend",
      "how befitting",
      "now bring me that horizon",
      "full billow",
      "hand brake turn",
      "i wanna be a pirate!",
      "to boldly go",
      "did you hear that?",
      "what shall we do with a drunken sailor?",
      "a bevy of beggars beasts",
      "tactical chunder",
      "bone-anza"
    ]);
    const achievementIds = new Set(["sot_legend"]);
    
    return !achievementIds.has(id) && !achievementNames.has(name.toLowerCase());
  };

  const isItemCommendation = (ach: PinnedAchievement) => {
    if (ach.isCommendation !== undefined) return ach.isCommendation;
    return isCommendation(ach.name, ach.id);
  };

  const getRomanNumeral = (num: number) => {
    const roman = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
    return roman[num] || String(num);
  };

  const getFactionBadgeInfo = (factionId?: string) => {
    if (!factionId || factionId.toLowerCase() === "general") return null;
    const facIdNorm = factionId.toLowerCase().replace(/[^a-z0-9]/g, "");

    const KNOWN_FACTIONS: Record<string, { name: string, icon: string, color: string }> = {
      "goldhoarders": { name: "Gold Hoarders", icon: "Coins", color: "amber" },
      "orderofsouls": { name: "Order of Souls", icon: "Skull", color: "purple" },
      "merchantalliance": { name: "Merchant Alliance", icon: "Compass", color: "sky" },
      "reapersbones": { name: "Reaper's Bones", icon: "Flame", color: "red" },
      "athenasfortune": { name: "Athena's Fortune", icon: "Crown", color: "teal" },
      "hunterscall": { name: "The Hunter's Call", icon: "Fish", color: "emerald" },
      "guardiansoffortune": { name: "Guardians of Fortune", icon: "Shield", color: "blue" },
      "servantsoftheflame": { name: "Servants of the Flame", icon: "Swords", color: "orange" },
      "bilgerats": { name: "Adventures at Sea", icon: "Beer", color: "indigo" },
      "adventuresatsea": { name: "Adventures at Sea", icon: "Beer", color: "indigo" },
      "seadogs": { name: "Sea Dogs", icon: "Anchor", color: "gray" }
    };
    
    let fac = KNOWN_FACTIONS[facIdNorm];
    
    if (!fac) {

        const sotFac = sotData?.factions?.find(f => 
           f.id.replace(/[^a-z0-9]/g, "") === facIdNorm || 
           f.name.toLowerCase().replace(/[^a-z0-9]/g, "") === facIdNorm
        );
        if (sotFac) {
            fac = { name: sotFac.name, icon: sotFac.icon, color: sotFac.color };
        } else {
            return null;
        }
    }
    
    let styles = { color: "var(--accent)", borderColor: "rgba(212, 175, 55, 0.3)", backgroundColor: "rgba(212, 175, 55, 0.1)" };

    if (fac.name === "Servants of the Flame" || fac.color === "orange") { styles = { color: "#f97316", borderColor: "rgba(249, 115, 22, 0.3)", backgroundColor: "rgba(249, 115, 22, 0.1)" }; }
    else if (fac.color.includes("amber") || fac.color.includes("yellow")) { styles = { color: "#fbbf24", borderColor: "rgba(251, 191, 36, 0.3)", backgroundColor: "rgba(251, 191, 36, 0.1)" }; }
    else if (fac.color.includes("purple") || fac.color.includes("indigo")) { styles = { color: "#c084fc", borderColor: "rgba(192, 132, 252, 0.3)", backgroundColor: "rgba(192, 132, 252, 0.1)" }; }
    else if (fac.color.includes("emerald") || fac.color.includes("teal")) { styles = { color: "#34d399", borderColor: "rgba(52, 211, 153, 0.3)", backgroundColor: "rgba(52, 211, 153, 0.1)" }; }
    else if (fac.color.includes("red")) { styles = { color: "#ef4444", borderColor: "rgba(239, 68, 68, 0.3)", backgroundColor: "rgba(239, 68, 68, 0.1)" }; }
    else if (fac.color.includes("blue") || fac.color.includes("cyan")) { styles = { color: "#3b82f6", borderColor: "rgba(59, 130, 246, 0.3)", backgroundColor: "rgba(59, 130, 246, 0.1)" }; }
    else if (fac.color.includes("sky")) { styles = { color: "#0ea5e9", borderColor: "rgba(14, 165, 233, 0.3)", backgroundColor: "rgba(14, 165, 233, 0.1)" }; }
    else if (fac.color.includes("lime") || fac.color.includes("green")) { styles = { color: "#84cc16", borderColor: "rgba(132, 204, 22, 0.3)", backgroundColor: "rgba(132, 204, 22, 0.1)" }; }
    else if (fac.color.includes("gray") || fac.color.includes("slate")) { styles = { color: "#94a3b8", borderColor: "rgba(148, 163, 184, 0.3)", backgroundColor: "rgba(148, 163, 184, 0.1)" }; }
    
    return { name: fac.name, icon: fac.icon, styles };
  };

  const getFactionColorClasses = (iconName: string) => {
    switch (iconName) {
      case "Coins": return "text-amber-500";
      case "Skull": return "text-purple-500";
      case "Compass": return "text-sky-400";
      case "Flame": return "text-red-500";
      case "Crown": return "text-teal-400";
      case "Anchor": return "text-sky-400";
      case "Beer": return "text-indigo-400";
      case "Fish": return "text-emerald-500";
      case "Shield": return "text-blue-500";
      case "Swords": return "text-orange-500";
      default: return "text-slate-400";
    }
  };

  const getFactionIcon = (iconName: string, customClasses?: string) => {
    const colorClass = customClasses && customClasses.includes("text-") ? "" : getFactionColorClasses(iconName);
    const classes = customClasses ? (colorClass ? `${customClasses} ${colorClass}` : customClasses) : `w-5 h-5 ${colorClass}`;
    
    switch (iconName) {
      case "Coins": return <Coins className={classes} />;
      case "Skull": return <Skull className={classes} />;
      case "Compass": return <Compass className={classes} />;
      case "Flame": return <Flame className={classes} />;
      case "Crown": return <Crown className={classes} />;
      case "Anchor": return <Anchor className={classes} />;
      case "Beer": return <Beer className={classes} />;
      case "Fish": return <Fish className={classes} />;
      case "Shield": return <Shield className={classes} />;
      case "Swords": return <Swords className={classes} />;
      default: return <Compass className={classes} />;
    }
  };

    const handleSessionAction = async () => {
    setSessionTab('current');
    setShowSessionModal(true);
    if (trackerStateRef.current.sessionActive) {
      await handleAnalyzeSession();
    }
  };

  const handleStartSession = async () => {
    const currentSotData = sotDataRef.current;
    const currentSnapshot = {
      gold: currentSotData?.stats?.gold || 0,
      doubloons: currentSotData?.stats?.doubloons || 0,
      ancient_coins: currentSotData?.stats?.ancientCoins || 0,
      factions: currentSotData?.factions?.reduce((acc: any, f: any) => ({ ...acc, [f.name]: f.level }), {}) || {},
      commendations: (currentSotData?.achievements || []).filter(a => a.isCommendation).map(a => ({ name: a.name, progress: a.progress || 0, maxProgress: a.maxProgress || 1, completed: a.completed })),
      achievements: (currentSotData?.achievements || []).filter(a => !a.isCommendation).map(a => ({ name: a.name, progress: a.progress || 0, maxProgress: a.maxProgress || 1, completed: a.completed }))
    };
    const updatedState = {
      ...trackerStateRef.current,
      sessionActive: true,
      sessionStartTime: new Date().toISOString(),
      sessionNotes: "",
      sessionExcludeFromAverage: false,
      sessionMedia: [],
      sessionRemovedUnlocks: { commendations: [], achievements: [] },
      baselineSnapshot: currentSnapshot
    };
    setTrackerState(updatedState);
    await fetch("/api/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedState)
    });
    await handleAnalyzeSession(currentSnapshot, currentSotData);
  };

  const handleShareSession = (sessionData: any, duration: number) => {
    setShareSessionInfo({ sessionData, duration });
    setScreenshotOS(null);
  };

        const executeShare = async (type: string) => {
    if (!shareSessionInfo) return;
    const { sessionData, duration } = shareSessionInfo;
    const dateStr = sessionData.timestamp ? new Date(sessionData.timestamp).toLocaleDateString() : new Date().toLocaleDateString();
    
    const sortedFactions = sessionData.faction_advancement ? [...sessionData.faction_advancement].sort((a, b) => b.levels_gained - a.levels_gained) : [];
    
    let text = "";
    if (type === 'plain') {
      text = `Sea of Thieves Session\nDuration: ${Math.floor(duration / 60)}h ${duration % 60}m (${dateStr})\n`;
      
      let haul = "";
      if (shareConfig.gold) haul += `Gold: ${sessionData.currencies_earned?.gold?.toLocaleString() || 0}\n`;
      if (shareConfig.doubloons && (sessionData.currencies_earned?.doubloons || 0) > 0) haul += `Doubloons: ${sessionData.currencies_earned?.doubloons.toLocaleString()}\n`;
      if (shareConfig.ancientCoins && (sessionData.currencies_earned?.ancient_coins || 0) > 0) haul += `Ancient Coins: ${sessionData.currencies_earned?.ancient_coins.toLocaleString()}\n`;
      if (haul) text += `\nThe Haul:\n${haul}`;
      
      if (shareConfig.emissary && sortedFactions.length > 0) {
        text += `\nEmissary Progress:\n`;
        sortedFactions.forEach((f: any) => text += `- ${f.faction}: +${f.levels_gained} levels (Lvl. ${f.new_level})\n`);
      }
      if (shareConfig.unlocks) {
        if (sessionData.new_unlocks?.commendations?.length > 0) {
          text += `\nCommendations:\n`;
          sessionData.new_unlocks.commendations.forEach((c: any) => text += `- ${typeof c === 'string' ? c : (c.name || 'Unknown')}\n`);
        }
        if (sessionData.new_unlocks?.achievements?.length > 0) {
          text += `\nAchievements:\n`;
          sessionData.new_unlocks.achievements.forEach((a: any) => text += `- ${typeof a === 'string' ? a : (a.name || 'Unknown')}\n`);
        }
      }
      if (shareConfig.notes && sessionData.notes) text += `\nNotes: ${sessionData.notes}`;
    } else if (type === 'markdown') {
      text = `### ⚓ Sea of Thieves Session ⚓\n**Duration**: ${Math.floor(duration / 60)}h ${duration % 60}m (${dateStr})\n`;
      
      let haul = "";
      if (shareConfig.gold) haul += `- **Gold**: ${sessionData.currencies_earned?.gold?.toLocaleString() || 0}\n`;
      if (shareConfig.doubloons && (sessionData.currencies_earned?.doubloons || 0) > 0) haul += `- **Doubloons**: ${sessionData.currencies_earned?.doubloons.toLocaleString()}\n`;
      if (shareConfig.ancientCoins && (sessionData.currencies_earned?.ancient_coins || 0) > 0) haul += `- **Ancient Coins**: ${sessionData.currencies_earned?.ancient_coins.toLocaleString()}\n`;
      if (haul) text += `\n**The Haul**:\n${haul}`;
      
      if (shareConfig.emissary && sortedFactions.length > 0) {
        text += `\n**Emissary Progress**:\n`;
        sortedFactions.forEach((f: any) => text += `- ${f.faction}: +${f.levels_gained} levels (Lvl. ${f.new_level})\n`);
      }
      if (shareConfig.unlocks) {
        if (sessionData.new_unlocks?.commendations?.length > 0) {
          text += `\n**Commendations**:\n`;
          sessionData.new_unlocks.commendations.forEach((c: any) => text += `- ${typeof c === 'string' ? c : (c.name || 'Unknown')}\n`);
        }
        if (sessionData.new_unlocks?.achievements?.length > 0) {
          text += `\n**Achievements**:\n`;
          sessionData.new_unlocks.achievements.forEach((a: any) => text += `- ${typeof a === 'string' ? a : (a.name || 'Unknown')}\n`);
        }
      }
      if (shareConfig.notes && sessionData.notes) text += `\n> ${sessionData.notes}`;
    } else if (type === 'discord') {
      text = `# 🏴‍☠️ Captain's Log 🏴‍☠️\n*Sailed for ${Math.floor(duration / 60)}h ${duration % 60}m on ${dateStr}*\n\n`;
      
      let haulText = "";
      if (shareConfig.gold) haulText += `[2;33m${sessionData.currencies_earned?.gold?.toLocaleString() || 0} Gold[0m\n`;
      if (shareConfig.doubloons && (sessionData.currencies_earned?.doubloons || 0) > 0) haulText += `[2;34m${sessionData.currencies_earned?.doubloons.toLocaleString()} Doubloons[0m\n`;
      if (shareConfig.ancientCoins && (sessionData.currencies_earned?.ancient_coins || 0) > 0) haulText += `[2;36m${sessionData.currencies_earned?.ancient_coins.toLocaleString()} Ancient Coins[0m\n`;
      if (haulText) text += `**💰 The Haul**\n\`\`\`ansi\n${haulText}\`\`\`\n`;
      
      if (shareConfig.emissary && sortedFactions.length > 0) {
        text += `> **📈 Emissary Progress**\n`;
        sortedFactions.forEach((f: any) => text += `> **${f.faction}:** \`+${f.levels_gained}\` levels (${f.new_level})\n`);
        text += `\n`;
      }
      if (shareConfig.unlocks) {
        let unlocksText = "";
        if (sessionData.new_unlocks?.commendations?.length > 0) {
          text += `**🎖️ Commendations Unlocked**\n`;
          sessionData.new_unlocks.commendations.forEach((c: any) => text += `> ${typeof c === 'string' ? c : (c.name || 'Unknown')}\n`);
          text += `\n`;
        }
        if (sessionData.new_unlocks?.achievements?.length > 0) {
          text += `**🏆 Achievements Unlocked**\n`;
          sessionData.new_unlocks.achievements.forEach((a: any) => text += `> ${typeof a === 'string' ? a : (a.name || 'Unknown')}\n`);
          text += `\n`;
        }
      }
      if (shareConfig.notes && sessionData.notes) {
        text += `**📜 Session Notes**\n\`\`\`${sessionData.notes}\`\`\``;
      }
    }
    
    const success = await copyTextToClipboard(text.trim());
    if (success) {
      alert(`Copied ${type} summary to clipboard!`);
      setShareSessionInfo(null);
    } else {
      alert(`Couldn't copy automatically — select and copy the text manually from the box below.`);
      setManualCopyText(text.trim());
    }
  };
  const handleUpdateSession = async (idx: number, updates: any, saveToServer: boolean = true) => {
    if (!trackerState.sessionHistory) return;
    const newHistory = [...trackerState.sessionHistory];
    newHistory[idx] = {
      ...newHistory[idx],
      current_session: {
        ...newHistory[idx].current_session,
        ...updates
      }
    };
    const updatedState = { ...trackerState, sessionHistory: newHistory };
    setTrackerState(updatedState);
    
    if (saveToServer) {
      await fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedState)
      });
    }
  };

  const handleDeleteMedia = (mediaUrl: string, isHistory: boolean, historyIdx: number = -1) => {
    confirmAction("Delete Media", "Are you sure you want to delete this media file? It will be removed from the server.", async () => {

      const filename = mediaUrl.split('/').pop();
      if (filename) {
        await fetch(`/api/media/${filename}`, { method: 'DELETE' });
      }

      if (!isHistory) {
        const newMedia = (trackerState.sessionMedia || []).filter((m: any) => m.url !== mediaUrl);
        handleUpdateCurrentSession({ sessionMedia: newMedia }, true);
      } else {
        const newHistory = [...(trackerState.sessionHistory || [])];
        if (newHistory[historyIdx] && newHistory[historyIdx].current_session) {
          const newMedia = (newHistory[historyIdx].current_session.media || []).filter((m: any) => m.url !== mediaUrl);
          newHistory[historyIdx].current_session.media = newMedia;
          
          const updatedState = { ...trackerState, sessionHistory: newHistory };
          setTrackerState(updatedState);
          await fetch("/api/save", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(updatedState)
          });
        }
      }
    });
  };

  const handleUploadMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    
    const formData = new FormData();
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}${mm}${dd}`;
    const sessionNum = (trackerState.sessionHistory?.length || 0) + 1;
    const attachmentNum = (trackerState.sessionMedia?.length || 0) + 1;
    const customName = `${dateStr}_session ${sessionNum}_attachment ${attachmentNum}`;
    
    formData.append('file', file);
    
    setIsUploading(true);
    setUploadingHistoryIdx(null);
    setUploadProgress(0);

    const xhr = new XMLHttpRequest();
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        setUploadProgress(percent);
      }
    });

    xhr.upload.addEventListener("load", () => {
      setUploadProgress(100);
    });

    xhr.upload.addEventListener("error", () => {
      setUploadProgress(0);
      setIsUploading(false);
    });

    xhr.addEventListener("load", () => {
      setIsUploading(false);
      setUploadProgress(0);
      if (xhr.status >= 200 && xhr.status < 300) {
        const data = JSON.parse(xhr.responseText);
        const currentMedia = trackerState.sessionMedia || [];
        handleUpdateCurrentSession({ sessionMedia: [...currentMedia, data] }, true);
        
        const newLog = {
          id: Date.now().toString(),
          eventName: "Media Attached",
          crewSize: 0,
          durationSeconds: 0,
          notes: `Uploaded attachment: ${customName}`,
          timestamp: new Date().toISOString()
        };
        handleSaveEventLog(newLog);
      } else {
        console.error("Upload failed", xhr.responseText);
      }
    });

    xhr.addEventListener("error", () => {
      setIsUploading(false);
      setUploadProgress(0);
      console.error("Upload failed");
    });

    xhr.open("POST", `/api/upload-media?customName=${encodeURIComponent(customName)}`);
    xhr.send(formData);
  };

  const handleUploadMediaToHistory = async (e: React.ChangeEvent<HTMLInputElement>, historyIdx: number) => {
    if (!trackerState.sessionHistory || !trackerState.sessionHistory[historyIdx]) return;
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    
    const formData = new FormData();
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}${mm}${dd}`;
    const sessionNum = historyIdx + 1;
    const attachmentNum = (trackerState.sessionHistory[historyIdx].current_session?.media?.length || 0) + 1;
    const customName = `${dateStr}_session ${sessionNum}_attachment ${attachmentNum}`;
    
    formData.append('file', file);
    
    setIsUploading(true);
    setUploadingHistoryIdx(historyIdx);
    setUploadProgress(0);

    const xhr = new XMLHttpRequest();
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        setUploadProgress(percent);
      }
    });

    xhr.upload.addEventListener("load", () => {
      setUploadProgress(100);
    });

    xhr.upload.addEventListener("error", () => {
      setUploadProgress(0);
      setIsUploading(false);
    });

    xhr.addEventListener("load", () => {
      setIsUploading(false);
      setUploadProgress(0);
      if (xhr.status >= 200 && xhr.status < 300) {
        if (!trackerState.sessionHistory || !trackerState.sessionHistory[historyIdx]) return;
        const data = JSON.parse(xhr.responseText);
        const currentMedia = trackerState.sessionHistory[historyIdx].current_session?.media || [];
        handleUpdateSession(historyIdx, { media: [...currentMedia, data] });
        
        const newLog = {
          id: Date.now().toString(),
          eventName: "Media Attached",
          crewSize: 0,
          durationSeconds: 0,
          notes: `Uploaded attachment to history: ${customName}`,
          timestamp: new Date().toISOString()
        };
        handleSaveEventLog(newLog);
      } else {
        console.error("Upload failed", xhr.responseText);
      }
    });

    xhr.addEventListener("error", () => {
      setIsUploading(false);
      setUploadProgress(0);
      console.error("Upload failed");
    });

    xhr.open("POST", `/api/upload-media?customName=${encodeURIComponent(customName)}`);
    xhr.send(formData);
  };

  const handleUpdateCurrentSession = async (updates: any, saveToServer: boolean = true) => {
    const currentTrackerState = trackerStateRef.current;
    const updatedState = { ...currentTrackerState, ...updates };
    setTrackerState(updatedState);
    if (saveToServer) {
      await fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedState)
      });
    }
  };

  const handleRemoveLiveUnlock = (type: 'commendations' | 'achievements', idx: number, name: string) => {
    const label = type === 'commendations' ? 'Commendation' : 'Achievement';
    confirmAction(`Remove ${label}`, `Are you sure you want to remove "${name}" from this active session?`, async () => {
      const currentTrackerState = trackerStateRef.current;
      if (!currentTrackerState.currentSessionStats?.current_session?.new_unlocks) return;

      const currentUnlocks = currentTrackerState.currentSessionStats.current_session.new_unlocks[type] || [];
      const updatedList = currentUnlocks.filter((_: any, i: number) => i !== idx);

      const prevRemoved = currentTrackerState.sessionRemovedUnlocks || { commendations: [], achievements: [] };
      const prevRemovedType = prevRemoved[type] || [];
      const updatedRemoved = {
        ...prevRemoved,
        [type]: prevRemovedType.includes(name) ? prevRemovedType : [...prevRemovedType, name]
      };

      const updatedSessionStats = {
        ...currentTrackerState.currentSessionStats,
        current_session: {
          ...currentTrackerState.currentSessionStats.current_session,
          new_unlocks: {
            ...currentTrackerState.currentSessionStats.current_session.new_unlocks,
            [type]: updatedList
          }
        }
      };

      const updatedState = {
        ...currentTrackerState,
        currentSessionStats: updatedSessionStats,
        sessionRemovedUnlocks: updatedRemoved
      };

      setTrackerState(updatedState);
      await fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedState)
      });
    });
  };

  const handleRemoveHistoryUnlock = (historyIdx: number, type: 'commendations' | 'achievements', itemIdx: number, name: string) => {
    const label = type === 'commendations' ? 'Commendation' : 'Achievement';
    confirmAction(`Remove ${label}`, `Are you sure you want to remove "${name}" from Session #${historyIdx + 1}?`, async () => {
      const currentTrackerState = trackerStateRef.current;
      if (!currentTrackerState.sessionHistory || !currentTrackerState.sessionHistory[historyIdx]) return;

      const newHistory = [...currentTrackerState.sessionHistory];
      const sessionToUpdate = { ...newHistory[historyIdx] };
      const currentSessionObj = { ...(sessionToUpdate.current_session || {}) };
      const currentUnlocks = { ...(currentSessionObj.new_unlocks || {}) };
      const list = [...(currentUnlocks[type] || [])];
      list.splice(itemIdx, 1);

      currentUnlocks[type] = list;
      currentSessionObj.new_unlocks = currentUnlocks;
      sessionToUpdate.current_session = currentSessionObj;
      newHistory[historyIdx] = sessionToUpdate;

      const updatedState = {
        ...currentTrackerState,
        sessionHistory: newHistory
      };

      setTrackerState(updatedState);
      await fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedState)
      });
    });
  };

  const handleDeleteSession = async (idx: number) => {
    if (!trackerStateRef.current.sessionHistory) return;
    confirmAction("Delete Session", "Are you sure you want to delete this historic session record? This action cannot be undone.", async () => {
      const currentTrackerState = trackerStateRef.current;
      const newHistory = [...(currentTrackerState.sessionHistory || [])];
      newHistory.splice(idx, 1);
      const updatedState = { ...currentTrackerState, sessionHistory: newHistory };
      setTrackerState(updatedState);
      await fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedState)
      });
    });
  };

  const handleEndSession = async () => {
    if (isUploading) {
      alert("Please wait for media upload to finish.");
      return;
    }
    const currentTrackerState = trackerStateRef.current;
    const newHistory = currentTrackerState.sessionHistory ? [...currentTrackerState.sessionHistory] : [];
    if (currentTrackerState.currentSessionStats && !currentTrackerState.currentSessionStats.error) {
      const resultToSave = {
        ...currentTrackerState.currentSessionStats,
        current_session: {
          ...currentTrackerState.currentSessionStats.current_session,
          notes: currentTrackerState.sessionNotes || "",
          exclude_from_average: currentTrackerState.sessionExcludeFromAverage || false,
          media: currentTrackerState.sessionMedia || []
        }
      };
      newHistory.push(resultToSave);
    }
    const updatedState = {
      ...currentTrackerState,
      sessionActive: false,
      sessionStartTime: "",
      sessionNotes: "",
      sessionExcludeFromAverage: false,
      sessionMedia: [],
      sessionRemovedUnlocks: { commendations: [], achievements: [] },
      baselineSnapshot: null,
      currentSessionStats: null,
      sessionHistory: newHistory
    };
    setTrackerState(updatedState);
    await fetch("/api/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedState)
    });

    setSessionTab('history');
  };

  const handleAnalyzeSession = async (overrideBaseline?: any, overrideCurrentData?: any) => {
    setIsAnalyzing(true);
    try {
      const activeBaseline = overrideBaseline || trackerStateRef.current.baselineSnapshot;
      const dataToUse = overrideCurrentData || sotData;
      const baselineSnapshot = activeBaseline || {
        gold: dataToUse?.stats?.gold || 0,
        doubloons: dataToUse?.stats?.doubloons || 0,
        ancient_coins: dataToUse?.stats?.ancientCoins || 0,
        factions: dataToUse?.factions?.reduce((acc: any, f: any) => ({ ...acc, [f.name]: f.level }), {}) || {},
        commendations: (dataToUse?.achievements || []).filter((a: any) => a.isCommendation).map((a: any) => ({ name: a.name, progress: a.progress || 0, maxProgress: a.maxProgress || 1, completed: a.completed })),
        achievements: (dataToUse?.achievements || []).filter((a: any) => !a.isCommendation).map((a: any) => ({ name: a.name, progress: a.progress || 0, maxProgress: a.maxProgress || 1, completed: a.completed }))
      };

      const currentSnapshot = {
        gold: dataToUse?.stats?.gold || 0,
        doubloons: dataToUse?.stats?.doubloons || 0,
        ancient_coins: dataToUse?.stats?.ancientCoins || 0,
        factions: dataToUse?.factions?.reduce((acc: any, f: any) => ({ ...acc, [f.name]: f.level }), {}) || {},
        commendations: (dataToUse?.achievements || []).filter((a: any) => a.isCommendation).map((a: any) => ({ name: a.name, progress: a.progress || 0, maxProgress: a.maxProgress || 1, completed: a.completed })),
        achievements: (dataToUse?.achievements || []).filter((a: any) => !a.isCommendation).map((a: any) => ({ name: a.name, progress: a.progress || 0, maxProgress: a.maxProgress || 1, completed: a.completed }))
      };

      const historyArray = trackerStateRef.current.sessionHistory || [];

      const res = await fetch("/api/analyze-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baselineSnapshot, currentSnapshot, historyArray, sessionStartTime: trackerStateRef.current.sessionStartTime })
      });
      
      if (res.ok) {
        const data = await res.json();
        const removed = trackerStateRef.current.sessionRemovedUnlocks || { commendations: [], achievements: [] };
        if (data?.current_session?.new_unlocks) {
          if (Array.isArray(data.current_session.new_unlocks.commendations)) {
            data.current_session.new_unlocks.commendations = data.current_session.new_unlocks.commendations.filter(
              (c: any) => !removed.commendations?.includes(typeof c === 'string' ? c : c.name)
            );
          }
          if (Array.isArray(data.current_session.new_unlocks.achievements)) {
            data.current_session.new_unlocks.achievements = data.current_session.new_unlocks.achievements.filter(
              (a: any) => !removed.achievements?.includes(typeof a === 'string' ? a : a.name)
            );
          }
        }
        handleUpdateCurrentSession({ currentSessionStats: data });
      } else {
        handleUpdateCurrentSession({ currentSessionStats: { error: "Failed to analyze session" } });
      }
    } catch (err: any) {
      handleUpdateCurrentSession({ currentSessionStats: { error: err.message } });
    } finally {
      setIsAnalyzing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--bg-dark)] text-[var(--text-main)] flex flex-col items-center justify-center p-6">
        <div className="flex flex-col items-center space-y-4">
          <RefreshCw className="w-12 h-12 text-[#E7A83E] animate-spin" />
          <h2 className="text-xl font-medium tracking-wide text-warning">Unfurling sails...</h2>
          <p className="text-lg text-[var(--text-muted)]">Loading pirate profile and goals database</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-dark)] text-[var(--text-main)] font-sans selection:bg-[var(--accent)] selection:text-[var(--bg-dark)]">
      {showSetupWizard && (
        <SetupWizard
          currentTheme={currentTheme}
          setCurrentTheme={setCurrentTheme}
          onComplete={(opts) => {
            setShowSetupWizard(false);
            const nextState = { ...trackerState, hasCompletedSetupWizard: true, skippedSetupSync: !!opts?.skipped };
            setTrackerState(nextState);
            saveTrackerState(nextState);
          }}
          triggerDataReload={async () => { await syncSotProfile(true); }}
          updateTrackerState={(updates) => {
            const nextState = { ...trackerState, ...updates };
            setTrackerState(nextState);
            saveTrackerState(nextState);
          }}
          onSaveLog={handleSaveEventLog}
        />
      )}
      <div className="h-[2px] w-full bg-gradient-to-r from-[var(--accent)] via-yellow-600 to-[#4ee2ff]"></div>

      <header className="fixed top-0 left-0 right-0 z-50 bg-[var(--bg-app)]/95 backdrop-blur-md border-b border-[var(--border)] py-4 shadow-[0_4px_12px_rgba(0,0,0,0.4)]">
        <div className="w-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">

          <div className="flex items-center justify-start gap-3.5 min-w-0">
            
            <div className="flex items-center gap-2.5 bg-[var(--bg-card)] px-3.5 py-1.5 rounded-full border border-[var(--border-hover)] shrink-0">
              <div className="text-sm sm:text-base font-bold uppercase tracking-wide font-mono">
                <span className="hidden sm:inline text-[var(--text-muted)]/80 font-normal mr-1">CAPTAIN</span>
                <span className="text-[var(--accent)] font-extrabold">{sotData?.pirateName || "PIRATE"}</span>{" "}
                <span className="hidden sm:inline text-[var(--text-muted)]/80 font-normal">· {sotData?.pirateTitle || "DECKHAND"}</span>
              </div>
            </div>

            {sotData && (
              <div className="flex items-center gap-2 shrink-0">
                
                <div className="flex items-center gap-1.5 bg-[var(--bg-card)]/60 px-2.5 py-1 rounded-sm border border-[var(--border)] h-[28px]" title="Gold">
                  <Coins className="w-3.5 h-3.5 text-warning" />
                  <span className="text-sm sm:text-base font-mono font-bold text-warning">
                    {sotData.stats.gold.toLocaleString()}
                  </span>
                </div>
                
                <div className="flex items-center gap-1.5 bg-[var(--bg-card)]/60 px-2.5 py-1 rounded-sm border border-[var(--border)] h-[28px]" title="Doubloons">
                  <Coins className="w-3.5 h-3.5 text-[#4ee2ff]" />
                  <span className="text-sm sm:text-base font-mono font-bold text-[#4ee2ff]">
                    {sotData.stats.doubloons.toLocaleString()}
                  </span>
                </div>
                
                <div className="flex items-center gap-1.5 bg-[var(--bg-card)]/60 px-2.5 py-1 rounded-sm border border-[var(--border)] h-[28px]" title="Ancient Coins">
                  <Coins className="w-3.5 h-3.5 text-[#34d399]" />
                  <span className="text-sm sm:text-base font-mono font-bold text-[#34d399]">
                    {(sotData.stats.ancientCoins ?? 0).toLocaleString()}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 sm:gap-3 shrink-0 ml-auto">

            <button
              onClick={() => setShowHowToSync(true)}
              className="p-2 bg-[var(--bg-card)] hover:bg-[var(--border)] text-[var(--text-main)]/90 hover:text-[var(--text-main)] border border-[var(--border-hover)] rounded-sm transition cursor-pointer flex items-center justify-center"
              title="Sync Setup"
            >
              <RefreshCw className={`w-4 h-4 text-[#4ee2ff] ${isSyncing ? "animate-spin" : ""}`} />
            </button>

            <button
              onClick={() => setIsInfoModalOpen(true)}
              className="p-2 bg-[var(--bg-card)] hover:bg-[var(--border)] text-[var(--text-main)]/90 hover:text-[var(--text-main)] border border-[var(--border-hover)] rounded-sm transition cursor-pointer flex items-center justify-center"
              title="Information Companion"
            >
              <Info className="w-4 h-4 text-emerald-400" />
            </button>
          </div>

        </div>
      </header>

      <div className="h-[76px]"></div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-[104px] md:pb-[72px] space-y-7">

        <div className="space-y-4 mb-6">
          {syncStatus && !syncStatus.success && (
            <div className="bg-warning-10 border border-warning-20 rounded-sm p-3.5 flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5 sm:mt-0" />
              <div className="text-base text-[var(--text-main)]/90 flex-1 leading-normal font-mono">
                {trackerState.skippedSetupSync ? (
                  <><strong>Setup Skipped:</strong> Your gold, stats, and commendations won't track until you link your Sea of Thieves account. You can manage custom daily goals locally in the meantime.</>
                ) : (
                  <><strong>Offline Sandbox Active:</strong> {syncStatus.message} You can manage custom daily goals locally, or use the <strong>Sync Bookmarklet</strong> via the sync button above to sync your Sea of Thieves pirate profile!</>
                )}
              </div>
              <button
                onClick={() => setShowHowToSync(true)}
                className="px-3.5 py-2 bg-[var(--accent)] hover:brightness-110 text-[var(--bg-dark)] font-bold font-mono text-base uppercase tracking-wide rounded-sm transition cursor-pointer shrink-0"
              >
                Link Account
              </button>
            </div>
          )}

          <CurrentEventBanner
            events={calendarEvents}
            isLoading={isCalendarLoading}
            onOpenCalendar={() => setIsCalendarModalOpen(true)}
            onRefresh={handleSyncCalendar}
          />
        </div>

        <AnimatePresence>
          {showSessionModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] flex items-center justify-center p-4 m-0 bg-[var(--bg-dark)]/80 backdrop-blur-sm cursor-pointer"
              onClick={() => setShowSessionModal(false)}
            >
              <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 20, opacity: 0 }}
                className="relative w-[94%] sm:w-[88%] lg:w-[75%] max-w-4xl max-h-[85vh] flex flex-col bg-[var(--bg-app)] border border-[var(--border-hover)] rounded-md shadow-2xl overflow-hidden font-sans text-[var(--text-main)] cursor-default"
                onClick={(e) => e.stopPropagation()}
              >
                
                <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--bg-card)] flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Activity className="w-5 h-5 text-[var(--accent)]" />
                    <h2 className="text-lg font-bold text-[var(--text-main)] uppercase tracking-widest font-mono flex items-center gap-2">
                      Session Tracker
                      {isAnalyzing && (
                        <span title="Syncing...">
                          <RefreshCw className="w-4 h-4 text-[var(--accent)] animate-spin" />
                        </span>
                      )}
                    </h2>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="flex bg-[var(--bg-dark)] rounded-sm border border-[var(--border-hover)] p-1">
                      <button 
                        onClick={() => setSessionTab('current')}
                        className={`px-3 py-1.5 text-base font-mono tracking-wider rounded-sm transition ${sessionTab === 'current' ? 'bg-[var(--border)] text-[var(--text-main)] font-bold' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}
                      >
                        CURRENT
                      </button>
                      <button 
                        onClick={() => setSessionTab('history')}
                        className={`px-3 py-1.5 text-base font-mono tracking-wider rounded-sm transition ${sessionTab === 'history' ? 'bg-[var(--border)] text-[var(--text-main)] font-bold' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'}`}
                      >
                        HISTORY
                      </button>
                    </div>
                    <button
                      onClick={() => setShowSessionModal(false)}
                      className="p-1.5 rounded-full bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--accent)] transition cursor-pointer"
                      title="Close Session Tracker"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="p-6 overflow-y-auto flex-1 bg-[var(--bg-dark)] flex flex-col">
                  {sessionTab === 'current' && (
                    !trackerStateRef.current.sessionActive ? (
                      <div className="flex flex-col items-center justify-center flex-1 py-12 space-y-4 my-auto">
                        <Activity className="w-8 h-8 text-[var(--text-muted)] mx-auto mb-3" />
                        <p className="text-[var(--text-muted)]/80 font-mono text-base uppercase tracking-widest text-center">No active session.</p>
                        <p className="text-[var(--text-muted)] text-base mt-2 text-center max-w-md">Start a new session to track gold, doubloons, ancient coins, faction levels, commendations, and achievements during your current voyage.</p>
                        <button 
                          onClick={handleStartSession}
                          className="mt-6 px-6 py-3 bg-[var(--accent)] text-[var(--bg-dark)] font-bold uppercase tracking-wider text-lg rounded-sm hover:bg-amber-400 transition"
                        >
                          Start New Session
                        </button>
                      </div>
                    ) : isAnalyzing && !trackerState.currentSessionStats ? (
                      <div className="flex flex-col items-center justify-center flex-1 py-12 space-y-4 my-auto">
                        <RefreshCw className="w-8 h-8 text-[var(--accent)] animate-spin" />
                        <p className="text-[var(--text-muted)] font-mono text-base text-center">Consulting the Pirate Lord's ledgers...</p>
                      </div>
                    ) : trackerState.currentSessionStats && !trackerState.currentSessionStats.error ? (
                      <div className="space-y-6 flex flex-col justify-center flex-1 my-auto">
                        <div className="flex items-center justify-between bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-sm">
                          <div className="flex items-center gap-3">
                            <Timer className="w-6 h-6 text-[#a3e635] animate-pulse" />
                            <div>
                              <div className="text-[var(--text-muted)] font-mono text-sm sm:text-base uppercase tracking-wider">Session Duration</div>
                              <div className="text-[var(--text-main)] font-bold text-lg sm:text-xl">{Math.floor(activeSessionDuration / 60)}h {activeSessionDuration % 60}m</div>
                            </div>
                          </div>
                        </div>

                        <div className={`grid grid-cols-1 ${(!trackerState.currentSessionStats.current_session?.currencies_earned?.doubloons && !trackerState.currentSessionStats.current_session?.currencies_earned?.ancient_coins) ? 'sm:grid-cols-1' : (!trackerState.currentSessionStats.current_session?.currencies_earned?.doubloons || !trackerState.currentSessionStats.current_session?.currencies_earned?.ancient_coins) ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-4`}>
                          <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-sm flex flex-col items-center justify-center relative">
                            <div className="text-warning font-bold text-lg sm:text-xl">{trackerState.currentSessionStats.current_session?.currencies_earned?.gold?.toLocaleString() || 0}</div>
                            <div className="text-[var(--text-muted)] font-mono text-sm uppercase tracking-wider mt-1">Gold Earned</div>
                          </div>
                          {(trackerState.currentSessionStats.current_session?.currencies_earned?.doubloons || 0) > 0 && (
                            <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-sm flex flex-col items-center justify-center">
                              <div className="text-info font-bold text-lg sm:text-xl">{trackerState.currentSessionStats.current_session?.currencies_earned?.doubloons?.toLocaleString() || 0}</div>
                              <div className="text-[var(--text-muted)] font-mono text-sm uppercase tracking-wider mt-1">Doubloons</div>
                            </div>
                          )}
                          {(trackerState.currentSessionStats.current_session?.currencies_earned?.ancient_coins || 0) > 0 && (
                            <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-sm flex flex-col items-center justify-center">
                              <div className="text-cyan-400 font-bold text-lg sm:text-xl">{trackerState.currentSessionStats.current_session?.currencies_earned?.ancient_coins?.toLocaleString() || 0}</div>
                              <div className="text-[var(--text-muted)] font-mono text-sm uppercase tracking-wider mt-1">Ancient Coins</div>
                            </div>
                          )}
                        </div>

                        <div className="mb-4">
                          <div className="flex items-center justify-between mb-2">
                            <label className="text-[var(--text-muted)] font-mono text-sm sm:text-base uppercase tracking-wider">Session Notes</label>
                            <label className="flex items-center gap-1.5 cursor-pointer text-[var(--text-muted)] hover:text-[var(--accent)] transition text-sm font-mono uppercase tracking-wider">
                              <Paperclip className="w-3.5 h-3.5" /> Attach Media
                              <input type="file" className="hidden" accept="image/*,video/*" onChange={handleUploadMedia} />
                            </label>
                          </div>
                          
                          {isUploading && uploadingHistoryIdx === null && (
                            <div className="w-full bg-[var(--bg-dark)] h-1.5 rounded overflow-hidden mb-4 shadow-inner">
                              <div className="bg-[var(--accent)] h-full transition-all duration-300 ease-out" style={{ width: `${uploadProgress}%` }} />
                            </div>
                          )}
                          
                          {trackerState.sessionMedia && trackerState.sessionMedia.length > 0 && (
                            <div className="flex gap-3 mb-4 overflow-x-auto pb-2">
                              {trackerState.sessionMedia.map((m: any, idx: number) => (
                                <div key={idx} className="relative min-w-[120px] w-[120px] h-[90px] rounded-sm overflow-hidden border border-[var(--border)] hover:border-[var(--accent)] group cursor-pointer transition-colors shadow-sm flex-shrink-0" onClick={() => {
                                  setLightboxImage({ src: m.url, name: `Attachment ${idx+1}`, type: m.type });
                                }}>
                                    <button 
                                      className="absolute top-1 right-1 bg-red-900/80 hover:bg-red-500 text-white p-1 rounded-sm opacity-0 group-hover:opacity-100 transition-all z-10"
                                      onClick={(e) => { e.stopPropagation(); handleDeleteMedia(m.url, false); }}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>

                                  {m.type === 'image' ? (
                                    <img src={m.url} alt="" className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" referrerPolicy="no-referrer" />
                                  ) : (
                                    <div className="relative w-full h-full">
                                      <video src={`${m.url}#t=0.1`} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity pointer-events-none" muted playsInline preload="metadata" />
                                      <div className="absolute inset-0 flex items-center justify-center bg-black/30 group-hover:bg-black/10 transition-colors">
                                        <Play className="w-8 h-8 text-white opacity-90 drop-shadow-lg group-hover:scale-110 transition-transform" fill="currentColor" />
                                      </div>
                                      <div className="absolute top-1.5 left-1.5 bg-black/70 border border-white/20 text-white text-sm sm:text-sm font-bold px-1.5 py-0.5 rounded-sm uppercase tracking-widest backdrop-blur-sm flex items-center gap-1">
                                        <Video className="w-3 h-3" />
                                        Video
                                      </div>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                          <textarea
                            value={trackerState.sessionNotes || ""}
                            onChange={(e) => {
                              handleUpdateCurrentSession({ sessionNotes: e.target.value }, false);
                            }}
                            onBlur={(e) => {
                              handleUpdateCurrentSession({ sessionNotes: e.target.value }, true);
                            }}
                            placeholder="Add notes for this session (e.g., event active, full galleon)..."
                            className="w-full bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm p-3 text-base text-[var(--text-main)]/90 font-mono focus:outline-none focus:border-[var(--accent)] transition"
                            rows={3}
                          />
                        </div>

                        {trackerState.currentSessionStats.current_session?.faction_advancement?.length > 0 && (
                          <div className="space-y-2 mt-6">
                            <div className="font-bold text-[var(--text-muted)] uppercase tracking-wider text-base mb-2 font-mono">Faction Advancement</div>
                            {trackerState.currentSessionStats.current_session.faction_advancement.map((f: any, i: number) => (
                              <div key={i} className="flex flex-wrap items-center justify-between bg-[var(--bg-card)] border border-[var(--border)] px-4 py-3 rounded-sm text-lg gap-3">
                                <span className="text-[var(--text-main)]/90 font-sans font-medium">{f.faction}</span>
                                <div className="flex items-center gap-3">
                                  <span className="text-success font-bold">+{f.levels_gained} Levels</span>
                                  <span className="text-[var(--text-muted)]/80 text-base font-mono">Level {f.new_level}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {trackerState.currentSessionStats.current_session?.new_unlocks?.commendations?.length > 0 && (
                          <div className="space-y-2 mt-6">
                            <div className="font-bold text-[var(--text-muted)] uppercase tracking-wider text-base mb-2 font-mono">New Commendations</div>
                            {trackerState.currentSessionStats.current_session.new_unlocks.commendations.map((c: any, i: number) => {
                              const name = typeof c === 'string' ? c : (c.name || 'Unknown');
                              return (
                                <div key={i} className="flex items-center justify-between bg-[var(--bg-card)] border border-[var(--border)] px-4 py-3 rounded-sm text-lg group hover:border-[var(--border-hover)] transition">
                                  <span className="text-[var(--text-main)]/90 font-sans font-medium flex items-center gap-2">
                                    <Award className="w-4 h-4 text-success flex-shrink-0" />
                                    <span>{name}</span>
                                  </span>
                                  <div className="flex items-center gap-3">
                                    <span className="text-success font-bold text-base uppercase tracking-wider">Unlocked</span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveLiveUnlock('commendations', i, name)}
                                      className="text-[var(--text-muted)] hover:text-danger p-1 rounded-sm hover:bg-red-500/10 transition cursor-pointer"
                                      title="Remove from session"
                                      aria-label={`Remove ${name} from session`}
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {trackerState.currentSessionStats.current_session?.new_unlocks?.achievements?.length > 0 && (
                          <div className="space-y-2 mt-6">
                            <div className="font-bold text-[var(--text-muted)] uppercase tracking-wider text-base mb-2 font-mono">New Achievements</div>
                            {trackerState.currentSessionStats.current_session.new_unlocks.achievements.map((a: any, i: number) => {
                              const name = typeof a === 'string' ? a : (a.name || 'Unknown');
                              return (
                                <div key={i} className="flex items-center justify-between bg-[var(--bg-card)] border border-[var(--border)] px-4 py-3 rounded-sm text-lg group hover:border-[var(--border-hover)] transition">
                                  <span className="text-[var(--text-main)]/90 font-sans font-medium flex items-center gap-2">
                                    <Trophy className="w-4 h-4 text-success flex-shrink-0" />
                                    <span>{name}</span>
                                  </span>
                                  <div className="flex items-center gap-3">
                                    <span className="text-success font-bold text-base uppercase tracking-wider">Unlocked</span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveLiveUnlock('achievements', i, name)}
                                      className="text-[var(--text-muted)] hover:text-danger p-1 rounded-sm hover:bg-red-500/10 transition cursor-pointer"
                                      title="Remove from session"
                                      aria-label={`Remove ${name} from session`}
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center flex-1 py-12 my-auto">
                        <p className="text-[var(--text-muted)]/80 text-center font-mono text-base">{trackerState.currentSessionStats?.error || "No data."}</p>
                      </div>
                    )
                  )}
                  {sessionTab === 'history' && (
                    <div className="space-y-4 flex flex-col flex-1">
                      {!trackerState.sessionHistory || trackerState.sessionHistory.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 space-y-4 flex-1 my-auto">
                          <History className="w-8 h-8 text-[var(--text-muted)] mx-auto mb-3" />
                          <p className="text-[var(--text-muted)]/80 font-mono text-base uppercase tracking-widest text-center">No past sessions recorded.</p>
                          <p className="text-[var(--text-muted)] text-base mt-2 text-center max-w-md">Start a session and end it to log your haul.</p>
                        </div>
                      ) : (
                        trackerState.sessionHistory.map((session, idx) => {
                          if (!session || !session.current_session) return null;
                          return (
                          <div key={idx} className="bg-[var(--bg-card)] border border-[var(--border)] rounded-sm p-4 relative overflow-hidden">
                            <div className="absolute top-0 right-0 flex items-stretch h-8">
                              <div className="bg-[var(--border)] px-2 flex items-center justify-center rounded-bl-sm text-sm sm:text-base font-mono text-[var(--text-muted)] font-bold">
                                {new Date(session.current_session?.timestamp || Date.now()).toLocaleDateString()}
                              </div>
                              <button 
                                onClick={(e) => { e.stopPropagation(); handleDeleteSession(idx); }}
                                className="bg-red-900/20 hover:bg-red-900/40 text-danger w-8 h-full flex items-center justify-center rounded-bl-sm ml-[1px] transition"
                                title="Delete Session"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                            <h3 className="text-success font-bold text-base uppercase tracking-widest font-mono mb-1">Session #{idx + 1}</h3>
                            <div className="text-[var(--text-muted)] font-mono text-sm sm:text-base uppercase mb-3 flex items-center justify-between">
                              <div className="flex items-center gap-1.5">
                                <Timer className="w-4 h-4 text-[var(--text-muted)]/80" />
                                {session.current_session?.duration_minutes !== undefined 
                                  ? `${Math.floor((session.current_session.duration_minutes || 0) / 60)}H ${(session.current_session.duration_minutes || 0) % 60}M` 
                                  : "DURATION UNKNOWN"}
                              </div>
                              <button 
                                onClick={() => handleShareSession(session.current_session, session.current_session.duration_minutes)}
                                className="px-2 py-1 bg-blue-500/20 hover:bg-blue-500/40 text-info border border-blue-500/30 rounded-sm transition text-sm font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                                title="Share Session"
                              >
                                <Share2 className="w-3.5 h-3.5" /> Share
                              </button>
                            </div>
                            
                            <div className={`grid grid-cols-1 ${(!session.current_session?.currencies_earned?.doubloons && !session.current_session?.currencies_earned?.ancient_coins) ? 'sm:grid-cols-1' : (!session.current_session?.currencies_earned?.doubloons || !session.current_session?.currencies_earned?.ancient_coins) ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3 mb-4`}>
                              <div className="bg-[var(--bg-dark)] border border-[var(--border)]/50 p-3 rounded-sm flex flex-col items-center justify-center text-center relative">
                                <div className="text-warning font-bold">{session.current_session?.currencies_earned?.gold?.toLocaleString() || 0}</div>
                                <div className="text-[var(--text-muted)]/80 font-mono text-sm uppercase tracking-wider mt-0.5">Gold</div>
                              </div>
                              {(session.current_session?.currencies_earned?.doubloons || 0) > 0 && (
                                <div className="bg-[var(--bg-dark)] border border-[var(--border)]/50 p-3 rounded-sm flex flex-col items-center justify-center text-center">
                                  <div className="text-info font-bold">{session.current_session?.currencies_earned?.doubloons?.toLocaleString() || 0}</div>
                                  <div className="text-[var(--text-muted)]/80 font-mono text-sm uppercase tracking-wider mt-0.5">Doubloons</div>
                                </div>
                              )}
                              {(session.current_session?.currencies_earned?.ancient_coins || 0) > 0 && (
                                <div className="bg-[var(--bg-dark)] border border-[var(--border)]/50 p-3 rounded-sm flex flex-col items-center justify-center text-center">
                                  <div className="text-cyan-400 font-bold">{session.current_session?.currencies_earned?.ancient_coins?.toLocaleString() || 0}</div>
                                  <div className="text-[var(--text-muted)]/80 font-mono text-sm uppercase tracking-wider mt-0.5">Ancient Coins</div>
                                </div>
                              )}
                            </div>

                            <div className="mb-4">
                              {session.current_session?.media && session.current_session.media.length > 0 && (
                                <div className="flex gap-3 mb-4 overflow-x-auto pb-2">
                                  {session.current_session.media.map((m: any, midx: number) => (
                                    <div key={midx} className="relative min-w-[120px] w-[120px] h-[90px] rounded-sm overflow-hidden border border-[var(--border)] hover:border-[var(--accent)] group cursor-pointer transition-colors shadow-sm flex-shrink-0" onClick={() => {
                                      setLightboxImage({ src: m.url, name: `Attachment ${midx+1}`, type: m.type });
                                    }}>
                                      <button 
                                        className="absolute top-1 right-1 bg-red-900/80 hover:bg-red-500 text-white p-1 rounded-sm opacity-0 group-hover:opacity-100 transition-all z-10"
                                        onClick={(e) => { e.stopPropagation(); handleDeleteMedia(m.url, true, idx); }}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>

                                      {m.type === 'image' ? (
                                        <img src={m.url} alt="" className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" referrerPolicy="no-referrer" />
                                      ) : (
                                        <div className="relative w-full h-full">
                                      <video src={`${m.url}#t=0.1`} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity pointer-events-none" muted playsInline preload="metadata" />
                                      <div className="absolute inset-0 flex items-center justify-center bg-black/30 group-hover:bg-black/10 transition-colors">
                                        <Play className="w-8 h-8 text-white opacity-90 drop-shadow-lg group-hover:scale-110 transition-transform" fill="currentColor" />
                                      </div>
                                      <div className="absolute top-1.5 left-1.5 bg-black/70 border border-white/20 text-white text-sm sm:text-sm font-bold px-1.5 py-0.5 rounded-sm uppercase tracking-widest backdrop-blur-sm flex items-center gap-1">
                                        <Video className="w-3 h-3" />
                                        Video
                                      </div>
                                    </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                              <div className="flex items-center justify-between mb-2">
                                <label className="text-[var(--text-muted)] font-mono text-sm sm:text-base uppercase tracking-wider">Session Notes</label>
                                <label className="flex items-center gap-1.5 cursor-pointer text-[var(--text-muted)] hover:text-[var(--accent)] transition text-sm font-mono uppercase tracking-wider">
                                  <Paperclip className="w-3.5 h-3.5" /> Attach Media
                                  <input type="file" className="hidden" accept="image/*,video/*" onChange={(e) => handleUploadMediaToHistory(e, idx)} />
                                </label>
                              </div>
                              
                              {isUploading && uploadingHistoryIdx === idx && (
                                <div className="w-full bg-[var(--bg-dark)] h-1.5 rounded overflow-hidden mb-4 shadow-inner">
                                  <div className="bg-[var(--accent)] h-full transition-all duration-300 ease-out" style={{ width: `${uploadProgress}%` }} />
                                </div>
                              )}
                              
                              <textarea
                                value={session.current_session?.notes || ""}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  handleUpdateSession(idx, { notes: val }, false);
                                }}
                                onBlur={(e) => {
                                  handleUpdateSession(idx, { notes: e.target.value }, true);
                                }}
                                placeholder="Add notes for this session (e.g., event active, full galleon)..."
                                className="w-full bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm p-2 text-base text-[var(--text-main)]/90 font-mono focus:outline-none focus:border-[var(--accent)] transition"
                                rows={2}
                              />

                            </div>

                            {session.current_session?.eventLogs && session.current_session.eventLogs.length > 0 && (
                              <div className="border-t border-[var(--border)] pt-3 mt-3">
                                <h4 className="text-[var(--text-muted)] font-mono text-sm sm:text-base uppercase tracking-wider mb-2">Event Logs</h4>
                                <div className="space-y-2">
                                  {session.current_session.eventLogs.map((log: any, lidx: number) => (
                                    <div key={`log-${lidx}`} className="bg-[var(--bg-dark)] p-2 rounded-sm border border-[var(--border)]/50 text-base font-mono">
                                      <div className="flex justify-between items-center text-[var(--text-muted)] mb-1">
                                        <span>{new Date(log.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                                      </div>
                                      <div className="text-[var(--text-main)] font-bold">{log.eventName}</div>
                                      {log.notes && <div className="text-[var(--text-muted)] mt-1">{log.notes}</div>}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {(session.current_session?.faction_advancement?.length > 0 || session.current_session?.new_unlocks?.commendations?.length > 0 || session.current_session?.new_unlocks?.achievements?.length > 0) && (
                              <div className="border-t border-[var(--border)] pt-3 mt-3 flex flex-wrap gap-2">
                                {session.current_session?.faction_advancement?.map((f: any, i: number) => (
                                  <span key={`f-${i}`} className="bg-[var(--border)]/50 text-[var(--text-main)]/90 text-base px-2 py-1 rounded-sm border border-[var(--border-hover)]/50 font-mono flex items-center gap-1">
                                    <span className="text-success font-bold">+{f.levels_gained}</span> {f.faction}
                                  </span>
                                ))}
                                {session.current_session?.new_unlocks?.commendations?.map((comm: any, i: number) => {
                                  const name = typeof comm === 'string' ? comm : (comm.name || 'Unknown');
                                  return (
                                    <span key={`comm-${i}`} className="bg-amber-900/20 text-warning/80 text-base px-2 py-1 rounded-sm border border-amber-900/40 font-mono flex items-center gap-1.5 group" title="Commendation Unlocked">
                                      <Award className="w-3.5 h-3.5 text-warning flex-shrink-0" />
                                      <span>{name}</span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleRemoveHistoryUnlock(idx, 'commendations', i, name);
                                        }}
                                        className="text-[var(--text-muted)] hover:text-danger hover:bg-red-500/20 rounded p-0.5 ml-1 transition cursor-pointer inline-flex items-center justify-center"
                                        title={`Remove "${name}" from this session`}
                                        aria-label={`Remove ${name} from session`}
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </span>
                                  );
                                })}
                                {session.current_session?.new_unlocks?.achievements?.map((ach: any, i: number) => {
                                  const name = typeof ach === 'string' ? ach : (ach.name || 'Unknown');
                                  return (
                                    <span key={`ach-${i}`} className="bg-blue-900/20 text-info/80 text-base px-2 py-1 rounded-sm border border-blue-900/40 font-mono flex items-center gap-1.5 group" title="Achievement Unlocked">
                                      <Trophy className="w-3.5 h-3.5 text-info flex-shrink-0" />
                                      <span>{name}</span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleRemoveHistoryUnlock(idx, 'achievements', i, name);
                                        }}
                                        className="text-[var(--text-muted)] hover:text-danger hover:bg-red-500/20 rounded p-0.5 ml-1 transition cursor-pointer inline-flex items-center justify-center"
                                        title={`Remove "${name}" from this session`}
                                        aria-label={`Remove ${name} from session`}
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          );
                        }).reverse()
                      )}
                    </div>
                  )}
                </div>

                {sessionTab === 'current' && trackerState.sessionActive && (
                  <div className="px-5 py-4 border-t border-[var(--border)] bg-[var(--bg-card)] flex items-center justify-between gap-3">
                    <div className="flex items-center text-base text-[var(--text-muted)] font-mono">
                      STARTED: {new Date(trackerState.sessionStartTime || '').toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                    </div>
                    <div className="flex justify-end gap-3">
                      <button 
                        onClick={() => setShowSessionModal(false)}
                        className="px-4 py-2 bg-transparent text-[var(--text-main)]/90 hover:text-[var(--text-main)] border border-[var(--border-hover)] hover:border-[var(--text-muted)] transition rounded-sm text-lg font-bold uppercase tracking-wide"
                      >
                        Keep Sailing
                      </button>
                      <button 
                        onClick={() => handleShareSession(trackerState.currentSessionStats.current_session, activeSessionDuration)}
                        className="px-4 py-2 bg-blue-500 hover:bg-blue-400 text-[var(--bg-dark)] transition rounded-sm text-lg font-bold uppercase tracking-wide flex items-center gap-2"
                      >
                        <Share2 className="w-4 h-4" /> Share
                      </button>
                      <button 
                        onClick={handleEndSession}
                        disabled={isUploading}
                        className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-[var(--bg-dark)] transition rounded-sm text-lg font-bold uppercase tracking-wide flex items-center gap-2"
                      >
                        <Check className="w-4 h-4" /> {isUploading ? "Uploading..." : "End Session"}
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 lg:gap-8">

          <div className="space-y-6 lg:space-y-7 xl:col-span-1">

            <div className={`bg-[var(--bg-app)] border border-[var(--border)] rounded-sm shadow-md flex flex-col overflow-hidden transition-opacity duration-300 ${collapsedSections['dailyLog'] ? 'opacity-40 hover:opacity-100' : 'opacity-100'}`}>
              <div 
                className="bg-[var(--bg-card)] border-b border-[var(--border)] px-4 min-h-[48px] flex justify-between items-center cursor-pointer hover:bg-[var(--border)]/50 transition"
                onClick={() => toggleSection('dailyLog')}
              >
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-[var(--accent)]" />
                  <span className="text-base font-bold text-[var(--text-main)] uppercase tracking-widest font-mono">
                    The Daily Log
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-base font-mono bg-[var(--border)] text-[var(--text-main)]/90 px-2 py-0.5 rounded-sm uppercase tracking-wider">
                    {trackerState.dailyGoals.filter(g => g.completed).length} / {trackerState.dailyGoals.length} DONE
                  </span>
                  <ChevronDown className={`w-5 h-5 text-[var(--text-muted)] transition-transform ${collapsedSections['dailyLog'] ? '-rotate-90' : ''}`} />
                </div>
              </div>

              <AnimatePresence>
                {!collapsedSections['dailyLog'] && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="p-5 space-y-5">

                <AddGoalForm onAddGoal={handleAddGoalDirect} />

                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                  {trackerState.dailyGoals.length === 0 ? (
                    <div className="text-center py-10 text-[var(--text-muted)] space-y-1">
                      <p className="text-base font-mono uppercase">[NO OBJECTIVES RECORDED]</p>
                      <p className="text-base">Add a custom log entry to begin.</p>
                    </div>
                  ) : (
                    [...trackerState.dailyGoals]
                      .sort((a, b) => {
                        if (a.completed && !b.completed) return 1;
                        if (!a.completed && b.completed) return -1;
                        if (a.completed && b.completed) {
                           const aTime = a.completedAt ? new Date(a.completedAt).getTime() : 0;
                           const bTime = b.completedAt ? new Date(b.completedAt).getTime() : 0;
                           return bTime - aTime;
                        }
                        const aCreate = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                        const bCreate = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                        return aCreate - bCreate;
                      })
                      .map((goal) => (
                      <div
                        key={goal.id}
                        className={`flex items-center justify-between p-2.5 rounded-sm border transition ${
                          goal.completed
                            ? "bg-[var(--bg-dark)]/40 border-[var(--border)]/30 opacity-50"
                            : "bg-[var(--bg-card)] border-[var(--border)]"
                        }`}
                      >
                        {editingGoalId === goal.id ? (
                          <div className="flex items-center gap-2 flex-1 w-full">
                            <input
                              type="text"
                              value={editingGoalText}
                              onChange={(e) => setEditingGoalText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveEditGoal(goal.id);
                                if (e.key === 'Escape') setEditingGoalId(null);
                              }}
                              autoFocus
                              className="flex-1 bg-[var(--bg-dark)] border border-[var(--border-hover)] rounded-sm px-2 py-1 text-[var(--text-main)] font-mono text-base focus:outline-none focus:border-[var(--accent)] w-full"
                            />
                            <button
                              onClick={() => handleSaveEditGoal(goal.id)}
                              className="text-success hover:text-success p-1 transition cursor-pointer"
                              title="Save changes"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setEditingGoalId(null)}
                              className="text-[var(--text-muted)]/80 hover:text-[var(--text-muted)] p-1 transition cursor-pointer"
                              title="Cancel"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              onClick={() => handleToggleGoal(goal.id)}
                              className="flex items-center gap-3 text-left flex-1 cursor-pointer"
                            >
                              
                              <div className={`w-[18px] h-[18px] border-2 rounded-sm flex-shrink-0 flex items-center justify-center transition ${
                                goal.completed
                                  ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--bg-dark)]"
                                  : "border-[var(--border-hover)] hover:border-[var(--accent)]"
                              }`}>
                                {goal.completed && <span className="font-bold text-base">✓</span>}
                              </div>

                              <span className={`text-base font-medium font-mono ${goal.completed ? "line-through text-[var(--text-muted)]/80" : "text-[var(--text-main)]"} flex-1`}>
                                {goal.text}
                              </span>
                            </button>

                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => {
                                  setEditingGoalId(goal.id);
                                  setEditingGoalText(goal.text);
                                }}
                                className="text-[var(--text-muted)] hover:text-warning p-1 transition cursor-pointer"
                                title="Edit log entry"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteGoal(goal.id)}
                                className="text-[var(--text-muted)] hover:text-danger p-1 transition cursor-pointer"
                                title="Discard log entry"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))
                  )}
                </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <CaptainsLogbook initialNotes={trackerState.notes || ""} onSaveNotes={handleSaveNotesDirect} isCollapsed={!!collapsedSections['logbook']} onToggle={() => toggleSection('logbook')} />

            {sotData && (
              <div className={`bg-[var(--bg-app)] border border-[var(--border)] rounded-sm shadow-md overflow-hidden transition-opacity duration-300 ${collapsedSections['milestones'] ? 'opacity-40 hover:opacity-100' : 'opacity-100'}`}>
                <div 
                  className="bg-[var(--bg-card)] border-b border-[var(--border)] px-4 min-h-[48px] flex justify-between items-center cursor-pointer hover:bg-[var(--border)]/50 transition"
                  onClick={() => toggleSection('milestones')}
                >
                  <div className="flex items-center gap-2">
                    <Anchor className="w-4 h-4 text-[var(--accent)]" />
                    <span className="text-base font-bold text-[var(--text-main)] uppercase tracking-widest font-mono">
                      Pirate Milestones
                    </span>
                  </div>
                  <ChevronDown className={`w-5 h-5 text-[var(--text-muted)] transition-transform ${collapsedSections['milestones'] ? '-rotate-90' : ''}`} />
                </div>
                <AnimatePresence>
                  {!collapsedSections['milestones'] && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="p-4 space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="bg-[var(--bg-card)]/40 border border-[var(--border)] p-3 rounded-sm text-center">
                      <span className="text-sm sm:text-base uppercase tracking-wider text-[var(--text-muted)]/80 font-mono block">
                        Treasure Sold
                      </span>
                      <span className="text-base font-extrabold text-[var(--text-main)] font-mono block mt-1">
                        {(sotData.stats.treasureSold || 0).toLocaleString()}
                      </span>
                    </div>

                    <div className="bg-[var(--bg-card)]/40 border border-[var(--border)] p-3 rounded-sm text-center">
                      <span className="text-sm sm:text-base uppercase tracking-wider text-[var(--text-muted)]/80 font-mono block">
                        Provisions Eaten
                      </span>
                      <span className="text-base font-extrabold text-success font-mono block mt-1">
                        {(sotData.stats.provisionsEaten || 0).toLocaleString()}
                      </span>
                    </div>

                    <div className="bg-[var(--bg-card)]/40 border border-[var(--border)] p-3 rounded-sm text-center">
                      <span className="text-sm sm:text-base uppercase tracking-wider text-[var(--text-muted)]/80 font-mono block">
                        Repairs Made
                      </span>
                      <span className="text-base font-extrabold text-info font-mono block mt-1">
                        {(sotData.stats.repairsMade || 0).toLocaleString()}
                      </span>
                    </div>

                    <div className="bg-[var(--bg-card)]/40 border border-[var(--border)] p-3 rounded-sm text-center">
                      <span className="text-sm sm:text-base uppercase tracking-wider text-[var(--text-muted)]/80 font-mono block">
                        Traps Disarmed
                      </span>
                      <span className="text-base font-extrabold text-warning font-mono block mt-1">
                        {(sotData.stats.trapsDisarmed || 0).toLocaleString()}
                      </span>
                    </div>

                    <div className="bg-[var(--bg-card)]/40 border border-[var(--border)] p-3 rounded-sm text-center">
                      <span className="text-sm sm:text-base uppercase tracking-wider text-[var(--text-muted)]/80 font-mono block">
                        Skeletons Killed
                      </span>
                      <span className="text-base font-extrabold text-danger font-mono block mt-1">
                        {(sotData.stats.skeletonsKilled || 0).toLocaleString()}
                      </span>
                    </div>

                    <div className="bg-[var(--bg-card)]/40 border border-[var(--border)] p-3 rounded-sm text-center">
                      <span className="text-sm sm:text-base uppercase tracking-wider text-[var(--text-muted)]/80 font-mono block">
                        Enemy Mimicked
                      </span>
                      <span className="text-base font-extrabold text-sky-400 font-mono block mt-1">
                        {(sotData.stats.enemyMimicked || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="text-base text-[var(--text-muted)] font-mono leading-relaxed uppercase border-t border-[var(--border)]/50 pt-2 text-center">
                    This information doesn't seem to be 100% accurate in testing.
                  </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

          </div>

          <div className="xl:col-span-2 space-y-6 lg:space-y-7">

            <div className={`bg-[var(--bg-app)] border rounded-sm shadow-md overflow-hidden transition-all duration-500 ${
              ledgerReset.isWeekAway 
                ? "border-[var(--accent)]/60 shadow-[0_0_20px_rgba(212,175,55,0.18)]" 
                : "border-[var(--border)]"
            } ${collapsedSections['tradingCompanies'] ? 'opacity-40 hover:opacity-100' : 'opacity-100'}`}>
              <div 
                className="bg-[var(--bg-card)] border-b border-[var(--border)] px-4 min-h-[48px] flex justify-between items-center cursor-pointer hover:bg-[var(--border)]/50 transition"
                onClick={() => toggleSection('tradingCompanies')}
              >
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[var(--accent)]" />
                  <span className="text-base font-bold text-[var(--text-main)] uppercase tracking-widest font-mono">
                    Trading Companies
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`text-base font-mono uppercase tracking-wider font-bold ${
                    ledgerReset.isLessAndDay 
                      ? "text-danger drop-shadow-[0_0_4px_rgba(239,68,68,0.5)] animate-pulse font-extrabold" 
                      : "text-[var(--text-muted)]"
                  }`}>
                    {ledgerReset.text}
                  </span>
                  <ChevronDown className={`w-5 h-5 text-[var(--text-muted)] transition-transform ${collapsedSections['tradingCompanies'] ? '-rotate-90' : ''}`} />
                </div>
              </div>

              <AnimatePresence>
                {!collapsedSections['tradingCompanies'] && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                {sotData?.factions.filter(f => f.id !== 'bilge_rats' && f.id !== 'guilds' && f.name.toLowerCase() !== 'guilds').map((fac) => {
                  let displayLevel = fac.level;
                  let displayDistinction = fac.distinction || 0;
                  let displayMaxLevel = fac.maxLevel || 100;
                  
                  const isHourglass = fac.id === "guardians_of_fortune" || fac.id === "servants_of_the_flame";
                  const supportsDistinctions = !isHourglass;
                  
                  if (supportsDistinctions) {
                    displayDistinction = Math.max(0, Math.floor((fac.level - 1) / 100));
                    if (displayDistinction >= 5) {
                      displayDistinction = 5;
                      displayLevel = fac.level - 500;
                      if (displayLevel > 1) displayLevel = 1;
                    } else {
                      displayLevel = fac.level % 100 === 0 && fac.level > 0 ? 100 : fac.level % 100;
                    }
                    displayMaxLevel = 100;
                  } else {
                    if (fac.level <= 100) {
                      displayMaxLevel = 100;
                    } else if (fac.level < 1000) {
                      displayMaxLevel = 1000;
                    } else {
                      displayMaxLevel = fac.level;
                    }
                  }
                  
                  const isDistinctionV = supportsDistinctions && displayDistinction >= 5;
                  const isMaxedOutHourglass = isHourglass && fac.level >= 1000;
                  const isMaxedOutStandard = isDistinctionV;
                  const isMaxedOut = isMaxedOutHourglass || isMaxedOutStandard;
                  
                  const percentage = isMaxedOut ? 100 : Math.min(100, Math.max(0, Math.round((displayLevel / displayMaxLevel) * 100)));

                  return (
                    <div
                      key={fac.id}
                      className="rounded-sm border p-4 h-28 flex flex-col justify-center transition duration-200 bg-[var(--bg-card)]/40 border-[var(--border)] hover:border-[var(--border-hover)]"
                    >
                      {isMaxedOut ? (
                        <div className="flex flex-col items-center justify-center w-full h-full space-y-2">
                          <div className="flex items-center gap-2">
                            <div className={`rounded-sm flex items-center justify-center shrink-0 font-extrabold text-lg shadow bg-[var(--bg-app)] border border-[var(--border)] ${getFactionColorClasses(fac.icon)} w-8 h-8`}>
                              {getFactionIcon(fac.icon, `w-5 h-5 ${getFactionColorClasses(fac.icon)}`)}
                            </div>
                            <h3 className="text-base font-bold text-[var(--text-main)] uppercase font-mono tracking-wide">
                              {fac.name}
                            </h3>
                          </div>
                          {isMaxedOutHourglass ? (
                             <div className="text-2xl font-extrabold text-[var(--accent)] font-mono leading-none">
                                LVL {fac.level}
                             </div>
                          ) : (
                             <div className={`text-xl font-mono font-extrabold bg-[var(--bg-dark)] border border-current px-5 py-0.5 rounded-sm ${getFactionColorClasses(fac.icon)}`} title="Distinction V">
                                V
                             </div>
                          )}
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-between items-start w-full">
                            <div className="flex items-center gap-3">
                              
                              <div className={`w-8 h-8 rounded-sm flex items-center justify-center shrink-0 font-extrabold text-lg shadow bg-[var(--border)]/50 ${getFactionColorClasses(fac.icon)}`}>
                                {getFactionIcon(fac.icon, `w-5 h-5 ${getFactionColorClasses(fac.icon)}`)}
                              </div>
                              <div>
                                <h3 className="text-base font-bold text-[var(--text-main)] uppercase font-mono tracking-wide flex items-center gap-1.5 flex-wrap">
                                  <span>{fac.name}</span>
                                  {displayDistinction > 0 ? (
                                    <span className="text-base border px-1.5 py-0.5 rounded-sm font-mono font-extrabold bg-amber-950 text-warning border-amber-900" title={`Distinction ${displayDistinction}`}>
                                      {getRomanNumeral(displayDistinction)}
                                    </span>
                                  ) : null}
                                </h3>
                              </div>
                            </div>
                            <div className="text-right">
                              <span className="text-base text-[var(--text-muted)]/80 font-mono uppercase">LVL</span>
                              <div className="text-lg font-extrabold text-[var(--accent)] font-mono leading-none mt-0.5">
                                {displayLevel}
                                <span className="text-base font-normal text-[var(--text-muted)]/80">/{displayMaxLevel}</span>
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1 w-full mt-auto">
                            <div className="flex justify-between text-base font-mono">
                              <span className="text-[var(--text-muted)]/80">LEVEL PROGRESSION</span>
                              <span className="text-[var(--accent)] font-bold">{percentage}%</span>
                            </div>
                            <div className="progress-bg h-[6px] bg-[var(--border)] rounded-[3px] overflow-hidden">
                              <div
                                className="progress-fill h-full rounded-[3px] transition-all duration-500"
                                style={{
                                  width: `${percentage}%`,
                                  backgroundColor: "var(--accent)"
                                }}
                              ></div>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className={`bg-[var(--bg-app)] border border-[var(--border)] rounded-sm shadow-md overflow-hidden transition-opacity duration-300 ${collapsedSections['pinned'] ? 'opacity-40 hover:opacity-100' : 'opacity-100'}`}>
              <div 
                className="bg-[var(--bg-card)] border-b border-[var(--border)] px-4 min-h-[48px] flex justify-between items-center cursor-pointer hover:bg-[var(--border)]/50 transition"
                onClick={() => toggleSection('pinned')}
              >
                <div className="flex items-center gap-2">
                  <Pin className="w-4 h-4 text-[var(--accent)] rotate-45" />
                  <span className="text-base font-bold text-[var(--text-main)] uppercase tracking-widest font-mono">
                    Pinned Commendations
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-base bg-[var(--border)] text-[var(--text-muted)] px-1.5 py-0.5 rounded-sm font-mono tracking-widest uppercase">
                    PRIORITY
                  </span>
                  <ChevronDown className={`w-5 h-5 text-[var(--text-muted)] transition-transform ${collapsedSections['pinned'] ? '-rotate-90' : ''}`} />
                </div>
              </div>

              <AnimatePresence>
                {!collapsedSections['pinned'] && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="p-5">
                {trackerState.pinnedAchievements.length === 0 ? (
                  <div className="text-center py-10 bg-[var(--bg-dark)]/30 border border-[var(--border)] border-dashed rounded-sm text-[var(--text-muted)]/80 space-y-2">
                    <Pin className="w-6 h-6 mx-auto opacity-35 text-[var(--accent)]" />
                    <p className="text-base font-mono uppercase text-[var(--text-muted)]">No Commendations Pinned</p>
                    <p className="text-base max-w-sm mx-auto px-4">
                      Select high-priority commendations in the ledger below to anchor them directly on your deck dashboard.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {(() => {
                      const seenPinned = new Set<string>();
                      return trackerState.pinnedAchievements.filter((ach) => {
                        const key = ach.id;
                        if (seenPinned.has(key)) return false;
                        seenPinned.add(key);
                        return true;
                      });
                    })().map((ach) => {
                      const currentProgress = ach.progress ?? 0;
                      const isMultiGrade = ach.grades && ach.grades.length >= 2;
                      let maxProgress = ach.maxProgress ?? 1;
                      if (isMultiGrade) {
                        maxProgress = parseInt(String(ach.grades![ach.grades!.length - 1].requirement).replace(/,/g, ""));
                        if (isNaN(maxProgress) || maxProgress === 0) maxProgress = ach.maxProgress ?? 1;
                      }
                      const progressPercent = Math.min(100, Math.round((currentProgress / maxProgress) * 100));

                      const getBadge = (factionStr?: string) => {
                        if (!factionStr) return null;
                        const s = factionStr.toLowerCase().replace(/[^a-z0-9]/g, "");
                        if (s.includes("goldhoarder")) return { name: "Gold Hoarders", icon: <Coins className="w-3.5 h-3.5" />, styles: { borderColor: '#c8a13a', color: '#c8a13a', backgroundColor: 'rgba(200, 161, 58, 0.1)' } };
                        if (s.includes("orderofsoul")) return { name: "Order of Souls", icon: <Skull className="w-3.5 h-3.5" />, styles: { borderColor: '#8c3df5', color: '#8c3df5', backgroundColor: 'rgba(140, 61, 245, 0.1)' } };
                        if (s.includes("merchant")) return { name: "Merchant Alliance", icon: <Compass className="w-3.5 h-3.5" />, styles: { borderColor: '#2c83c9', color: '#2c83c9', backgroundColor: 'rgba(44, 131, 201, 0.1)' } };
                        if (s.includes("reaper")) return { name: "Reaper's Bones", icon: <Flame className="w-3.5 h-3.5" />, styles: { borderColor: '#d93434', color: '#d93434', backgroundColor: 'rgba(217, 52, 52, 0.1)' } };
                        if (s.includes("athena")) return { name: "Athena's Fortune", icon: <Crown className="w-3.5 h-3.5" />, styles: { borderColor: '#12c96b', color: '#12c96b', backgroundColor: 'rgba(18, 201, 107, 0.1)' } };
                        if (s.includes("hunter")) return { name: "The Hunter's Call", icon: <Fish className="w-3.5 h-3.5" />, styles: { borderColor: '#16a34a', color: '#16a34a', backgroundColor: 'rgba(22, 163, 74, 0.1)' } };
                        if (s.includes("bilge") || s.includes("adventuresatsea")) return { name: "Adventures at Sea", icon: <Beer className="w-3.5 h-3.5" />, styles: { borderColor: '#818cf8', color: '#818cf8', backgroundColor: 'rgba(129, 140, 248, 0.1)' } };
                        if (s.includes("servant") || s.includes("flame")) return { name: "Servants of the Flame", icon: <Swords className="w-3.5 h-3.5" />, styles: { borderColor: '#f97316', color: '#f97316', backgroundColor: 'rgba(249, 115, 22, 0.1)' } };
                        if (s.includes("guardian") || s.includes("piratelord")) return { name: "Guardians of Fortune", icon: <Shield className="w-3.5 h-3.5" />, styles: { borderColor: '#3b82f6', color: '#3b82f6', backgroundColor: 'rgba(59, 130, 246, 0.1)' } };
                        return null;
                      };

                      return (
                        <div
                        key={ach.id}
                        onClick={() => setSelectedCommendationModal(ach)}
                        className="p-4 rounded-sm border transition cursor-pointer group/card bg-[var(--bg-app)] border-[var(--accent)]/60 shadow-inner hover:border-[var(--accent)]"
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div className="flex gap-3 items-start flex-1 min-w-0">
                            <AchievementIcon ach={ach} className="w-11 h-11 shrink-0 mt-1" onClick={() => setSelectedCommendationModal(ach)} />
                            <div className="space-y-1 flex-1 min-w-0">
                              {(() => {
                                const badge = getBadge(ach.faction);
                                if (badge) {
                                  return (
                                    <span className="font-mono text-base px-1.5 py-0.5 border uppercase inline-flex items-center gap-1 rounded-sm" style={badge.styles}>
                                      {badge.icon} {badge.name}
                                    </span>
                                  );
                                }
                                return (
                                  <span className="text-base uppercase tracking-wider text-[var(--text-muted)]/80 bg-[var(--bg-dark)] px-1.5 py-0.5 rounded-sm font-mono border border-[var(--border)] inline-block">
                                    {ach.faction ? ach.faction.replace(/_/g, " ") : "General"}
                                  </span>
                                );
                              })()}
                              <h4 className="text-base font-bold text-[var(--text-main)] uppercase tracking-tight mt-1 font-mono truncate" title={decodeHtmlEntities(ach.name)}>
                                <a
                                  href={`https://sotdb.gg/search/?q=${encodeURIComponent(ach.name).replace(/%20/g, "+")}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="hover:text-[var(--accent)] transition-colors duration-150 inline-flex items-center gap-1.5 group max-w-full cursor-pointer"
                                  title="View on SoTDB.gg"
                                >
                                  <span className="border-b border-dashed border-transparent group-hover:border-[var(--accent)] truncate">
                                    {decodeHtmlEntities(ach.name)}
                                  </span>
                                  <ExternalLink className="w-3 h-3 text-[var(--text-muted)]/80 group-hover:text-[var(--accent)] transition-colors shrink-0" />
                                </a>
                              </h4>
                              <p className="text-base text-[var(--text-muted)] leading-normal truncate">{decodeHtmlEntities(ach.description)}</p>
                            </div>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTogglePinAchievement(ach);
                            }}
                            className="p-1.5 rounded-sm transition shrink-0 cursor-pointer bg-[var(--accent)] text-[var(--bg-dark)] hover:bg-yellow-500"
                            title="Unpin commendation"
                          >
                            <Pin className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="mt-3 pt-2.5 border-t border-[var(--border)] space-y-1 text-base font-mono">
                          <div className="flex justify-between items-center text-[var(--text-muted)]/80">
                            <span>PROGRESS</span>
                            <span>{currentProgress.toLocaleString()} / {maxProgress.toLocaleString()} ({progressPercent}%)</span>
                          </div>
                          <div className="progress-bg h-1.5 bg-[var(--border)] rounded-sm overflow-hidden relative">
                            {isMultiGrade && ach.grades!.slice(0, -1).map((g: any, i: number) => {
                              const req = parseInt(String(g.requirement).replace(/,/g, ""));
                              if (isNaN(req)) return null;
                              const markerPos = (req / maxProgress) * 100;
                              return (
                                <div 
                                  key={i}
                                  className="absolute top-0 bottom-0 w-0.5 bg-[var(--bg-app)] z-10 opacity-75"
                                  style={{ left: `${markerPos}%` }}
                                />
                              );
                            })}
                            <div className="progress-fill h-full rounded-sm bg-[var(--accent)] relative z-0 transition-all duration-500" style={{ width: `${progressPercent}%` }}></div>
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

          </div>
        </div>

        <AchievementLedger
          sotData={sotData}
          trackerState={trackerState}
          collapsedSections={collapsedSections}
          toggleSection={toggleSection}
          togglePinAchievement={handleTogglePinAchievement}
          onRewardsDiscovered={() => syncSotProfile(true)}
        />

        <div className="fixed bottom-0 left-0 right-0 w-full z-[60] pointer-events-none flex flex-col justify-end">
          
          <div className="w-full px-4 sm:px-6 lg:px-8 mb-4 sm:mb-6 flex justify-between items-end">
          <div className="pointer-events-auto flex flex-col items-start gap-3 max-w-xs">
            
            <CalendarWidgetButton
              events={calendarEvents}
              onClick={() => setIsCalendarModalOpen(true)}
              isLoading={isCalendarLoading}
            />

      <AnimatePresence mode="wait">
        {isGoldRushDismissed ? (
          <motion.button
            key="gold-rush-minimized"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            onClick={() => setIsGoldRushDismissed(false)}
            className="pointer-events-auto relative z-40 w-12 h-12 bg-[var(--bg-dark)] border-2 border-[var(--accent)]/80 hover:border-[var(--accent)] text-[var(--accent)] rounded-full shadow-[0_10px_40px_rgba(0,0,0,1)] flex items-center justify-center hover:scale-105 active:scale-95 group cursor-pointer"
            title="Open Gold Rush tracker"
          >
            <div className="relative">
              <Coins className="w-5 h-5 text-[var(--accent)]" />
              {goldRush.isActive && (
                <span className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-red-500 rounded-full border border-[var(--bg-dark)] flex items-center justify-center text-base text-white font-extrabold animate-bounce">
                  !
                </span>
              )}
            </div>
          </motion.button>
        ) : (
          <motion.div ref={goldRushWidgetRef}
            key="gold-rush-expanded"
            initial={{ y: 20, scale: 0.95, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 20, scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            style={{ width: goldRushSize.width, height: "auto", minHeight: 120, minWidth: 220 }}
            className={`pointer-events-auto relative z-40 bg-[var(--bg-app)] border rounded-sm p-4 shadow-2xl overflow-hidden flex flex-col ${
              goldRush.isActive 
                ? "border-amber-500/80 shadow-amber-500/15" 
                : "border-[var(--border)] hover:border-[var(--border)]"
            }`}
          >
            
            <div
              onMouseDown={(e) => startGoldRushResize(e, "right")}
              className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-[var(--accent)]/50 z-50 transition-colors"
            />
            
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="flex items-center gap-2">
                <div className={`p-1.5 rounded-sm ${goldRush.isActive ? "bg-amber-500/20 text-[var(--accent)]" : "bg-[var(--bg-card)] text-[var(--text-muted)]"}`}>
                  <Clock className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h4 className="text-base font-bold tracking-wider font-mono text-[var(--text-main)] uppercase">
                    Gold Rush
                  </h4>
                  <p className="text-base text-[var(--text-muted)]/80 font-mono uppercase tracking-tight">
                    Twice daily payout multiplier
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setIsGoldRushDismissed(true)}
                className="text-[var(--text-muted)]/80 hover:text-[var(--text-main)]/90 p-0.5 rounded-full transition cursor-pointer"
                title="Minimize tracker"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {goldRush.isActive ? (
              <div className="space-y-2.5">
                <div className="bg-warning-10 border border-warning-20 p-2 rounded-sm">
                  <div className="flex justify-between items-center text-base font-mono font-bold text-[var(--accent)]">
                    <span className="flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping"></span>
                      GOLDEN HOUR BOOSTER
                    </span>
                    <span>1.5x VALUE</span>
                  </div>
                  <p className="text-base text-[var(--text-main)]/90 mt-1 leading-normal">
                    Turn in loot to get <strong className="text-[var(--accent)] font-mono">1.5x Gold & Reputation</strong> bonuses!
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-base font-mono text-[var(--text-muted)]">
                    <span>SESSION CLOSES</span>
                    <span className="text-[var(--accent)] font-bold">{goldRush.minutesRemaining}M {goldRush.secondsRemaining}S REMAINING</span>
                  </div>
                  <div className="h-1 bg-[var(--bg-dark)] rounded-sm overflow-hidden border border-[var(--border)]">
                    <div 
                      className="h-full bg-gradient-to-r from-amber-600 to-yellow-400 transition-all duration-1000" 
                      style={{ width: `${(goldRush.minutesRemaining / 60) * 100}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="text-base text-[var(--text-main)]/90 leading-normal">
                  Next 1.5x gold boost window:
                  <div className="text-lg font-extrabold text-[#4ee2ff] mt-0.5 font-mono">
                    {Math.floor(goldRush.nextSessionMinutes / 60)}h {goldRush.nextSessionMinutes % 60}m
                  </div>
                </div>

                <div className="border-t border-[var(--border)]/80 pt-2 flex justify-between gap-2 text-base font-mono">
                  <div>
                    <span className="text-[var(--text-muted)]/80 block uppercase">Your Local</span>
                    <span className="text-[var(--text-main)]/90 font-bold">{goldRush.localTimeString}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[var(--text-muted)]/80 block uppercase">Next Session</span>
                    <span className="text-[var(--text-main)]/90 font-bold">{goldRush.nextSessionText}</span>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

          </div>
          <div className="pointer-events-none">

      <div className="pointer-events-auto relative z-45 flex flex-col items-end gap-3">
        
        <QuickInfoWidget />

        <button
          onClick={handleSessionAction}
          className={`w-12 h-12 rounded-full shadow-2xl border flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-95 group cursor-pointer shadow-[0_8px_30px_rgba(0,0,0,0.9)] ${
            trackerState.sessionActive
              ? "bg-[var(--accent)] text-[var(--bg-dark)] border-[var(--accent)]"
              : "bg-[var(--bg-dark)] text-[var(--accent)] border-[var(--accent)]/80 hover:border-[var(--accent)] border-2 shadow-[0_10px_40px_rgba(0,0,0,1)]"
          }`}
          title={trackerState.sessionActive ? "Session Tracker (Active)" : "Session Tracker"}
        >
          <div className="relative flex items-center justify-center">
            <Activity className={`w-5 h-5 group-hover:scale-110 transition-transform duration-300 ${trackerState.sessionActive ? "animate-pulse" : ""}`} />
            {trackerState.sessionActive && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-500 rounded-full animate-ping"></span>
            )}
          </div>
        </button>

        <button
          onClick={() => setIsStopwatchOpen(true)}
          className={`w-12 h-12 rounded-full shadow-2xl border flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-95 group cursor-pointer shadow-[0_8px_30px_rgba(0,0,0,0.9)] ${
            isStopwatchOpen
              ? "bg-[var(--accent)] text-[var(--bg-dark)] border-[var(--accent)]"
              : "bg-[var(--bg-dark)] text-[var(--accent)] border-[var(--accent)]/80 hover:border-[var(--accent)] border-2 shadow-[0_10px_40px_rgba(0,0,0,1)]"
          }`}
          title="Open Event Stopwatch Tracker"
        >
          <div className="relative flex items-center justify-center">
            <Timer className="w-5 h-5 group-hover:rotate-12 transition-transform duration-300" />
          </div>
        </button>
        <CookingTracker />
      </div>

          </div>
        </div>

        <footer className="pointer-events-auto w-full bg-[var(--bg-app)]/95 backdrop-blur-md border-t border-[var(--border)] shadow-[0_-4px_12px_rgba(0,0,0,0.4)] h-auto min-h-[56px] py-3 sm:py-0 flex items-center">
          <div className="w-full h-full px-4 sm:px-6 lg:px-8 grid grid-cols-1 sm:grid-cols-3 gap-y-2 items-center text-[var(--text-muted)]/80 font-mono text-sm sm:text-sm md:text-base">
          
          <div className="flex justify-center sm:justify-start">
            <div className="flex items-center">
              Created by:<a href="https://discordapp.com/users/electricpanda01" target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] font-bold hover:underline flex items-center gap-1 sm:gap-1.5 ml-1 sm:ml-1.5"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 127.14 96.36" className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current"><path d="M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.79,32.65-1.71,56.6.54,80.21h0A105.73,105.73,0,0,0,32.71,96.36,77.7,77.7,0,0,0,39.6,85.25a68.42,68.42,0,0,1-10.85-5.18c.91-.66,1.8-1.34,2.66-2a75.57,75.57,0,0,0,64.32,0c.87.71,1.76,1.39,2.66,2a68.68,68.68,0,0,1-10.87,5.19,77,77,0,0,0,6.89,11.1,105.25,105.25,0,0,0,32.19-16.14c2.64-27.38-4.51-51.11-19.32-72.1M42.63,65.22C36.14,65.22,30.8,59.2,30.8,51.81s5.2-13.43,11.83-13.43,11.9,6.11,11.83,13.43C54.46,59.2,49.23,65.22,42.63,65.22Zm41.88,0c-6.49,0-11.83-6.02-11.83-13.41s5.2-13.43,11.83-13.43,11.9,6.11,11.83,13.43C96.34,59.2,91.1,65.22,84.51,65.22Z"/></svg> electricpanda01</a>
            </div>
          </div>

          <div className="flex justify-center hidden sm:flex items-center gap-2">
            {(!sotData && !isSyncing) ? (
              <span className="text-danger flex items-center gap-1.5 font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-danger"></span> Not Synced
              </span>
            ) : isSyncing ? (
              <span className="text-warning flex items-center gap-1.5 font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-warning animate-pulse"></span> Waiting to Sync
              </span>
            ) : syncStatus?.success ? (
              <span className="text-success flex items-center gap-1.5 font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-success"></span> <TimeAgo syncedAt={syncStatus?.syncedAt} />
              </span>
            ) : (
              <span className="text-warning flex items-center gap-1.5 font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-warning"></span> Waiting to Sync
              </span>
            )}
          </div>

          <div className="flex justify-center sm:justify-end items-center gap-2">
            <label className="mr-1 sm:mr-2 tracking-wide text-sm sm:text-base font-bold">Theme:</label>
            <select 
              value={currentTheme} 
              onChange={(e) => {
                setCurrentTheme(e.target.value);
                localStorage.setItem('sot-theme', e.target.value);
              }}
              className="bg-[var(--bg-dark)] text-[var(--text-main)] border border-[var(--border)] rounded-sm px-1 sm:px-2 py-0.5 sm:py-1 focus:outline-none focus:border-[var(--accent)] transition cursor-pointer max-w-[120px] sm:max-w-none text-sm sm:text-base"
            >
              <option className="bg-[var(--bg-dark)] text-[var(--text-main)]" value="theme-default">Pirate Gold</option>
              <option className="bg-[var(--bg-dark)] text-[var(--text-main)]" value="theme-ocean">Deep Ocean</option>
              <option className="bg-[var(--bg-dark)] text-[var(--text-main)]" value="theme-ghost">Ghost Ship</option>
              <option className="bg-[var(--bg-dark)] text-[var(--text-main)]" value="theme-reaper">Reaper's Mark</option>
              <option className="bg-[var(--bg-dark)] text-[var(--text-main)]" value="theme-ashen">Ashen Winds</option>
              <option className="bg-[var(--bg-dark)] text-[var(--text-main)]" value="theme-athena">Athena's Fortune</option>
              <option className="bg-[var(--bg-dark)] text-[var(--text-main)]" value="theme-sunken">Sunken Kingdom</option>
              <option className="bg-[var(--bg-dark)] text-[var(--text-main)]" value="theme-merchant">Merchant Alliance</option>
              <option className="bg-[var(--bg-dark)] text-[var(--text-main)]" value="theme-bones">Pale Rider</option>
              <option className="bg-[var(--bg-dark)] text-[var(--text-main)]" value="theme-obsidian">Obsidian</option>
            </select>
          </div>
          </div>
        </footer>
        </div>
      </div>

      <EventStopwatch
        isOpen={isStopwatchOpen}
        onClose={() => setIsStopwatchOpen(false)}
        eventLogs={trackerState.eventLogs || []}
        onSaveLog={handleSaveEventLog}
        onDeleteLog={handleDeleteEventLog}
      />

      <InfoModal
        isOpen={isInfoModalOpen}
        onClose={() => setIsInfoModalOpen(false)}
        goldRushTimezone={goldRushTimezone}
        onSetGoldRushTimezone={handleSetGoldRushTimezone}
      />

      <AnimatePresence>
        {showHowToSync && (
          <div className="fixed inset-0 z-[70] overflow-hidden">
            
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowHowToSync(false)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm cursor-pointer"
            />

            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 26, stiffness: 220 }}
              style={{ width: syncWidgetSize.width, maxWidth: "100vw" }}
              className="absolute inset-y-0 right-0 bg-gradient-to-b from-[var(--bg-app)] to-[var(--bg-dark)] border-l border-[var(--border)]/80 shadow-2xl p-6 overflow-hidden flex flex-col text-[var(--text-main)] h-full"
            >
              
              <div
                onMouseDown={(e) => startSyncResize(e, "left")}
                className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-[var(--accent)]/50 z-50 transition-colors"
              />
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-4 mb-5 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-[var(--accent)]/10 rounded-sm text-[var(--accent)]">
                    <Sparkles className="w-5 h-5 animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold tracking-wider font-mono text-[var(--text-main)] uppercase">
                      Sea of Thieves Sync Center
                    </h3>
                    <p className="text-base text-[var(--text-muted)] font-mono uppercase tracking-tight">
                      Sync stats, gold, and commendation achievements
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowHowToSync(false)}
                  className="text-[var(--text-muted)]/80 hover:text-[var(--text-main)]/90 p-1.5 rounded-full transition cursor-pointer hover:bg-[var(--bg-card)]"
                  title="Close Sync Center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-y-auto pr-1 flex-1 space-y-5">

                <div className="bg-[var(--bg-card)] border-2 border-[var(--accent)]/60 shadow-[0_0_20px_rgba(212,175,55,0.1)] rounded-sm p-5 relative">
                  <div className="absolute top-0 right-0 bg-[var(--accent)]/10 text-[var(--accent)] px-2 py-1 rounded-bl-sm text-base font-mono font-bold uppercase tracking-widest border-b border-l border-[var(--accent)]/20">
                    Recommended
                  </div>
                  <h3 className="text-[var(--accent)] font-bold text-lg uppercase tracking-widest font-mono flex items-center gap-2 mb-2">
                    <RefreshCw className="w-5 h-5" /> Link Your Sea of Thieves Account
                  </h3>
                  <p className="text-[var(--text-muted)] text-base mb-4 leading-relaxed">
                    If running locally on your computer via <code>npm run dev</code>, this feature launches a Puppeteer browser. You can log in, and it will automatically sync your Sea of Thieves session data every 5 minutes in the background. <strong>Note:</strong> Once logged in, you can safely close your Chrome browser tab for this companion dashboard, but you <strong>MUST</strong> leave the <code>npm run dev</code> terminal process running to continue the background sync! (Currently, initial manual login is required to bypass Xbox Live protections).
                  </p>

                  <div className="flex flex-col sm:flex-row items-center gap-3 mt-4">
                    {!isAutoSyncRunning ? (
                      <button
                        onClick={async () => {
                          setIsAutoSyncRunning(true);
                          try {
                            const res = await fetch("/api/auto-sync/start", { method: "POST" });
                            const data = await res.json();
                            if (data.status === "started") {
                              alert("Auto-sync started! Please check your local server terminal/console. A browser window will open shortly to let you log in to Xbox Live.");
                            } else if (data.status === "already_running") {

                            } else if (data.status === "error") {
                              setIsAutoSyncRunning(false);
                              alert("Headless Sync Error: " + data.message);
                            }
                          } catch (err) {
                            setIsAutoSyncRunning(false);
                            alert("Failed to reach server.");
                          }
                        }}
                        className="bg-[var(--accent)] hover:brightness-110 text-[var(--bg-dark)] border border-[var(--accent)] px-4 py-2.5 rounded-sm text-base font-bold font-mono tracking-wide uppercase transition cursor-pointer flex items-center gap-2 flex-1 justify-center w-full"
                      >
                        <Play className="w-4 h-4" /> Link Account / Start Auto-Sync
                      </button>
                    ) : (
                      <button 
                        onClick={async () => {
                          setIsAutoSyncRunning(false);
                          try {
                            await fetch("/api/auto-sync/stop", { method: "POST" });
                          } catch (err) {
                            alert("Failed to reach server.");
                          }
                        }}
                        className="bg-red-900/20 hover:bg-red-900/40 text-danger border border-red-900/40 px-4 py-2.5 rounded-sm text-base font-bold font-mono tracking-wide uppercase transition cursor-pointer flex items-center gap-2 flex-1 justify-center w-full"
                      >
                        <Square className="w-4 h-4" /> Stop Auto-Sync
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col gap-3 mt-5">
                    <label className="flex items-center gap-3 cursor-pointer group w-fit">
                      <div className={`w-5 h-5 flex items-center justify-center border rounded-sm transition ${autoStartSync ? 'bg-[var(--accent)] border-[var(--accent)]' : 'bg-[var(--bg-app)] border-[var(--border)] group-hover:border-[var(--border-hover)]'}`}>
                        {autoStartSync && <Check className="w-3.5 h-3.5 text-[var(--bg-dark)] font-bold" />}
                      </div>
                      <span className="text-base font-mono text-[var(--text-main)]/90 uppercase tracking-wider group-hover:text-[var(--text-main)] transition">
                        Start background sync automatically on page load
                      </span>
                      <input 
                        type="checkbox" 
                        className="hidden" 
                        checked={autoStartSync} 
                        onChange={async (e) => {
                          const newVal = e.target.checked;
                          setAutoStartSync(newVal);
                          try {
                            await fetch('/api/settings', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ autoSync: { autoStart: newVal, intervalMinutes: autoSyncInterval } })
                            });
                          } catch (err) {
                            console.error("Failed to save auto-sync config", err);
                          }
                        }}
                      />
                    </label>
                    <div className="flex items-center gap-3 ml-8">
                      <span className="text-sm font-mono text-[var(--text-muted)]">Sync Interval:</span>
                      <div className="flex items-center border border-[var(--border)] rounded-sm overflow-hidden w-fit focus-within:border-[var(--accent)] transition-colors bg-[var(--bg-dark)]">
                        <input
                          type="number"
                          min="1"
                          max="60"
                          value={autoSyncInterval}
                          onChange={(e) => setAutoSyncInterval(Math.max(1, parseInt(e.target.value) || 1))}
                          onBlur={async () => {
                            localStorage.setItem('sot_auto_sync_interval', autoSyncInterval.toString());
                            try {
                              await fetch('/api/settings', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ autoSync: { autoStart: autoStartSync, intervalMinutes: autoSyncInterval } })
                              });
                            } catch (err) {
                              console.error("Failed to save auto-sync config", err);
                            }
                          }}
                          className="w-16 bg-transparent text-[var(--text-main)] px-2 py-1 outline-none text-center font-mono"
                        />
                        <span className="text-sm font-mono text-[var(--text-muted)] px-2 border-l border-[var(--border)] bg-[var(--bg-app)]">Minutes</span>
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowManualSyncMethods((v) => !v)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-2.5 bg-transparent hover:bg-[var(--bg-card)] border border-[var(--border)] hover:border-[var(--border-hover)] rounded-sm transition cursor-pointer text-[var(--text-muted)] hover:text-[var(--text-main)] font-mono text-base uppercase tracking-widest font-bold"
                >
                  <span>Manual / Alternative Methods</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${showManualSyncMethods ? "rotate-180" : ""}`} />
                </button>

                {showManualSyncMethods && (
                <div className="space-y-5 pt-1">

                <div className="bg-[var(--bg-card)] p-5 rounded-sm border border-[var(--border)] flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="font-mono text-[#4ee2ff] font-bold text-base uppercase">
                        Step 1: Sync Bookmarklet (Auto-Sync to Localhost)
                      </div>
                    </div>
                    <p className="text-base text-[var(--text-muted)] leading-relaxed">
                      Extracts all 9 profile categories directly from your active session. It will attempt to securely send the data to your local companion tracker to the companion tracker. If your browser blocks the local connection due to CSP, it will provide a data block for instant copying.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <ol className="text-base text-[var(--text-main)]/90 space-y-2 list-decimal pl-4 leading-normal">
                      <li>
                        Create a browser bookmark named <strong className="text-[var(--text-main)] font-mono">SoT Sync</strong>.
                      </li>
                      <li>
                        Copy the custom bookmarklet code below and paste it as the bookmark's <strong className="text-[var(--accent)]">URL</strong>.
                      </li>
                      <li>
                        Go to <a href="https://www.seaofthieves.com/profile" target="_blank" rel="noreferrer" className="text-[#4ee2ff] hover:underline inline-flex items-center gap-1 cursor-pointer">seaofthieves.com/profile <ExternalLink className="w-2.5 h-2.5" /></a> and login.
                      </li>
                      <li>
                        Click your <strong className="text-[var(--text-main)] font-mono">SoT Sync</strong> bookmark. It will automatically sync to the companion app, or prompt you to copy the block to paste into Step 2!
                      </li>
                    </ol>

                    <div className="pt-2">
                      <button
                        onClick={async () => {
                          const code = `javascript:(_=>{const epl=["achievements","balance","captaincy","chest","flameheart","overview","piratelord","reputation","seasons-progress"];const base="https://www.seaofthieves.com/profile/overview";const lm=window.location.href.match(/^https:\\/\\/www\\.seaofthieves\\.com\\/(?:([a-zA-Z\\-_]+)\\/)?profile\\/overview/);if(!lm){if(confirm(\`You are not on the Sea of Thieves profile page!\\nPress OK to visit \${base}\`)){window.location.href=base;}return;}try{window.__gt||=document.querySelector(".pirate-balance__gamertag")?.textContent||document.querySelector(".username")?.textContent||"Pirate";}catch(e){console.error(e);alert("Cannot find gamertag. Are you logged in?");return;}const avatarImg=document.querySelector(".pirate-balance__avatar img")||document.querySelector(".avatar img")||document.querySelector("img[alt*='avatar']");const avatarUrl=avatarImg?avatarImg.getAttribute("src"):"";let i=0;const data={v:2,gamertag:window.__gt,avatarUrl};if(lm[1]){data.locale=lm[1];}const status=document.createElement("div");status.style="position:fixed;top:10%;left:50%;transform:translateX(-50%);width:450px;background:var(--bg-app);border:2px solid var(--accent);color:white;padding:25px;z-index:999999;font-family:sans-serif;border-radius:4px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,0.8);line-height:1.5;";status.innerHTML=\`<h2 style="color:var(--accent);margin:0 0 10px 0;font-size:18px;font-family:monospace;letter-spacing:1px;">SEA OF THIEVES SYNC</h2><div id="sync-msg" style="font-size:13px;color:#cbd5e1;">Loading pirate profile data (0/\${epl.length})...</div>\`;document.body.appendChild(status);const msgDiv=document.getElementById("sync-msg");Promise.all(epl.map(ep=>{return fetch(\`https://www.seaofthieves.com/api/\${ep.includes("/")?ep:\`profilev2/\${ep}\`}?_=\${Date.now()}\`,{cache:"no-store"}).then(r=>r.ok?r.json():Promise.reject(r)).then(j=>{data[ep]=j;i+=1;msgDiv.textContent=\`Loading pirate profile data (\${i}/\${epl.length})...\`;})})).then(()=>{msgDiv.innerHTML=\`<div style="color:#10b981;font-weight:bold;margin-bottom:12px;font-size:14px;">✓ PROFILE DATA EXTRACTED!</div><div id="sync-status" style="font-size:13px;color:#cbd5e1;margin-bottom:12px;">Sending to companion tracker...</div>\`;fetch("${window.location.origin}/api/import-profile",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}).then(res=>{if(!res.ok)throw new Error("Network response was not ok");document.getElementById("sync-status").innerHTML="<span style='color:#10b981;font-weight:bold;'>✓ SUCCESSFULLY SYNCED!</span><br>Closing in 2 seconds...";setTimeout(()=>{status.remove();},2000);}).catch(err=>{console.error(err);document.getElementById("sync-status").innerHTML=\`<span style='color:#ef4444;font-weight:bold;'>Failed to send to companion tracker</span><br><br><textarea id="sot-json-output" readonly style="width:100%;height:120px;background:var(--bg-dark);border:1px solid var(--border);color:#a7f3d0;font-family:monospace;font-size:10px;padding:8px;border-radius:2px;box-sizing:border-box;resize:none;margin-bottom:12px;"></textarea><button id="sot-copy-btn" style="background:var(--accent);color:var(--bg-dark);border:none;padding:8px 16px;font-weight:bold;font-family:monospace;border-radius:2px;cursor:pointer;font-size:12px;width:100%;text-transform:uppercase;box-sizing:border-box;">Copy Profile JSON</button>\`;const ta=document.getElementById("sot-json-output");ta.value=JSON.stringify(data);const copyBtn=document.getElementById("sot-copy-btn");copyBtn.onclick=()=>{ta.select();document.execCommand("copy");copyBtn.textContent="✓ COPIED TO CLIPBOARD!";copyBtn.style.background="#10b981";copyBtn.style.color="white";};});setTimeout(()=>status.innerHTML+=\`<button id="sot-close-btn" style="background:transparent;color:#94a3b8;border:none;margin-top:10px;cursor:pointer;font-size:11px;text-decoration:underline;display:block;margin-left:auto;margin-right:auto;">Close</button>\`, 500);document.addEventListener('click',e=>{if(e.target&&e.target.id==='sot-close-btn')status.remove()});}).catch(err=>{console.error(err);msgDiv.innerHTML=\`<span style="color:#ef4444;font-weight:bold;">Failed to query Sea of Thieves API!</span><br><br><span style="font-size:11px;color:#94a3b8;">Are you sure you are logged into your Sea of Thieves profile at seaofthieves.com and have an active session?</span><br><br><button id="sot-close-btn-err" style="background:var(--border);color:white;border:none;padding:5px 10px;cursor:pointer;font-family:monospace;border-radius:2px;margin-top:10px;">Close</button>\`;document.addEventListener('click',e=>{if(e.target&&e.target.id==='sot-close-btn-err')status.remove()});});})()`;
                          const success = await copyTextToClipboard(code);
                          if (success) {
                            setCopiedBookmarklet(true);
                            setTimeout(() => setCopiedBookmarklet(false), 3000);
                          } else {
                            setManualCopyText(code);
                          }
                        }}
                        className="w-full bg-[var(--bg-app)] hover:bg-[var(--border-hover)] text-[var(--accent)] border border-[var(--accent)]/30 hover:border-[var(--accent)] px-4 py-2.5 rounded-sm text-base font-bold font-mono tracking-wide uppercase transition cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        {copiedBookmarklet ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-success" />
                            <span className="text-success">Copied to Clipboard!</span>
                          </>
                        ) : (
                          "Copy Bookmarklet Code"
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="bg-[var(--bg-card)] p-5 rounded-sm border border-[var(--border)] flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="font-mono text-[var(--accent)] font-bold text-base uppercase">
                        Step 2: Paste Profile JSON
                      </div>
                    </div>
                    <p className="text-base text-[var(--text-muted)] leading-relaxed">
                      Paste the full profile JSON block generated by the Sync Bookmarklet (or any custom extraction tool) to synchronize your data.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <textarea
                      rows={4}
                      value={pasteValue}
                      onChange={(e) => setPasteValue(e.target.value)}
                      placeholder='{"v": 2, "gamertag": "My Pirate", "balance": {...}, "reputation": {...}, "achievements": {...}}'
                      className="w-full bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm p-2 text-base text-[var(--text-main)]/90 font-mono placeholder-slate-700 focus:outline-none focus:border-[var(--accent)]"
                    ></textarea>

                    {pasteStatus && (
                      <div className={`p-2 rounded-sm text-base font-mono ${
                        pasteStatus.type === "success" ? "bg-emerald-950/50 text-success border border-emerald-900/40" : "bg-red-950/50 text-danger border border-red-900/40"
                      }`}>
                        {pasteStatus.text}
                      </div>
                    )}

                    <button
                      onClick={handlePasteSubmit}
                      disabled={!pasteValue.trim() || isImporting}
                      className="w-full bg-[var(--border)] hover:bg-[var(--border-hover)] disabled:opacity-40 text-[var(--text-main)] border border-[var(--border)] px-4 py-2 rounded-sm text-base font-bold uppercase font-mono tracking-wide transition cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {isImporting ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Importing Profile Data...</span>
                        </>
                      ) : (
                        "Import Profile Data"
                      )}
                    </button>
                  </div>
                </div>
                </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmDialog.isOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[var(--bg-app)] border border-[var(--border)] rounded-sm shadow-2xl p-6 max-w-sm w-full space-y-6"
            >
              <div className="space-y-2 text-center">
                <Trash2 className="w-8 h-8 text-danger mx-auto mb-2 opacity-80" />
                <h3 className="text-xl font-bold text-[var(--text-main)] uppercase font-mono tracking-widest">{confirmDialog.title}</h3>
                <p className="text-base text-[var(--text-muted)]">{confirmDialog.message}</p>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
                  className="flex-1 px-4 py-2 bg-transparent text-[var(--text-main)]/90 hover:text-[var(--text-main)] border border-[var(--border-hover)] hover:border-[var(--text-muted)] transition rounded-sm text-base font-bold uppercase tracking-wide"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    confirmDialog.onConfirm();
                    setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                  }}
                  className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-500 text-white transition rounded-sm text-base font-bold uppercase tracking-wide cursor-pointer"
                >
                  Confirm
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {manualCopyText !== null && (
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[9999] flex items-center justify-center p-4"
            onClick={() => setManualCopyText(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[var(--bg-app)] border border-[var(--border)] rounded-sm shadow-2xl p-6 max-w-lg w-full space-y-4"
            >
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-[var(--text-main)] uppercase font-mono tracking-widest">Copy Manually</h3>
                <p className="text-base text-[var(--text-muted)]">
                  Your browser blocked automatic clipboard access (common when this app is served over plain HTTP, e.g. a NAS IP). Select the text below and copy it yourself (Ctrl/Cmd+C).
                </p>
              </div>
              <textarea
                readOnly
                value={manualCopyText}
                onFocus={(e) => e.currentTarget.select()}
                autoFocus
                rows={6}
                className="w-full bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm p-2 text-sm text-[var(--text-main)]/90 font-mono focus:outline-none focus:border-[var(--accent)] resize-none"
              />
              <div className="flex justify-end">
                <button
                  onClick={() => setManualCopyText(null)}
                  className="px-4 py-2 bg-[var(--border)] hover:bg-[var(--border-hover)] text-[var(--text-main)] transition rounded-sm text-base font-bold uppercase tracking-wide cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {shareSessionInfo && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[99999] flex items-center justify-center p-4 cursor-pointer"
            onClick={() => setShareSessionInfo(null)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[var(--bg-app)] border border-[var(--border)] rounded-sm max-w-md w-full shadow-2xl overflow-hidden cursor-default"
            >
              <div className="bg-[var(--bg-card)] border-b border-[var(--border)] px-4 min-h-[48px] flex justify-between items-center">
                <h2 className="text-xl font-bold text-[var(--text-main)] uppercase tracking-widest font-mono flex items-center gap-2">
                  <Share2 className="w-5 h-5 text-info" /> Share Session
                </h2>
                <button
                  onClick={() => setShareSessionInfo(null)}
                  className="p-1.5 rounded-full bg-[var(--bg-dark)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--accent)] transition cursor-pointer"
                  title="Close Share Session"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 flex flex-col gap-3">
                {!screenshotOS ? (
                  <>
                    <div className="bg-[var(--bg-dark)] border border-[var(--border)] p-3 rounded-sm mb-4">
                      <div className="text-[var(--text-muted)] font-mono text-sm uppercase tracking-widest mb-3 font-bold border-b border-[var(--border)] pb-2">1. Select Data</div>
                      <div className="grid grid-cols-2 gap-y-3 gap-x-2 text-base font-mono text-[var(--text-main)]/90 mb-4">
                        <label className="flex items-center gap-2 cursor-pointer group">
                          <input type="checkbox" checked={shareConfig.gold} onChange={(e) => handleShareConfigChange('gold', e.target.checked)} className="w-4 h-4 appearance-auto bg-[var(--bg-app)] border-[var(--border)] text-[var(--accent)] rounded-sm focus:ring-0 cursor-pointer accent-[var(--accent)]" />
                          <span className="group-hover:text-[var(--text-main)] transition">Gold ({shareSessionInfo?.sessionData?.currencies_earned?.gold?.toLocaleString() || 0})</span>
                        </label>
                        <label className={`flex items-center gap-2 ${(shareSessionInfo?.sessionData?.currencies_earned?.doubloons || 0) === 0 ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer group'}`}>
                          <input type="checkbox" disabled={(shareSessionInfo?.sessionData?.currencies_earned?.doubloons || 0) === 0} checked={shareConfig.doubloons} onChange={(e) => handleShareConfigChange('doubloons', e.target.checked)} className="w-4 h-4 appearance-auto bg-[var(--bg-app)] border-[var(--border)] text-[var(--accent)] rounded-sm focus:ring-0 cursor-pointer accent-[var(--accent)]" />
                          <span className="group-hover:text-[var(--text-main)] transition">Doubloons ({shareSessionInfo?.sessionData?.currencies_earned?.doubloons?.toLocaleString() || 0})</span>
                        </label>
                        <label className={`flex items-center gap-2 ${(shareSessionInfo?.sessionData?.currencies_earned?.ancient_coins || 0) === 0 ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer group'}`}>
                          <input type="checkbox" disabled={(shareSessionInfo?.sessionData?.currencies_earned?.ancient_coins || 0) === 0} checked={shareConfig.ancientCoins} onChange={(e) => handleShareConfigChange('ancientCoins', e.target.checked)} className="w-4 h-4 appearance-auto bg-[var(--bg-app)] border-[var(--border)] text-[var(--accent)] rounded-sm focus:ring-0 cursor-pointer accent-[var(--accent)]" />
                          <span className="group-hover:text-[var(--text-main)] transition">Ancient Coins ({shareSessionInfo?.sessionData?.currencies_earned?.ancient_coins?.toLocaleString() || 0})</span>
                        </label>
                        <label className={`flex items-center gap-2 ${(shareSessionInfo?.sessionData?.faction_advancement?.length || 0) === 0 ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer group'}`}>
                          <input type="checkbox" disabled={(shareSessionInfo?.sessionData?.faction_advancement?.length || 0) === 0} checked={shareConfig.emissary} onChange={(e) => handleShareConfigChange('emissary', e.target.checked)} className="w-4 h-4 appearance-auto bg-[var(--bg-app)] border-[var(--border)] text-[var(--accent)] rounded-sm focus:ring-0 cursor-pointer accent-[var(--accent)]" />
                          <span className="group-hover:text-[var(--text-main)] transition">Emissaries ({shareSessionInfo?.sessionData?.faction_advancement?.length || 0})</span>
                        </label>
                        <label className={`flex items-center gap-2 ${((shareSessionInfo?.sessionData?.new_unlocks?.commendations?.length || 0) + (shareSessionInfo?.sessionData?.new_unlocks?.achievements?.length || 0)) === 0 ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer group'}`}>
                          <input type="checkbox" disabled={((shareSessionInfo?.sessionData?.new_unlocks?.commendations?.length || 0) + (shareSessionInfo?.sessionData?.new_unlocks?.achievements?.length || 0)) === 0} checked={shareConfig.unlocks} onChange={(e) => handleShareConfigChange('unlocks', e.target.checked)} className="w-4 h-4 appearance-auto bg-[var(--bg-app)] border-[var(--border)] text-[var(--accent)] rounded-sm focus:ring-0 cursor-pointer accent-[var(--accent)]" />
                          <span className="group-hover:text-[var(--text-main)] transition">Unlocks ({((shareSessionInfo?.sessionData?.new_unlocks?.commendations?.length || 0) + (shareSessionInfo?.sessionData?.new_unlocks?.achievements?.length || 0))})</span>
                        </label>
                        <label className={`flex items-center gap-2 ${!shareSessionInfo?.sessionData?.notes ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer group'}`}>
                          <input type="checkbox" disabled={!shareSessionInfo?.sessionData?.notes} checked={shareConfig.notes} onChange={(e) => handleShareConfigChange('notes', e.target.checked)} className="w-4 h-4 appearance-auto bg-[var(--bg-app)] border-[var(--border)] text-[var(--accent)] rounded-sm focus:ring-0 cursor-pointer accent-[var(--accent)]" />
                          <span className="group-hover:text-[var(--text-main)] transition">Session Notes ({shareSessionInfo?.sessionData?.notes ? 'Yes' : 'No'})</span>
                        </label>
                      </div>

                      <div className="text-[var(--text-muted)] font-mono text-sm uppercase tracking-widest mb-2 font-bold border-b border-[var(--border)] pb-2">2. Copy Format</div>
                      <div className="flex flex-col gap-2">
                        <button onClick={() => executeShare('plain')} className="px-4 py-2 bg-[var(--bg-app)] border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-main)] text-left font-mono text-sm sm:text-base uppercase tracking-wider rounded-sm transition cursor-pointer flex items-center gap-2">
                          <FileText className="w-5 h-5 text-warning" /> Plain Text
                        </button>
                        <button onClick={() => executeShare('markdown')} className="px-4 py-2 bg-[var(--bg-app)] border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-main)] text-left font-mono text-sm sm:text-base uppercase tracking-wider rounded-sm transition cursor-pointer flex items-center gap-2">
                          <Hash className="w-5 h-5 text-warning" /> Markdown
                        </button>
                        <button onClick={() => executeShare('discord')} className="px-4 py-2 bg-[var(--bg-app)] border border-[#5865F2]/50 hover:border-[#5865F2] text-[var(--text-main)] text-left font-mono text-sm sm:text-base uppercase tracking-wider rounded-sm transition cursor-pointer flex items-center gap-2">
                          <MessageSquare className="w-5 h-5 text-[#5865F2]" /> Discord Layout
                        </button>
                      </div>
                    </div>
                    
                    <div className="bg-[var(--bg-dark)] border border-[var(--border)] p-3 rounded-sm">
                      <div className="text-[var(--text-muted)] font-mono text-sm uppercase tracking-widest mb-2 font-bold border-b border-[var(--border)] pb-2">Or Share Visually</div>
                      <button onClick={() => setScreenshotOS('choose')} className="w-full px-4 py-3 mt-1 bg-gradient-to-r from-emerald-900/40 to-emerald-800/20 border border-emerald-500/50 hover:border-emerald-500 text-[var(--text-main)] text-center font-mono uppercase tracking-wider rounded-sm transition cursor-pointer flex items-center justify-center gap-2">
                        <Camera className="w-5 h-5 text-success" /> Share Screenshot
                      </button>
                    </div>
                  </>
                ) : screenshotOS === 'choose' ? (
                  <>
                    <p className="text-[var(--text-muted)] text-base font-mono uppercase text-center mb-2">Select your Operating System:</p>
                    <button onClick={() => setScreenshotOS('mac')} className="px-4 py-3 bg-[var(--bg-dark)] border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-main)] text-center font-mono uppercase tracking-wider rounded-sm transition cursor-pointer">
                      🍎 Mac
                    </button>
                    <button onClick={() => setScreenshotOS('windows')} className="px-4 py-3 bg-[var(--bg-dark)] border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-main)] text-center font-mono uppercase tracking-wider rounded-sm transition cursor-pointer">
                      🪟 Windows
                    </button>
                    <button onClick={() => setScreenshotOS('linux')} className="px-4 py-3 bg-[var(--bg-dark)] border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-main)] text-center font-mono uppercase tracking-wider rounded-sm transition cursor-pointer">
                      🐧 Linux
                    </button>
                  </>
                ) : (
                  <div className="text-center py-4">
                    <p className="text-[var(--text-main)]/90 font-mono text-base mb-4">
                      Press the following keybind to take a screenshot of your session:
                    </p>
                    <div className="bg-[var(--bg-dark)] border border-[var(--accent)] text-[var(--accent)] p-4 rounded-sm font-bold text-2xl tracking-widest font-mono mb-6">
                      {screenshotOS === 'mac' && "⌘ + Shift + 4"}
                      {screenshotOS === 'windows' && "Win + Shift + S"}
                      {screenshotOS === 'linux' && "Shift + PrtScrn"}
                    </div>
                    <button onClick={() => setShareSessionInfo(null)} className="px-6 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase tracking-wide rounded-sm transition cursor-pointer">
                      Got it!
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {lightboxImage && (
        <div 
          className="fixed inset-0 bg-black/90 backdrop-blur-md z-[99999] flex flex-col items-center justify-center p-4 transition-all duration-300 cursor-pointer"
          onClick={() => setLightboxImage(null)}
        >
          <div className="absolute top-4 right-4 flex items-center gap-3">
            <span className="text-base font-mono text-[var(--text-muted)] bg-[var(--bg-card)]/80 border border-[var(--border)] px-2 py-1 uppercase tracking-widest rounded-sm">
              Click anywhere to close
            </span>
            <button 
              onClick={() => setLightboxImage(null)}
              className="bg-[var(--bg-card)] text-[var(--text-main)]/90 hover:text-[var(--text-main)] border border-[var(--border)] p-2 rounded-full hover:bg-[var(--border)] transition cursor-pointer"
              title="Close Fullscreen View"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="relative w-[80%] max-h-[80vh] flex flex-col items-center justify-center space-y-4">
            {lightboxImage.type === 'video' ? (
              <video src={lightboxImage.src} controls autoPlay className="max-w-full max-h-full rounded-sm border border-warning-20 shadow-2xl transition" onClick={(e) => e.stopPropagation()} />
            ) : (
              <img src={lightboxImage.src} alt={lightboxImage.name} className="max-w-full max-h-full object-contain rounded-sm border border-warning-20 shadow-2xl transition" referrerPolicy="no-referrer" />
            )}
          </div>
        </div>
      )}

      <PirateCalendarModal
        isOpen={isCalendarModalOpen}
        onClose={() => setIsCalendarModalOpen(false)}
        events={calendarEvents}
        isLoading={isCalendarLoading}
        onRefresh={handleSyncCalendar}
        lastFetchedAt={calendarLastFetchedAt}
      />

      {selectedCommendationModal && (
        <CommendationLightboxModal
          item={selectedCommendationModal}
          isPinned={true}
          onClose={() => setSelectedCommendationModal(null)}
          onTogglePin={(item) => handleTogglePinAchievement(item)}
          onRewardsDiscovered={() => syncSotProfile(true)}
        />
      )}

    </div>
  );
}
