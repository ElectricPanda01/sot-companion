/** "2h 5m" from a number of minutes (tolerates undefined/NaN). */
export function formatDuration(totalMinutes?: number | null): string {
  const m = Math.max(0, Math.floor(Number(totalMinutes) || 0));
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

/** "mm:ss", or "h:mm:ss" once an hour has passed. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatShortDateTime(iso?: string | number | Date): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** Days until the next local month boundary (the in-game ledger reset). */
export function getLedgerResetState(now: Date) {
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  // Compensate for a daylight-saving change inside the month, which would otherwise add/remove an hour.
  const dstShiftMs = (now.getTimezoneOffset() - nextMonth.getTimezoneOffset()) * 60000;
  const diffDays = (nextMonth.getTime() - now.getTime() + dstShiftMs) / 86400000;
  const isLessThanDay = diffDays < 1;
  return {
    text: isLessThanDay ? "Ledger Resets in less than a day" : `Ledger Resets in ${Math.ceil(diffDays)} days`,
    isWeekAway: diffDays <= 7,
    isLessThanDay,
  };
}

/** yyyymmdd for attachment names. */
export function compactDate(d = new Date()): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}
