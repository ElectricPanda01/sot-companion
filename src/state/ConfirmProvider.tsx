import { AnimatePresence, motion } from "motion/react";
import { Trash2 } from "lucide-react";
import { createContext, ReactNode, useCallback, useContext, useState } from "react";
import { useEscapeKey } from "../hooks/common";

interface ConfirmRequest {
  title: string;
  message: string;
  onConfirm: () => void | Promise<void>;
}

const ConfirmContext = createContext<((title: string, message: string, onConfirm: () => void | Promise<void>) => void) | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const confirm = useCallback((title: string, message: string, onConfirm: () => void | Promise<void>) => {
    setRequest({ title, message, onConfirm });
  }, []);
  const close = () => setRequest(null);
  useEscapeKey(close, !!request);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AnimatePresence>
        {request && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[9999] flex items-center justify-center p-4" onClick={close}>
            <motion.div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="confirm-title"
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[var(--bg-app)] border border-[var(--border)] rounded-sm shadow-2xl p-6 max-w-sm w-full space-y-6"
            >
              <div className="space-y-2 text-center">
                <Trash2 className="w-8 h-8 text-danger mx-auto mb-2 opacity-80" />
                <h3 id="confirm-title" className="text-xl font-bold text-[var(--text-main)] uppercase font-mono tracking-widest">{request.title}</h3>
                <p className="text-base text-[var(--text-muted)]">{request.message}</p>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={close}
                  className="flex-1 px-4 py-2 bg-transparent text-[var(--text-main)]/90 hover:text-[var(--text-main)] border border-[var(--border-hover)] hover:border-[var(--text-muted)] transition rounded-sm text-base font-bold uppercase tracking-wide"
                >
                  Cancel
                </button>
                <button
                  autoFocus
                  onClick={() => {
                    const { onConfirm } = request;
                    close();
                    Promise.resolve(onConfirm()).catch((err) => console.error("Confirmed action failed:", err));
                  }}
                  className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-500 text-white transition rounded-sm text-base font-bold uppercase tracking-wide cursor-pointer"
                >
                  Confirm
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used inside ConfirmProvider");
  return ctx;
}
