import { useResize } from "../hooks/useResize";
import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Timer, 
  Play, 
  Pause, 
  RotateCcw, 
  Users, 
  Plus, 
  Search, 
  BookOpen, 
  Clock, 
  Trash2, 
  X,
  ChevronDown
} from "lucide-react";
import { EventLog } from "../types";

const SOT_EVENTS_LIST = [

  "Fort of Fortune",
  "Fort of the Damned",
  "Legend of the Veil",
  "Ashen Winds",
  "Skeleton Fleet",
  "Ghost Fleet (Flameheart)",
  "Skeleton Fort",
  "Kraken",
  "Megalodon",

  "Ancient Terror (Yellow)",
  "Shrouded Ghost (White)",
  "Shadowhanger (Blue)",
  "Crested Queen (Purple)",
  "The Hungering One (Blue-Green)",

  "Ancient Skeleton",
  "Box of Wondrous Secrets",
  "Emergent Skeleton Captain",
  "Emergent Megalodon",
  "Emergent Kraken",
  "Shipwreck Exploration",
  "Skeleton Sloop / Galleon",

  "Other..."
];

const formatTime = (totalSeconds: number) => {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [
    hrs > 0 ? String(hrs).padStart(2, "0") : null,
    String(mins).padStart(2, "0"),
    String(secs).padStart(2, "0")
  ].filter(Boolean).join(":");
};

interface EventStopwatchProps {
  isOpen: boolean;
  onClose: () => void;
  eventLogs: EventLog[];
  onSaveLog: (log: EventLog) => void;
  onDeleteLog: (id: string) => void;
}

export default function EventStopwatch({ 
  isOpen, 
  onClose, 
  eventLogs, 
  onSaveLog, 
  onDeleteLog 
}: EventStopwatchProps) {
  const { size, startResize } = useResize("stopwatch_widget_size", 800);

  const [stopwatchTime, setStopwatchTime] = useState(0);
  const [isStopwatchRunning, setIsStopwatchRunning] = useState(false);
  const [selectedEventTag, setSelectedEventTag] = useState("Fort of Fortune");
  const [customEventName, setCustomEventName] = useState("");
  const [crewSize, setCrewSize] = useState(2);
  const [stopwatchNotes, setStopwatchNotes] = useState("");
  const [searchLogText, setSearchLogText] = useState("");

  const stopwatchIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isStopwatchRunning) {
      stopwatchIntervalRef.current = setInterval(() => {
        setStopwatchTime((prev) => prev + 1);
      }, 1000);
    } else {
      if (stopwatchIntervalRef.current) {
        clearInterval(stopwatchIntervalRef.current);
      }
    }
    return () => {
      if (stopwatchIntervalRef.current) {
        clearInterval(stopwatchIntervalRef.current);
      }
    };
  }, [isStopwatchRunning]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      if (
        document.activeElement?.tagName === "INPUT" || 
        document.activeElement?.tagName === "TEXTAREA" || 
        document.activeElement?.tagName === "SELECT"
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setIsStopwatchRunning((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const handleSaveEventLog = () => {
    const finalEventName = selectedEventTag === "Other..." && customEventName.trim()
      ? customEventName.trim()
      : selectedEventTag;

    const newLog: EventLog = {
      id: "log_" + Date.now(),
      eventName: finalEventName,
      crewSize: crewSize,
      durationSeconds: stopwatchTime,
      notes: stopwatchNotes.trim(),
      timestamp: new Date().toISOString()
    };

    onSaveLog(newLog);

    setStopwatchTime(0);
    setIsStopwatchRunning(false);
    setStopwatchNotes("");
    setCustomEventName("");
  };

  const getCrewTypeDescription = (size: number) => {
    switch (size) {
      case 1: return "Solo Sloop";
      case 2: return "Duo Sloop";
      case 3: return "Brigantine";
      case 4: return "Galleon";
      default: return `${size} Pirates`;
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[70] overflow-hidden">
          
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm cursor-pointer"
          />

          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 26, stiffness: 220 }}
            style={{ width: size.width, maxWidth: "100vw" }}
            className="absolute inset-y-0 right-0 bg-gradient-to-b from-[var(--bg-app)] to-[var(--bg-dark)] border-l border-[var(--border)] shadow-2xl p-6 overflow-hidden flex flex-col text-[var(--text-main)] h-full"
          >
            
            <div
              onMouseDown={(e) => startResize(e, "left")}
              className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-[var(--accent)]/50 z-50 transition-colors"
            />
            
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-4 mb-5 shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-[var(--accent)]/10 rounded-sm text-[var(--accent)]">
                  <Timer className="w-5 h-5 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-lg font-bold tracking-wider font-mono text-[var(--text-main)] uppercase">
                    Event Stopwatch Tracker
                  </h3>
                  <p className="text-base text-[var(--text-muted)] font-mono uppercase tracking-tight">
                    Log speed runs, emergent encounters & world events
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-[var(--text-muted)]/70 hover:text-[var(--text-main)]/90 p-1.5 rounded-full transition cursor-pointer hover:bg-[var(--bg-card)]"
                title="Close Tracker"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 mb-5 shrink-0">
              
              <div className="md:col-span-5 flex flex-col justify-between bg-black/35 border border-[var(--border)] rounded-sm p-3 min-h-[180px]">
                
                <div className="w-full flex items-center justify-between border-b border-[var(--border)]/60 pb-1.5 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${isStopwatchRunning ? "bg-emerald-400 animate-pulse" : "bg-amber-500"}`}></span>
                    <span className="text-base font-mono text-[var(--text-muted)]/70 uppercase tracking-widest">
                      {isStopwatchRunning ? "Clock Active" : "Clock Paused"}
                    </span>
                  </div>
                </div>

                <div className="flex-1 flex flex-col items-center justify-center py-4">
                  
                  <div className="font-mono text-4xl md:text-5xl font-extrabold text-[var(--accent)] tracking-widest tabular-nums mb-1 select-none drop-shadow-[0_0_12px_rgba(212,175,55,0.15)]">
                    {formatTime(stopwatchTime)}
                  </div>

                  <span className="text-base font-mono text-[var(--text-muted)]/70 uppercase tracking-tight">
                    Tip: Press <kbd className="bg-[var(--bg-card)]/80 px-1 py-0.5 rounded border border-[var(--border)] text-base text-[var(--text-main)]/90">Spacebar</kbd>
                  </span>
                </div>

                <div className="flex gap-2 w-full shrink-0">
                  {isStopwatchRunning ? (
                    <button
                      onClick={() => setIsStopwatchRunning(false)}
                      className="flex-1 py-1.5 px-3 bg-amber-600 hover:bg-amber-500 text-black rounded-sm font-mono font-bold text-base flex items-center justify-center gap-1 uppercase transition cursor-pointer shadow-md active:scale-95"
                    >
                      <Pause className="w-3 h-3" />
                      Pause
                    </button>
                  ) : (
                    <button
                      onClick={() => setIsStopwatchRunning(true)}
                      className="flex-1 py-1.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-black rounded-sm font-mono font-bold text-base flex items-center justify-center gap-1 uppercase transition cursor-pointer shadow-md shadow-emerald-950/20 active:scale-95"
                    >
                      <Play className="w-3 h-3" />
                      Start
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setIsStopwatchRunning(false);
                      setStopwatchTime(0);
                    }}
                    className="flex-1 py-1.5 px-3 bg-[var(--bg-card)] hover:bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-main)] border border-[var(--border)] rounded-sm font-mono font-medium text-base flex items-center justify-center gap-1 uppercase transition cursor-pointer active:scale-95"
                    title="Reset timer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                </div>
              </div>

              <div className="md:col-span-7 bg-[var(--bg-card)]/40 border border-[var(--border)]/60 rounded-sm p-3 space-y-3 flex flex-col justify-between">
                
                <div className="space-y-1">
                  <label className="block text-base font-mono text-[var(--text-muted)] uppercase tracking-tight">
                    Select Event Type
                  </label>
                  <div className="relative">
                    <select
                      value={selectedEventTag}
                      onChange={(e) => setSelectedEventTag(e.target.value)}
                      className="w-full bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm p-1.5 text-base text-[var(--text-main)] font-mono uppercase tracking-tight focus:border-[var(--accent)] focus:outline-none cursor-pointer appearance-none"
                    >
                      {SOT_EVENTS_LIST.map((evt) => (
                        <option className="bg-[var(--bg-dark)] text-[var(--text-main)]" key={evt} value={evt}>
                          {evt}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-2 top-2 w-3 h-3 text-[var(--text-muted)]/70 pointer-events-none" />
                  </div>
                </div>

                {selectedEventTag === "Other..." && (
                  <div className="space-y-1">
                    <label className="block text-base font-mono text-[var(--text-muted)] uppercase tracking-tight">
                      Custom Event Name
                    </label>
                    <input
                      type="text"
                      value={customEventName}
                      onChange={(e) => setCustomEventName(e.target.value)}
                      placeholder="e.g. Athena speedrun, PvP steal..."
                      className="w-full bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm p-1.5 text-base text-[var(--text-main)] focus:border-[var(--accent)] focus:outline-none font-mono"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block text-base font-mono text-[var(--text-muted)] uppercase tracking-tight mb-1">
                    Crew Class & Ship Size
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      { size: 1, label: "Solo Sloop", short: "Solo" },
                      { size: 2, label: "Duo Sloop", short: "Duo" },
                      { size: 3, label: "Brigantine", short: "Brig" },
                      { size: 4, label: "Galleon", short: "Gal" }
                    ].map((ship) => (
                      <button
                        key={ship.size}
                        type="button"
                        onClick={() => setCrewSize(ship.size)}
                        className={`py-1 px-1 rounded-sm text-center transition cursor-pointer border flex flex-col items-center justify-center ${
                          crewSize === ship.size
                            ? "bg-[var(--accent)]/20 text-[var(--accent)] border-[var(--accent)]/60"
                            : "bg-black/20 text-[var(--text-muted)] border-[var(--border)] hover:border-[var(--border-hover)] hover:text-[var(--text-main)]"
                        }`}
                      >
                        <span className="text-base font-bold font-mono">{ship.short}</span>
                        <span className="text-base font-mono opacity-65 flex items-center gap-0.5">
                          <Users className="w-1.5 h-1.5" /> {ship.size}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-base font-mono text-[var(--text-muted)] uppercase tracking-tight">
                    Adventure Notes
                  </label>
                  <textarea
                    value={stopwatchNotes}
                    onChange={(e) => setStopwatchNotes(e.target.value)}
                    placeholder="Describe loot, PVP, meg type, etc."
                    rows={1}
                    className="w-full bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm p-1.5 text-base text-[var(--text-main)] focus:border-[var(--accent)] focus:outline-none resize-none font-mono"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSaveEventLog}
                  disabled={stopwatchTime === 0}
                  className={`w-full py-1.5 rounded-sm font-mono font-bold text-base uppercase flex items-center justify-center gap-1 tracking-wider transition-all duration-200 cursor-pointer ${
                    stopwatchTime > 0
                      ? "bg-gradient-to-r from-amber-600 to-yellow-500 hover:from-amber-500 hover:to-yellow-400 text-black shadow-lg shadow-amber-500/10 active:scale-[0.99]"
                      : "bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-muted)]/50 cursor-not-allowed"
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save Record Log
                </button>
              </div>
            </div>

            <div className="flex-1 flex flex-col min-h-[200px] overflow-hidden">
              <div className="flex items-center justify-between mb-3 shrink-0">
                <h4 className="text-base font-mono text-[var(--text-muted)] uppercase tracking-wider">
                  📜 Logged Records ({eventLogs.length})
                </h4>
                
                <div className="relative w-full max-w-[50%]">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]/70" />
                  <input
                    type="text"
                    value={searchLogText}
                    onChange={(e) => setSearchLogText(e.target.value)}
                    placeholder="Filter records..."
                    className="w-full bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm pl-7 pr-2 py-1 text-base text-[var(--text-main)]/90 focus:outline-none focus:border-[var(--accent)] font-mono"
                  />
                </div>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto pr-1.5">
                {eventLogs.filter(log => 
                  log.eventName.toLowerCase().includes(searchLogText.toLowerCase()) ||
                  (log.notes || "").toLowerCase().includes(searchLogText.toLowerCase())
                ).length === 0 ? (
                  <div className="border border-dashed border-[var(--border)]/85 rounded-sm flex flex-col items-center justify-center p-6 text-center text-[var(--text-muted)]/70">
                    <BookOpen className="w-6 h-6 text-[var(--text-muted)]/50 mb-1.5" />
                    <p className="text-base font-mono uppercase tracking-tight">No records documented yet</p>
                    <p className="text-base text-[var(--text-muted)]/50 max-w-xs mt-1">Start the stopwatch above and hit Save Record Log to build your crew's adventure speed run statistics.</p>
                  </div>
                ) : (
                  eventLogs.filter(log => 
                    log.eventName.toLowerCase().includes(searchLogText.toLowerCase()) ||
                    (log.notes || "").toLowerCase().includes(searchLogText.toLowerCase())
                  ).map((log) => (
                    <div key={log.id} className="bg-[#0b0f16] border border-[var(--border)] p-2.5 rounded-sm relative group hover:border-[var(--border-hover)] transition">
                      <button
                        onClick={() => onDeleteLog(log.id)}
                        className="absolute top-2 right-2 p-1 text-[var(--text-muted)]/50 hover:text-danger transition cursor-pointer hover:bg-[var(--bg-card)]"
                        title="Delete Record Log"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      <div className="space-y-1">
                        <div className="flex items-start gap-1.5 pr-6 flex-wrap">
                          <span className="text-base font-mono uppercase bg-amber-950/40 text-[var(--accent)] border border-[var(--accent)]/10 px-1.5 py-0.5 rounded-sm">
                            {log.eventName}
                          </span>
                          <span className="text-base font-mono text-[var(--text-muted)] bg-[var(--bg-card)] border border-[var(--border)] px-1.5 py-0.5 rounded-sm flex items-center gap-1">
                            <Users className="w-2.5 h-2.5 text-indigo-400" />
                            {getCrewTypeDescription(log.crewSize)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <Clock className="w-3 h-3 text-[#4ee2ff]" />
                          <span className="font-mono text-base font-extrabold text-[#4ee2ff] tracking-wider">
                            {formatTime(log.durationSeconds)}
                          </span>
                          <span className="text-base text-[var(--text-muted)]/70 font-mono uppercase ml-auto">
                            {new Date(log.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>

                        {log.notes && (
                          <p className="text-base text-[var(--text-main)]/90 bg-black/20 p-2 border border-[var(--border)]/40 rounded-sm mt-1.5 leading-normal italic font-mono">
                            "{log.notes}"
                          </p>
                        )}
                      </div>
                    </div>
                  ))
                )}

                <div className="pt-4 border-t border-[var(--border)]/60 bg-black/10 p-3 rounded-sm space-y-2 mt-4">
                  <div className="text-base font-mono text-[var(--text-muted)]">
                    <div className="space-y-1">
                      <p className="text-[var(--text-main)]/90 font-bold uppercase tracking-tight">⏱️ Timer Controls:</p>
                      <p>• Click <span className="text-[#4ee2ff]">Start</span> / <span className="text-warning">Pause</span> buttons.</p>
                      <p>• Or press <kbd className="bg-[var(--bg-card)] px-1 py-0.2 rounded border border-[var(--border-hover)] text-[var(--text-main)]">Spacebar</kbd> on your keyboard while drawer is open!</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
