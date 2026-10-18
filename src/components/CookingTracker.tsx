import { useResize } from "../hooks/useResize";
import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Flame, 
  X, 
  Volume2, 
  VolumeX, 
  RotateCcw, 
  Play, 
  Pause, 
  Plus, 
  Trash2, 
  Check, 
  AlertTriangle 
} from "lucide-react";

interface FoodPreset {
  id: string;
  name: string;
  cookTime: number;
  burnTime: number;
  icon: string;
}

const COOKING_PRESETS: FoodPreset[] = [
  { id: "merfruit", name: "Merfruit", cookTime: 30, burnTime: 60, icon: "🍍" },
  { id: "fish", name: "Regular Fish", cookTime: 40, burnTime: 80, icon: "🐟" },
  { id: "meat", name: "Regular Meat", cookTime: 60, burnTime: 120, icon: "🥩" },
  { id: "trophy", name: "Trophy Fish", cookTime: 90, burnTime: 180, icon: "🏆" },
  { id: "beast", name: "Beast Meat", cookTime: 120, burnTime: 240, icon: "🦑" },
  { id: "bait", name: "Bait / Grubs", cookTime: 30, burnTime: 60, icon: "🐛" }
];

interface PanState {
  id: string;
  name: string;
  presetId: string;
  elapsed: number;
  status: "idle" | "cooking" | "paused" | "burnt";
  hasAlertedCooked: boolean;
  hasAlertedBurnt: boolean;
}

export default function CookingTracker() {
  const getDefaultWidth = () => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 640 ? window.innerWidth * 0.75 : window.innerWidth * 0.45;
    }
    return 448;
  };
  const { size, startResize } = useResize("cooking_widget_size", getDefaultWidth());

  const [isMinimized, setIsMinimized] = useState(true);
  const [pans, setPans] = useState<PanState[]>([
    { id: "pan_1", name: "Burner 1", presetId: "fish", elapsed: 0, status: "idle", hasAlertedCooked: false, hasAlertedBurnt: false }
  ]);
  const [isMuted, setIsMuted] = useState(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const widgetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isMinimized) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (widgetRef.current && !widgetRef.current.contains(e.target as Node)) {
        setIsMinimized(true);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isMinimized]);

  const playAlertBeep = () => {
    if (isMuted) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = "sine";
      osc.frequency.setValueAtTime(1200, now);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(now);
      osc.stop(now + 0.1);
    } catch (e) {
      console.warn("Audio Context beep block:", e);
    }
  };

  const playWompWomp = () => {
    if (isMuted) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      const now = ctx.currentTime;

      const playSlide = (startFreq: number, endFreq: number, delay: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(startFreq * 1.5, now + delay);
        filter.frequency.exponentialRampToValueAtTime(endFreq * 1.2, now + delay + duration);

        osc.frequency.setValueAtTime(startFreq, now + delay);
        osc.frequency.linearRampToValueAtTime(endFreq, now + delay + duration);

        gain.gain.setValueAtTime(0.15, now + delay);
        gain.gain.linearRampToValueAtTime(0.12, now + delay + duration * 0.2);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + delay);
        osc.stop(now + delay + duration);
      };

      playSlide(220, 130, 0.0, 0.45);

      playSlide(185, 100, 0.5, 0.75);
    } catch (e) {
      console.warn("Audio Context womp-womp block:", e);
    }
  };

  const playPerfectDing = () => {
    if (isMuted) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      const now = ctx.currentTime;

      const playTone = (freq: number, start: number, duration: number, vol: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(vol, start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration);
      };

      playTone(987.77, now, 1.0, 0.25);
      playTone(1318.51, now, 0.8, 0.2);
      
      playTone(987.77, now + 0.15, 1.0, 0.25);
      playTone(1318.51, now + 0.15, 0.8, 0.2);
    } catch (e) {
      console.warn("Audio Context ding block:", e);
    }
  };

  useEffect(() => {
    const activeCooking = pans.some(p => p.status === "cooking");

    if (activeCooking) {
      timerRef.current = setInterval(() => {
        setPans((prevPans) => {
          let updated = false;
          const nextPans = prevPans.map((pan) => {
            if (pan.status !== "cooking") return pan;

            const preset = COOKING_PRESETS.find(p => p.id === pan.presetId)!;
            const nextElapsed = pan.elapsed + 1;
            let nextStatus: PanState["status"] = pan.status;
            let nextAlertCooked = pan.hasAlertedCooked;
            let nextAlertBurnt = pan.hasAlertedBurnt;

            if (nextElapsed >= preset.burnTime) {
              nextStatus = "burnt";
              if (!nextAlertBurnt) {
                playWompWomp();
                nextAlertBurnt = true;
              }
            } else if (nextElapsed >= preset.cookTime) {
              if (!nextAlertCooked) {
                playPerfectDing();
                nextAlertCooked = true;
              }
            }

            if (nextElapsed >= preset.cookTime && nextElapsed < preset.burnTime) {
              const timeLeft = preset.burnTime - nextElapsed;
              if (timeLeft > 0) {
                if (timeLeft > 15) {

                  if (timeLeft % 3 === 0) {
                    playAlertBeep();
                  }
                } else if (timeLeft > 5) {

                  playAlertBeep();
                } else {

                  playAlertBeep();
                  setTimeout(() => {
                    playAlertBeep();
                  }, 400);
                }
              }
            }

            updated = true;
            return {
              ...pan,
              elapsed: nextElapsed,
              status: nextStatus,
              hasAlertedCooked: nextAlertCooked,
              hasAlertedBurnt: nextAlertBurnt
            };
          });

          return updated ? nextPans : prevPans;
        });
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [pans, isMuted]);

  const handleStartPause = (id: string) => {
    setPans(prev => prev.map(pan => {
      if (pan.id !== id) return pan;
      if (pan.status === "cooking") {
        return { ...pan, status: "paused" };
      } else {
        if (pan.status === "burnt") return pan;
        return { ...pan, status: "cooking" };
      }
    }));
  };

  const handleReset = (id: string) => {
    setPans(prev => prev.map(pan => {
      if (pan.id !== id) return pan;
      return {
        ...pan,
        elapsed: 0,
        status: "idle",
        hasAlertedCooked: false,
        hasAlertedBurnt: false
      };
    }));
  };

  const handlePresetChange = (panId: string, presetId: string) => {
    setPans(prev => prev.map(pan => {
      if (pan.id !== panId) return pan;
      return {
        ...pan,
        presetId,
        elapsed: 0,
        status: "cooking",
        hasAlertedCooked: false,
        hasAlertedBurnt: false
      };
    }));
  };

  const addPan = () => {
    if (pans.length >= 4) return;
    const nextId = pans.length + 1;
    setPans(prev => [
      ...prev,
      {
        id: `pan_${Date.now()}`,
        name: `Burner ${nextId}`,
        presetId: "fish",
        elapsed: 0,
        status: "idle",
        hasAlertedCooked: false,
        hasAlertedBurnt: false
      }
    ]);
  };

  const removePan = (id: string) => {
    if (pans.length <= 1) return;
    setPans(prev => prev.filter(pan => pan.id !== id));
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
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button 
                onClick={() => setIsMinimized(true)}
                className="p-1.5 bg-[var(--bg-card)] hover:bg-danger/20 text-[var(--text-muted)] hover:text-danger border border-[var(--border)] hover:border-danger/30 rounded-sm transition cursor-pointer"
                title="Minimize tracker"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          
      <div className="space-y-4 flex-1 overflow-y-auto min-h-0 pr-1">
        {pans.map((pan) => {
          const preset = COOKING_PRESETS.find(p => p.id === pan.presetId)!;

          const isBurnt = pan.elapsed >= preset.burnTime;
          const isCooked = pan.elapsed >= preset.cookTime && !isBurnt;

          const progressPercent = Math.min(100, (pan.elapsed / preset.burnTime) * 100);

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

            const timeLeft = preset.burnTime - pan.elapsed;
            if (timeLeft <= 5) {
              alertFlash = "border-red-500/60 shadow-red-500/20 bg-red-950/20 animate-pulse";
            } else {
              alertFlash = "border-emerald-500/60 shadow-emerald-500/10 animate-pulse";
            }
          } else {
            progressColor = "bg-amber-500";
            stageLabel = "UNDERCOOKED";
          }

          const formatTimerText = (sec: number) => {
            const m = Math.floor(sec / 60);
            const s = sec % 60;
            return `${m}:${String(s).padStart(2, "0")}`;
          };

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
                    {formatTimerText(pan.elapsed)}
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
