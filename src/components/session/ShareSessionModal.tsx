import { AnimatePresence, motion } from "motion/react";
import { Camera, FileText, Hash, MessageSquare, Share2, X } from "lucide-react";
import { useState } from "react";
import { useBodyScrollLock, useEscapeKey, useLocalStorageState } from "../../hooks/common";
import type { SessionSummary } from "../../types";
import { copyTextToClipboard } from "../../utils/clipboard";
import { buildShareText, DEFAULT_SHARE_CONFIG, ShareConfig, ShareFormat } from "../../utils/share";

export interface ShareRequest {
  summary: SessionSummary;
  durationMinutes: number;
}

interface Props {
  request: ShareRequest | null;
  onClose: () => void;
  onCopyFallback: (text: string) => void;
}

const SCREENSHOT_KEYS: Record<string, string> = { mac: "⌘ + Shift + 4", windows: "Win + Shift + S", linux: "Shift + PrtScrn" };

export function ShareSessionModal({ request, onClose, onCopyFallback }: Props) {
  const [config, setConfig] = useLocalStorageState<ShareConfig>("sot-share-config", DEFAULT_SHARE_CONFIG, (v) =>
    v && typeof v === "object" ? { ...DEFAULT_SHARE_CONFIG, ...(v as Partial<ShareConfig>) } : undefined,
  );
  const [screenshotOS, setScreenshotOS] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  useBodyScrollLock(!!request);
  useEscapeKey(onClose, !!request);

  const close = () => {
    setScreenshotOS(null);
    setCopied(null);
    onClose();
  };

  const share = async (format: ShareFormat) => {
    if (!request) return;
    const text = buildShareText(format, request.summary, request.durationMinutes, config);
    if (await copyTextToClipboard(text)) {
      setCopied(format);
      setTimeout(close, 900);
    } else {
      onCopyFallback(text);
    }
  };

  const s = request?.summary;
  const earned = s?.currencies_earned || {};
  const unlockCount = (s?.new_unlocks?.commendations?.length || 0) + (s?.new_unlocks?.achievements?.length || 0);
  const options: { key: keyof ShareConfig; label: string; disabled: boolean }[] = [
    { key: "gold", label: `Gold (${(earned.gold || 0).toLocaleString()})`, disabled: false },
    { key: "doubloons", label: `Doubloons (${(earned.doubloons || 0).toLocaleString()})`, disabled: !earned.doubloons },
    { key: "ancientCoins", label: `Ancient Coins (${(earned.ancient_coins || 0).toLocaleString()})`, disabled: !earned.ancient_coins },
    { key: "emissary", label: `Emissaries (${s?.faction_advancement?.length || 0})`, disabled: !s?.faction_advancement?.length },
    { key: "unlocks", label: `Unlocks (${unlockCount})`, disabled: unlockCount === 0 },
    { key: "notes", label: `Session Notes (${s?.notes ? "Yes" : "No"})`, disabled: !s?.notes },
  ];
  const formatButton = "px-4 py-2 bg-[var(--bg-app)] border text-[var(--text-main)] text-left font-mono text-sm sm:text-base uppercase tracking-wider rounded-sm transition cursor-pointer flex items-center gap-2";
  const osButton = "px-4 py-3 bg-[var(--bg-dark)] border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-main)] text-center font-mono uppercase tracking-wider rounded-sm transition cursor-pointer";

  return (
    <AnimatePresence>
      {request && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[99998] flex items-center justify-center p-4 cursor-pointer"
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-title"
            initial={{ scale: 0.95, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 20 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--bg-app)] border border-[var(--border)] rounded-sm max-w-md w-full shadow-2xl overflow-hidden cursor-default"
          >
            <div className="bg-[var(--bg-card)] border-b border-[var(--border)] px-4 min-h-[48px] flex justify-between items-center">
              <h2 id="share-title" className="text-xl font-bold text-[var(--text-main)] uppercase tracking-widest font-mono flex items-center gap-2">
                <Share2 className="w-5 h-5 text-info" /> Share Session
              </h2>
              <button
                onClick={close}
                className="p-1.5 rounded-full bg-[var(--bg-dark)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--accent)] transition cursor-pointer"
                aria-label="Close Share Session"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 flex flex-col gap-3">
              {!screenshotOS ? (
                <>
                  <div className="bg-[var(--bg-dark)] border border-[var(--border)] p-3 rounded-sm mb-4">
                    <div className="text-[var(--text-muted)] font-mono text-sm uppercase tracking-widest mb-3 font-bold border-b border-[var(--border)] pb-2">1. Select Data</div>
                    <div className="grid grid-cols-2 gap-y-3 gap-x-2 text-base font-mono text-[var(--text-main)]/90 mb-4">
                      {options.map((o) => (
                        <label key={o.key} className={`flex items-center gap-2 ${o.disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer group"}`}>
                          <input
                            type="checkbox"
                            disabled={o.disabled}
                            checked={config[o.key]}
                            onChange={(e) => setConfig((c) => ({ ...c, [o.key]: e.target.checked }))}
                            className="w-4 h-4 appearance-auto bg-[var(--bg-app)] border-[var(--border)] text-[var(--accent)] rounded-sm focus:ring-0 cursor-pointer accent-[var(--accent)]"
                          />
                          <span className="group-hover:text-[var(--text-main)] transition">{o.label}</span>
                        </label>
                      ))}
                    </div>
                    <div className="text-[var(--text-muted)] font-mono text-sm uppercase tracking-widest mb-2 font-bold border-b border-[var(--border)] pb-2">2. Copy Format</div>
                    <div className="flex flex-col gap-2" aria-live="polite">
                      <button onClick={() => share("plain")} className={`${formatButton} border-[var(--border)] hover:border-[var(--accent)]`}>
                        <FileText className="w-5 h-5 text-warning" /> {copied === "plain" ? "Copied!" : "Plain Text"}
                      </button>
                      <button onClick={() => share("markdown")} className={`${formatButton} border-[var(--border)] hover:border-[var(--accent)]`}>
                        <Hash className="w-5 h-5 text-warning" /> {copied === "markdown" ? "Copied!" : "Markdown"}
                      </button>
                      <button onClick={() => share("discord")} className={`${formatButton} border-[#5865F2]/50 hover:border-[#5865F2]`}>
                        <MessageSquare className="w-5 h-5 text-[#5865F2]" /> {copied === "discord" ? "Copied!" : "Discord Layout"}
                      </button>
                    </div>
                  </div>
                  <div className="bg-[var(--bg-dark)] border border-[var(--border)] p-3 rounded-sm">
                    <div className="text-[var(--text-muted)] font-mono text-sm uppercase tracking-widest mb-2 font-bold border-b border-[var(--border)] pb-2">Or Share Visually</div>
                    <button
                      onClick={() => setScreenshotOS("choose")}
                      className="w-full px-4 py-3 mt-1 bg-gradient-to-r from-emerald-900/40 to-emerald-800/20 border border-emerald-500/50 hover:border-emerald-500 text-[var(--text-main)] text-center font-mono uppercase tracking-wider rounded-sm transition cursor-pointer flex items-center justify-center gap-2"
                    >
                      <Camera className="w-5 h-5 text-success" /> Share Screenshot
                    </button>
                  </div>
                </>
              ) : screenshotOS === "choose" ? (
                <>
                  <p className="text-[var(--text-muted)] text-base font-mono uppercase text-center mb-2">Select your Operating System:</p>
                  <button onClick={() => setScreenshotOS("mac")} className={osButton}>
                    🍎 Mac
                  </button>
                  <button onClick={() => setScreenshotOS("windows")} className={osButton}>
                    🪟 Windows
                  </button>
                  <button onClick={() => setScreenshotOS("linux")} className={osButton}>
                    🐧 Linux
                  </button>
                </>
              ) : (
                <div className="text-center py-4">
                  <p className="text-[var(--text-main)]/90 font-mono text-base mb-4">Press the following keybind to take a screenshot of your session:</p>
                  <div className="bg-[var(--bg-dark)] border border-[var(--accent)] text-[var(--accent)] p-4 rounded-sm font-bold text-2xl tracking-widest font-mono mb-6">{SCREENSHOT_KEYS[screenshotOS]}</div>
                  <button onClick={close} className="px-6 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase tracking-wide rounded-sm transition cursor-pointer">
                    Got it!
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
