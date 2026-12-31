import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

export type ResizeDirection = "left" | "right" | "top" | "bottom" | "top-left" | "top-right" | "bottom-left" | "bottom-right";

export interface PanelSize {
  width: number;
  height: number;
}

const MIN_WIDTH = 220;
const MIN_HEIGHT = 160;

function clampToViewport(size: PanelSize): PanelSize {
  if (typeof window === "undefined") return size;
  return {
    width: Math.min(Math.max(MIN_WIDTH, size.width), window.innerWidth),
    height: size.height > 0 ? Math.min(Math.max(MIN_HEIGHT, size.height), window.innerHeight) : 0,
  };
}

function readSize(key: string, fallback: PanelSize): PanelSize {
  try {
    const stored = JSON.parse(localStorage.getItem(key) || "null");
    if (stored && typeof stored.width === "number") return clampToViewport({ width: stored.width, height: Number(stored.height) || 0 });
  } catch {
    // ignore corrupt value
  }
  return fallback;
}

/** Drag-to-resize for floating panels; the final size is persisted and clamped to the viewport. */
export function useResize(storageKey: string, defaultWidth: number, defaultHeight?: number, isCentered = false) {
  const [size, setSize] = useState<PanelSize>(() => readSize(storageKey, { width: defaultWidth, height: defaultHeight || 0 }));
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const cleanup = useRef<(() => void) | null>(null);

  useEffect(() => () => cleanup.current?.(), []);

  const startResize = useCallback(
    (e: React.MouseEvent, direction: ResizeDirection) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const start = sizeRef.current;
      const factor = isCentered ? 2 : 1;

      const onMouseMove = (ev: MouseEvent) => {
        let width = start.width;
        let height = start.height;
        if (direction.includes("left")) width = start.width + (startX - ev.clientX) * factor;
        if (direction.includes("right")) width = start.width + (ev.clientX - startX) * factor;
        if (direction.includes("top")) height = start.height + (startY - ev.clientY) * factor;
        if (direction.includes("bottom")) height = start.height + (ev.clientY - startY) * factor;
        setSize(clampToViewport({ width, height }));
      };
      const stop = () => {
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseup", stop);
        cleanup.current = null;
        try {
          localStorage.setItem(storageKey, JSON.stringify(sizeRef.current));
        } catch {
          // storage unavailable
        }
      };
      cleanup.current?.();
      cleanup.current = stop;
      window.addEventListener("mousemove", onMouseMove);
      window.addEventListener("mouseup", stop);
    },
    [storageKey, isCentered],
  );

  return { size, startResize };
}
