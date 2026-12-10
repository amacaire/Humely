import { useSyncExternalStore } from 'react';

/**
 * What the guided tour needs to know about the quick start, so that it opens AFTER it: the quick start sets the organization up, the tour then
 * shows the person around. A tiny external store, because the two live far apart (the dashboard and the layout open the dialog, the tour's
 * provider wraps everything):
 *  - `open`: a quick start dialog is on screen (a panel registers itself while it is mounted);
 *  - `handled`: the dialog that was due on the dashboard has been dealt with in this session (finished, or put off with « plus tard »).
 */
type State = { open: boolean; handled: boolean };
let state: State = { open: false, handled: false };
let panels = 0;
const listeners = new Set<() => void>();
const set = (next: State) => { state = next; listeners.forEach((listener) => listener()); };

/** Called by a quick start panel while it is mounted; returns what to call when it goes away. */
export function registerQuickStartOpen(): () => void {
  panels += 1;
  if (!state.open) set({ ...state, open: true });
  return () => {
    panels -= 1;
    if (panels === 0) set({ ...state, open: false });
  };
}

/** The quick start that was due has been finished or put off: nothing more to wait for. */
export function markQuickStartHandled(): void {
  if (!state.handled) set({ ...state, handled: true });
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useQuickStartGate = (): State => useSyncExternalStore(subscribe, () => state, () => state);
