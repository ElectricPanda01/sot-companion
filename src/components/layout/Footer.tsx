import { memo } from "react";
import type { SyncStatus } from "../../hooks/useSotProfileSync";
import { TimeAgo } from "../ui/TimeAgo";

export const THEMES: { value: string; label: string }[] = [
  { value: "theme-default", label: "Pirate Gold" },
  { value: "theme-ocean", label: "Deep Ocean" },
  { value: "theme-ghost", label: "Ghost Ship" },
  { value: "theme-reaper", label: "Reaper's Mark" },
  { value: "theme-ashen", label: "Ashen Winds" },
  { value: "theme-athena", label: "Athena's Fortune" },
  { value: "theme-sunken", label: "Sunken Kingdom" },
  { value: "theme-merchant", label: "Merchant Alliance" },
  { value: "theme-bones", label: "Pale Rider" },
  { value: "theme-obsidian", label: "Obsidian" },
];

interface Props {
  hasData: boolean;
  isSyncing: boolean;
  syncStatus: SyncStatus | null;
  theme: string;
  onThemeChange: (theme: string) => void;
}

function SyncIndicator({ hasData, isSyncing, syncStatus }: Pick<Props, "hasData" | "isSyncing" | "syncStatus">) {
  const dot = (color: string, pulse = false) => <span className={`w-1.5 h-1.5 rounded-full ${color} ${pulse ? "animate-pulse" : ""}`} />;
  if (!hasData && !isSyncing)
    return (
      <span className="text-danger flex items-center gap-1.5 font-bold">
        {dot("bg-danger")} Not Synced
      </span>
    );
  if (isSyncing)
    return (
      <span className="text-warning flex items-center gap-1.5 font-bold">
        {dot("bg-warning", true)} Waiting to Sync
      </span>
    );
  if (syncStatus?.success)
    return (
      <span className="text-success flex items-center gap-1.5 font-bold">
        {dot("bg-success")} <TimeAgo syncedAt={syncStatus.syncedAt} />
      </span>
    );
  return (
    <span className="text-warning flex items-center gap-1.5 font-bold">
      {dot("bg-warning")} Waiting to Sync
    </span>
  );
}

export const Footer = memo(function Footer({ hasData, isSyncing, syncStatus, theme, onThemeChange }: Props) {
  return (
    <footer className="pointer-events-auto w-full bg-[var(--bg-app)]/95 backdrop-blur-md border-t border-[var(--border)] shadow-[0_-4px_12px_rgba(0,0,0,0.4)] h-auto min-h-[56px] py-3 sm:py-0 flex items-center">
      <div className="w-full h-full px-4 sm:px-6 lg:px-8 grid grid-cols-1 sm:grid-cols-3 gap-y-2 items-center text-[var(--text-muted)]/80 font-mono text-sm md:text-base">
        <div className="flex justify-center sm:justify-start">
          <div className="flex items-center">
            Created by:
            <a
              href="https://discordapp.com/users/electricpanda01"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--accent)] font-bold hover:underline flex items-center gap-1 sm:gap-1.5 ml-1 sm:ml-1.5"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 127.14 96.36" className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" aria-hidden="true">
                <path d="M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.79,32.65-1.71,56.6.54,80.21h0A105.73,105.73,0,0,0,32.71,96.36,77.7,77.7,0,0,0,39.6,85.25a68.42,68.42,0,0,1-10.85-5.18c.91-.66,1.8-1.34,2.66-2a75.57,75.57,0,0,0,64.32,0c.87.71,1.76,1.39,2.66,2a68.68,68.68,0,0,1-10.87,5.19,77,77,0,0,0,6.89,11.1,105.25,105.25,0,0,0,32.19-16.14c2.64-27.38-4.51-51.11-19.32-72.1M42.63,65.22C36.14,65.22,30.8,59.2,30.8,51.81s5.2-13.43,11.83-13.43,11.9,6.11,11.83,13.43C54.46,59.2,49.23,65.22,42.63,65.22Zm41.88,0c-6.49,0-11.83-6.02-11.83-13.41s5.2-13.43,11.83-13.43,11.9,6.11,11.83,13.43C96.34,59.2,91.1,65.22,84.51,65.22Z" />
              </svg>{" "}
              electricpanda01
            </a>
          </div>
        </div>
        <div className="justify-center hidden sm:flex items-center gap-2">
          <SyncIndicator hasData={hasData} isSyncing={isSyncing} syncStatus={syncStatus} />
        </div>
        <div className="flex justify-center sm:justify-end items-center gap-2">
          <label htmlFor="theme-select" className="mr-1 sm:mr-2 tracking-wide text-sm sm:text-base font-bold">
            Theme:
          </label>
          <select
            id="theme-select"
            value={theme}
            onChange={(e) => onThemeChange(e.target.value)}
            className="bg-[var(--bg-dark)] text-[var(--text-main)] border border-[var(--border)] rounded-sm px-1 sm:px-2 py-0.5 sm:py-1 focus:outline-none focus:border-[var(--accent)] transition cursor-pointer max-w-[120px] sm:max-w-none text-sm sm:text-base"
          >
            {THEMES.map((t) => (
              <option key={t.value} className="bg-[var(--bg-dark)] text-[var(--text-main)]" value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </footer>
  );
});
