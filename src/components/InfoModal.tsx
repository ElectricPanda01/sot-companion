import React, { useState, useEffect } from "react";

import { 
  X, 
  Compass, 
  Clock, 
  Flame, 
  Sparkles, 
  Info, 
  AlertTriangle, 
  ShieldCheck, 
  ExternalLink,
  ChevronRight,
  HelpCircle,
  Coins,
  ScrollText,
  Database
} from "lucide-react";

interface InfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  goldRushTimezone: string;
  onSetGoldRushTimezone: (tz: string) => void;
}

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

const TIMEZONE_OPTIONS = [
  { id: "local", label: "Local Browser Time" },
  { id: "utc", label: "UTC / GMT (00:00)" },
  { id: "pst", label: "PST (UTC-8) [9am/5pm]" },
  { id: "pdt", label: "PDT (UTC-7) [10am/6pm]" },
  { id: "est", label: "EST (UTC-5) [12pm/8pm]" },
  { id: "edt", label: "EDT (UTC-4) [1pm/9pm]" },
  { id: "gmt", label: "BST (UTC+1) [6pm/2am]" }
];

export default function InfoModal({ isOpen, onClose, goldRushTimezone, onSetGoldRushTimezone }: InfoModalProps) {
  const [activeTab, setActiveTab] = useState<"ledgers" | "events" | "cooking" | "sync">("ledgers");

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  const [simDaysRemaining, setSimDaysRemaining] = useState<number>(8);

  const [simActiveMinutes, setSimActiveMinutes] = useState(42);
  const [simActiveSeconds, setSimActiveSeconds] = useState(15);

  useEffect(() => {
    const interval = setInterval(() => {
      setSimActiveSeconds((prev) => {
        if (prev === 0) {
          setSimActiveMinutes((m) => (m === 0 ? 59 : m - 1));
          return 59;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  if (!isOpen) return null;

  const simIsWeekAway = simDaysRemaining <= 7;
  const simIsLessAndDay = simDaysRemaining < 3;
  const simHoursLeft = Math.floor(simDaysRemaining * 24);

  return (
    <div 
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto cursor-pointer"
      onClick={onClose}
    >
      <div 
        className="relative w-[94%] sm:w-[88%] lg:w-[75%] max-w-4xl max-h-[85vh] flex flex-col bg-[var(--bg-app)] border border-[var(--border-hover)] rounded-md shadow-2xl overflow-hidden font-sans text-[var(--text-main)] cursor-default"
        onClick={(e) => e.stopPropagation()}
      >

        <div className="p-5 sm:p-6 border-b border-[var(--border)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[var(--bg-card)] border border-[var(--border)] rounded-sm">
              <Info className="w-5 h-5 text-[var(--text-main)]" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold font-mono text-[var(--text-main)] uppercase tracking-wider flex items-center gap-2">
                <span>Information Companion</span>
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--accent)] transition cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-7 space-y-7 flex-1 overflow-y-auto">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 shrink-0">
          {[
            { id: "ledgers", label: "Ledgers", icon: Compass, color: "text-warning" },
            { id: "events", label: "Gold Rush", icon: Coins, color: "text-[#4ee2ff]" },
            { id: "cooking", label: "Cooking Timer", icon: Flame, color: "text-danger" },
            { id: "sync", label: "Syncing", icon: Sparkles, color: "text-success" },
            
          ].map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`min-h-[48px] py-2 px-3 rounded-sm border text-base font-mono uppercase font-bold tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer ${
                  isSelected
                    ? "bg-[var(--bg-card)] border-[var(--accent)] text-white shadow-md shadow-[var(--accent)]/5"
                    : "bg-[var(--bg-dark)]/40 border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--border-hover)]"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${tab.color}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-6">

          {activeTab === "ledgers" && (
            <div className="space-y-6">
              <div className="space-y-2">
                <h4 className="text-lg font-bold text-[var(--text-main)] font-mono uppercase">
                  Trading Company Ledger Boundaries
                </h4>
                <p className="text-base text-[var(--text-muted)] leading-relaxed">
                  The trading companies run monthly Emissary Ledgers to reward high-performing pirates who sail under their respective Emissary Flags. By performing tasks, collecting loot, and completing voyages for a specific company while representing them as an Emissary, you accumulate Emissary Value. This value determines your tier placement. At the end of each calendar month, the ledger resets, and players are awarded exclusive company-themed cosmetics, titles, and high-value rewards based on their final standings. This section provides a countdown and visual warnings to help you secure your desired tier before the final monthly calculations are locked in.
                </p>
              </div>

              <div className="bg-[var(--bg-card)] p-5 rounded-sm border border-[var(--border)] space-y-4 relative mt-4">
                <div className="absolute top-0 right-0 bg-warning-10 text-warning px-2 py-1 rounded-bl-sm text-sm sm:text-base font-mono font-bold uppercase tracking-widest border-b border-l border-warning-20">
                  Simulator
                </div>
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-2 pt-2">
                  <span className="text-base font-mono font-bold text-warning uppercase tracking-widest">
                    Interactive Preview Simulator
                  </span>
                  <span className="text-base text-[var(--text-muted)]/70 font-mono">
                    Drag the slider below to test border behaviors!
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="flex justify-between text-base font-mono items-center">
                    <span className="text-[var(--text-muted)]">Simulated Time Before Reset:</span>
                    <span className="text-white font-bold">
                      {simDaysRemaining < 1 
                        ? `${simHoursLeft} Hours Left` 
                        : `${simDaysRemaining.toFixed(1)} Days Left`}
                    </span>
                  </div>
                  <div className="relative w-full h-2 flex items-center">
                    <div className="absolute left-0 right-0 h-1 bg-[var(--border)] rounded-full"></div>
                    <div className="absolute left-0 h-1 bg-[var(--accent)] rounded-full" style={{ width: `${(simDaysRemaining / 15) * 100}%` }}></div>
                    <input
                      type="range"
                      min="0"
                      max="15"
                      step="0.1"
                      value={simDaysRemaining}
                      onChange={(e) => setSimDaysRemaining(parseFloat(e.target.value))}
                      className="w-full h-4 opacity-0 cursor-pointer absolute inset-0 z-10"
                      title="Adjust Simulated Time Remaining"
                    />
                    <div 
                      className="absolute w-4 h-4 bg-[var(--accent)] rounded-full shadow-[0_0_8px_rgba(212,175,55,0.8)] pointer-events-none transform -translate-x-1/2 flex items-center justify-center"
                      style={{ left: `${(simDaysRemaining / 15) * 100}%` }}
                    >
                      <div className="w-1.5 h-1.5 bg-[var(--bg-dark)] rounded-full"></div>
                    </div>
                  </div>
                  
                  <div className="relative h-4 text-base font-mono text-[var(--text-muted)]/70">
                    <span className="absolute left-0">0 Days</span>
                    <span className="absolute -translate-x-1/2 text-warning font-bold" style={{ left: "46.67%" }}>
                      ▲ 7 Days (1 Week)
                    </span>
                    <span className="absolute right-0">15 Days</span>
                  </div>
                </div>

                <div className="pt-2">
                  <span className="text-base text-[var(--text-muted)]/70 uppercase font-mono block mb-1.5 text-center">
                    Component Visual Status:
                  </span>
                  <div className={`bg-[var(--bg-app)] border rounded-sm p-4 transition-all duration-300 max-w-md mx-auto ${
                    simIsWeekAway 
                      ? "border-[var(--accent)]/60 shadow-[0_0_20px_rgba(212,175,55,0.18)]" 
                      : "border-[var(--border)]"
                  }`}>
                    <div className="flex justify-between items-center border-b border-[var(--border)] pb-2 mb-3">
                      <div className="flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5 text-[var(--accent)]" />
                        <span className="text-base font-mono font-bold text-[var(--text-main)] uppercase">
                          Trading Companies
                        </span>
                      </div>

                      <span className={`text-base font-mono uppercase tracking-wider font-bold ${
                        simIsLessAndDay 
                          ? "text-danger drop-shadow-[0_0_4px_rgba(239,68,68,0.5)] animate-pulse font-extrabold" 
                          : "text-[var(--text-muted)]"
                      }`}>
                        {simIsLessAndDay 
                          ? (simDaysRemaining < 1 ? `RESET IN ${simHoursLeft}H` : `RESET IN ${Math.ceil(simDaysRemaining)} DAYS`)
                          : `RESET IN ${Math.ceil(simDaysRemaining)} DAYS`}
                      </span>
                    </div>

                    <p className="text-base text-[var(--text-muted)] font-mono uppercase">
                      Current Border Nuance:
                    </p>
                    <div className="mt-2 text-base font-mono space-y-1 text-[var(--text-main)]/90">
                      {simIsLessAndDay ? (
                        <div className="flex items-center gap-1.5 text-danger">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Ledger resets in under 3 days! Countdown text is RED and pulsing. Border glows gold.</span>
                        </div>
                      ) : simIsWeekAway ? (
                        <div className="flex items-center gap-1.5 text-warning">
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
                          <span>Ledger resets in less than a week! Border is styled with an active yellow/gold outer glow.</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
                          <span>Normal operations. Standard slate borders because reset is more than 7 days away.</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-[var(--bg-card)] p-4 rounded-sm border border-[var(--border)] space-y-2">
                  <div className="text-base font-bold text-[var(--text-main)] font-mono uppercase flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-slate-500"></span>
                    Standard Borders (&gt; 7 Days)
                  </div>
                  <p className="text-base text-[var(--text-muted)] leading-relaxed">
                    When monthly resets are more than a week away, the Trading Company board sits passively on your dashboard with neutral borders to keep your workspace clean and low-contrast.
                  </p>
                </div>

                <div className="bg-[var(--bg-card)] p-4 rounded-sm border border-[var(--border)] space-y-2">
                  <div className="text-base font-bold text-[var(--accent)] font-mono uppercase flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[var(--accent)]"></span>
                    Ledger Border Glows (&lt; 7 Days)
                  </div>
                  <p className="text-base text-[var(--text-muted)] leading-relaxed">
                    Once the countdown hits 7 days, a high-contrast glowing golden border flares to alert you that it is time to secure your tier rewards.
                  </p>
                </div>

                <div className="bg-[var(--bg-card)] p-4 rounded-sm border border-[var(--border)] space-y-2">
                  <div className="text-base font-bold text-danger font-mono uppercase flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-red-500"></span>
                    Ledger Text Turns Red (&lt; 3 Days)
                  </div>
                  <p className="text-base text-[var(--text-muted)] leading-relaxed">
                    When the countdown falls under 3 days, the ledger text turns bright red and pulses to alert you that the reset is imminent.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === "events" && (
            <div className="space-y-6">
              <div className="space-y-2">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-lg font-bold text-[var(--text-main)] font-mono uppercase">
                      Gold Rush Hours
                    </h4>
                    <p className="text-base text-[var(--text-muted)] leading-relaxed">
                      Sea of Thieves runs twice-daily "Gold Rush" periods where gold multipliers are active.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 bg-[var(--bg-card)] border border-[var(--border)] px-3 py-1.5 rounded-sm self-start md:self-auto">
                    <span className="text-base font-mono font-bold text-[#4ee2ff] uppercase tracking-wider">
                      Timezone:
                    </span>
                    <select
                      value={goldRushTimezone}
                      onChange={(e) => onSetGoldRushTimezone(e.target.value)}
                      className="bg-[var(--bg-app)] text-base font-mono text-[var(--text-main)] border border-[var(--border)] px-2 py-0.5 rounded-sm focus:outline-none focus:border-[var(--accent)] cursor-pointer"
                    >
                      {TIMEZONE_OPTIONS.map((opt) => (
                        <option className="bg-[var(--bg-dark)] text-[var(--text-main)]" key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="bg-[var(--bg-card)] p-4 rounded-sm border border-[var(--border)] space-y-3">
                <div className="flex items-center gap-1.5 text-warning font-mono text-base font-bold uppercase">
                  <Coins className="w-4 h-4 text-yellow-500" />
                  Gold Rush Multiplication Hour
                </div>
                <p className="text-base text-[var(--text-muted)] leading-relaxed">
                  Gold Rush is defined globally by Sea of Thieves at <strong className="text-white">17:00 - 18:00 UTC</strong> and <strong className="text-white">01:00 - 02:00 UTC</strong>. Under your current timezone setting, this corresponds to:
                  <div className="mt-2 text-lg font-extrabold text-[var(--accent)] font-mono flex flex-wrap gap-2 items-center bg-black/30 p-2 rounded-sm border border-[var(--border)]">
                    <span>{formatUtcTimeForTimezone(17, 0, goldRushTimezone)}</span>
                    <span className="text-[var(--text-muted)]/50 text-base">AND</span>
                    <span>{formatUtcTimeForTimezone(1, 0, goldRushTimezone)}</span>
                  </div>
                </p>
                <div className="p-2.5 bg-black/40 rounded-sm border border-[var(--border)] text-base text-amber-200/90 font-mono leading-normal">
                  <strong>Real-time Ticker:</strong> The app keeps a real-time countdown ticking. When a Gold Rush hour is matching, the widget lights up instantly with a golden glow!
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-base text-[var(--text-muted)]/70 uppercase font-mono block">
                  Visual Simulation (Side-by-Side Statuses):
                </span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  
                  <div className="bg-[var(--bg-app)] border border-[var(--border)] rounded-sm p-4 flex flex-col justify-between min-h-[140px]">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-1.5">
                        <div className="p-1 bg-[var(--bg-card)] text-[var(--text-muted)]/70 rounded-sm">
                          <Clock className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <h5 className="text-base font-bold font-mono text-[var(--text-main)]/90 uppercase">GOLD RUSH</h5>
                          <p className="text-base text-[var(--text-muted)]/70 font-mono">TWICE DAILY Payout MULTIPLIER</p>
                        </div>
                      </div>
                      <span className="text-base font-mono text-[var(--text-muted)]/70 uppercase px-1.5 py-0.5 bg-[var(--bg-card)] border border-[var(--border)] rounded-sm">INACTIVE</span>
                    </div>
                    <div className="mt-4 text-base font-mono text-[var(--text-muted)]">
                      Next 1.5x gold boost window in:
                      <div className="text-base font-extrabold text-[#4ee2ff] mt-0.5">
                        3h 15m
                      </div>
                    </div>
                  </div>

                  <div className="bg-[var(--bg-app)] border border-amber-500/85 shadow-[0_0_15px_rgba(245,158,11,0.15)] rounded-sm p-4 flex flex-col justify-between min-h-[140px]">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-1.5">
                        <div className="p-1 bg-amber-500/20 text-[var(--accent)] rounded-sm">
                          <Clock className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <h5 className="text-base font-bold font-mono text-[var(--accent)] uppercase">GOLD RUSH</h5>
                          <p className="text-base text-warning/70 font-mono">TWICE DAILY Payout MULTIPLIER</p>
                        </div>
                      </div>
                      <span className="text-base font-mono text-danger font-bold uppercase px-1.5 py-0.5 bg-red-950/40 border border-red-900/30 rounded-sm animate-pulse">ACTIVE NOW</span>
                    </div>
                    <div className="mt-4 space-y-1.5">
                      <div className="bg-warning-10 border border-warning-20 p-1.5 rounded-sm text-base font-mono text-amber-200">
                        <div className="flex justify-between font-bold text-[var(--accent)]">
                          <span>★ GOLDEN HOUR BOOSTER</span>
                          <span>1.5x VALUE</span>
                        </div>
                      </div>
                      
                      <div className="space-y-1">
                        <div className="flex justify-between text-base font-mono text-[var(--text-muted)]">
                          <span>SESSION CLOSES</span>
                          <span className="text-[var(--accent)] font-bold">
                            {simActiveMinutes}M {String(simActiveSeconds).padStart(2, "0")}S REMAINING
                          </span>
                        </div>
                        <div className="h-1 bg-black/60 rounded-sm overflow-hidden border border-[var(--border)]">
                          <div 
                            className="h-full bg-gradient-to-r from-amber-600 to-yellow-400" 
                            style={{ width: `${(simActiveMinutes / 60) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "cooking" && (
            <div className="space-y-6">
              <div className="space-y-2">
                <h4 className="text-lg font-bold text-[var(--text-main)] font-mono uppercase">
                  Cooking Timer
                </h4>
                <p className="text-base text-[var(--text-muted)] leading-relaxed">
                  Never burn another trophy fish. Cooking food to perfect doneness earns double health regeneration and premium faction value. Leaving it too long results in thick gray smoke and a burning ship deck.
                </p>
              </div>

              <div className="bg-[var(--bg-card)] p-5 rounded-sm border border-[var(--border)] space-y-4 relative mt-4">
                <div className="absolute top-0 right-0 bg-danger-10 text-danger px-2 py-1 rounded-bl-sm text-sm sm:text-base font-mono font-bold uppercase tracking-widest border-b border-l border-danger-20">
                  Alarms
                </div>
                <h5 className="text-base font-bold text-[var(--text-main)] font-mono uppercase pt-2">
                  Stove Timers &amp; Alarm Scaling
                </h5>
                <p className="text-base text-[var(--text-muted)] leading-normal">
                  The Galley Clock tracks custom food items with exact seconds precision:
                </p>
                
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <div className="bg-[var(--bg-dark)]/50 p-3 rounded-sm border border-[var(--border)] flex flex-col justify-between">
                    <div>
                      <span className="text-xl block mb-1">🍍</span>
                      <span className="text-base font-mono font-bold text-white block">Merfruit</span>
                    </div>
                    <span className="text-base text-warning font-mono block mt-1.5">Cook: 30s · Burn: 60s</span>
                  </div>

                  <div className="bg-[var(--bg-dark)]/50 p-3 rounded-sm border border-[var(--border)] flex flex-col justify-between">
                    <div>
                      <span className="text-xl block mb-1">🐟</span>
                      <span className="text-base font-mono font-bold text-white block">Regular Fish</span>
                    </div>
                    <span className="text-base text-warning font-mono block mt-1.5">Cook: 40s · Burn: 80s</span>
                  </div>
                  
                  <div className="bg-[var(--bg-dark)]/50 p-3 rounded-sm border border-[var(--border)] flex flex-col justify-between">
                    <div>
                      <span className="text-xl block mb-1">🥩</span>
                      <span className="text-base font-mono font-bold text-white block">Regular Meat</span>
                    </div>
                    <span className="text-base text-warning font-mono block mt-1.5">Cook: 60s · Burn: 120s</span>
                  </div>

                  <div className="bg-[var(--bg-dark)]/50 p-3 rounded-sm border border-[var(--border)] flex flex-col justify-between">
                    <div>
                      <span className="text-xl block mb-1">🏆</span>
                      <span className="text-base font-mono font-bold text-white block">Trophy Fish</span>
                    </div>
                    <span className="text-base text-[var(--accent)] font-mono block mt-1.5">Cook: 90s · Burn: 180s</span>
                  </div>

                  <div className="bg-[var(--bg-dark)]/50 p-3 rounded-sm border border-[var(--border)] flex flex-col justify-between">
                    <div>
                      <span className="text-xl block mb-1">🦑</span>
                      <span className="text-base font-mono font-bold text-white block">Beast Meat</span>
                    </div>
                    <span className="text-base text-warning font-mono block mt-1.5">Cook: 120s · Burn: 240s</span>
                  </div>

                  <div className="bg-[var(--bg-dark)]/50 p-3 rounded-sm border border-[var(--border)] flex flex-col justify-between">
                    <div>
                      <span className="text-xl block mb-1">🐛</span>
                      <span className="text-base font-mono font-bold text-white block">Bait / Grubs</span>
                    </div>
                    <span className="text-base text-warning font-mono block mt-1.5">Cook: 30s · Burn: 60s</span>
                  </div>
                </div>

                <div className="p-3 bg-black/30 rounded-sm border border-[var(--border)]/60 text-base font-mono space-y-2.5 text-[var(--text-main)]/90 leading-relaxed">
                  <div className="flex items-start">
                    <span className="text-success font-bold shrink-0 inline-block w-32">🍳 Cooked Point:</span>
                    <span className="flex-1">A double ding (pleasant bell) rings immediately upon reaching the Cooked point. The relative point is displayed visually on the slider!</span>
                  </div>
                  <div className="flex items-start">
                    <span className="text-warning font-bold shrink-0 inline-block w-32">⏰ Warning Beeps:</span>
                    <span className="flex-1">As the food approaches burnt, the beeper escalates dynamically: Beeps every 3 seconds initially, beeps every second in the final 15 seconds, and beeps rapidly twice a second in the final 5 seconds to command urgent galley response!</span>
                  </div>
                  <div className="flex items-start">
                    <span className="text-danger font-bold shrink-0 inline-block w-32">🔥 Burnt Point:</span>
                    <span className="flex-1">If you fail to retrieve the pan, it burns entirely, stops tracking, and plays a comic sliding "womp-womp" synthesiser fail tone.</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "sync" && (
            <div className="space-y-6">
              <div className="space-y-2">
                <h4 className="text-lg font-bold text-[var(--text-main)] font-mono uppercase">
                  Profile Synchronization &amp; Sandbox Care
                </h4>
                <p className="text-base text-[var(--text-muted)] leading-relaxed">
                  The companion is designed as a fully secure helper. Microsoft's Content Security Policy doesn't allow direct third-party data pulling, so we engineered an offline-first hybrid system.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-[var(--bg-card)] p-4 rounded-sm border border-[var(--border)] space-y-2 relative">
                  <div className="absolute top-0 right-0 bg-success-10 text-success px-2 py-1 rounded-bl-sm text-sm sm:text-base font-mono font-bold uppercase tracking-widest border-b border-l border-success-20">
                    Privacy
                  </div>
                  <div className="text-base font-bold text-success font-mono uppercase flex items-center gap-1.5 pt-2">
                    <ShieldCheck className="w-4 h-4 text-success" />
                    Secure Local Sandbox Mode
                  </div>
                  <p className="text-base text-[var(--text-muted)] leading-relaxed">
                    By default, your personal goals, log checklist, notebook, and timer records are kept 100% locally in your secure browser sandbox cache. No external servers or telemetry trackers are loaded, ensuring absolute lightweight reliability!
                  </p>
                </div>

                <div className="bg-[var(--bg-card)] p-4 rounded-sm border border-[var(--border)] space-y-2 relative">
                  <div className="absolute top-0 right-0 bg-[#4ee2ff]/10 text-[#4ee2ff] px-2 py-1 rounded-bl-sm text-sm sm:text-base font-mono font-bold uppercase tracking-widest border-b border-l border-[#4ee2ff]/20">
                    Manual Sync
                  </div>
                  <div className="text-base font-bold text-[#4ee2ff] font-mono uppercase flex items-center gap-1.5 pt-2">
                    <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                    Dynamic Bookmarklet Extractor
                  </div>
                  <p className="text-base text-[var(--text-muted)] leading-relaxed">
                    Click "Sync Setup" at the top of the header. Simply drag or copy the bookmarklet. Log into seaofthieves.com, click the bookmark, and paste the generated data. The applet will instantly synchronize your real level stats, gold balances, and locked commendation achievements!
                  </p>
                </div>
                <div className="bg-[var(--bg-card)] p-4 rounded-sm border border-[var(--border)] space-y-2 relative">
                  <div className="absolute top-0 right-0 bg-[var(--accent)]/10 text-[var(--accent)] px-2 py-1 rounded-bl-sm text-sm sm:text-base font-mono font-bold uppercase tracking-widest border-b border-l border-[var(--accent)]/20">
                    Local App Feature
                  </div>
                  <div className="text-base font-bold text-[var(--accent)] font-mono uppercase flex items-center gap-1.5 pt-2">
                    <Flame className="w-4 h-4 text-[var(--accent)]" />
                    Auto-Sync Headless Browser
                  </div>
                  <p className="text-base text-[var(--text-muted)] leading-relaxed">
                    If running locally on your computer, you can start a headless browser auto-sync from the Sync Setup screen. This runs completely in the background, syncing your Sea of Thieves session data every 5 minutes automatically.
                  </p>
                </div>
              </div>

              <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-sm p-4 mt-6">
                <h4 className="text-base font-bold text-[var(--text-main)] font-mono uppercase mb-2 flex items-center gap-2">
                  <Database className="w-4 h-4 text-warning" />
                  Global Data Cache
                </h4>
                <p className="text-base text-[var(--text-muted)] mb-4">
                  The application caches static data like global Calendar Events and SoTDB commendations to reduce server load. They automatically refresh periodically, but you can force an immediate re-cache below. This resets their age to 0 days. Check the server terminal/logs for status.
                </p>
                <button
                  onClick={async (e) => {
                    const btn = e.currentTarget;
                    const originalText = btn.innerHTML;
                    btn.innerHTML = "Forcing Re-cache...";
                    btn.disabled = true;
                    try {
                      await fetch("/api/admin/force-recache", { method: "POST" });
                      btn.innerHTML = "✓ Re-cache Triggered";
                      setTimeout(() => {
                        btn.innerHTML = originalText;
                        btn.disabled = false;
                      }, 2000);
                    } catch (err) {
                      btn.innerHTML = "X Failed";
                      setTimeout(() => {
                        btn.innerHTML = originalText;
                        btn.disabled = false;
                      }, 2000);
                    }
                  }}
                  className="bg-[var(--bg-dark)] hover:bg-[var(--border)] border border-[var(--border-hover)] text-[var(--text-main)] px-4 py-2 font-mono uppercase tracking-wider text-sm transition-colors rounded-sm shadow-sm"
                >
                  Force Re-cache Global Data
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="bg-[var(--bg-card)] p-3 rounded-sm border border-[var(--border)] shrink-0 text-center text-base text-[var(--text-muted)]/70 font-mono uppercase tracking-wider">
          ⚓ Created to aid brave pirates sailing the Sea of Thieves
        </div>
      </div>
    </div>
  </div>
  );
}
