import { BookOpen, ChevronDown } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import React, { useState, useEffect, useRef } from "react";
import { Pencil, Check } from "lucide-react";
export interface CaptainsLogbookProps {
  initialNotes: string;
  onSaveNotes: (n: string) => void;
  isCollapsed: boolean;
  onToggle: () => void;
}

function CaptainsLogbook({ initialNotes, onSaveNotes, isCollapsed, onToggle }: CaptainsLogbookProps) {
  const [notes, setNotes] = useState(initialNotes);

  useEffect(() => {
    setNotes(initialNotes);
  }, [initialNotes]);

  return (
    <div className={`bg-[var(--bg-app)] border border-[var(--border)] rounded-sm shadow-md overflow-hidden transition-opacity duration-300 ${isCollapsed ? 'opacity-40 hover:opacity-100' : 'opacity-100'}`}>
      <div 
        className="bg-[var(--bg-card)] border-b border-[var(--border)] px-4 min-h-[48px] flex justify-between items-center cursor-pointer hover:bg-[var(--border)]/50 transition"
        onClick={onToggle}
      >
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[var(--accent)]" />
          <span className="text-base font-bold text-[var(--text-main)] uppercase tracking-widest font-mono">
            Captain's Logbook
          </span>
        </div>
        <ChevronDown className={`w-5 h-5 text-[var(--text-muted)] transition-transform ${isCollapsed ? '-rotate-90' : ''}`} />
      </div>
      <AnimatePresence>
        {!isCollapsed && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="p-4 space-y-2">
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => onSaveNotes(notes)}
          placeholder="Record riddles, islands of interest, alliance pacts, or cargo coordinates..."
          rows={7}
          className="w-full bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm p-3 text-base text-[var(--text-main)] placeholder-slate-600 font-mono focus:outline-none focus:border-[var(--accent)] transition leading-relaxed"
        ></textarea>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
export default CaptainsLogbook;
