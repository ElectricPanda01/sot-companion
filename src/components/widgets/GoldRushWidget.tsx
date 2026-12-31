import { AnimatePresence, motion } from "motion/react";
import { Clock, Coins, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useClickOutside, useNow } from "../../hooks/common";
import { useResize } from "../../hooks/useResize";
import { getGoldRushStatus, isGoldRushActive } from "../../utils/goldRush";

/**
 * Self-contained so its one-second countdown re-renders only this widget, not the whole dashboard.
 * It opens automatically when a Gold Rush window starts and minimises when it ends.
 */
export function GoldRushWidget({ timezone }: { timezone: string }) {
  const { size, startResize } = useResize("gold_rush_size", 280, 160);
  const now = useNow(1000);
  const status = getGoldRushStatus(now, timezone);
  const [dismissed, setDismissed] = useState(() => !isGoldRushActive(new Date()));
  const ref = useRef<HTMLDivElement>(null);
  const wasActive = useRef(status.isActive);

  useEffect(() => {
    if (status.isActive !== wasActive.current) {
      wasActive.current = status.isActive;
      setDismissed(!status.isActive);
    }
  }, [status.isActive]);

  useClickOutside(ref, () => setDismissed(true), !dismissed);

  return (
    <AnimatePresence mode="wait">
      {dismissed ? (
        <motion.button
          key="gold-rush-minimized"
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.8, opacity: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          onClick={() => setDismissed(false)}
          className="pointer-events-auto relative z-40 w-12 h-12 bg-[var(--bg-dark)] border-2 border-[var(--accent)]/80 hover:border-[var(--accent)] text-[var(--accent)] rounded-full shadow-[0_10px_40px_rgba(0,0,0,1)] flex items-center justify-center hover:scale-105 active:scale-95 group cursor-pointer"
          aria-label={status.isActive ? "Open Gold Rush tracker (Gold Rush active)" : "Open Gold Rush tracker"}
          title="Open Gold Rush tracker"
        >
          <div className="relative">
            <Coins className="w-5 h-5 text-[var(--accent)]" />
            {status.isActive && (
              <span className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-red-500 rounded-full border border-[var(--bg-dark)] flex items-center justify-center text-base text-white font-extrabold animate-bounce">
                !
              </span>
            )}
          </div>
        </motion.button>
      ) : (
        <motion.div
          ref={ref}
          key="gold-rush-expanded"
          initial={{ y: 20, scale: 0.95, opacity: 0 }}
          animate={{ y: 0, scale: 1, opacity: 1 }}
          exit={{ y: 20, scale: 0.95, opacity: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          style={{ width: size.width, height: "auto", minHeight: 120, minWidth: 220 }}
          className={`pointer-events-auto relative z-40 bg-[var(--bg-app)] border rounded-sm p-4 shadow-2xl overflow-hidden flex flex-col ${
            status.isActive ? "border-amber-500/80 shadow-amber-500/15" : "border-[var(--border)]"
          }`}
        >
          <div onMouseDown={(e) => startResize(e, "right")} className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-[var(--accent)]/50 z-50 transition-colors" />
          <div className="flex items-start justify-between gap-3 mb-2">
            <div className="flex items-center gap-2">
              <div className={`p-1.5 rounded-sm ${status.isActive ? "bg-amber-500/20 text-[var(--accent)]" : "bg-[var(--bg-card)] text-[var(--text-muted)]"}`}>
                <Clock className="w-3.5 h-3.5" />
              </div>
              <div>
                <h4 className="text-base font-bold tracking-wider font-mono text-[var(--text-main)] uppercase">Gold Rush</h4>
                <p className="text-base text-[var(--text-muted)]/80 font-mono uppercase tracking-tight">Twice daily payout multiplier</p>
              </div>
            </div>
            <button onClick={() => setDismissed(true)} className="text-[var(--text-muted)]/80 hover:text-[var(--text-main)]/90 p-0.5 rounded-full transition cursor-pointer" aria-label="Minimize Gold Rush tracker">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {status.isActive ? (
            <div className="space-y-2.5" aria-live="polite">
              <div className="bg-warning-10 border border-warning-20 p-2 rounded-sm">
                <div className="flex justify-between items-center text-base font-mono font-bold text-[var(--accent)]">
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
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
                  <span className="text-[var(--accent)] font-bold">
                    {status.minutesRemaining}M {status.secondsRemaining}S REMAINING
                  </span>
                </div>
                <div className="h-1 bg-[var(--bg-dark)] rounded-sm overflow-hidden border border-[var(--border)]">
                  <div className="h-full bg-gradient-to-r from-amber-600 to-yellow-400 transition-all duration-1000" style={{ width: `${(status.minutesRemaining / 60) * 100}%` }} />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="text-base text-[var(--text-main)]/90 leading-normal">
                Next 1.5x gold boost window:
                <div className="text-lg font-extrabold text-[#4ee2ff] mt-0.5 font-mono">
                  {Math.floor(status.nextSessionMinutes / 60)}h {status.nextSessionMinutes % 60}m
                </div>
              </div>
              <div className="border-t border-[var(--border)]/80 pt-2 flex justify-between gap-2 text-base font-mono">
                <div>
                  <span className="text-[var(--text-muted)]/80 block uppercase">Your Local</span>
                  <span className="text-[var(--text-main)]/90 font-bold">{status.localTimeString}</span>
                </div>
                <div className="text-right">
                  <span className="text-[var(--text-muted)]/80 block uppercase">Next Session</span>
                  <span className="text-[var(--text-main)]/90 font-bold">{status.nextSessionText}</span>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
