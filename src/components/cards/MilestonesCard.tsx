import { Anchor } from "lucide-react";
import { memo } from "react";
import type { SotProfileData } from "../../types";
import { CollapsibleCard } from "../ui/CollapsibleCard";

const STATS: { key: keyof SotProfileData["stats"]; label: string; color: string }[] = [
  { key: "treasureSold", label: "Treasure Sold", color: "text-[var(--text-main)]" },
  { key: "provisionsEaten", label: "Provisions Eaten", color: "text-success" },
  { key: "repairsMade", label: "Repairs Made", color: "text-info" },
  { key: "trapsDisarmed", label: "Traps Disarmed", color: "text-warning" },
  { key: "skeletonsKilled", label: "Skeletons Killed", color: "text-danger" },
  { key: "enemyMimicked", label: "Enemy Mimicked", color: "text-sky-400" },
];

export const MilestonesCard = memo(function MilestonesCard({
  stats,
  collapsed,
  onToggle,
}: {
  stats: SotProfileData["stats"];
  collapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <CollapsibleCard title="Pirate Milestones" icon={<Anchor className="w-4 h-4 text-[var(--accent)]" />} collapsed={collapsed} onToggle={onToggle}>
      <div className="p-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {STATS.map(({ key, label, color }) => (
            <div key={key} className="bg-[var(--bg-card)]/40 border border-[var(--border)] p-3 rounded-sm text-center">
              <span className="text-sm sm:text-base uppercase tracking-wider text-[var(--text-muted)]/80 font-mono block">{label}</span>
              <span className={`text-base font-extrabold font-mono block mt-1 ${color}`}>{(stats[key] || 0).toLocaleString()}</span>
            </div>
          ))}
        </div>
        <div className="text-base text-[var(--text-muted)] font-mono leading-relaxed uppercase border-t border-[var(--border)]/50 pt-2 text-center">
          This information doesn't seem to be 100% accurate in testing.
        </div>
      </div>
    </CollapsibleCard>
  );
});
