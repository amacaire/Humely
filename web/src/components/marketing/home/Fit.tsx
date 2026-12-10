'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Shows a fixed-width design (a journey scene) at the width of its container, scaled down proportionally, so the
 * interface keeps its real proportions on a phone instead of reflowing into something it never looks like.
 * One ResizeObserver per instance; the wrapper reserves the scaled height so nothing jumps.
 */
export function Fit({ width, children, className = '', minScale = 0, focusX = 0 }: {
  width: number;
  children: React.ReactNode;
  className?: string;
  /** Never scale below this: on a phone the screen is then cropped (overflow hidden) instead of becoming unreadable. */
  minScale?: number;
  /** Which part stays in view when cropped: 0 = left edge, 1 = right edge. */
  focusX?: number;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ scale: number; height: number; shift: number } | null>(null);

  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      const scale = Math.max(minScale, Math.min(1, o.clientWidth / width));
      const shift = Math.min(0, o.clientWidth - width * scale) * focusX;
      setBox({ scale, height: i.offsetHeight * scale, shift });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, [width, minScale, focusX]);

  return (
    <div ref={outer} className={`relative w-full overflow-hidden ${className}`} style={{ height: box ? box.height : undefined }}>
      <div ref={inner} style={{ width, transform: box ? `translateX(${box.shift}px) scale(${box.scale})` : undefined, transformOrigin: 'top left' }}>
        {children}
      </div>
    </div>
  );
}
