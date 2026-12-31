import { Play, Trash2, Video } from "lucide-react";
import type { MediaItem } from "../../types";

interface Props {
  media: MediaItem[];
  onOpen: (item: MediaItem, index: number) => void;
  onDelete: (item: MediaItem) => void;
}

export function MediaStrip({ media, onOpen, onDelete }: Props) {
  if (media.length === 0) return null;
  return (
    <div className="flex gap-3 mb-4 overflow-x-auto pb-2">
      {media.map((m, idx) => (
        <div
          key={m.url}
          role="button"
          tabIndex={0}
          aria-label={`Open attachment ${idx + 1}`}
          onClick={() => onOpen(m, idx)}
          onKeyDown={(e) => e.key === "Enter" && onOpen(m, idx)}
          className="relative min-w-[120px] w-[120px] h-[90px] rounded-sm overflow-hidden border border-[var(--border)] hover:border-[var(--accent)] group cursor-pointer transition-colors shadow-sm flex-shrink-0"
        >
          <button
            aria-label={`Delete attachment ${idx + 1}`}
            className="absolute top-1 right-1 bg-red-900/80 hover:bg-red-500 text-white p-1 rounded-sm opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all z-10"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(m);
            }}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          {m.type === "image" ? (
            <img src={m.url} alt="" loading="lazy" className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" referrerPolicy="no-referrer" />
          ) : (
            <div className="relative w-full h-full">
              <video src={`${m.url}#t=0.1`} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity pointer-events-none" muted playsInline preload="metadata" />
              <div className="absolute inset-0 flex items-center justify-center bg-black/30 group-hover:bg-black/10 transition-colors">
                <Play className="w-8 h-8 text-white opacity-90 drop-shadow-lg group-hover:scale-110 transition-transform" fill="currentColor" />
              </div>
              <div className="absolute top-1.5 left-1.5 bg-black/70 border border-white/20 text-white text-sm font-bold px-1.5 py-0.5 rounded-sm uppercase tracking-widest backdrop-blur-sm flex items-center gap-1">
                <Video className="w-3 h-3" />
                Video
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
