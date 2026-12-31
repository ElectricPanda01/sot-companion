import { AnimatePresence, motion } from "motion/react";
import { Activity, Award, Check, History, Paperclip, RefreshCw, Share2, Timer, Trash2, Trophy, X } from "lucide-react";
import type { ChangeEvent } from "react";
import { useBodyScrollLock, useEscapeKey, useNow } from "../../hooks/common";
import type { SessionTarget, useSession } from "../../hooks/useSession";
import { useTracker } from "../../state/TrackerStateProvider";
import type { MediaItem, SessionSummary, UnlockItem } from "../../types";
import { unlockName } from "../../utils/achievements";
import { formatDuration } from "../../utils/time";
import { CurrencyGrid } from "../ui/CurrencyGrid";
import type { LightboxMedia } from "../ui/Dialogs";
import { MediaStrip } from "../ui/MediaStrip";

type SessionApi = ReturnType<typeof useSession>;

interface Props {
  open: boolean;
  tab: "current" | "history";
  onTabChange: (tab: "current" | "history") => void;
  onClose: () => void;
  session: SessionApi;
  onShare: (summary: SessionSummary, durationMinutes: number) => void;
  onOpenMedia: (media: LightboxMedia) => void;
}

function UploadBar({ progress }: { progress: number }) {
  return (
    <div className="w-full bg-[var(--bg-dark)] h-1.5 rounded overflow-hidden mb-4 shadow-inner" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
      <div className="bg-[var(--accent)] h-full transition-all duration-300 ease-out" style={{ width: `${progress}%` }} />
    </div>
  );
}

function AttachButton({ disabled, onFile }: { disabled: boolean; onFile: (f: File) => void }) {
  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (file) onFile(file);
  };
  return (
    <label
      className={`flex items-center gap-1.5 text-[var(--text-muted)] transition text-sm font-mono uppercase tracking-wider ${
        disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:text-[var(--accent)]"
      }`}
    >
      <Paperclip className="w-3.5 h-3.5" /> {disabled ? "Uploading…" : "Attach Media"}
      <input type="file" className="hidden" accept="image/*,video/*" disabled={disabled} onChange={onChange} />
    </label>
  );
}

function NotesBox({ value, rows, onChange, compact }: { value: string; rows: number; onChange: (v: string) => void; compact?: boolean }) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Session notes"
      placeholder="Add notes for this session (e.g., event active, full galleon)..."
      className={`w-full bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm ${compact ? "p-2" : "p-3"} text-base text-[var(--text-main)]/90 font-mono focus:outline-none focus:border-[var(--accent)] transition`}
      rows={rows}
    />
  );
}

function LiveUnlockList({ title, items, icon, onRemove }: { title: string; items: UnlockItem[]; icon: typeof Award; onRemove: (name: string) => void }) {
  if (items.length === 0) return null;
  const Icon = icon;
  return (
    <div className="space-y-2 mt-6">
      <div className="font-bold text-[var(--text-muted)] uppercase tracking-wider text-base mb-2 font-mono">{title}</div>
      {items.map((u) => {
        const name = unlockName(u);
        return (
          <div key={name} className="flex items-center justify-between bg-[var(--bg-card)] border border-[var(--border)] px-4 py-3 rounded-sm text-lg group hover:border-[var(--border-hover)] transition">
            <span className="text-[var(--text-main)]/90 font-sans font-medium flex items-center gap-2">
              <Icon className="w-4 h-4 text-success flex-shrink-0" />
              <span>{name}</span>
            </span>
            <div className="flex items-center gap-3">
              <span className="text-success font-bold text-base uppercase tracking-wider">Unlocked</span>
              <button
                type="button"
                onClick={() => onRemove(name)}
                className="text-[var(--text-muted)] hover:text-danger p-1 rounded-sm hover:bg-red-500/10 transition cursor-pointer"
                aria-label={`Remove ${name} from session`}
                title="Remove from session"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function HistoryUnlockChip({ name, kind, onRemove }: { name: string; kind: "commendations" | "achievements"; onRemove: () => void }) {
  const isComm = kind === "commendations";
  const Icon = isComm ? Award : Trophy;
  return (
    <span
      className={`${isComm ? "bg-amber-900/20 text-warning/80 border-amber-900/40" : "bg-blue-900/20 text-info/80 border-blue-900/40"} text-base px-2 py-1 rounded-sm border font-mono flex items-center gap-1.5 group`}
      title={isComm ? "Commendation Unlocked" : "Achievement Unlocked"}
    >
      <Icon className={`w-3.5 h-3.5 flex-shrink-0 ${isComm ? "text-warning" : "text-info"}`} />
      <span>{name}</span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        className="text-[var(--text-muted)] hover:text-danger hover:bg-red-500/20 rounded p-0.5 ml-1 transition cursor-pointer inline-flex items-center justify-center"
        aria-label={`Remove ${name} from session`}
        title={`Remove "${name}" from this session`}
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </span>
  );
}

export function SessionTrackerModal({ open, tab, onTabChange, onClose, session, onShare, onOpenMedia }: Props) {
  const { state } = useTracker();
  useBodyScrollLock(open);
  useEscapeKey(onClose, open);
  const now = useNow(10000, open && !!state.sessionActive);

  const durationMinutes =
    state.sessionActive && state.sessionStartTime ? Math.max(0, Math.floor((now.getTime() - new Date(state.sessionStartTime).getTime()) / 60000)) : 0;
  const stats = state.currentSessionStats;
  const live = stats && !stats.error ? stats.current_session : undefined;
  const uploading = !!session.upload;
  const progressFor = (target: SessionTarget) => (session.upload && session.upload.target === target ? session.upload.progress : null);
  const openMedia = (m: MediaItem, idx: number) => onOpenMedia({ src: m.url, name: `Attachment ${idx + 1}`, type: m.type });

  const tabButton = (id: "current" | "history", label: string) => (
    <button
      role="tab"
      aria-selected={tab === id}
      onClick={() => onTabChange(id)}
      className={`px-3 py-1.5 text-base font-mono tracking-wider rounded-sm transition ${
        tab === id ? "bg-[var(--border)] text-[var(--text-main)] font-bold" : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
      }`}
    >
      {label}
    </button>
  );

  const history = state.sessionHistory || [];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 m-0 bg-[var(--bg-dark)]/80 backdrop-blur-sm cursor-pointer"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="session-tracker-title"
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            className="relative w-[94%] sm:w-[88%] lg:w-[75%] max-w-4xl max-h-[85vh] flex flex-col bg-[var(--bg-app)] border border-[var(--border-hover)] rounded-md shadow-2xl overflow-hidden font-sans text-[var(--text-main)] cursor-default"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--bg-card)] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Activity className="w-5 h-5 text-[var(--accent)]" />
                <h2 id="session-tracker-title" className="text-lg font-bold text-[var(--text-main)] uppercase tracking-widest font-mono flex items-center gap-2">
                  Session Tracker
                  {session.isAnalyzing && (
                    <span title="Syncing...">
                      <RefreshCw className="w-4 h-4 text-[var(--accent)] animate-spin" />
                    </span>
                  )}
                </h2>
              </div>
              <div className="flex items-center gap-4">
                <div role="tablist" className="flex bg-[var(--bg-dark)] rounded-sm border border-[var(--border-hover)] p-1">
                  {tabButton("current", "CURRENT")}
                  {tabButton("history", "HISTORY")}
                </div>
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-full bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--accent)] transition cursor-pointer"
                  aria-label="Close Session Tracker"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto flex-1 bg-[var(--bg-dark)] flex flex-col">
              {tab === "current" &&
                (!state.sessionActive ? (
                  <div className="flex flex-col items-center justify-center flex-1 py-12 space-y-4 my-auto">
                    <Activity className="w-8 h-8 text-[var(--text-muted)] mx-auto mb-3" />
                    <p className="text-[var(--text-muted)]/80 font-mono text-base uppercase tracking-widest text-center">No active session.</p>
                    <p className="text-[var(--text-muted)] text-base mt-2 text-center max-w-md">
                      Start a new session to track gold, doubloons, ancient coins, faction levels, commendations, and achievements during your current voyage.
                    </p>
                    <button
                      onClick={() => void session.start()}
                      className="mt-6 px-6 py-3 bg-[var(--accent)] text-[var(--bg-dark)] font-bold uppercase tracking-wider text-lg rounded-sm hover:bg-amber-400 transition"
                    >
                      Start New Session
                    </button>
                  </div>
                ) : session.isAnalyzing && !stats ? (
                  <div className="flex flex-col items-center justify-center flex-1 py-12 space-y-4 my-auto">
                    <RefreshCw className="w-8 h-8 text-[var(--accent)] animate-spin" />
                    <p className="text-[var(--text-muted)] font-mono text-base text-center">Consulting the Pirate Lord's ledgers...</p>
                  </div>
                ) : live ? (
                  <div className="space-y-6 flex flex-col justify-center flex-1 my-auto">
                    <div className="flex items-center justify-between bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-sm">
                      <div className="flex items-center gap-3">
                        <Timer className="w-6 h-6 text-[#a3e635] animate-pulse" />
                        <div>
                          <div className="text-[var(--text-muted)] font-mono text-sm sm:text-base uppercase tracking-wider">Session Duration</div>
                          <div className="text-[var(--text-main)] font-bold text-lg sm:text-xl">{formatDuration(durationMinutes)}</div>
                        </div>
                      </div>
                    </div>

                    <CurrencyGrid earned={live.currencies_earned} variant="large" />

                    <div className="mb-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[var(--text-muted)] font-mono text-sm sm:text-base uppercase tracking-wider">Session Notes</span>
                        <AttachButton disabled={uploading} onFile={(f) => session.attachMedia(null, f)} />
                      </div>
                      {progressFor(null) !== null && <UploadBar progress={progressFor(null)!} />}
                      <MediaStrip media={state.sessionMedia || []} onOpen={openMedia} onDelete={(m) => session.deleteMedia(null, m.url)} />
                      <NotesBox value={state.sessionNotes || ""} rows={3} onChange={(v) => session.setNotes(null, v)} />
                    </div>

                    {(live.faction_advancement?.length || 0) > 0 && (
                      <div className="space-y-2 mt-6">
                        <div className="font-bold text-[var(--text-muted)] uppercase tracking-wider text-base mb-2 font-mono">Faction Advancement</div>
                        {live.faction_advancement!.map((f) => (
                          <div key={f.faction} className="flex flex-wrap items-center justify-between bg-[var(--bg-card)] border border-[var(--border)] px-4 py-3 rounded-sm text-lg gap-3">
                            <span className="text-[var(--text-main)]/90 font-sans font-medium">{f.faction}</span>
                            <div className="flex items-center gap-3">
                              <span className="text-success font-bold">+{f.levels_gained} Levels</span>
                              <span className="text-[var(--text-muted)]/80 text-base font-mono">Level {f.new_level}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <LiveUnlockList title="New Commendations" icon={Award} items={live.new_unlocks?.commendations || []} onRemove={(n) => session.removeUnlock(null, "commendations", n)} />
                    <LiveUnlockList title="New Achievements" icon={Trophy} items={live.new_unlocks?.achievements || []} onRemove={(n) => session.removeUnlock(null, "achievements", n)} />
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center flex-1 py-12 my-auto">
                    <p className="text-[var(--text-muted)]/80 text-center font-mono text-base">{stats?.error || "No data."}</p>
                  </div>
                ))}

              {tab === "history" && (
                <div className="space-y-4 flex flex-col flex-1">
                  {history.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 space-y-4 flex-1 my-auto">
                      <History className="w-8 h-8 text-[var(--text-muted)] mx-auto mb-3" />
                      <p className="text-[var(--text-muted)]/80 font-mono text-base uppercase tracking-widest text-center">No past sessions recorded.</p>
                      <p className="text-[var(--text-muted)] text-base mt-2 text-center max-w-md">Start a session and end it to log your haul.</p>
                    </div>
                  ) : (
                    history
                      .map((entry, idx) => {
                        const s = entry?.current_session;
                        if (!s) return null;
                        const key = s.timestamp || `session-${idx}`;
                        const progress = progressFor(idx);
                        return (
                          <div key={key} className="bg-[var(--bg-card)] border border-[var(--border)] rounded-sm p-4 relative overflow-hidden">
                            <div className="absolute top-0 right-0 flex items-stretch h-8">
                              <div className="bg-[var(--border)] px-2 flex items-center justify-center rounded-bl-sm text-sm sm:text-base font-mono text-[var(--text-muted)] font-bold">
                                {new Date(s.timestamp || Date.now()).toLocaleDateString()}
                              </div>
                              <button
                                onClick={() => session.deleteHistory(idx)}
                                className="bg-red-900/20 hover:bg-red-900/40 text-danger w-8 h-full flex items-center justify-center rounded-bl-sm ml-[1px] transition"
                                aria-label={`Delete session ${idx + 1}`}
                                title="Delete Session"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                            <h3 className="text-success font-bold text-base uppercase tracking-widest font-mono mb-1">Session #{idx + 1}</h3>
                            <div className="text-[var(--text-muted)] font-mono text-sm sm:text-base uppercase mb-3 flex items-center justify-between">
                              <div className="flex items-center gap-1.5">
                                <Timer className="w-4 h-4 text-[var(--text-muted)]/80" />
                                {s.duration_minutes !== undefined ? formatDuration(s.duration_minutes).toUpperCase() : "DURATION UNKNOWN"}
                              </div>
                              <button
                                onClick={() => onShare(s, s.duration_minutes || 0)}
                                className="px-2 py-1 bg-blue-500/20 hover:bg-blue-500/40 text-info border border-blue-500/30 rounded-sm transition text-sm font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                                title="Share Session"
                              >
                                <Share2 className="w-3.5 h-3.5" /> Share
                              </button>
                            </div>

                            <CurrencyGrid earned={s.currencies_earned} variant="compact" />

                            <div className="mb-4">
                              <MediaStrip media={s.media || []} onOpen={openMedia} onDelete={(m) => session.deleteMedia(idx, m.url)} />
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-[var(--text-muted)] font-mono text-sm sm:text-base uppercase tracking-wider">Session Notes</span>
                                <AttachButton disabled={uploading} onFile={(f) => session.attachMedia(idx, f)} />
                              </div>
                              {progress !== null && <UploadBar progress={progress} />}
                              <NotesBox compact value={s.notes || ""} rows={2} onChange={(v) => session.setNotes(idx, v)} />
                            </div>

                            {(s.eventLogs?.length || 0) > 0 && (
                              <div className="border-t border-[var(--border)] pt-3 mt-3">
                                <h4 className="text-[var(--text-muted)] font-mono text-sm sm:text-base uppercase tracking-wider mb-2">Event Logs</h4>
                                <div className="space-y-2">
                                  {s.eventLogs!.map((log) => (
                                    <div key={log.id} className="bg-[var(--bg-dark)] p-2 rounded-sm border border-[var(--border)]/50 text-base font-mono">
                                      <div className="flex justify-between items-center text-[var(--text-muted)] mb-1">
                                        <span>{new Date(log.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                                      </div>
                                      <div className="text-[var(--text-main)] font-bold">{log.eventName}</div>
                                      {log.notes && <div className="text-[var(--text-muted)] mt-1">{log.notes}</div>}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {((s.faction_advancement?.length || 0) > 0 || (s.new_unlocks?.commendations?.length || 0) > 0 || (s.new_unlocks?.achievements?.length || 0) > 0) && (
                              <div className="border-t border-[var(--border)] pt-3 mt-3 flex flex-wrap gap-2">
                                {s.faction_advancement?.map((f) => (
                                  <span key={`f-${f.faction}`} className="bg-[var(--border)]/50 text-[var(--text-main)]/90 text-base px-2 py-1 rounded-sm border border-[var(--border-hover)]/50 font-mono flex items-center gap-1">
                                    <span className="text-success font-bold">+{f.levels_gained}</span> {f.faction}
                                  </span>
                                ))}
                                {(["commendations", "achievements"] as const).flatMap((kind) =>
                                  (s.new_unlocks?.[kind] || []).map((u) => {
                                    const name = unlockName(u);
                                    return <HistoryUnlockChip key={`${kind}-${name}`} name={name} kind={kind} onRemove={() => session.removeUnlock(idx, kind, name)} />;
                                  }),
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                      .reverse()
                  )}
                </div>
              )}
            </div>

            {tab === "current" && state.sessionActive && (
              <div className="px-5 py-4 border-t border-[var(--border)] bg-[var(--bg-card)] flex items-center justify-between gap-3">
                <div className="flex items-center text-base text-[var(--text-muted)] font-mono">
                  STARTED: {new Date(state.sessionStartTime || "").toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </div>
                <div className="flex justify-end gap-3">
                  <button
                    onClick={onClose}
                    className="px-4 py-2 bg-transparent text-[var(--text-main)]/90 hover:text-[var(--text-main)] border border-[var(--border-hover)] hover:border-[var(--text-muted)] transition rounded-sm text-lg font-bold uppercase tracking-wide"
                  >
                    Keep Sailing
                  </button>
                  <button
                    onClick={() => live && onShare(live, durationMinutes)}
                    disabled={!live}
                    className="px-4 py-2 bg-blue-500 hover:bg-blue-400 disabled:opacity-40 disabled:cursor-not-allowed text-[var(--bg-dark)] transition rounded-sm text-lg font-bold uppercase tracking-wide flex items-center gap-2"
                  >
                    <Share2 className="w-4 h-4" /> Share
                  </button>
                  <button
                    onClick={async () => {
                      await session.end();
                      onTabChange("history");
                    }}
                    disabled={uploading}
                    className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[var(--bg-dark)] transition rounded-sm text-lg font-bold uppercase tracking-wide flex items-center gap-2"
                  >
                    <Check className="w-4 h-4" /> {uploading ? "Uploading..." : "End Session"}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
