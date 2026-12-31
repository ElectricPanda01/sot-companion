import { useResize } from "../hooks/useResize";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Flame, X, Volume2, VolumeX, RotateCcw, Play, Pause, Plus, Trash2 } from "lucide-react";
import { useClickOutside, useNow } from "../hooks/common";
import { playBeep, playDing, playWompWomp, unlockAudio } from "../utils/sound";

export interface FoodPreset {
  id: string;
  name: string;
  cookTime: number;
  burnTime: number;
  icon: string;
}

export const COOKING_PRESETS: FoodPreset[] = [
  { id: "merfruit", name: "Merfruit", cookTime: 30, burnTime: 60, icon: "🍍" },
  { id: "fish", name: "Regular Fish", cookTime: 40, burnTime: 80, icon: "🐟" },
  { id: "meat", name: "Regular Meat", cookTime: 60, burnTime: 120, icon: "🥩" },
  { id: "trophy", name: "Trophy Fish", cookTime: 90, burnTime: 180, icon: "🏆" },
  { id: "beast", name: "Beast Meat", cookTime: 120, burnTime: 240, icon: "🦑" },
  { id: "bait", name: "Bait / Grubs", cookTime: 30, burnTime: 60, icon: "🐛" },
];
const PRESETS_BY_ID = new Map(COOKING_PRESETS.map((p) => [p.id, p]));
const presetFor = (id: string) => PRESETS_BY_ID.get(id) || COOKING_PRESETS[1];

/**
 * Timing is derived from timestamps (startedAt + accumulated time), not by counting interval
 * ticks, so the timer stays accurate when the tab is in the background and the browser throttles
 * timers — which is exactly when players are alt-tabbed into the game.
 */
interface PanState {
  id: string;
  name: string;
  presetId: string;
  status: "idle" | "cooking" | "paused" | "burnt";
  accumulatedMs: number;
  startedAt: number | null;
}

const elapsedSeconds = (pan: PanState, now: number) => Math.floor((pan.accumulatedMs + (pan.startedAt ? now - pan.startedAt : 0)) / 1000);

const newPan = (n: number): PanState => ({ id: `pan_${Date.now()}_${n}`, name: `Burner ${n}`, presetId: "fish", status: "idle", accumulatedMs: 0, startedAt: null });

const formatTimerText = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

export default function CookingTracker() {
  const { size, startResize } = useResize("cooking_widget_size", typeof window !== "undefined" ? (window.innerWidth < 640 ? window.innerWidth * 0.75 : window.innerWidth * 0.45) : 448);

  const [isMinimized, setIsMinimized] = useState(true);
  const [pans, setPans] = useState<PanState[]>(() => [newPan(1)]);
  const [isMuted, setIsMuted] = useState(false);
  const widgetRef = useRef<HTMLDivElement>(null);
  /** Last alert second played per pan, so each beep plays exactly once. */
  const alerted = useRef(new Map<string, { second: number; cooked: boolean; burnt: boolean }>());

  useClickOutside(widgetRef, () => setIsMinimized(true), !isMinimized);

  const anyCooking = pans.some((p) => p.status === "cooking");
  const nowDate = useNow(250, anyCooking);
  const now = anyCooking ? nowDate.getTime() : Date.now();

  // Alerts and burn detection run in an effect (never inside a state updater).
  useEffect(() => {
    if (!anyCooking) return;
    const t = Date.now();
    const burnt: string[] = [];
    for (const pan of pans) {
      if (pan.status !== "cooking") continue;
      const preset = presetFor(pan.presetId);
      const sec = elapsedSeconds(pan, t);
      const mark = alerted.current.get(pan.id) || { second: -1, cooked: false, burnt: false };
      if (sec === mark.second) continue;
      mark.second = sec;

      if (sec >= preset.burnTime) {
        burnt.push(pan.id);
        if (!mark.burnt && !isMuted) playWompWomp();
        mark.burnt = true;
      } else if (sec >= preset.cookTime) {
        if (!mark.cooked) {
          if (!isMuted) playDing();
          mark.cooked = true;
        } else if (!isMuted) {
          const timeLeft = preset.burnTime - sec;
          if (timeLeft > 15) {
            if (timeLeft % 3 === 0) playBeep();
          } else if (timeLeft > 5) playBeep();
          else playBeep(2);
        }
      }
      alerted.current.set(pan.id, mark);
    }
    if (burnt.length > 0) {
      setPans((prev) =>
        prev.map((p) => (burnt.includes(p.id) && p.status === "cooking" ? { ...p, status: "burnt", accumulatedMs: presetFor(p.presetId).burnTime * 1000, startedAt: null } : p)),
      );
    }
  }, [nowDate, pans, anyCooking, isMuted]);

  const resetAlerts = (id: string) => alerted.current.delete(id);

  const handleStartPause = (id: string) => {
    unlockAudio();
    const t = Date.now();
    setPans((prev) =>
      prev.map((pan) => {
        if (pan.id !== id || pan.status === "burnt") return pan;
        if (pan.status === "cooking") return { ...pan, status: "paused", accumulatedMs: pan.accumulatedMs + (pan.startedAt ? t - pan.startedAt : 0), startedAt: null };
        return { ...pan, status: "cooking", startedAt: t };
      }),
    );
  };

  const handleReset = (id: string) => {
    resetAlerts(id);
    setPans((prev) => prev.map((pan) => (pan.id === id ? { ...pan, status: "idle", accumulatedMs: 0, startedAt: null } : pan)));
  };

  const handlePresetChange = (panId: string, presetId: string) => {
    unlockAudio();
    resetAlerts(panId);
    setPans((prev) => prev.map((pan) => (pan.id === panId ? { ...pan, presetId, status: "cooking", accumulatedMs: 0, startedAt: Date.now() } : pan)));
  };

  const addPan = () =>
    setPans((prev) => {
      if (prev.length >= 4) return prev;
      const used = new Set(prev.map((p) => p.name));
      let n = 1;
      while (used.has(`Burner ${n}`)) n++;
      return [...prev, newPan(n)];
    });

  const removePan = (id: string) => {
    resetAlerts(id);
    setPans((prev) => (prev.length <= 1 ? prev : prev.filter((pan) => pan.id !== id)));
  };

  return (
    <AnimatePresence mode="wait">
      {isMinimized ? (
        <motion.button
          key="cooking-tracker-minimized"
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.8, opacity: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          onClick={() => setIsMinimized(false)}
          className="pointer-events-auto relative z-40 w-12 h-12 rounded-full shadow-2xl border flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-95 group cursor-pointer shadow-[0_10px_40px_rgba(0,0,0,1)] bg-[var(--bg-dark)] text-[var(--accent)] border-2 border-[var(--accent)]/80 hover:border-[var(--accent)]"
          title="Open Cooking Timer"
          aria-label="Open Cooking Timer"
        >
          <div className="relative">
            <Flame className="w-5 h-5 text-[var(--accent)] group-hover:animate-pulse" />
            {pans.some(p => p.status === "cooking" || p.status === "burnt") && (
              <span className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-red-500 rounded-full border border-[var(--bg-dark)] flex items-center justify-center text-base text-white font-extrabold animate-bounce">
                !
              </span>
            )}
          </div>
        </motion.button>
      ) : (
        <motion.div ref={widgetRef}
          key="cooking-tracker-expanded"
          initial={{ y: 20, scale: 0.95, opacity: 0 }}
          animate={{ y: 0, scale: 1, opacity: 1 }}
          exit={{ y: 20, scale: 0.95, opacity: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          style={{ width: size.width, height: size.height > 0 ? size.height : "auto", minHeight: 200, minWidth: 220 }}
          className="pointer-events-auto relative z-40 bg-[var(--bg-app)] border border-[var(--border)] rounded-sm p-4 shadow-2xl overflow-hidden flex flex-col"
        >
          
          <div
            onMouseDown={(e) => startResize(e, "left")}
            className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-[var(--accent)]/50 z-50 transition-colors"
          />
          
          <div className="flex items-start justify-between gap-3 mb-2">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-amber-500/20 text-[var(--accent)] rounded-sm">
                <Flame className="w-3.5 h-3.5 animate-pulse" />
              </div>
              <div>
                <h4 className="text-base font-bold tracking-wider font-mono text-[var(--text-main)] uppercase">
                  Cooking Timer
                </h4>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button 
                onClick={() => setIsMuted(!isMuted)}
                className="p-1.5 bg-[var(--bg-card)] hover:bg-[#1a2333] text-[var(--text-muted)] hover:text-white border border-[var(--border)] hover:border-[var(--border-hover)] rounded-sm transition cursor-pointer"
                title={isMuted ? "Unmute alerts" : "Mute alerts"}
                aria-label={isMuted ? "Unmute alerts" : "Mute alerts"}
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button 
                onClick={() => setIsMinimized(true)}
                className="p-1.5 bg-[var(--bg-card)] hover:bg-danger/20 text-[var(--text-muted)] hover:text-danger border border-[var(--border)] hover:border-danger/30 rounded-sm transition cursor-pointer"
                title="Minimize tracker"
                aria-label="Minimize cooking timer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          
      <div className="space-y-4 flex-1 overflow-y-auto min-h-0 pr-1">
        {pans.map((pan) => {
          const preset = presetFor(pan.presetId);
          const elapsed = Math.min(elapsedSeconds(pan, now), preset.burnTime);

          const isBurnt = elapsed >= preset.burnTime;
          const isCooked = elapsed >= preset.cookTime && !isBurnt;

          const progressPercent = Math.min(100, (elapsed / preset.burnTime) * 100);

          const cookedPointPercent = (preset.cookTime / preset.burnTime) * 100;

          let progressColor = "bg-amber-500";
          let stageLabel = "RAW";
          let alertFlash = "";

          if (isBurnt) {
            progressColor = "bg-red-600";
            stageLabel = "🔥 BURNT!";
            alertFlash = "border-red-500/50 shadow-red-500/10 animate-pulse";
          } else if (isCooked) {
            progressColor = "bg-emerald-500";
            stageLabel = "🍳 PERFECT COOK";

            const timeLeft = preset.burnTime - elapsed;
            if (timeLeft <= 5) {
              alertFlash = "border-red-500/60 shadow-red-500/20 bg-red-950/20 animate-pulse";
            } else {
              alertFlash = "border-emerald-500/60 shadow-emerald-500/10 animate-pulse";
            }
          } else {
            progressColor = "bg-amber-500";
            stageLabel = "UNDERCOOKED";
          }

          return (
            <div 
              key={pan.id} 
              className={`bg-black/30 border border-[var(--border)] p-3 rounded-sm flex flex-col gap-2 transition-all ${alertFlash}`}
            >
              
              <div className="flex items-center justify-between">
                <span className="text-lg font-mono font-bold text-[var(--text-main)]/90">
                  {pan.name}
                </span>
                
                {pans.length > 1 && (
                  <button 
                    onClick={() => removePan(pan.id)}
                    className="text-[var(--text-muted)]/50 hover:text-danger p-0.5 transition cursor-pointer"
                    title="Remove stove burner"
                    aria-label={`Remove ${pan.name}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1">
                {COOKING_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handlePresetChange(pan.id, p.id)}
                    disabled={pan.status === "cooking"}
                    className={`text-base py-1 border rounded-sm transition flex flex-col items-center justify-center font-mono ${
                      pan.presetId === p.id
                        ? "bg-[var(--bg-card)] border-amber-500 text-warning font-bold"
                        : "bg-transparent border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--border)]"
                    } disabled:opacity-50`}
                    title={`${p.name}: Cook ${p.cookTime}s, Burn ${p.burnTime}s`}
                  >
                    <span className="text-lg mb-0.5">{p.icon}</span>
                    <span className="scale-[0.85] leading-none whitespace-nowrap">{p.name}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between mt-1">
                <div className="flex flex-col">
                  <span className="text-xl font-mono font-bold text-[var(--text-main)] flex items-center gap-1">
                    {formatTimerText(elapsed)}
                    <span className="text-lg text-[var(--text-muted)]/70 font-normal">
                      / {formatTimerText(preset.burnTime)}
                    </span>
                  </span>
                  <span className={`text-base font-mono font-bold uppercase ${
                    isBurnt ? "text-danger animate-pulse" : isCooked ? "text-success" : "text-warning"
                  }`}>
                    {stageLabel}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleStartPause(pan.id)}
                    className={`px-2 py-1.5 rounded-sm border font-mono text-base font-bold uppercase transition cursor-pointer flex items-center gap-1 ${
                      pan.status === "cooking"
                        ? "bg-amber-950/20 text-warning border-amber-900/30 hover:border-amber-500/50"
                        : "bg-emerald-950/20 text-success border-emerald-900/30 hover:border-emerald-500/50"
                    }`}
                  >
                    {pan.status === "cooking" ? (
                      <>
                        <Pause className="w-2.5 h-2.5" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-2.5 h-2.5" />
                        <span>Start</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => handleReset(pan.id)}
                    className="p-1.5 bg-[var(--bg-card)] hover:bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-white border border-[var(--border)] hover:border-[var(--border-hover)] rounded-sm transition cursor-pointer"
                    title="Reset burner timer"
                    aria-label={`Reset ${pan.name}`}
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 mt-1">
                <div className="h-2 bg-black/60 rounded-sm border border-[var(--border)] relative flex items-center">

                  <div 
                    className={`h-full ${progressColor} transition-all duration-1000 rounded-l-sm`} 
                    style={{ width: `${progressPercent}%` }}
                  />

                  <div 
                    className="absolute top-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
                    style={{ left: `${cookedPointPercent}%` }}
                  >
                    
                    <div className="h-3 w-[2px] bg-emerald-400 shadow-[0_0_4px_rgba(16,185,129,0.8)] z-10" />
                  </div>

                  <div className="absolute right-0 h-3 w-[2px] bg-red-500 shadow-[0_0_4px_rgba(239,68,68,0.8)] z-10 pointer-events-none" />
                </div>

                <div className="relative h-3 text-base font-mono text-[var(--text-muted)]/70 uppercase tracking-tighter">
                  <span className="absolute left-0">Raw</span>
                  <span 
                    className="absolute -translate-x-1/2 text-success font-extrabold"
                    style={{ left: `${cookedPointPercent}%` }}
                  >
                    🍳Cooked ({preset.cookTime}s)
                  </span>
                  <span className="absolute right-0 text-danger font-extrabold">
                    🔥Burnt ({preset.burnTime}s)
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {pans.length < 4 && (
        <button
          onClick={addPan}
          className="mt-3 w-full bg-[var(--bg-card)] hover:bg-[#1a2333] border border-[var(--border)] hover:border-[var(--border-hover)] rounded-sm py-2 text-base font-mono font-bold uppercase tracking-wider text-[var(--text-main)]/90 hover:text-white transition cursor-pointer flex items-center justify-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Burner</span>
        </button>
      )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
