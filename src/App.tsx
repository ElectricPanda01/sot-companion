import { Activity, AlertTriangle, RefreshCw, Timer } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { DailyLogCard } from "./components/cards/DailyLogCard";
import { MilestonesCard } from "./components/cards/MilestonesCard";
import { PinnedCommendationsCard } from "./components/cards/PinnedCommendationsCard";
import { TradingCompaniesCard } from "./components/cards/TradingCompaniesCard";
import CookingTracker from "./components/CookingTracker";
import EventStopwatch from "./components/EventStopwatch";
import InfoModal from "./components/InfoModal";
import { Footer } from "./components/layout/Footer";
import { Header } from "./components/layout/Header";
import { SessionTrackerModal } from "./components/session/SessionTrackerModal";
import { ShareRequest, ShareSessionModal } from "./components/session/ShareSessionModal";
import { SyncCenterDrawer, useAutoSyncSettings } from "./components/sync/SyncCenterDrawer";
import { LightboxMedia, Lightbox, ManualCopyDialog } from "./components/ui/Dialogs";
import AchievementLedger from "./components/widgets/AchievementLedger";
import CaptainsLogbook from "./components/widgets/CaptainsLogbook";
import { CalendarWidgetButton } from "./components/widgets/CalendarWidgetButton";
import { CommendationLightboxModal } from "./components/widgets/CommendationLightboxModal";
import { CurrentEventBanner } from "./components/widgets/CurrentEventBanner";
import { GoldRushWidget } from "./components/widgets/GoldRushWidget";
import { PirateCalendarModal } from "./components/widgets/PirateCalendarModal";
import { QuickInfoWidget } from "./components/widgets/QuickInfoWidget";
import { SetupWizard } from "./components/widgets/SetupWizard";
import { useLocalStorageState } from "./hooks/common";
import { useCalendar } from "./hooks/useCalendar";
import { useSession } from "./hooks/useSession";
import { useSotProfileSync } from "./hooks/useSotProfileSync";
import { useConfirm } from "./state/ConfirmProvider";
import { useTracker } from "./state/TrackerStateProvider";
import type { EventLog, PinnedAchievement, SessionSummary, SotProfileData, TrackerState } from "./types";
import { normalizeTimezone } from "./utils/goldRush";

const fabClass = (active: boolean) =>
  `w-12 h-12 rounded-full shadow-2xl border flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-95 group cursor-pointer shadow-[0_8px_30px_rgba(0,0,0,0.9)] ${
    active
      ? "bg-[var(--accent)] text-[var(--bg-dark)] border-[var(--accent)]"
      : "bg-[var(--bg-dark)] text-[var(--accent)] border-[var(--accent)]/80 hover:border-[var(--accent)] border-2 shadow-[0_10px_40px_rgba(0,0,0,1)]"
  }`;

export default function App() {
  const { state, update, getState, isLoaded, hasProfile, saveError } = useTracker();
  const confirm = useConfirm();

  // --- Preferences -------------------------------------------------------------------------
  const [theme, setTheme] = useLocalStorageState<string>("sot-theme", "theme-default", (v) => (typeof v === "string" ? v : undefined));
  const [goldRushTimezone, setGoldRushTimezone] = useLocalStorageState<string>("goldRushTimezone", "local", (v) =>
    typeof v === "string" ? normalizeTimezone(v) : undefined,
  );

  useEffect(() => {
    document.body.className = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    const id = requestAnimationFrame(() => {
      const bg = getComputedStyle(document.body).getPropertyValue("--bg-app").trim();
      if (meta && bg) meta.setAttribute("content", bg);
    });
    return () => cancelAnimationFrame(id);
  }, [theme]);

  // --- Data ----------------------------------------------------------------------------------
  const sotDataRef = useRef<SotProfileData | null>(null);
  const session = useSession(useCallback(() => sotDataRef.current, []));
  const { sotData, syncStatus, isSyncing, sync, isAutoSyncRunning, setIsAutoSyncRunning } = useSotProfileSync((data) => {
    sotDataRef.current = data;
    if (getState().sessionActive) void session.analyze(undefined, data);
  });
  const calendar = useCalendar();
  const autoSyncSettings = useAutoSyncSettings();

  // --- UI state ------------------------------------------------------------------------------
  const [initialSyncDone, setInitialSyncDone] = useState(false);
  const [showSetupWizard, setShowSetupWizard] = useState(false);
  const [showSync, setShowSync] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [showStopwatch, setShowStopwatch] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [sessionModal, setSessionModal] = useState<{ open: boolean; tab: "current" | "history" }>({ open: false, tab: "current" });
  const [shareRequest, setShareRequest] = useState<ShareRequest | null>(null);
  const [lightbox, setLightbox] = useState<LightboxMedia | null>(null);
  const [manualCopyText, setManualCopyText] = useState<string | null>(null);
  const [selectedCommendation, setSelectedCommendation] = useState<PinnedAchievement | null>(null);

  // First load: open the setup wizard for brand-new installs, then pull the profile.
  useEffect(() => {
    if (!isLoaded) return;
    const s = getState();
    const wizard = !hasProfile && !s.hasCompletedSetupWizard;
    setShowSetupWizard(wizard);
    if (wizard) setInitialSyncDone(true);
    void sync().finally(() => setInitialSyncDone(true));
  }, [isLoaded, hasProfile, getState, sync]);

  // --- Stable callbacks for memoized children ----------------------------------------------
  const collapsed = state.collapsedSections || {};
  const toggleSection = useCallback(
    (key: string) => update((s) => ({ ...s, collapsedSections: { ...s.collapsedSections, [key]: !s.collapsedSections?.[key] } })),
    [update],
  );
  const toggleDailyLog = useCallback(() => toggleSection("dailyLog"), [toggleSection]);
  const toggleLogbook = useCallback(() => toggleSection("logbook"), [toggleSection]);
  const toggleMilestones = useCallback(() => toggleSection("milestones"), [toggleSection]);
  const toggleTrading = useCallback(() => toggleSection("tradingCompanies"), [toggleSection]);
  const togglePinned = useCallback(() => toggleSection("pinned"), [toggleSection]);

  const togglePin = useCallback(
    (ach: PinnedAchievement) =>
      update((s) => ({
        ...s,
        pinnedAchievements: s.pinnedAchievements.some((p) => p.id === ach.id) ? s.pinnedAchievements.filter((p) => p.id !== ach.id) : [...s.pinnedAchievements, ach],
      })),
    [update],
  );
  const patchState = useCallback((updates: Partial<TrackerState>) => update((s) => ({ ...s, ...updates })), [update]);
  const saveNotes = useCallback((notes: string) => update((s) => ({ ...s, notes })), [update]);
  const saveEventLog = useCallback((log: EventLog) => update((s) => ({ ...s, eventLogs: [log, ...(s.eventLogs || [])] })), [update]);
  const deleteEventLog = useCallback(
    (id: string) =>
      confirm("Delete Action Log", "Are you sure you want to delete this log event? This cannot be undone.", () =>
        update((s) => ({ ...s, eventLogs: (s.eventLogs || []).filter((l) => l.id !== id) })),
      ),
    [confirm, update],
  );
  const resync = useCallback(() => void sync(), [sync]);
  const openSync = useCallback(() => setShowSync(true), []);
  const openInfo = useCallback(() => setShowInfo(true), []);
  const openShare = useCallback((summary: SessionSummary, durationMinutes: number) => setShareRequest({ summary, durationMinutes }), []);

  const openSessionTracker = () => {
    setSessionModal({ open: true, tab: "current" });
    if (getState().sessionActive) void session.analyze();
  };

  if (!isLoaded || !initialSyncDone) {
    return (
      <div className="min-h-screen bg-[var(--bg-dark)] text-[var(--text-main)] flex flex-col items-center justify-center p-6">
        <div className="flex flex-col items-center space-y-4" role="status">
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
          currentTheme={theme}
          setCurrentTheme={setTheme}
          onComplete={async (opts) => {
            setShowSetupWizard(false);
            update((s) => ({ ...s, hasCompletedSetupWizard: true, skippedSetupSync: !!opts?.skipped }));
          }}
          triggerDataReload={sync}
          updateTrackerState={patchState}
          onSaveLog={saveEventLog}
        />
      )}
      <div className="h-[2px] w-full bg-gradient-to-r from-[var(--accent)] via-yellow-600 to-[#4ee2ff]" />

      <Header sotData={sotData} isSyncing={isSyncing} onOpenSync={openSync} onOpenInfo={openInfo} />
      <div className="h-[76px]" />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-[104px] md:pb-[72px] space-y-7">
        <div className="space-y-4 mb-6">
          {saveError && (
            <div role="alert" className="bg-red-950/50 border border-red-900/40 rounded-sm p-3 flex items-center gap-3 text-base font-mono text-danger">
              <AlertTriangle className="w-4 h-4 shrink-0" /> Changes could not be saved: {saveError}. They will be retried on your next change.
            </div>
          )}
          {syncStatus && !syncStatus.success && (
            <div className="bg-warning-10 border border-warning-20 rounded-sm p-3.5 flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5 sm:mt-0" />
              <div className="text-base text-[var(--text-main)]/90 flex-1 leading-normal font-mono">
                {state.skippedSetupSync ? (
                  <>
                    <strong>Setup Skipped:</strong> Your gold, stats, and commendations won't track until you link your Sea of Thieves account. You can manage custom daily goals
                    locally in the meantime.
                  </>
                ) : (
                  <>
                    <strong>Offline Sandbox Active:</strong> {syncStatus.message} You can manage custom daily goals locally, or use the <strong>Sync Bookmarklet</strong> via the sync
                    button above to sync your Sea of Thieves pirate profile!
                  </>
                )}
              </div>
              <button
                onClick={openSync}
                className="px-3.5 py-2 bg-[var(--accent)] hover:brightness-110 text-[var(--bg-dark)] font-bold font-mono text-base uppercase tracking-wide rounded-sm transition cursor-pointer shrink-0"
              >
                Link Account
              </button>
            </div>
          )}
          <CurrentEventBanner events={calendar.events} isLoading={calendar.isLoading} onOpenCalendar={() => setShowCalendar(true)} />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 lg:gap-8">
          <div className="space-y-6 lg:space-y-7 xl:col-span-1">
            <DailyLogCard collapsed={!!collapsed.dailyLog} onToggle={toggleDailyLog} />
            <CaptainsLogbook initialNotes={state.notes || ""} onSaveNotes={saveNotes} isCollapsed={!!collapsed.logbook} onToggle={toggleLogbook} />
            {sotData && <MilestonesCard stats={sotData.stats} collapsed={!!collapsed.milestones} onToggle={toggleMilestones} />}
          </div>
          <div className="xl:col-span-2 space-y-6 lg:space-y-7">
            <TradingCompaniesCard factions={sotData?.factions} hourglass={sotData?.hourglass} collapsed={!!collapsed.tradingCompanies} onToggle={toggleTrading} />
            <PinnedCommendationsCard
              pinned={state.pinnedAchievements}
              collapsed={!!collapsed.pinned}
              onToggle={togglePinned}
              onOpen={setSelectedCommendation}
              onUnpin={togglePin}
            />
          </div>
        </div>

        <AchievementLedger
          sotData={sotData}
          trackerState={state}
          collapsedSections={collapsed}
          toggleSection={toggleSection}
          togglePinAchievement={togglePin}
          updateTrackerState={patchState}
          onRewardsDiscovered={resync}
        />
      </main>

      <div className="fixed bottom-0 left-0 right-0 w-full z-[60] pointer-events-none flex flex-col justify-end">
        <div className="w-full px-4 sm:px-6 lg:px-8 mb-4 sm:mb-6 flex justify-between items-end">
          <div className="pointer-events-auto flex flex-col items-start gap-3 max-w-xs">
            <CalendarWidgetButton events={calendar.events} onClick={() => setShowCalendar(true)} isLoading={calendar.isLoading} />
            <GoldRushWidget timezone={goldRushTimezone} />
          </div>
          <div className="pointer-events-auto relative z-45 flex flex-col items-end gap-3">
            <QuickInfoWidget />
            <button
              onClick={openSessionTracker}
              className={fabClass(!!state.sessionActive)}
              aria-label={state.sessionActive ? "Session Tracker (active)" : "Session Tracker"}
              title={state.sessionActive ? "Session Tracker (Active)" : "Session Tracker"}
            >
              <div className="relative flex items-center justify-center">
                <Activity className={`w-5 h-5 group-hover:scale-110 transition-transform duration-300 ${state.sessionActive ? "animate-pulse" : ""}`} />
                {state.sessionActive && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-500 rounded-full animate-ping" />}
              </div>
            </button>
            <button onClick={() => setShowStopwatch(true)} className={fabClass(showStopwatch)} aria-label="Open Event Stopwatch Tracker" title="Open Event Stopwatch Tracker">
              <div className="relative flex items-center justify-center">
                <Timer className="w-5 h-5 group-hover:rotate-12 transition-transform duration-300" />
              </div>
            </button>
            <CookingTracker />
          </div>
        </div>
        <Footer hasData={!!sotData} isSyncing={isSyncing} syncStatus={syncStatus} theme={theme} onThemeChange={setTheme} />
      </div>

      <SessionTrackerModal
        open={sessionModal.open}
        tab={sessionModal.tab}
        onTabChange={(tab) => setSessionModal((m) => ({ ...m, tab }))}
        onClose={() => setSessionModal((m) => ({ ...m, open: false }))}
        session={session}
        onShare={openShare}
        onOpenMedia={setLightbox}
      />
      <EventStopwatch isOpen={showStopwatch} onClose={() => setShowStopwatch(false)} eventLogs={state.eventLogs || []} onSaveLog={saveEventLog} onDeleteLog={deleteEventLog} />
      <InfoModal isOpen={showInfo} onClose={() => setShowInfo(false)} goldRushTimezone={goldRushTimezone} onSetGoldRushTimezone={setGoldRushTimezone} />
      <SyncCenterDrawer
        open={showSync}
        onClose={() => setShowSync(false)}
        isAutoSyncRunning={isAutoSyncRunning}
        setIsAutoSyncRunning={setIsAutoSyncRunning}
        settings={autoSyncSettings}
        onImported={sync}
        onCopyFallback={setManualCopyText}
      />
      <ShareSessionModal request={shareRequest} onClose={() => setShareRequest(null)} onCopyFallback={setManualCopyText} />
      <ManualCopyDialog text={manualCopyText} onClose={() => setManualCopyText(null)} />
      <Lightbox media={lightbox} onClose={() => setLightbox(null)} />
      <PirateCalendarModal
        isOpen={showCalendar}
        onClose={() => setShowCalendar(false)}
        events={calendar.events}
        isLoading={calendar.isLoading}
        onRefresh={calendar.refresh}
        lastFetchedAt={calendar.lastFetchedAt}
      />
      {selectedCommendation && (
        <CommendationLightboxModal
          item={selectedCommendation}
          isPinned={true}
          onClose={() => setSelectedCommendation(null)}
          onTogglePin={togglePin}
          onRewardsDiscovered={resync}
        />
      )}
    </div>
  );
}
