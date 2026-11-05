"use client";

import { useEffect, useState } from 'react';

/**
 * Enforces a slide's own "minimum read time" (SlideItem.minReadSeconds) before "Suivant" may be pressed — the same
 * hook backs the real learner player and the studio's preview, so an author sees the exact pacing a learner will.
 * Resets on every change of `itemId` (including navigating back to an earlier slide and forward again): a dwell
 * time is meant to be spent looking at THIS slide right now, never banked from an earlier visit. Omit `seconds` (or
 * pass 0) for any item that isn't a timed slide — it stays permanently unlocked.
 */
export function useMinReadGate(itemId: string | undefined, seconds: number | undefined) {
  const total = seconds ?? 0;
  const key = itemId ? `${itemId}:${total}` : undefined;
  const [remaining, setRemaining] = useState(total);
  const [trackedKey, setTrackedKey] = useState(key);

  // A render-time reset, not an effect: whenever the key changes, snap `remaining` back to `total` before this
  // render commits (React discards the just-rendered output and re-renders immediately — no flash of a stale
  // number). The effect below only ever subscribes to an external timer; it never derives state from a prop, so
  // it stays clear of the one setState call a plain prop-change reset would otherwise need in its body.
  if (key !== trackedKey) {
    setTrackedKey(key);
    setRemaining(total);
  }

  useEffect(() => {
    if (total <= 0) return;
    const interval = setInterval(() => setRemaining((r) => Math.max(0, r - 1)), 1000);
    return () => clearInterval(interval);
  }, [key, total]);

  return { locked: remaining > 0, remaining };
}
