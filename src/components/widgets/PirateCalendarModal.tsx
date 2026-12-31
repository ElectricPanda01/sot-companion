import React, { useState } from "react";
import { useBodyScrollLock, useEscapeKey } from "../../hooks/common";
import { SotCalendarEvent } from "../../types";
import {
  Calendar,
  X,
  ChevronLeft,
  ChevronRight,
  Flame,
  Clock,
  ExternalLink,
  RefreshCw } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface PirateCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  events: SotCalendarEvent[];
  isLoading: boolean;
  onRefresh: () => Promise<void>;
  lastFetchedAt?: string;
}

export const PirateCalendarModal: React.FC<PirateCalendarModalProps> = ({
  isOpen,
  onClose,
  events,
  isLoading,
  onRefresh,
  lastFetchedAt
}) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedEvent, setSelectedEvent] = useState<SotCalendarEvent | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [expandedDay, setExpandedDay] = useState<number | null>(null);
  useBodyScrollLock(isOpen);
  useEscapeKey(() => (selectedEvent ? setSelectedEvent(null) : onClose()), isOpen);
  React.useEffect(() => {
    if (!isOpen) {
      setSelectedEvent(null);
      setExpandedDay(null);
    }
  }, [isOpen]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfWeek = new Date(year, month, 1).getDay();

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  // Bucket events by day once per month/events change instead of filtering every event for every cell on each render.
  const eventsByDay = React.useMemo(() => {
    const map = new Map<number, SotCalendarEvent[]>();
    const parsed = events.map((e) => ({ e, start: new Date(e.start).getTime(), end: new Date(e.end).getTime() }));
    for (let day = 1; day <= daysInMonth; day++) {
      const dayStart = new Date(year, month, day).getTime();
      const dayEnd = new Date(year, month, day, 23, 59, 59).getTime();
      map.set(day, parsed.filter((p) => p.start <= dayEnd && p.end >= dayStart).map((p) => p.e));
    }
    return map;
  }, [events, year, month, daysInMonth]);
  const getEventsForDay = (dayNum: number) => eventsByDay.get(dayNum) || [];
  const today = new Date();

  const isEventActive = (e: SotCalendarEvent) => {
    const now = new Date();
    return new Date(e.start) <= now && new Date(e.end) >= now;
  };

  const formatDateRange = (startStr: string, endStr: string) => {
    try {
      const s = new Date(startStr);
      const e = new Date(endStr);
      const opts: Intl.DateTimeFormatOptions = {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit"
      };
      return `${s.toLocaleDateString(undefined, opts)} – ${e.toLocaleDateString(undefined, opts)}`;
    } catch {
      return `${startStr} - ${endStr}`;
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div 
        className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-black/80 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2 }}
          className="relative w-[94%] sm:w-[88%] lg:w-[75%] max-w-4xl max-h-[85vh] bg-[var(--bg-app)] border border-[var(--border-hover)] rounded-md shadow-2xl overflow-hidden flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          
          <div className="p-5 bg-[var(--bg-card)] border-b border-[var(--border)] flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm text-[var(--accent)]">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold font-mono text-[var(--text-main)] uppercase tracking-wider flex items-center gap-2">
                  <span>The Pirate Calendar</span>
                  <span className="text-base px-2 py-0.5 bg-[var(--accent)]/10 border border-[var(--accent)]/30 text-[var(--accent)] rounded-full font-normal">
                    Sea of Thieves Events
                  </span>
                </h2>
                <p className="text-base text-[var(--text-muted)] font-mono">
                  Synced directly from Rare Thief &amp; official Sea of Thieves schedule
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleManualRefresh}
                disabled={isRefreshing || isLoading}
                className="h-10 px-3 bg-[var(--bg-dark)] hover:bg-[var(--border)] text-[var(--accent)] border border-[var(--border-hover)] rounded-sm text-base font-mono font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Rescrape latest events with headless browser"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
                <span className="hidden sm:inline">{isRefreshing ? "Syncing..." : "Sync Calendar"}</span>
              </button>

              <button onClick={onClose} className="h-10 w-10 bg-[var(--bg-dark)] hover:bg-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-main)] border border-[var(--border-hover)] rounded-sm transition flex items-center justify-center cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {selectedEvent ? (
              <div className="animate-in fade-in zoom-in-95 duration-200">
                <button
                  onClick={() => setSelectedEvent(null)}
                  className="mb-4 px-3 py-1.5 bg-[var(--bg-dark)] hover:bg-[var(--border)] text-[var(--text-main)] border border-[var(--border-hover)] rounded-sm transition flex items-center gap-2 cursor-pointer font-mono text-base font-bold"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Back to Calendar
                </button>
                <div className="p-5 sm:p-8 bg-[var(--bg-card)] border border-[var(--accent)]/50 rounded-sm shadow-xl space-y-5">
                  <div className="flex items-center gap-3 flex-wrap border-b border-[var(--border)] pb-4">
                    {isEventActive(selectedEvent) ? (
                      <span className="px-3 py-1 bg-[var(--accent)]/20 text-[var(--accent)] border border-[var(--accent)]/40 rounded text-base font-mono font-bold flex items-center gap-2">
                        <Flame className="w-4 h-4 text-[var(--accent)]" />
                        LIVE NOW
                      </span>
                    ) : (
                      <span className="px-3 py-1 bg-sky-500/20 text-sky-300 border border-sky-500/40 rounded text-base font-mono font-bold flex items-center gap-2">
                        <Clock className="w-4 h-4 text-sky-300" />
                        SCHEDULED
                      </span>
                    )}
                    {selectedEvent.type && (
                      <span className="px-3 py-1 bg-[var(--bg-dark)] border border-[var(--border)] text-[var(--accent)] rounded text-base font-mono">
                        {selectedEvent.type}
                      </span>
                    )}
                  </div>
                  
                  <h4 className="text-2xl sm:text-3xl font-bold font-mono text-[var(--text-main)] leading-tight">
                    {selectedEvent.title}
                  </h4>
                  
                  <div className="flex items-center gap-2 text-base sm:text-lg font-mono text-[var(--text-muted)] bg-[var(--bg-dark)] p-3 rounded-sm border border-[var(--border)]">
                    <Clock className="w-5 h-5 text-[var(--accent)] shrink-0" />
                    <span>{formatDateRange(selectedEvent.start, selectedEvent.end)}</span>
                  </div>
                  
                  {selectedEvent.imageUrl && (
                    <div className="rounded-sm overflow-hidden border border-[var(--border)] bg-[var(--bg-dark)]">
                      <img src={selectedEvent.imageUrl} alt={selectedEvent.title} className="w-full h-auto object-cover max-h-[300px]" />
                    </div>
                  )}
                  {selectedEvent.description && (
                    <div className="text-base sm:text-lg text-[var(--text-main)]/90 leading-relaxed font-sans bg-[var(--bg-app)] p-5 rounded-sm border border-[var(--border)] shadow-inner prose prose-invert max-w-none [&_a]:text-[var(--accent)] [&_a]:underline">
                      <Markdown 
                        remarkPlugins={[remarkGfm]}
                        components={{
                          a: ({ node: _node, ...props }) => (
                            <a {...props} target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] underline" />
                          ),
                        }}
                      >
                        {selectedEvent.description}
                      </Markdown>
                    </div>
                  )}
                  
                  {selectedEvent.link && (
                    <div className="pt-4 border-t border-[var(--border)] flex flex-wrap items-center gap-3">
                      <a
                        href={selectedEvent.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--accent)] hover:brightness-110 text-[var(--bg-dark)] font-bold rounded-sm transition cursor-pointer uppercase tracking-wider text-base"
                      >
                        <span>Add to Your Calendar</span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                      <a
                        href="https://calendar.seaofthieves.rarethief.com/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-transparent text-[var(--text-main)] border border-white hover:bg-white hover:text-black font-bold rounded-sm transition cursor-pointer uppercase tracking-wider text-base"
                      >
                        <span>Open on Rare Thief</span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="animate-in fade-in duration-200 space-y-4">
                
                <div className="flex items-center justify-between gap-4 bg-[var(--bg-card)]/50 p-3 rounded-sm border border-[var(--border)]">
                  <div className="flex items-center gap-2">
                    <button onClick={handlePrevMonth} className="h-9 w-9 bg-[var(--bg-dark)] hover:bg-[var(--border)] text-[var(--text-main)] border border-[var(--border-hover)] rounded-sm transition flex items-center justify-center cursor-pointer" title="Previous month"><ChevronLeft className="w-5 h-5" /></button>
                    <button onClick={handleToday} className="h-9 px-3 bg-[var(--bg-dark)] hover:bg-[var(--border)] text-[var(--accent)] border border-[var(--border-hover)] text-base font-mono font-bold rounded-sm transition flex items-center justify-center cursor-pointer">Today</button>
                    <button onClick={handleNextMonth} className="h-9 w-9 bg-[var(--bg-dark)] hover:bg-[var(--border)] text-[var(--text-main)] border border-[var(--border-hover)] rounded-sm transition flex items-center justify-center cursor-pointer" title="Next month"><ChevronRight className="w-5 h-5" /></button>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold font-mono text-[var(--text-main)] uppercase tracking-wider">
                    {monthNames[month]} {year}
                  </h3>
                  <div className="text-base font-mono text-[var(--text-muted)] hidden sm:block">
                    {events.length} events listed
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1 bg-[var(--border)] p-1 rounded-sm border border-[var(--border)]">
                  
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((dayName) => (
                    <div
                      key={dayName}
                      className="bg-[var(--bg-card)] py-1.5 text-center text-base font-mono font-bold text-[var(--accent)] uppercase tracking-wider"
                    >
                      {dayName}
                    </div>
                  ))}
                  
                  {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
                    <div key={`blank-${idx}`} className="bg-[var(--bg-dark)]/40 min-h-[70px] sm:min-h-[85px] p-1 opacity-25"></div>
                  ))}
                  
                  {Array.from({ length: daysInMonth }).map((_, idx) => {
                    const dayNum = idx + 1;
                    const dayEvents = getEventsForDay(dayNum);
                    const isToday = today.getDate() === dayNum && today.getMonth() === month && today.getFullYear() === year;
                    const visibleEvents = expandedDay === dayNum ? dayEvents : dayEvents.slice(0, 3);

                    return (
                      <div
                        key={`day-${dayNum}`}
                        className={`bg-[var(--bg-app)] min-h-[70px] sm:min-h-[85px] p-1 flex flex-col justify-between transition border ${
                          isToday
                            ? "border-[var(--accent)] bg-[var(--accent)]/5"
                            : "border-[var(--border)]/50 hover:border-[var(--border-hover)]"
                        }`}
                      >
                        <div className="flex justify-between items-center mb-1">
                          <span
                            className={`text-base font-mono font-bold px-1.5 py-0.5 rounded ${
                              isToday
                                ? "bg-[var(--accent)] text-[var(--bg-dark)]"
                                : "text-[var(--text-muted)]"
                            }`}
                          >
                            {dayNum}
                          </span>
                          {dayEvents.some(isEventActive) && (
                            <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-ping" title="Active Event"></span>
                          )}
                        </div>
                        <div className="flex-1 space-y-1 overflow-hidden">
                          {visibleEvents.map((e) => {
                            const active = isEventActive(e);
                            return (
                              <button
                                key={e.id}
                                onClick={() => setSelectedEvent(e)}
                                className={`w-full text-left text-base p-1 rounded font-mono truncate transition cursor-pointer border block ${
                                  active
                                    ? "bg-[var(--accent)]/20 text-[var(--accent)] border-[var(--accent)]/50 font-bold"
                                    : "bg-[var(--bg-card)] text-[var(--text-main)] border-[var(--border)] hover:border-[var(--accent)]"
                                }`}
                                title={e.title}
                              >
                                {active ? "🔥 " : "• "}
                                {e.title}
                              </button>
                            );
                          })}
                          {dayEvents.length > 3 && expandedDay !== dayNum && (
                            <button
                              onClick={() => setExpandedDay(dayNum)}
                              className="text-base text-[var(--accent)] font-mono px-1 hover:underline cursor-pointer"
                            >
                              +{dayEvents.length - 3} more
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          
          <div className="px-4 py-2.5 bg-[var(--bg-card)] border-t border-[var(--border)] text-base font-mono text-[var(--text-muted)] flex flex-wrap items-center justify-between gap-2">
            <div>
              {lastFetchedAt ? (
                <span>Last Synced: {new Date(lastFetchedAt).toLocaleString()}</span>
              ) : (
                <span>Synced via Headless Browser</span>
              )}
            </div>

            <button
              onClick={onClose}
              className="px-4 py-1.5 bg-[var(--accent)] hover:brightness-110 text-[var(--bg-dark)] font-bold rounded-sm transition cursor-pointer uppercase tracking-wider"
            >
              Close Calendar
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
