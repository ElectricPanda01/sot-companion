import { ExternalLink, Pin } from "lucide-react";
import { memo, useMemo } from "react";
import type { PinnedAchievement } from "../../types";
import { getAchievementProgress, parseRequirement, progressText, sotdbLink } from "../../utils/achievements";
import { FactionBadge } from "../../utils/factions";
import { decodeHtmlEntities } from "../../utils/html";
import AchievementIcon from "../ui/AchievementIcon";
import { CollapsibleCard } from "../ui/CollapsibleCard";

const PinnedCard = memo(function PinnedCard({
  ach,
  onOpen,
  onUnpin,
}: {
  ach: PinnedAchievement;
  onOpen: (a: PinnedAchievement) => void;
  onUnpin: (a: PinnedAchievement) => void;
}) {
  const name = useMemo(() => decodeHtmlEntities(ach.name), [ach.name]);
  const description = useMemo(() => decodeHtmlEntities(ach.description), [ach.description]);
  const { current, max, percent, isMultiGrade } = getAchievementProgress(ach);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(ach)}
      onKeyDown={(e) => e.key === "Enter" && onOpen(ach)}
      className="p-4 rounded-sm border transition cursor-pointer group/card bg-[var(--bg-app)] border-[var(--accent)]/60 shadow-inner hover:border-[var(--accent)]"
    >
      <div className="flex justify-between items-start gap-2">
        <div className="flex gap-3 items-start flex-1 min-w-0">
          <AchievementIcon ach={ach} className="w-11 h-11 shrink-0 mt-1" onClick={() => onOpen(ach)} />
          <div className="space-y-1 flex-1 min-w-0">
            <FactionBadge faction={ach.faction} />
            <h4 className="text-base font-bold text-[var(--text-main)] uppercase tracking-tight mt-1 font-mono truncate" title={name}>
              <a
                href={sotdbLink(ach)}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="hover:text-[var(--accent)] transition-colors duration-150 inline-flex items-center gap-1.5 group max-w-full cursor-pointer"
                title="View on SoTDB.gg"
              >
                <span className="border-b border-dashed border-transparent group-hover:border-[var(--accent)] truncate">{name}</span>
                <ExternalLink className="w-3 h-3 text-[var(--text-muted)]/80 group-hover:text-[var(--accent)] transition-colors shrink-0" />
              </a>
            </h4>
            <p className="text-base text-[var(--text-muted)] leading-normal truncate">{description}</p>
          </div>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onUnpin(ach);
          }}
          className="p-1.5 rounded-sm transition shrink-0 cursor-pointer bg-[var(--accent)] text-[var(--bg-dark)] hover:bg-yellow-500"
          aria-label={`Unpin ${name}`}
          title="Unpin commendation"
        >
          <Pin className="w-4 h-4" />
        </button>
      </div>
      <div className="mt-3 pt-2.5 border-t border-[var(--border)] space-y-1 text-base font-mono">
        <div className="flex justify-between items-center text-[var(--text-muted)]/80">
          <span>PROGRESS</span>
          <span>{progressText(current, max, percent, isMultiGrade)}</span>
        </div>
        <div className="progress-bg h-1.5 bg-[var(--border)] rounded-sm overflow-hidden relative" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={`${name} progress`}>
          {isMultiGrade &&
            ach.grades!.slice(0, -1).map((g) => {
              const req = parseRequirement(g.requirement);
              if (!Number.isFinite(req)) return null;
              return <div key={g.name} className="absolute top-0 bottom-0 w-0.5 bg-[var(--bg-app)] z-10 opacity-75" style={{ left: `${(req / max) * 100}%` }} />;
            })}
          <div className="progress-fill h-full rounded-sm bg-[var(--accent)] relative z-0 transition-all duration-500" style={{ width: `${percent}%` }} />
        </div>
      </div>
    </div>
  );
});

export const PinnedCommendationsCard = memo(function PinnedCommendationsCard({
  pinned,
  collapsed,
  onToggle,
  onOpen,
  onUnpin,
}: {
  pinned: PinnedAchievement[];
  collapsed: boolean;
  onToggle: () => void;
  onOpen: (a: PinnedAchievement) => void;
  onUnpin: (a: PinnedAchievement) => void;
}) {
  const unique = useMemo(() => {
    const seen = new Set<string>();
    return pinned.filter((a) => !seen.has(a.id) && !!seen.add(a.id));
  }, [pinned]);

  return (
    <CollapsibleCard
      title="Pinned Commendations"
      icon={<Pin className="w-4 h-4 text-[var(--accent)] rotate-45" />}
      collapsed={collapsed}
      onToggle={onToggle}
      headerRight={<span className="text-base bg-[var(--border)] text-[var(--text-muted)] px-1.5 py-0.5 rounded-sm font-mono tracking-widest uppercase">PRIORITY</span>}
    >
      <div className="p-5">
        {unique.length === 0 ? (
          <div className="text-center py-10 bg-[var(--bg-dark)]/30 border border-[var(--border)] border-dashed rounded-sm text-[var(--text-muted)]/80 space-y-2">
            <Pin className="w-6 h-6 mx-auto opacity-35 text-[var(--accent)]" />
            <p className="text-base font-mono uppercase text-[var(--text-muted)]">No Commendations Pinned</p>
            <p className="text-base max-w-sm mx-auto px-4">Select high-priority commendations in the ledger below to anchor them directly on your deck dashboard.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {unique.map((ach) => (
              <PinnedCard key={ach.id} ach={ach} onOpen={onOpen} onUnpin={onUnpin} />
            ))}
          </div>
        )}
      </div>
    </CollapsibleCard>
  );
});
