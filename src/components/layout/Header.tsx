import { Coins, Info, RefreshCw } from "lucide-react";
import { memo } from "react";
import type { SotProfileData } from "../../types";

interface Props {
  sotData: SotProfileData | null;
  isSyncing: boolean;
  onOpenSync: () => void;
  onOpenInfo: () => void;
}

const Currency = ({ value, color, label }: { value: number; color: string; label: string }) => (
  <div className="flex items-center gap-1.5 bg-[var(--bg-card)]/60 px-2.5 py-1 rounded-sm border border-[var(--border)] h-[28px]" title={label} aria-label={`${label}: ${value.toLocaleString()}`}>
    <Coins className={`w-3.5 h-3.5 ${color}`} />
    <span className={`text-sm sm:text-base font-mono font-bold ${color}`}>{value.toLocaleString()}</span>
  </div>
);

export const Header = memo(function Header({ sotData, isSyncing, onOpenSync, onOpenInfo }: Props) {
  const button =
    "p-2 bg-[var(--bg-card)] hover:bg-[var(--border)] text-[var(--text-main)]/90 hover:text-[var(--text-main)] border border-[var(--border-hover)] rounded-sm transition cursor-pointer flex items-center justify-center";
  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-[var(--bg-app)]/95 backdrop-blur-md border-b border-[var(--border)] py-4 shadow-[0_4px_12px_rgba(0,0,0,0.4)]">
      <div className="w-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center justify-start gap-3.5 min-w-0">
          <div className="flex items-center gap-2.5 bg-[var(--bg-card)] px-3.5 py-1.5 rounded-full border border-[var(--border-hover)] shrink-0">
            <div className="text-sm sm:text-base font-bold uppercase tracking-wide font-mono">
              <span className="hidden sm:inline text-[var(--text-muted)]/80 font-normal mr-1">CAPTAIN</span>
              <span className="text-[var(--accent)] font-extrabold">{sotData?.pirateName || "PIRATE"}</span>{" "}
              <span className="hidden sm:inline text-[var(--text-muted)]/80 font-normal">· {sotData?.pirateTitle || "DECKHAND"}</span>
            </div>
          </div>
          {sotData && (
            <div className="flex items-center gap-2 shrink-0">
              <Currency value={sotData.stats.gold} color="text-warning" label="Gold" />
              <Currency value={sotData.stats.doubloons} color="text-[#4ee2ff]" label="Doubloons" />
              <Currency value={sotData.stats.ancientCoins ?? 0} color="text-[#34d399]" label="Ancient Coins" />
            </div>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 sm:gap-3 shrink-0 ml-auto">
          <button onClick={onOpenSync} className={button} aria-label="Open Sync Center" title="Sync Setup">
            <RefreshCw className={`w-4 h-4 text-[#4ee2ff] ${isSyncing ? "animate-spin" : ""}`} />
          </button>
          <button onClick={onOpenInfo} className={button} aria-label="Open Information Companion" title="Information Companion">
            <Info className="w-4 h-4 text-emerald-400" />
          </button>
        </div>
      </div>
    </header>
  );
});
