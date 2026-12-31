import { Award, Trophy } from "lucide-react";
import { memo, useState } from "react";
import { PinnedAchievement } from "../../types";

interface Props {
  ach: Pick<PinnedAchievement, "name" | "image" | "isCommendation">;
  className?: string;
  onClick?: (src: string, name: string) => void;
}

/**
 * Commendation/achievement artwork with a graceful icon fallback. The server resolves bare emblem
 * filenames to absolute URLs, so anything that is still not absolute here has no usable image.
 */
const AchievementIcon = memo(function AchievementIcon({ ach, className = "w-11 h-11", onClick }: Props) {
  const src = ach.image && /^https?:\/\//i.test(ach.image) ? ach.image : null;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!src || failedSrc === src) {
    return (
      <div
        className={`${className} flex items-center justify-center rounded-sm shrink-0 border border-amber-900/40 bg-[var(--bg-dark)]/90 p-1.5 text-warning/70 shadow-sm`}
        title={ach.name}
        aria-hidden="true"
      >
        {ach.isCommendation !== false ? <Award className="w-5 h-5 shrink-0" /> : <Trophy className="w-5 h-5 shrink-0" />}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={ach.name}
      loading="lazy"
      decoding="async"
      className={`${className} object-cover rounded-sm shrink-0 border border-amber-900/30 p-0.5 bg-[var(--bg-dark)]/80 cursor-pointer hover:scale-105 transition-transform duration-150`}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      onClick={() => onClick?.(src, ach.name)}
    />
  );
});

export default AchievementIcon;
