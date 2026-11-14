// The autosave state machine, as a pure reducer. The rule it encodes: a document is "saved" ONLY once the server has confirmed
// it — never because a request was sent. An edit made while a save is in flight is not lost: it marks the document dirty again
// as soon as that save lands, so the next one carries it.

export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict';

export type AutosaveState = {
  status: SaveStatus;
  /** The server's `updatedAt` as of the last confirmed save (or load): what the next save is based on. */
  stamp: string;
  lastSavedAt: number | null;
  /** An edit arrived while a save was in flight. */
  pending: boolean;
  /** Consecutive failures — drives the retry back-off. */
  failures: number;
  error: string | null;
  /** On a conflict: the server's current stamp (what someone else saved). */
  conflictStamp: string | null;
};

export type AutosaveEvent =
  | { type: 'edited' }
  | { type: 'save-start' }
  | { type: 'save-ok'; stamp: string; now: number }
  | { type: 'save-failed'; message: string }
  | { type: 'conflict'; stamp: string }
  /** The person chose to reload the server's version, or to keep theirs and overwrite: the base stamp moves to the server's. */
  | { type: 'rebase'; stamp: string; keepLocal: boolean };

export const initialAutosave = (stamp: string): AutosaveState => ({ status: 'saved', stamp, lastSavedAt: null, pending: false, failures: 0, error: null, conflictStamp: null });

export function autosaveReducer(state: AutosaveState, event: AutosaveEvent): AutosaveState {
  switch (event.type) {
    case 'edited':
      // While a save is in flight, the status stays "saving"; the edit is remembered. A conflict stays a conflict.
      if (state.status === 'saving') return { ...state, pending: true };
      if (state.status === 'conflict') return state;
      return { ...state, status: 'dirty' };
    case 'save-start':
      return { ...state, status: 'saving', pending: false, error: null };
    case 'save-ok':
      return { ...state, stamp: event.stamp, status: state.pending ? 'dirty' : 'saved', pending: false, lastSavedAt: event.now, failures: 0, error: null };
    case 'save-failed':
      return { ...state, status: 'error', failures: state.failures + 1, error: event.message, pending: false };
    case 'conflict':
      return { ...state, status: 'conflict', conflictStamp: event.stamp, pending: false };
    case 'rebase':
      return { ...state, stamp: event.stamp, conflictStamp: null, error: null, failures: 0, pending: false, status: event.keepLocal ? 'dirty' : 'saved' };
  }
}

/** Seconds until the next automatic retry after `failures` failures in a row: 2, 4, 8, … capped at 30. */
export const retryDelayMs = (failures: number) => Math.min(30_000, 1000 * 2 ** Math.max(1, failures));

/** The sentence under the title: what the person needs to know about their work right now. */
export function saveLabel(state: Pick<AutosaveState, 'status' | 'lastSavedAt' | 'error'>, now: number): string {
  switch (state.status) {
    case 'dirty': return 'Modifications en cours…';
    case 'saving': return 'Enregistrement…';
    case 'error': return 'Enregistrement impossible — nouvelle tentative automatique';
    case 'conflict': return 'Modifié ailleurs — action requise';
    case 'saved': {
      if (state.lastSavedAt === null) return 'Enregistré';
      const seconds = Math.max(0, Math.round((now - state.lastSavedAt) / 1000));
      if (seconds < 5) return 'Enregistré à l’instant';
      if (seconds < 60) return `Enregistré il y a ${seconds} s`;
      return `Enregistré il y a ${Math.round(seconds / 60)} min`;
    }
  }
}
