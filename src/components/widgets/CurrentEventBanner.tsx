import React, { useState, useEffect } from "react";
import { SotCalendarEvent } from "../../types";
import { Calendar, Flame, Clock, ChevronRight, RefreshCw, Sparkles } from "lucide-react";

interface CurrentEventBannerProps {
  events: SotCalendarEvent[];
  isLoading: boolean;
  onOpenCalendar: () => void;
  onRefresh: () => void;
}

export const CurrentEventBanner: React.FC<CurrentEventBannerProps> = ({
  events,
  isLoading,
  onOpenCalendar,
  onRefresh
}) => {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const activeEvents = events.filter((e) => {
    const start = new Date(e.start);
    const end = new Date(e.end);
    return start <= now && end >= now;
  });

  const upcomingEvents = events
    .filter((e) => new Date(e.start) > now)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

  const nextEvent = upcomingEvents[0];

  const formatTimeDiff = (targetDate: Date) => {
    const diffMs = targetDate.getTime() - now.getTime();
    if (diffMs <= 0) return "Right now";

    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const days = Math.floor(diffHours / 24);
    const hours = diffHours % 24;

    if (days > 0) {
      return `${days}d ${hours}h`;
    }
    return `${hours}h ${Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60))}m`;
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit"
      });
    } catch {
      return dateStr;
    }
  };

  if (isLoading && events.length === 0) {
    return (
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-sm p-3 px-4 flex items-center justify-between gap-3 animate-pulse">
        <div className="flex items-center gap-2.5">
          <Calendar className="w-4 h-4 text-[var(--accent)] animate-spin" />
          <div className="text-base font-mono text-[var(--text-muted)]">
            Retrieving Sea of Thieves event schedule...
          </div>
        </div>
      </div>
    );
  }

  if (activeEvents.length > 0) {
    return (
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-sm p-3 sm:p-3.5 shadow-md relative overflow-hidden transition-all">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0 flex-1">
            <div className="flex items-center gap-1.5 px-3 py-1 bg-[var(--accent)]/15 border border-[var(--accent)]/40 rounded-full text-[var(--accent)] shrink-0 font-mono text-xs sm:text-sm font-bold tracking-wider uppercase w-fit">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse"></span>
              <Flame className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{activeEvents.length > 1 ? `${activeEvents.length} LIVE` : "LIVE"}</span>
            </div>
            <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center gap-2 flex-wrap">
              {activeEvents.map((e, idx) => {
                const endTime = new Date(e.end);
                const timeRemaining = formatTimeDiff(endTime);
                return (
                  <div
                    key={e.id || idx}
                    className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0 flex-wrap sm:flex-nowrap"
                  >
                    <span className="text-lg font-bold font-mono text-[var(--text-main)] truncate max-w-full">
                      {e.title}
                    </span>
                    <span className="text-sm font-mono font-bold text-[var(--accent)] bg-[var(--accent)]/10 px-2 py-0.5 rounded-sm shrink-0">
                      Ends in {timeRemaining}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="shrink-0">
            <button
              onClick={onOpenCalendar}
              title="Full Schedule"
              className="p-2 bg-[var(--accent)] hover:brightness-110 text-[var(--bg-dark)] rounded-sm transition flex items-center justify-center cursor-pointer shadow-sm"
            >
              <Calendar className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (nextEvent) {
    const startTime = new Date(nextEvent.start);
    const startsIn = formatTimeDiff(startTime);

    return (
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-sm p-3.5 sm:p-4 shadow-md relative overflow-hidden transition-all">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0 flex-1">
            <div className="flex items-center justify-center gap-1.5 px-3 py-1 bg-[var(--accent)]/15 border border-[var(--accent)]/40 rounded-full text-[var(--accent)] shrink-0 font-mono text-xs sm:text-sm font-bold tracking-wider uppercase w-fit">
              <Clock className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>UPCOMING</span>
            </div>
            <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
              <h3 className="text-lg font-bold text-[var(--text-main)] font-mono tracking-wide truncate">
                {nextEvent.title}
              </h3>
              <span className="text-sm border border-[var(--accent)]/30 text-[var(--accent)] px-2 py-0.5 rounded-sm font-mono font-bold shrink-0 w-fit">
                Starts in {startsIn} • {formatDate(nextEvent.start)}
              </span>
            </div>
          </div>
          <div className="shrink-0">
            <button
              onClick={onOpenCalendar}
              title="Full Schedule"
              className="p-2 bg-[var(--bg-card)] hover:bg-[var(--border)] border border-[var(--border-hover)] text-[var(--text-main)] hover:text-[var(--accent)] rounded-sm transition flex items-center justify-center cursor-pointer shadow-sm"
            >
              <Calendar className="w-5 h-5 text-[var(--accent)]" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-sm p-3 px-4 flex items-center justify-between gap-3 font-mono text-base text-[var(--text-muted)]">
      <div className="flex items-center gap-2">
        <Calendar className="w-4 h-4 text-[var(--accent)]" />
        <span>Sea of Thieves Calendar: No active or upcoming events recorded right now.</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={onOpenCalendar}
          className="px-3 py-1 bg-[var(--bg-card)] hover:bg-[var(--border)] text-[var(--accent)] border border-[var(--border)] rounded-sm transition cursor-pointer font-bold"
        >
          View Calendar
        </button>
      </div>
    </div>
  );
};
