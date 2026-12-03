import { useSyncExternalStore } from 'react';

const subscribe = (notify: () => void) => {
  const vv = typeof window === 'undefined' ? null : window.visualViewport;
  vv?.addEventListener('resize', notify);
  vv?.addEventListener('scroll', notify);
  return () => { vv?.removeEventListener('resize', notify); vv?.removeEventListener('scroll', notify); };
};
// A string, so the snapshot is stable between two reads of the same state.
const snapshot = () => { const vv = window.visualViewport; return vv ? `${Math.round(vv.offsetTop)}:${Math.round(vv.height)}` : ''; };

/**
 * The part of the screen that is really visible: on a phone the on-screen keyboard shrinks the visual viewport (not the layout one), so a full-screen sheet
 * sized to it keeps its results above the keyboard. `null` where the browser cannot say (the sheet then uses the whole dynamic viewport).
 */
export function useVisualViewport(): { top: number; height: number } | null {
  const value = useSyncExternalStore(subscribe, snapshot, () => '');
  if (!value) return null;
  const [top, height] = value.split(':').map(Number);
  return { top, height };
}
