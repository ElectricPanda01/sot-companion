import React from "react";
import { SotCalendarEvent } from "../../types";
import { Calendar } from "lucide-react";

interface CalendarWidgetButtonProps {
  events: SotCalendarEvent[];
  onClick: () => void;
  isLoading: boolean;
}

export const CalendarWidgetButton: React.FC<CalendarWidgetButtonProps> = ({
  events,
  onClick,
  isLoading
}) => {
  const now = new Date();

  const activeEventsCount = events.filter((e) => {
    const start = new Date(e.start);
    const end = new Date(e.end);
    return start <= now && end >= now;
  }).length;

  return (
    <button
      onClick={onClick}
      className="pointer-events-auto w-12 h-12 rounded-full shadow-2xl border flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-95 group cursor-pointer shadow-[0_10px_40px_rgba(0,0,0,1)] bg-[var(--bg-dark)] text-[var(--accent)] border-2 border-[var(--accent)]/80 hover:border-[var(--accent)]"
      title={
        isLoading
          ? "Pirate Calendar (Loading...)"
          : activeEventsCount > 0
          ? `Pirate Calendar (${activeEventsCount} Live Event${activeEventsCount > 1 ? "s" : ""})`
          : "Pirate Calendar"
      }
    >
      <div className="relative">
        <Calendar className={`w-5 h-5 group-hover:scale-110 transition-transform duration-300 ${isLoading ? "animate-spin text-[var(--accent)]" : ""}`} />
        {activeEventsCount > 0 && !isLoading && (
          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-400 rounded-full animate-ping"></span>
        )}
      </div>
    </button>
  );
};

