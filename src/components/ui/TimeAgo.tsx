import React, { useState, useEffect } from 'react';

const getRelativeSyncTime = (syncedAtStr: string | undefined, now: Date) => {
  if (!syncedAtStr) return "Not Synced";
  try {
    const syncedAt = new Date(syncedAtStr);
    const diffMs = Math.max(0, now.getTime() - syncedAt.getTime());
    const diffSecs = Math.floor(diffMs / 1000);
    
    if (diffSecs < 60) {
      return `Synced ${diffSecs}s ago`;
    }
    const diffMins = Math.floor(diffSecs / 60);
    
    if (diffMins < 60) {
      return `Synced ${diffMins}m ago`;
    }
    
    const diffHours = Math.floor(diffMins / 60);
    const remainingMins = diffMins % 60;
    
    if (diffHours < 24) {
      return `Synced ${diffHours}h ${remainingMins}m ago`;
    }
    
    const diffDays = Math.floor(diffHours / 24);
    return `Synced ${diffDays}d ago`;
  } catch (e) {
    return "Invalid Date";
  }
};

export const TimeAgo: React.FC<{ syncedAt?: string }> = ({ syncedAt }) => {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  return <>{getRelativeSyncTime(syncedAt, now)}</>;
};
