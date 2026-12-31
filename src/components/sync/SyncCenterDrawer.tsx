import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown, ExternalLink, Play, RefreshCw, Sparkles, Square, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, getAppToken } from "../../api/client";
import { useBodyScrollLock, useEscapeKey } from "../../hooks/common";
import { useResize } from "../../hooks/useResize";
import { buildBookmarklet } from "../../utils/bookmarklet";
import { copyTextToClipboard } from "../../utils/clipboard";

/** Auto-sync settings, fetched once and saved as a partial update. */
export function useAutoSyncSettings() {
  const [autoStart, setAutoStart] = useState(false);
  const [interval, setIntervalMinutes] = useState(15);

  useEffect(() => {
    api
      .getSettings()
      .then((s) => {
        setAutoStart(!!s.autoSync?.autoStart);
        if (s.autoSync?.intervalMinutes) setIntervalMinutes(s.autoSync.intervalMinutes);
      })
      .catch(() => undefined);
  }, []);

  const save = useCallback(async (patch: { autoStart?: boolean; intervalMinutes?: number }) => {
    try {
      const { settings } = await api.saveSettings({ autoSync: patch });
      setAutoStart(settings.autoSync.autoStart);
      setIntervalMinutes(settings.autoSync.intervalMinutes);
    } catch (err) {
      console.error("Failed to save auto-sync settings", err);
    }
  }, []);

  return { autoStart, setAutoStart, interval, setIntervalMinutes, save };
}

interface Props {
  open: boolean;
  onClose: () => void;
  isAutoSyncRunning: boolean;
  setIsAutoSyncRunning: (v: boolean) => void;
  settings: ReturnType<typeof useAutoSyncSettings>;
  onImported: () => Promise<void>;
  onCopyFallback: (text: string) => void;
}

export function SyncCenterDrawer({ open, onClose, isAutoSyncRunning, setIsAutoSyncRunning, settings, onImported, onCopyFallback }: Props) {
  const { size, startResize } = useResize("sync_widget_size", 512);
  const [showManual, setShowManual] = useState(false);
  const [pasteValue, setPasteValue] = useState("");
  const [pasteStatus, setPasteStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [autoSyncMessage, setAutoSyncMessage] = useState<{ type: "info" | "error"; text: string } | null>(null);
  useBodyScrollLock(open);
  useEscapeKey(onClose, open);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 3000);
    return () => clearTimeout(t);
  }, [copied]);

  const startAutoSync = async () => {
    setIsAutoSyncRunning(true);
    setAutoSyncMessage({ type: "info", text: "Starting… if you aren't signed in, a browser window will open on the server machine for you to log in to Xbox Live." });
    try {
      const res = await api.startAutoSync();
      if (res.status === "started" || res.status === "already_running") setAutoSyncMessage({ type: "info", text: "Auto-sync is running." });
    } catch (err) {
      setIsAutoSyncRunning(false);
      setAutoSyncMessage({ type: "error", text: `Auto-sync could not start: ${(err as Error).message}` });
    }
  };

  const stopAutoSync = async () => {
    setIsAutoSyncRunning(false);
    setAutoSyncMessage(null);
    try {
      await api.stopAutoSync();
    } catch (err) {
      setAutoSyncMessage({ type: "error", text: `Failed to reach the server: ${(err as Error).message}` });
    }
  };

  const importPasted = async () => {
    if (!pasteValue.trim()) return;
    setPasteStatus(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(pasteValue.trim());
    } catch (e) {
      setPasteStatus({ type: "error", text: `✗ Invalid JSON format: ${(e as Error).message}` });
      return;
    }
    setIsImporting(true);
    try {
      const result = await api.importProfile(parsed);
      setPasteStatus({ type: "success", text: `✓ Successfully imported profile for ${result.pirateName || "Pirate"}!` });
      setPasteValue("");
      await onImported();
      onClose();
    } catch (err) {
      setPasteStatus({ type: "error", text: `✗ Failed: ${(err as Error).message}` });
    } finally {
      setIsImporting(false);
    }
  };

  const copyBookmarklet = async () => {
    const code = buildBookmarklet(window.location.origin, getAppToken());
    if (await copyTextToClipboard(code)) setCopied(true);
    else onCopyFallback(code);
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] overflow-hidden">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="fixed inset-0 bg-black/75 backdrop-blur-sm cursor-pointer" />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sync-center-title"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 26, stiffness: 220 }}
            style={{ width: size.width, maxWidth: "100vw" }}
            className="absolute inset-y-0 right-0 bg-gradient-to-b from-[var(--bg-app)] to-[var(--bg-dark)] border-l border-[var(--border)]/80 shadow-2xl p-6 overflow-hidden flex flex-col text-[var(--text-main)] h-full"
          >
            <div onMouseDown={(e) => startResize(e, "left")} className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-[var(--accent)]/50 z-50 transition-colors" />
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-4 mb-5 shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-[var(--accent)]/10 rounded-sm text-[var(--accent)]">
                  <Sparkles className="w-5 h-5 animate-pulse" />
                </div>
                <div>
                  <h3 id="sync-center-title" className="text-lg font-bold tracking-wider font-mono text-[var(--text-main)] uppercase">
                    Sea of Thieves Sync Center
                  </h3>
                  <p className="text-base text-[var(--text-muted)] font-mono uppercase tracking-tight">Sync stats, gold, and commendation achievements</p>
                </div>
              </div>
              <button onClick={onClose} className="text-[var(--text-muted)]/80 hover:text-[var(--text-main)]/90 p-1.5 rounded-full transition cursor-pointer hover:bg-[var(--bg-card)]" aria-label="Close Sync Center">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto pr-1 flex-1 space-y-5">
              <div className="bg-[var(--bg-card)] border-2 border-[var(--accent)]/60 shadow-[0_0_20px_rgba(212,175,55,0.1)] rounded-sm p-5 relative">
                <div className="absolute top-0 right-0 bg-[var(--accent)]/10 text-[var(--accent)] px-2 py-1 rounded-bl-sm text-base font-mono font-bold uppercase tracking-widest border-b border-l border-[var(--accent)]/20">
                  Recommended
                </div>
                <h3 className="text-[var(--accent)] font-bold text-lg uppercase tracking-widest font-mono flex items-center gap-2 mb-2">
                  <RefreshCw className="w-5 h-5" /> Link Your Sea of Thieves Account
                </h3>
                <p className="text-[var(--text-muted)] text-base mb-4 leading-relaxed">
                  When the companion runs on your own computer, this launches a Puppeteer browser. Log in once and it syncs your Sea of Thieves data in the background every{" "}
                  {settings.interval} minute{settings.interval === 1 ? "" : "s"}. You can close this dashboard tab, but the companion server process <strong>must keep running</strong> for background sync.
                  (The first login is manual to satisfy Xbox Live sign-in.)
                </p>

                <div className="flex flex-col sm:flex-row items-center gap-3 mt-4">
                  {!isAutoSyncRunning ? (
                    <button
                      onClick={startAutoSync}
                      className="bg-[var(--accent)] hover:brightness-110 text-[var(--bg-dark)] border border-[var(--accent)] px-4 py-2.5 rounded-sm text-base font-bold font-mono tracking-wide uppercase transition cursor-pointer flex items-center gap-2 flex-1 justify-center w-full"
                    >
                      <Play className="w-4 h-4" /> Link Account / Start Auto-Sync
                    </button>
                  ) : (
                    <button
                      onClick={stopAutoSync}
                      className="bg-red-900/20 hover:bg-red-900/40 text-danger border border-red-900/40 px-4 py-2.5 rounded-sm text-base font-bold font-mono tracking-wide uppercase transition cursor-pointer flex items-center gap-2 flex-1 justify-center w-full"
                    >
                      <Square className="w-4 h-4" /> Stop Auto-Sync
                    </button>
                  )}
                </div>
                {autoSyncMessage && (
                  <p role="status" className={`mt-3 text-base font-mono ${autoSyncMessage.type === "error" ? "text-danger" : "text-[var(--text-muted)]"}`}>
                    {autoSyncMessage.text}
                  </p>
                )}

                <div className="flex flex-col gap-3 mt-5">
                  <label className="flex items-center gap-3 cursor-pointer group w-fit">
                    <div
                      className={`w-5 h-5 flex items-center justify-center border rounded-sm transition ${
                        settings.autoStart ? "bg-[var(--accent)] border-[var(--accent)]" : "bg-[var(--bg-app)] border-[var(--border)] group-hover:border-[var(--border-hover)]"
                      }`}
                    >
                      {settings.autoStart && <Check className="w-3.5 h-3.5 text-[var(--bg-dark)] font-bold" />}
                    </div>
                    <span className="text-base font-mono text-[var(--text-main)]/90 uppercase tracking-wider group-hover:text-[var(--text-main)] transition">
                      Start background sync automatically when the server starts
                    </span>
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={settings.autoStart}
                      onChange={(e) => {
                        settings.setAutoStart(e.target.checked);
                        void settings.save({ autoStart: e.target.checked });
                      }}
                    />
                  </label>
                  <div className="flex items-center gap-3 ml-8">
                    <label htmlFor="sync-interval" className="text-sm font-mono text-[var(--text-muted)]">
                      Sync Interval:
                    </label>
                    <div className="flex items-center border border-[var(--border)] rounded-sm overflow-hidden w-fit focus-within:border-[var(--accent)] transition-colors bg-[var(--bg-dark)]">
                      <input
                        id="sync-interval"
                        type="number"
                        min={1}
                        max={1440}
                        value={settings.interval}
                        onChange={(e) => settings.setIntervalMinutes(Math.min(1440, Math.max(1, parseInt(e.target.value, 10) || 1)))}
                        onBlur={() => void settings.save({ intervalMinutes: settings.interval })}
                        className="w-16 bg-transparent text-[var(--text-main)] px-2 py-1 outline-none text-center font-mono"
                      />
                      <span className="text-sm font-mono text-[var(--text-muted)] px-2 border-l border-[var(--border)] bg-[var(--bg-app)]">Minutes</span>
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                aria-expanded={showManual}
                onClick={() => setShowManual((v) => !v)}
                className="w-full flex items-center justify-between gap-3 px-4 py-2.5 bg-transparent hover:bg-[var(--bg-card)] border border-[var(--border)] hover:border-[var(--border-hover)] rounded-sm transition cursor-pointer text-[var(--text-muted)] hover:text-[var(--text-main)] font-mono text-base uppercase tracking-widest font-bold"
              >
                <span>Manual / Alternative Methods</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${showManual ? "rotate-180" : ""}`} />
              </button>

              {showManual && (
                <div className="space-y-5 pt-1">
                  <div className="bg-[var(--bg-card)] p-5 rounded-sm border border-[var(--border)] flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="font-mono text-[#4ee2ff] font-bold text-base uppercase">Step 1: Sync Bookmarklet (Auto-Sync to this Companion)</div>
                      <p className="text-base text-[var(--text-muted)] leading-relaxed">
                        Extracts all 9 profile categories directly from your logged-in session and sends them to this companion. If your browser blocks the connection (for example
                        an HTTPS page calling a plain-HTTP NAS address), it shows a data block you can copy and paste into Step 2 instead.
                      </p>
                    </div>
                    <div className="space-y-3">
                      <ol className="text-base text-[var(--text-main)]/90 space-y-2 list-decimal pl-4 leading-normal">
                        <li>
                          Create a browser bookmark named <strong className="text-[var(--text-main)] font-mono">SoT Sync</strong>.
                        </li>
                        <li>
                          Copy the custom bookmarklet code below and paste it as the bookmark's <strong className="text-[var(--accent)]">URL</strong>.
                        </li>
                        <li>
                          Go to{" "}
                          <a href="https://www.seaofthieves.com/profile" target="_blank" rel="noreferrer" className="text-[#4ee2ff] hover:underline inline-flex items-center gap-1 cursor-pointer">
                            seaofthieves.com/profile <ExternalLink className="w-2.5 h-2.5" />
                          </a>{" "}
                          and login.
                        </li>
                        <li>
                          Click your <strong className="text-[var(--text-main)] font-mono">SoT Sync</strong> bookmark. It will automatically sync to the companion app, or prompt you to
                          copy the block to paste into Step 2!
                        </li>
                      </ol>
                      <div className="pt-2">
                        <button
                          onClick={copyBookmarklet}
                          className="w-full bg-[var(--bg-app)] hover:bg-[var(--border-hover)] text-[var(--accent)] border border-[var(--accent)]/30 hover:border-[var(--accent)] px-4 py-2.5 rounded-sm text-base font-bold font-mono tracking-wide uppercase transition cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          {copied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-success" />
                              <span className="text-success">Copied to Clipboard!</span>
                            </>
                          ) : (
                            "Copy Bookmarklet Code"
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[var(--bg-card)] p-5 rounded-sm border border-[var(--border)] flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="font-mono text-[var(--accent)] font-bold text-base uppercase">Step 2: Paste Profile JSON</div>
                      <p className="text-base text-[var(--text-muted)] leading-relaxed">
                        Paste the full profile JSON block generated by the Sync Bookmarklet (or any custom extraction tool) to synchronize your data.
                      </p>
                    </div>
                    <div className="space-y-3">
                      <textarea
                        rows={4}
                        aria-label="Profile JSON"
                        value={pasteValue}
                        onChange={(e) => setPasteValue(e.target.value)}
                        placeholder='{"v": 2, "gamertag": "My Pirate", "balance": {...}, "reputation": {...}, "achievements": {...}}'
                        className="w-full bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm p-2 text-base text-[var(--text-main)]/90 font-mono placeholder-slate-700 focus:outline-none focus:border-[var(--accent)]"
                      />
                      {pasteStatus && (
                        <div
                          role="status"
                          className={`p-2 rounded-sm text-base font-mono ${
                            pasteStatus.type === "success" ? "bg-emerald-950/50 text-success border border-emerald-900/40" : "bg-red-950/50 text-danger border border-red-900/40"
                          }`}
                        >
                          {pasteStatus.text}
                        </div>
                      )}
                      <button
                        onClick={importPasted}
                        disabled={!pasteValue.trim() || isImporting}
                        className="w-full bg-[var(--border)] hover:bg-[var(--border-hover)] disabled:opacity-40 text-[var(--text-main)] border border-[var(--border)] px-4 py-2 rounded-sm text-base font-bold uppercase font-mono tracking-wide transition cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        {isImporting ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Importing Profile Data...</span>
                          </>
                        ) : (
                          "Import Profile Data"
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
