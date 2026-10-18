import React, { useState, useEffect } from "react";
import { Anchor, Compass, CheckCircle2, Loader2, Play, Calendar, Flame, Timer, Coins, Activity, AlertTriangle } from "lucide-react";

interface SetupWizardProps {
  currentTheme?: string;
  setCurrentTheme?: (theme: string) => void;
  onComplete: (opts?: { skipped?: boolean }) => void;
  triggerDataReload: () => Promise<void>;
  updateTrackerState: (updates: any) => void;
  onSaveLog?: (log: any) => void;
}

export function SetupWizard({ onComplete, triggerDataReload, updateTrackerState, currentTheme, setCurrentTheme, onSaveLog }: SetupWizardProps) {
  const [step, setStep] = useState(1);
  const [syncInterval, setSyncInterval] = useState<number | "disabled">(5);
  const [hideUnknown, setHideUnknown] = useState(false);
  
  const [isStartingSync, setIsStartingSync] = useState(false);
  const [syncStatus, setSyncStatus] = useState<"idle" | "starting" | "waiting" | "success" | "timeout">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [pollIntervalId, setPollIntervalId] = useState<NodeJS.Timeout | null>(null);

  const [funLoadingText, setFunLoadingText] = useState("Consulting the Pirate Lord...");

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "auto";
    };
  }, []);

  const loadingTexts = [
    "Consulting the Pirate Lord...",
    "Counting your hoarded gold...",
    "Dodging the Kraken...",
    "Interrogating a captured skeleton...",
    "Raising the Emissary flag...",
    "Fetching the latest tall tales...",
    "Negotiating with the Merchant Alliance...",
    "Scanning the horizon for Reapers..."
  ];

  useEffect(() => {
    let textInterval: NodeJS.Timeout;
    if (syncStatus === "starting") {
      let idx = 0;
      textInterval = setInterval(() => {
        idx = (idx + 1) % loadingTexts.length;
        setFunLoadingText(loadingTexts[idx]);
      }, 3500);
    } else if (syncStatus === "waiting") {
      setFunLoadingText("Nearly there! Just a few more seconds...");
    }
    return () => clearInterval(textInterval);
  }, [syncStatus]);

  const startAutoSync = async () => {
    setIsStartingSync(true);
    setSyncStatus("starting");
    setErrorMessage("");
    try {
      if (syncInterval !== "disabled") {
        await fetch("/api/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ autoSync: { autoStart: true, intervalMinutes: syncInterval } })
        });
      }

      const defaultStatuses: string[] = [];
      updateTrackerState({
        defaultLedgerFilters: {
          statuses: defaultStatuses
        }
      });
      if (onSaveLog) {
        onSaveLog({
          id: Date.now().toString(),
          eventName: `Auto-sync interval configured to ${syncInterval === "disabled" ? "Disabled" : syncInterval + " minutes"}.`,
          timestamp: new Date().toISOString()
        });
      }

      const res = await fetch("/api/auto-sync/start", { method: "POST" });
      const data = await res.json();
      
      if (data.status === "started" || data.status === "already_running") {
        setSyncStatus("waiting");

        const startTime = Date.now();
        const id = setInterval(async () => {
          try {
            const statusRes = await fetch("/api/auto-sync/status");
            const statusData = await statusRes.json();
            
            if (statusData.lastSyncedAt) {
              clearInterval(id);
              setSyncStatus("success");
              await triggerDataReload();
            } else if (Date.now() - startTime > 360000) { 
              clearInterval(id);
              setSyncStatus("timeout");
            }
          } catch (e) {
            console.error(e);
          }
        }, 5000);
        setPollIntervalId(id);
      } else {
        setSyncStatus("idle");
        setErrorMessage(data.message || "Failed to start auto-sync");
      }
    } catch (e: any) {
      setSyncStatus("idle");
      setErrorMessage(e.message || "Network error");
    } finally {
      setIsStartingSync(false);
    }
  };

  useEffect(() => {
    return () => {
      if (pollIntervalId) clearInterval(pollIntervalId);
    };
  }, [pollIntervalId]);

  return (
    <div id="setup-wizard-root" className="fixed inset-0 z-[9999] flex items-center justify-center bg-[var(--bg-app)]/95 backdrop-blur-md p-4 overflow-y-auto">
      <div className="bg-[var(--bg-dark)] border-2 border-[var(--border)] rounded-sm shadow-2xl max-w-3xl w-full p-6 relative max-h-[95vh] overflow-y-auto custom-scrollbar">
        
        {}
        <div className="flex items-start justify-between gap-4 mb-8 pb-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-4">
            <Anchor className="w-10 h-10 text-[var(--accent)]" />
            <div>
              <h2 className="text-3xl font-black uppercase font-mono text-[var(--text-main)] tracking-widest">
                Set Sail
              </h2>
              <p className="text-sm font-mono text-[var(--text-muted)] uppercase tracking-wider">
                Tracker & Dashboard Initial Setup
              </p>
            </div>
          </div>
          {syncStatus !== "waiting" && syncStatus !== "success" && (
            <button
              onClick={() => onComplete({ skipped: true })}
              className="text-[var(--text-muted)] hover:text-[var(--text-main)] px-3 py-1.5 rounded-sm border border-[var(--border)] hover:border-[var(--border-hover)] transition-colors font-mono uppercase text-xs font-bold tracking-wider shrink-0 cursor-pointer"
              title="Skip setup for now — you can sync your account anytime from the Sync Setup button"
            >
              Skip Setup
            </button>
          )}
        </div>

        {}
        <div className="mb-8">
          {step === 1 && (
            <div className="space-y-6 animate-in fade-in zoom-in duration-300">
              <h3 className="text-xl font-bold font-mono text-[var(--text-main)]">Ahoy! Welcome aboard.</h3>
              <p className="text-[var(--text-muted)] text-base leading-relaxed">
                Before you set sail, here's a quick map of the tools at your disposal on this dashboard:
              </p>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-sm flex gap-3">
                  <Activity className="w-6 h-6 text-[#10b981] shrink-0" />
                  <div>
                    <h4 className="font-bold text-[var(--text-main)] font-mono uppercase text-sm">Session Tracker</h4>
                    <p className="text-xs text-[var(--text-muted)] mt-1">Log your haul, record voyages, and calculate your gold per hour.</p>
                  </div>
                </div>
                <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-sm flex gap-3">
                  <Calendar className="w-6 h-6 text-[#3b82f6] shrink-0" />
                  <div>
                    <h4 className="font-bold text-[var(--text-main)] font-mono uppercase text-sm">Community Events</h4>
                    <p className="text-xs text-[var(--text-muted)] mt-1">Stay updated with official Sea of Thieves community weekends and events.</p>
                  </div>
                </div>
                <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-sm flex gap-3">
                  <Coins className="w-6 h-6 text-[#f59e0b] shrink-0" />
                  <div>
                    <h4 className="font-bold text-[var(--text-main)] font-mono uppercase text-sm">Gold Rush Tracker</h4>
                    <p className="text-xs text-[var(--text-muted)] mt-1">Never miss the 1.5x gold multiplier windows. Live countdowns included.</p>
                  </div>
                </div>
                <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-sm flex gap-3">
                  <Timer className="w-6 h-6 text-[#ef4444] shrink-0" />
                  <div>
                    <h4 className="font-bold text-[var(--text-main)] font-mono uppercase text-sm">Event Stopwatch</h4>
                    <p className="text-xs text-[var(--text-muted)] mt-1">Time how fast you can clear World Events and record the crews you encounter.</p>
                  </div>
                </div>
                <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-sm flex gap-3">
                  <Flame className="w-6 h-6 text-[#f97316] shrink-0" />
                  <div>
                    <h4 className="font-bold text-[var(--text-main)] font-mono uppercase text-sm">Cooking Timer</h4>
                    <p className="text-xs text-[var(--text-muted)] mt-1">Track stove burners and get alerted before your food burns.</p>
                  </div>
                </div>
                <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-sm flex gap-3">
                  <Compass className="w-6 h-6 text-[#a855f7] shrink-0" />
                  <div>
                    <h4 className="font-bold text-[var(--text-main)] font-mono uppercase text-sm">Quick Info Directory</h4>
                    <p className="text-xs text-[var(--text-muted)] mt-1">Access quick references like animal locations, curse requirements, and storm tracking.</p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t border-[var(--border)] mt-4">
                <button 
                  onClick={() => setStep(2)}
                  className="bg-[var(--accent)] text-[var(--bg-dark)] px-6 py-2.5 rounded-sm font-bold font-mono uppercase tracking-widest hover:bg-yellow-500 transition-colors"
                >
                  Continue
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-8 duration-300">
              <h3 className="text-xl font-bold font-mono text-[var(--text-main)]">Choose Your Canvas</h3>
              <p className="text-[var(--text-muted)] text-sm">
                Select a theme for your dashboard. You can always change this later in the bottom right corner.
              </p>
              
              <div className="flex flex-col gap-4">
                <select
                  value={currentTheme}
                  onChange={(e) => setCurrentTheme && setCurrentTheme(e.target.value)}
                  className="w-full bg-[var(--bg-dark)] text-[var(--text-main)] border border-[var(--border)] rounded-sm p-4 text-base sm:text-lg font-mono focus:outline-none focus:border-[var(--accent)] transition cursor-pointer"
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
              
              <div className="flex justify-between pt-6 border-t border-[var(--border)]">
                <button 
                  onClick={() => setStep(1)}
                  className="text-[var(--text-muted)] px-4 py-2 hover:text-[var(--text-main)] transition-colors font-mono uppercase text-sm font-bold"
                >
                  Back
                </button>
                <button 
                  onClick={() => setStep(3)}
                  className="bg-[var(--accent)] text-[var(--bg-dark)] px-6 py-2.5 rounded-sm font-bold font-mono uppercase tracking-widest hover:bg-yellow-500 transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-8 duration-300">
              <h3 className="text-xl font-bold font-mono text-[var(--text-main)]">Auto-Sync Schedule</h3>
              <p className="text-[var(--text-muted)] text-sm">
                How often should we pull your latest stats from the Sea of Thieves servers? 
                (This runs in the background while the server is active).
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "Every 5 Min", val: 5 },
                  { label: "Every 15 Min", val: 15 },
                  { label: "Every Hour", val: 60 },
                  { label: "Disabled", val: "disabled" }
                ].map(opt => (
                  <button
                    key={opt.label}
                    onClick={() => setSyncInterval(opt.val as any)}
                    className={`p-3 border rounded-sm font-mono text-sm text-center transition-all ${
                      syncInterval === opt.val && typeof syncInterval !== 'string' && [5, 15, 60].includes(syncInterval) || (syncInterval === 'disabled' && opt.val === 'disabled')
                        ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]" 
                        : "border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--border-hover)] hover:text-[var(--text-main)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              
              <div className="pt-2">
                <label className="text-sm font-mono text-[var(--text-main)] block mb-1">Custom Interval (Minutes)</label>
                <input 
                  type="number"
                  min="1"
                  value={syncInterval !== "disabled" && ![5, 15, 60].includes(syncInterval) ? syncInterval : ""}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    if (!isNaN(val) && val >= 1) {
                      setSyncInterval(val);
                    } else if (e.target.value === "") {
                      setSyncInterval(5);
                    }
                  }}
                  placeholder="e.g. 10 (Minimum 1m)"
                  className="w-full bg-[var(--bg-dark)] border border-[var(--border)] p-3 rounded-sm text-[var(--text-main)] font-mono text-sm focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] outline-none"
                />
              </div>
              <div className="flex justify-between pt-6 border-t border-[var(--border)]">
                <button 
                  onClick={() => setStep(2)}
                  className="text-[var(--text-muted)] px-4 py-2 hover:text-[var(--text-main)] transition-colors font-mono uppercase text-sm font-bold"
                >
                  Back
                </button>
                <button 
                  onClick={() => setStep(4)}
                  className="bg-[var(--accent)] text-[var(--bg-dark)] px-6 py-2.5 rounded-sm font-bold font-mono uppercase tracking-widest hover:bg-yellow-500 transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-8 duration-300">
              <h3 className="text-xl font-bold font-mono text-[var(--text-main)] flex items-center gap-2">
                <Compass className="w-6 h-6 text-[var(--accent)]" /> Sync Profile
              </h3>
              <p className="text-[var(--text-muted)] text-sm">
                To track your progress, we need to pull your current Sea of Thieves profile. We will use the background auto-sync method.
              </p>
              
              <div className="bg-[var(--bg-card)] border-l-4 border-amber-500 p-4 text-sm rounded-r-sm">
                <p className="font-bold text-amber-500 mb-1 font-mono uppercase">Important Note</p>
                <p className="text-[var(--text-muted)] leading-relaxed">
                  This process logs into Xbox Live. <strong className="text-[var(--text-main)]">It can take a few minutes</strong> to fully scrape your profile.
                  Please be patient. A visible browser window may pop up asking for your Microsoft account credentials.
                </p>
              </div>

              {errorMessage && (
                <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-3 rounded-sm font-mono text-sm">
                  {errorMessage}
                </div>
              )}

              <div className="flex flex-col items-center justify-center py-10 border-2 border-[var(--border)] rounded-sm bg-[var(--bg-app)]">
                {syncStatus === "idle" && (
                  <button
                    onClick={startAutoSync}
                    disabled={isStartingSync}
                    className="flex items-center gap-2 bg-[var(--accent)] text-[var(--bg-dark)] px-8 py-4 rounded-sm font-black font-mono uppercase tracking-widest hover:bg-[var(--accent)]/90 transition-all hover:scale-105 active:scale-95 disabled:opacity-50 shadow-lg shadow-[var(--accent)]/20"
                  >
                    <Play className="w-5 h-5" /> Start Initial Sync
                  </button>
                )}

                {(syncStatus === "waiting" || syncStatus === "starting") && (
                  <div className="flex flex-col items-center text-center space-y-6">
                    <div className="relative">
                      <Anchor className="w-14 h-14 text-[var(--accent)] animate-spin [animation-duration:3s]" />
                    </div>
                    <div>
                      <p className="text-[var(--text-main)] font-bold font-mono uppercase tracking-widest text-lg">Sync in progress...</p>
                      <p className="text-[var(--accent)] text-sm mt-2 font-mono h-6 animate-pulse">{funLoadingText}</p>
                    </div>
                  </div>
                )}

                {syncStatus === "timeout" && (
                  <div className="flex flex-col items-center text-center space-y-4 text-red-500 animate-in zoom-in duration-500">
                    <AlertTriangle className="w-16 h-16" />
                    <div>
                      <p className="font-bold font-mono uppercase tracking-widest text-xl text-red-400">Sync Timed Out</p>
                      <p className="text-red-500/70 text-sm mt-1 max-w-sm">We couldn't confirm the sync within 2 minutes. The browser might be stuck or waiting for login. Note: You have up to 5 minutes to log in.</p>
                    </div>
                    <button
                      onClick={() => setSyncStatus("idle")}
                      className="mt-2 bg-red-500/20 text-red-400 border border-red-500/40 px-6 py-2 rounded-sm font-bold font-mono uppercase hover:bg-red-500/30 transition-colors"
                    >
                      Try Again
                    </button>
                  </div>
                )}
                {syncStatus === "success" && (
                  <div className="flex flex-col items-center text-center space-y-4 text-emerald-500 animate-in zoom-in duration-500">
                    <CheckCircle2 className="w-16 h-16" />
                    <div>
                      <p className="font-bold font-mono uppercase tracking-widest text-xl">Profile Synced!</p>
                      <p className="text-emerald-500/70 text-sm mt-1">Your pirate data has been successfully imported.</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-between pt-6 border-t border-[var(--border)]">
                <button 
                  onClick={() => {
                    if (syncStatus === "idle") setStep(3);
                  }}
                  disabled={syncStatus === "waiting" || syncStatus === "success"}
                  className="text-[var(--text-muted)] px-4 py-2 hover:text-[var(--text-main)] transition-colors font-mono uppercase text-sm font-bold disabled:opacity-50"
                >
                  Back
                </button>
                <button 
                  onClick={() => {
                    onComplete();
                    setTimeout(() => window.location.reload(), 100);
                  }}
                  disabled={syncStatus !== "success"}
                  className="bg-[var(--accent)] text-[var(--bg-dark)] px-8 py-3 rounded-sm font-black font-mono uppercase tracking-widest hover:bg-[var(--accent)]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Enter Dashboard
                </button>
              </div>
            </div>
          )}
        </div>

        {}
        <div className="flex justify-center gap-3">
          {[1, 2, 3, 4].map(num => (
            <div 
              key={num} 
              className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
                step === num ? "bg-[var(--accent)] scale-125" : step > num ? "bg-[var(--accent)]/50" : "bg-[var(--border)]"
              }`} 
            />
          ))}
        </div>

      </div>
    </div>
  );
}
