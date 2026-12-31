import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { TimeAgo } from "../ui/TimeAgo";

type Sources = Awaited<ReturnType<typeof api.scrapeStatus>>["sources"];

const LABELS: Record<string, string> = {
  calendar: "Event Calendar (Rare Thief)",
  adventures: "Adventures at Sea (sotdb.gg)",
  tallTales: "Tall Tales (sotdb.gg)",
  creatorCrew: "Creator Crew (sotdb.gg)",
  grades: "Grades & Rewards (sotdb.gg)",
  milestones: "Milestones (sotdb.gg)",
  catalog: "Full sotdb.gg crawl",
};

/** Force re-cache button plus the last result of every scraper, so failures are visible without the server log. */
export function DataCachePanel() {
  const [sources, setSources] = useState<Sources>({});
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [error, setError] = useState("");

  const refreshStatus = useCallback(() => {
    api
      .scrapeStatus()
      .then((r) => setSources(r.sources))
      .catch(() => undefined);
  }, []);

  useEffect(refreshStatus, [refreshStatus]);

  useEffect(() => {
    if (state !== "done" && state !== "error") return;
    const t = setTimeout(() => setState("idle"), 4000);
    return () => clearTimeout(t);
  }, [state]);

  const recache = async () => {
    setState("running");
    setError("");
    try {
      await api.forceRecache();
      setState("done");
    } catch (err) {
      setError((err as Error).message);
      setState("error");
    } finally {
      refreshStatus();
    }
  };

  const entries = Object.keys(LABELS).filter((k) => sources[k]);

  return (
    <div className="space-y-4">
      <button
        onClick={recache}
        disabled={state === "running"}
        className="bg-[var(--bg-dark)] hover:bg-[var(--border)] disabled:opacity-60 disabled:cursor-wait border border-[var(--border-hover)] text-[var(--text-main)] px-4 py-2 font-mono uppercase tracking-wider text-sm transition-colors rounded-sm shadow-sm inline-flex items-center gap-2"
      >
        {state === "running" && <Loader2 className="w-4 h-4 animate-spin" />}
        {state === "running" ? "Re-caching… (about a minute)" : state === "done" ? "✓ Re-cache complete" : state === "error" ? "✗ Re-cache failed" : "Force Re-cache Global Data"}
      </button>
      {state === "error" && <p className="text-danger font-mono text-sm">{error}</p>}

      {entries.length > 0 && (
        <ul className="space-y-1.5 text-sm font-mono" aria-label="Data source status">
          {entries.map((key) => {
            const s = sources[key];
            const failed = !!s.lastError && (!s.lastSuccess || (s.lastAttempt && s.lastAttempt > s.lastSuccess));
            return (
              <li key={key} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 bg-black/20 border border-[var(--border)] rounded-sm px-2.5 py-1.5">
                {s.running ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--text-muted)]" />
                ) : failed ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-danger" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                )}
                <span className="text-[var(--text-main)]/90">{LABELS[key]}</span>
                {typeof s.itemCount === "number" && <span className="text-[var(--text-muted)]">· {s.itemCount.toLocaleString()} items</span>}
                {s.lastSuccess && (
                  <span className="text-[var(--text-muted)]">
                    · updated <TimeAgo syncedAt={s.lastSuccess} label="" />
                  </span>
                )}
                {failed && <span className="w-full text-danger/90">Last attempt failed: {s.lastError}</span>}
                {s.warnings?.length > 0 && <span className="w-full text-warning/80">{s.warnings.slice(0, 3).join(" · ")}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
