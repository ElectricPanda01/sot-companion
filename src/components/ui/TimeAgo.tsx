import React from "react";
import { useNow } from "../../hooks/common";

function relative(iso: string | undefined, now: Date, label: string) {
  if (!iso) return "Not Synced";
  const then = new Date(iso);
  if (isNaN(then.getTime())) return "Invalid Date";
  const secs = Math.floor(Math.max(0, now.getTime() - then.getTime()) / 1000);
  const mins = Math.floor(secs / 60);
  const hours = Math.floor(mins / 60);
  const ago =
    secs < 60 ? `${secs}s` : mins < 60 ? `${mins}m` : hours < 24 ? `${hours}h ${mins % 60}m` : `${Math.floor(hours / 24)}d`;
  return `${label ? `${label} ` : ""}${ago} ago`;
}

/** "Synced 3m ago", refreshed every second (only this text node re-renders). */
export const TimeAgo: React.FC<{ syncedAt?: string; label?: string }> = ({ syncedAt, label = "Synced" }) => {
  const now = useNow(1000);
  return <>{relative(syncedAt, now, label)}</>;
};
