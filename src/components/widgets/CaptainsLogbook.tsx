import { BookOpen } from "lucide-react";
import { memo } from "react";
import { CollapsibleCard } from "../ui/CollapsibleCard";

export interface CaptainsLogbookProps {
  initialNotes: string;
  onSaveNotes: (n: string) => void;
  isCollapsed: boolean;
  onToggle: () => void;
}

/**
 * Controlled by the tracker store, which debounces saves and flushes on tab close — so notes are no
 * longer lost if the page closes before the field loses focus, and a background sync can't
 * overwrite text that is mid-edit.
 */
function CaptainsLogbook({ initialNotes, onSaveNotes, isCollapsed, onToggle }: CaptainsLogbookProps) {
  return (
    <CollapsibleCard title="Captain's Logbook" icon={<BookOpen className="w-4 h-4 text-[var(--accent)]" />} collapsed={isCollapsed} onToggle={onToggle}>
      <div className="p-4 space-y-2">
        <textarea
          value={initialNotes}
          onChange={(e) => onSaveNotes(e.target.value)}
          aria-label="Captain's logbook notes"
          placeholder="Record riddles, islands of interest, alliance pacts, or cargo coordinates..."
          rows={7}
          className="w-full bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm p-3 text-base text-[var(--text-main)] placeholder-slate-600 font-mono focus:outline-none focus:border-[var(--accent)] transition leading-relaxed"
        />
      </div>
    </CollapsibleCard>
  );
}

export default memo(CaptainsLogbook);
