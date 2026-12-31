import { Compass } from "lucide-react";
import { memo, useMemo } from "react";
import { useNow } from "../../hooks/common";
import type { FactionProgress, HourglassStats } from "../../types";
import { HourglassPanel } from "./HourglassPanel";
import { FactionIcon, factionColorClass, toRoman } from "../../utils/factions";
import { getLedgerResetState } from "../../utils/time";
import { CollapsibleCard } from "../ui/CollapsibleCard";

interface FactionDisplay {
  fac: FactionProgress;
  level: number;
  maxLevel: number;
  distinction: number;
  percentage: number;
  maxedHourglass: boolean;
  maxedOut: boolean;
}

/** Converts raw levels into what the in-game ledger shows (distinctions every 100 levels, hourglass factions to 1000). */
function toDisplay(fac: FactionProgress): FactionDisplay {
  const isHourglass = fac.id === "guardians_of_fortune" || fac.id === "servants_of_the_flame";
  let level = fac.level;
  let maxLevel: number;
  let distinction = fac.distinction || 0;

  if (!isHourglass) {
    distinction = Math.max(0, Math.floor((fac.level - 1) / 100));
    if (distinction >= 5) {
      distinction = 5;
      level = Math.min(1, fac.level - 500);
    } else {
      level = fac.level % 100 === 0 && fac.level > 0 ? 100 : fac.level % 100;
    }
    maxLevel = 100;
  } else {
    maxLevel = fac.level <= 100 ? 100 : fac.level < 1000 ? 1000 : fac.level;
  }

  const maxedHourglass = isHourglass && fac.level >= 1000;
  const maxedOut = maxedHourglass || (!isHourglass && distinction >= 5);
  const percentage = maxedOut ? 100 : Math.min(100, Math.max(0, Math.round((level / maxLevel) * 100)));
  return { fac, level, maxLevel, distinction, percentage, maxedHourglass, maxedOut };
}

export const TradingCompaniesCard = memo(function TradingCompaniesCard({
  factions,
  hourglass,
  collapsed,
  onToggle,
}: {
  factions: FactionProgress[] | undefined;
  hourglass?: HourglassStats | null;
  collapsed: boolean;
  onToggle: () => void;
}) {
  // The ledger reset only changes once a day; a one-minute clock is plenty.
  const now = useNow(60000);
  const reset = getLedgerResetState(now);
  // When Hourglass stats are available, the two allegiances are shown in the Hourglass panel instead.
  const rows = useMemo(() => {
    const hidden = new Set(["bilge_rats", "guilds", ...(hourglass ? ["servants_of_the_flame", "guardians_of_fortune"] : [])]);
    return (factions || []).filter((f) => !hidden.has(f.id) && f.name.toLowerCase() !== "guilds").map(toDisplay);
  }, [factions, hourglass]);

  return (
    <CollapsibleCard
      title="Trading Companies"
      icon={<Compass className="w-4 h-4 text-[var(--accent)]" />}
      collapsed={collapsed}
      onToggle={onToggle}
      className="duration-500"
      borderClassName={reset.isWeekAway ? "border-[var(--accent)]/60 shadow-[0_0_20px_rgba(212,175,55,0.18)]" : "border-[var(--border)]"}
      headerRight={
        <span
          className={`text-base font-mono uppercase tracking-wider font-bold ${
            reset.isLessThanDay ? "text-danger drop-shadow-[0_0_4px_rgba(239,68,68,0.5)] animate-pulse font-extrabold" : "text-[var(--text-muted)]"
          }`}
        >
          {reset.text}
        </span>
      }
    >
      <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        {rows.map(({ fac, level, maxLevel, distinction, percentage, maxedHourglass, maxedOut }) => {
          const color = factionColorClass(fac.icon);
          return (
            <div
              key={fac.id}
              className="rounded-sm border p-4 h-28 flex flex-col justify-center transition duration-200 bg-[var(--bg-card)]/40 border-[var(--border)] hover:border-[var(--border-hover)]"
            >
              {maxedOut ? (
                <div className="flex flex-col items-center justify-center w-full h-full space-y-2">
                  <div className="flex items-center gap-2">
                    <div className={`rounded-sm flex items-center justify-center shrink-0 font-extrabold text-lg shadow bg-[var(--bg-app)] border border-[var(--border)] ${color} w-8 h-8`}>
                      <FactionIcon icon={fac.icon} className={`w-5 h-5 ${color}`} />
                    </div>
                    <h3 className="text-base font-bold text-[var(--text-main)] uppercase font-mono tracking-wide">{fac.name}</h3>
                  </div>
                  {maxedHourglass ? (
                    <div className="text-2xl font-extrabold text-[var(--accent)] font-mono leading-none">LVL {fac.level}</div>
                  ) : (
                    <div className={`text-xl font-mono font-extrabold bg-[var(--bg-dark)] border border-current px-5 py-0.5 rounded-sm ${color}`} title="Distinction V">
                      V
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex justify-between items-start w-full">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-sm flex items-center justify-center shrink-0 font-extrabold text-lg shadow bg-[var(--border)]/50 ${color}`}>
                        <FactionIcon icon={fac.icon} className={`w-5 h-5 ${color}`} />
                      </div>
                      <h3 className="text-base font-bold text-[var(--text-main)] uppercase font-mono tracking-wide flex items-center gap-1.5 flex-wrap">
                        <span>{fac.name}</span>
                        {distinction > 0 && (
                          <span className="text-base border px-1.5 py-0.5 rounded-sm font-mono font-extrabold bg-amber-950 text-warning border-amber-900" title={`Distinction ${distinction}`}>
                            {toRoman(distinction)}
                          </span>
                        )}
                      </h3>
                    </div>
                    <div className="text-right">
                      <span className="text-base text-[var(--text-muted)]/80 font-mono uppercase">LVL</span>
                      <div className="text-lg font-extrabold text-[var(--accent)] font-mono leading-none mt-0.5">
                        {level}
                        <span className="text-base font-normal text-[var(--text-muted)]/80">/{maxLevel}</span>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1 w-full mt-auto">
                    <div className="flex justify-between text-base font-mono">
                      <span className="text-[var(--text-muted)]/80">LEVEL PROGRESSION</span>
                      <span className="text-[var(--accent)] font-bold">{percentage}%</span>
                    </div>
                    <div className="progress-bg h-[6px] bg-[var(--border)] rounded-[3px] overflow-hidden" role="progressbar" aria-valuenow={percentage} aria-valuemin={0} aria-valuemax={100} aria-label={`${fac.name} level progression`}>
                      <div className="progress-fill h-full rounded-[3px] transition-all duration-500" style={{ width: `${percentage}%`, backgroundColor: "var(--accent)" }} />
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
      <HourglassPanel stats={hourglass} />
    </CollapsibleCard>
  );
});
