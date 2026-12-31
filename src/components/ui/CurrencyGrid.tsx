import type { SessionSummary } from "../../types";

interface Props {
  earned: SessionSummary["currencies_earned"];
  /** "large" for the active session, "compact" for history entries. */
  variant: "large" | "compact";
}

export function CurrencyGrid({ earned = {}, variant }: Props) {
  const doubloons = earned?.doubloons || 0;
  const ancient = earned?.ancient_coins || 0;
  const columns = !doubloons && !ancient ? "sm:grid-cols-1" : !doubloons || !ancient ? "sm:grid-cols-2" : "sm:grid-cols-3";
  const large = variant === "large";
  const tile = large
    ? "bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-sm flex flex-col items-center justify-center"
    : "bg-[var(--bg-dark)] border border-[var(--border)]/50 p-3 rounded-sm flex flex-col items-center justify-center text-center";
  const value = large ? "font-bold text-lg sm:text-xl" : "font-bold";
  const label = large ? "text-[var(--text-muted)] font-mono text-sm uppercase tracking-wider mt-1" : "text-[var(--text-muted)]/80 font-mono text-sm uppercase tracking-wider mt-0.5";

  return (
    <div className={`grid grid-cols-1 ${columns} ${large ? "gap-4" : "gap-3 mb-4"}`}>
      <div className={tile}>
        <div className={`text-warning ${value}`}>{(earned?.gold || 0).toLocaleString()}</div>
        <div className={label}>{large ? "Gold Earned" : "Gold"}</div>
      </div>
      {doubloons > 0 && (
        <div className={tile}>
          <div className={`text-info ${value}`}>{doubloons.toLocaleString()}</div>
          <div className={label}>Doubloons</div>
        </div>
      )}
      {ancient > 0 && (
        <div className={tile}>
          <div className={`text-cyan-400 ${value}`}>{ancient.toLocaleString()}</div>
          <div className={label}>Ancient Coins</div>
        </div>
      )}
    </div>
  );
}
