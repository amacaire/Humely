"use client";

import { useSyncExternalStore } from 'react';

/** Whether a CSS media query matches, kept in step with the window. The server snapshot is `false` (mobile first); the studio is only ever mounted client-side. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
