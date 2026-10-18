import React from "react";
import { useState, useCallback } from 'react';

export type ResizeDirection = 'left' | 'right' | 'top' | 'bottom' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export function useResize(storageKey: string, defaultWidth: number, defaultHeight?: number, isCentered: boolean = false) {
  const [size, setSize] = useState(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {}
    return { width: defaultWidth, height: defaultHeight || 0 };
  });

  const startResize = useCallback((e: React.MouseEvent, direction: ResizeDirection) => {
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = size.width;
    const startHeight = size.height;

    const onMouseMove = (moveEvent: MouseEvent) => {
      let newWidth = startWidth;
      let newHeight = startHeight;

      if (direction.includes('left')) {
        const deltaX = startX - moveEvent.clientX;
        newWidth = Math.max(300, startWidth + (isCentered ? deltaX * 2 : deltaX));
      }

      if (direction.includes('right')) {
        const deltaX = moveEvent.clientX - startX;
        newWidth = Math.max(300, startWidth + (isCentered ? deltaX * 2 : deltaX));
      }

      if (direction.includes('top')) {
        const deltaY = startY - moveEvent.clientY;
        newHeight = Math.max(200, startHeight + (isCentered ? deltaY * 2 : deltaY));
      }

      if (direction.includes('bottom')) {
        const deltaY = moveEvent.clientY - startY;
        newHeight = Math.max(200, startHeight + (isCentered ? deltaY * 2 : deltaY));
      }

      setSize({ width: newWidth, height: newHeight });
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      
      setSize((currentSize: number) => {
        localStorage.setItem(storageKey, JSON.stringify(currentSize));
        return currentSize;
      });
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }, [size, storageKey]);

  return { size, startResize };
}
