import { useEffect, useSyncExternalStore } from 'react';

// Some pages cannot say from their URL which sidebar entry they belong to: /formations/:id is a Humely course OR one of the
// organization's own. The page knows once it has loaded the course, and says so here; the sidebar honours it while the page is open.
let hint: string | null = null;
const listeners = new Set<() => void>();

function setHint(next: string | null) {
  if (hint === next) return;
  hint = next;
  listeners.forEach((listener) => listener());
}

export function useNavHint(): string | null {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => hint, () => null);
}

/** Declares which sidebar entry (by href) the CURRENT page belongs to; cleared when the page goes away. Pass null to say nothing. */
export function useDeclareNavEntry(href: string | null) {
  useEffect(() => {
    setHint(href);
    return () => setHint(null);
  }, [href]);
}
