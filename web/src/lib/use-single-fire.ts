"use client";

import { useCallback, useEffect, useRef } from 'react';

/**
 * A confirm button's handler that fires ONCE per attempt. `disabled={pending}` alone is not enough: React Query publishes `isPending`
 * after a timer, so the second click of a double click arrives while the button is still enabled — a campaign was launched by the first
 * request and the second answered "cannot launch a campaign in status QUEUED", shown to the person as an error. The guard is a ref, set
 * synchronously; it opens again once the action has finished (pending true → false), or after a short delay if it never started.
 */
export function useSingleFire(action: () => void, pending: boolean) {
  const fired = useRef(false);
  const wasPending = useRef(pending);
  useEffect(() => {
    if (wasPending.current && !pending) fired.current = false;
    wasPending.current = pending;
  }, [pending]);
  return useCallback(() => {
    if (pending || fired.current) return;
    fired.current = true;
    // An action that never reached "pending" (refused before any request) must not leave the button dead.
    window.setTimeout(() => { if (!wasPending.current) fired.current = false; }, 1500);
    action();
  }, [action, pending]);
}
