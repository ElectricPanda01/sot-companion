import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { useBodyScrollLock, useEscapeKey } from "../../hooks/common";

export interface LightboxMedia {
  src: string;
  name: string;
  type?: string;
}

export function Lightbox({ media, onClose }: { media: LightboxMedia | null; onClose: () => void }) {
  useBodyScrollLock(!!media);
  useEscapeKey(onClose, !!media);
  if (!media) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={media.name}
      className="fixed inset-0 bg-black/90 backdrop-blur-md z-[99999] flex flex-col items-center justify-center p-4 transition-all duration-300 cursor-pointer"
      onClick={onClose}
    >
      <div className="absolute top-4 right-4 flex items-center gap-3">
        <span className="text-base font-mono text-[var(--text-muted)] bg-[var(--bg-card)]/80 border border-[var(--border)] px-2 py-1 uppercase tracking-widest rounded-sm">
          Click anywhere to close
        </span>
        <button
          onClick={onClose}
          className="bg-[var(--bg-card)] text-[var(--text-main)]/90 hover:text-[var(--text-main)] border border-[var(--border)] p-2 rounded-full hover:bg-[var(--border)] transition cursor-pointer"
          aria-label="Close fullscreen view"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="relative w-[80%] max-h-[80vh] flex flex-col items-center justify-center space-y-4">
        {media.type === "video" ? (
          <video src={media.src} controls autoPlay className="max-w-full max-h-full rounded-sm border border-warning-20 shadow-2xl transition" onClick={(e) => e.stopPropagation()} />
        ) : (
          <img src={media.src} alt={media.name} className="max-w-full max-h-full object-contain rounded-sm border border-warning-20 shadow-2xl transition" referrerPolicy="no-referrer" />
        )}
      </div>
    </div>
  );
}

/** Shown when the clipboard is unavailable (e.g. plain-HTTP NAS address) so text can still be copied. */
export function ManualCopyDialog({ text, onClose }: { text: string | null; onClose: () => void }) {
  useEscapeKey(onClose, text !== null);
  return (
    <AnimatePresence>
      {text !== null && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[99999] flex items-center justify-center p-4" onClick={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="manual-copy-title"
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--bg-app)] border border-[var(--border)] rounded-sm shadow-2xl p-6 max-w-lg w-full space-y-4"
          >
            <div className="space-y-1">
              <h3 id="manual-copy-title" className="text-lg font-bold text-[var(--text-main)] uppercase font-mono tracking-widest">
                Copy Manually
              </h3>
              <p className="text-base text-[var(--text-muted)]">
                Your browser blocked automatic clipboard access (common when this app is served over plain HTTP, e.g. a NAS IP). Select the text below and copy it yourself (Ctrl/Cmd+C).
              </p>
            </div>
            <textarea
              readOnly
              value={text}
              onFocus={(e) => e.currentTarget.select()}
              autoFocus
              rows={6}
              aria-label="Text to copy"
              className="w-full bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm p-2 text-sm text-[var(--text-main)]/90 font-mono focus:outline-none focus:border-[var(--accent)] resize-none"
            />
            <div className="flex justify-end">
              <button onClick={onClose} className="px-4 py-2 bg-[var(--border)] hover:bg-[var(--border-hover)] text-[var(--text-main)] transition rounded-sm text-base font-bold uppercase tracking-wide cursor-pointer">
                Close
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
