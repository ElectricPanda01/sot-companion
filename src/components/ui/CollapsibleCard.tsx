import { AnimatePresence, motion } from "motion/react";
import { ChevronDown } from "lucide-react";
import { memo, ReactNode } from "react";

interface Props {
  title: string;
  icon: ReactNode;
  collapsed: boolean;
  onToggle: () => void;
  /** Extra content on the right of the header (counters, badges). */
  headerRight?: ReactNode;
  /** Border/shadow classes; defaults to the standard card border. */
  borderClassName?: string;
  className?: string;
  children: ReactNode;
}

/** The collapsible dashboard card used by Daily Log, Milestones, Trading Companies and Pinned. */
export const CollapsibleCard = memo(function CollapsibleCard({
  title,
  icon,
  collapsed,
  onToggle,
  headerRight,
  borderClassName = "border-[var(--border)]",
  className = "",
  children,
}: Props) {
  return (
    <div
      className={`bg-[var(--bg-app)] border rounded-sm shadow-md flex flex-col overflow-hidden transition-all duration-300 ${borderClassName} ${
        collapsed ? "opacity-40 hover:opacity-100" : "opacity-100"
      } ${className}`}
    >
      <div
        role="button"
        tabIndex={0}
        aria-expanded={!collapsed}
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggle();
          }
        }}
        className="bg-[var(--bg-card)] border-b border-[var(--border)] px-4 min-h-[48px] flex justify-between items-center cursor-pointer hover:bg-[var(--border)]/50 transition"
      >
        <div className="flex items-center gap-2">
          {icon}
          <span className="text-base font-bold text-[var(--text-main)] uppercase tracking-widest font-mono">{title}</span>
        </div>
        <div className="flex items-center gap-3">
          {headerRight}
          <ChevronDown className={`w-5 h-5 text-[var(--text-muted)] transition-transform ${collapsed ? "-rotate-90" : ""}`} />
        </div>
      </div>
      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
