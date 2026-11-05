"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';
const subscribe = (notify: () => void) => {
  const mq = typeof window !== 'undefined' ? window.matchMedia?.(QUERY) : undefined;
  mq?.addEventListener?.('change', notify);
  return () => mq?.removeEventListener?.('change', notify);
};
const snapshot = () => (typeof window !== 'undefined' ? Boolean(window.matchMedia?.(QUERY).matches) : false);

export function usePrefersReducedMotion() {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}

/** Animated integer counter (requestAnimationFrame). Shows the final value at once under `prefers-reduced-motion`. */
export function useCountUp(target: number, duration = 900) {
  const reduced = usePrefersReducedMotion();
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (reduced || duration <= 0) return;
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const next = Math.round(origin + (target - origin) * (1 - Math.pow(1 - t, 3)));
      from.current = next;
      setValue(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, reduced]);
  return reduced || duration <= 0 ? target : value;
}
