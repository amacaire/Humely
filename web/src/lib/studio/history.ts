// Undo / redo for the Studio, as a pure reducer (testable without React). Every edit is a `commit`; a run of edits to the SAME
// thing (typing in a field, dragging a slider) shares a `key` and collapses into one step while the pauses stay short, so one
// Ctrl+Z undoes "the whole sentence" instead of one letter. History lives in memory only: the server's version history
// (template_versions) is what survives a reload — a version per keystroke would be noise there.

export type History<T> = { past: T[]; present: T; future: T[]; lastKey: string | null; lastAt: number };

export const HISTORY_LIMIT = 100;
export const COALESCE_WINDOW_MS = 800;

export type HistoryAction<T> =
  | { type: 'commit'; value: T; key?: string; now: number }
  | { type: 'undo' }
  | { type: 'redo' }
  /** Replaces the document without making it undoable (a reload after a conflict, a restored version): history starts over. */
  | { type: 'reset'; value: T };

export const initialHistory = <T,>(value: T): History<T> => ({ past: [], present: value, future: [], lastKey: null, lastAt: 0 });

export function historyReducer<T>(state: History<T>, action: HistoryAction<T>): History<T> {
  switch (action.type) {
    case 'commit': {
      if (Object.is(action.value, state.present)) return state;
      const coalesce = action.key !== undefined && action.key === state.lastKey && action.now - state.lastAt <= COALESCE_WINDOW_MS && state.past.length > 0;
      const past = coalesce ? state.past : [...state.past, state.present].slice(-HISTORY_LIMIT);
      return { past, present: action.value, future: [], lastKey: action.key ?? null, lastAt: action.now };
    }
    case 'undo': {
      if (state.past.length === 0) return state;
      return { past: state.past.slice(0, -1), present: state.past[state.past.length - 1], future: [state.present, ...state.future], lastKey: null, lastAt: 0 };
    }
    case 'redo': {
      if (state.future.length === 0) return state;
      const [next, ...rest] = state.future;
      return { past: [...state.past, state.present], present: next, future: rest, lastKey: null, lastAt: 0 };
    }
    case 'reset':
      return initialHistory(action.value);
  }
}
