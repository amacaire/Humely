"use client";

import { useCallback, useRef, useState } from 'react';

// The same local, client-side-only undo/redo already proven in the template block editor
// (the Creator Studio's history reducer, lib/studio/history.ts) — no DB version is created per keystroke;
// rapid edits within 800ms coalesce into one history step.

type HistoryState<T> = { past: T[]; present: T; future: T[] };

export function useDocumentHistory<T>(initial: T) {
  const [state, setState] = useState<HistoryState<T>>({ past: [], present: initial, future: [] });
  const lastPushRef = useRef(0);

  const set = useCallback((next: T, { coalesce = false }: { coalesce?: boolean } = {}) => {
    setState((s) => {
      const now = Date.now();
      const shouldPush = !coalesce || now - lastPushRef.current > 800;
      lastPushRef.current = now;
      return { past: shouldPush ? [...s.past, s.present] : s.past, present: next, future: [] };
    });
  }, []);

  /** Replaces the present without touching history — used after a server round-trip (load, autosave confirmation, publish)
   * where the document didn't change from the user's point of view and undoing shouldn't jump past it. */
  const reset = useCallback((next: T) => setState({ past: [], present: next, future: [] }), []);

  const undo = useCallback(() => {
    setState((s) => {
      if (s.past.length === 0) return s;
      const previous = s.past[s.past.length - 1];
      return { past: s.past.slice(0, -1), present: previous, future: [s.present, ...s.future] };
    });
  }, []);

  const redo = useCallback(() => {
    setState((s) => {
      if (s.future.length === 0) return s;
      const [next, ...rest] = s.future;
      return { past: [...s.past, s.present], present: next, future: rest };
    });
  }, []);

  return { doc: state.present, set, reset, undo, redo, canUndo: state.past.length > 0, canRedo: state.future.length > 0 };
}
