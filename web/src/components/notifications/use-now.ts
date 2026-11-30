'use client';

import { useEffect, useState } from 'react';

/** A clock for the dates of the rows, advanced every minute while it is `active` so that "il y a 5 min" does not stay frozen. */
export function useNow(active = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const refresh = () => setNow(Date.now());
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}
