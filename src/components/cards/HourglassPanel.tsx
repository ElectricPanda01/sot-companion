import { Hourglass, Shield, Swords } from "lucide-react";
import { memo } from "react";
import type { HourglassAllegiance, HourglassStats } from "../../types";

/** From this level on, the next-level progress bar is hidden. */
const MAX_TRACKED_LEVEL = 100;

const SIDES = [
  { key: "servants", name: "Servants of the Flame", icon: Swords, color: "#f97316", rgb: "249, 115, 22" },
  { key: "guardians", name: "Guardians of Fortune", icon: Shield, color: "#3b82f6", rgb: "59, 130, 246" },
] as const;

const formatRate = (rate: number | null) => (rate === null ? "—" : `${Math.round(rate)}%`);

function Stat({ label, value, detail, accent }: { label: string; value: string; detail?: string; accent?: string }) {
  return (
    <div className="flex justify-between items-baseline gap-2 text-base font-mono">
      <span className="text-[var(--text-muted)]/80 uppercase tracking-wide">{label}</span>
      <span className="text-right">
        {detail && <span className="text-[var(--text-muted)]/70 mr-2">{detail}</span>}
        <span className="font-bold text-[var(--text-main)]" style={accent ? { color: accent } : undefined}>
          {value}
        </span>
      </span>
    </div>
  );
}

function AllegianceColumn({ side, data }: { side: (typeof SIDES)[number]; data: HourglassAllegiance }) {
  const Icon = side.icon;
  const pct = Math.round(data.progress * 100);
  return (
    <div className="rounded-sm border p-4 space-y-3 bg-[var(--bg-card)]/40" style={{ borderColor: `rgba(${side.rgb}, 0.35)` }}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-sm flex items-center justify-center shrink-0" style={{ backgroundColor: `rgba(${side.rgb}, 0.12)`, color: side.color }}>
            <Icon className="w-5 h-5" />
          </div>
          <h4 className="text-base font-bold text-[var(--text-main)] uppercase font-mono tracking-wide truncate">{side.name}</h4>
        </div>
        <div className="text-right shrink-0">
          <span className="text-base text-[var(--text-muted)]/80 font-mono uppercase">LVL </span>
          <span className="text-lg font-extrabold font-mono" style={{ color: side.color }}>
            {data.level.toLocaleString()}
          </span>
        </div>
      </div>

      {data.level < MAX_TRACKED_LEVEL && (
        <div className="space-y-1">
          <div className="flex justify-between text-base font-mono">
            <span className="text-[var(--text-muted)]/80">NEXT LEVEL</span>
            <span className="font-bold" style={{ color: side.color }}>
              {pct}%
            </span>
          </div>
          <div className="h-[6px] bg-[var(--border)] rounded-[3px] overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${side.name} progress to next level`}>
            <div className="h-full rounded-[3px] transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: side.color }} />
          </div>
        </div>
      )}

      <div className="space-y-1.5 pt-1 border-t border-[var(--border)]/60">
        <Stat label="Win Rate" value={formatRate(data.winRate)} detail={data.battles > 0 ? `${data.wins} of ${data.battles}` : undefined} />
      </div>
    </div>
  );
}

/** Hourglass (allegiance PvP) comparison, shown inside the Trading Companies card. */
export const HourglassPanel = memo(function HourglassPanel({ stats }: { stats: HourglassStats | null | undefined }) {
  if (!stats) return null;
  const { servants, guardians } = stats;
  const totalBattles = servants.battles + guardians.battles;
  const overallRate = totalBattles > 0 ? ((servants.wins + guardians.wins) / totalBattles) * 100 : null;

  return (
    <div className="px-5 pb-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-4">
        <div className="flex items-center gap-2">
          <Hourglass className="w-4 h-4 text-[var(--accent)]" />
          <span className="text-base font-bold text-[var(--text-main)] uppercase tracking-widest font-mono">Hourglass</span>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-base font-mono text-[var(--text-muted)]">
          <span>
            Overall win rate <strong className="text-[var(--text-main)]">{formatRate(overallRate)}</strong>
          </span>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {SIDES.map((side) => (
          <AllegianceColumn key={side.key} side={side} data={stats[side.key]} />
        ))}
      </div>
    </div>
  );
});
