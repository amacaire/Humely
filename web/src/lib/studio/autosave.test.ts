import { describe, expect, it } from 'vitest';
import { autosaveReducer, initialAutosave, retryDelayMs, saveLabel, type AutosaveEvent } from './autosave';

const run = (events: AutosaveEvent[]) => events.reduce(autosaveReducer, initialAutosave('t0'));

describe('autosave state machine', () => {
  it('is saved only once the server confirmed, and moves the base stamp', () => {
    const s = run([{ type: 'edited' }, { type: 'save-start' }]);
    expect(s.status).toBe('saving');
    const done = autosaveReducer(s, { type: 'save-ok', stamp: 't1', now: 1000 });
    expect(done).toMatchObject({ status: 'saved', stamp: 't1', lastSavedAt: 1000 });
  });

  it('does not lose an edit made while a save is in flight', () => {
    const s = run([{ type: 'edited' }, { type: 'save-start' }, { type: 'edited' }, { type: 'edited' }]);
    expect(s.status).toBe('saving');
    expect(s.pending).toBe(true);
    const done = autosaveReducer(s, { type: 'save-ok', stamp: 't1', now: 1 });
    expect(done.status).toBe('dirty');
    expect(done.pending).toBe(false);
  });

  it('shows an error and counts the failures, until a save succeeds', () => {
    const s = run([{ type: 'edited' }, { type: 'save-start' }, { type: 'save-failed', message: 'réseau' }, { type: 'save-start' }, { type: 'save-failed', message: 'réseau' }]);
    expect(s).toMatchObject({ status: 'error', failures: 2, error: 'réseau' });
    expect(autosaveReducer(autosaveReducer(s, { type: 'save-start' }), { type: 'save-ok', stamp: 't2', now: 5 })).toMatchObject({ status: 'saved', failures: 0, error: null });
  });

  it('stays in conflict whatever is typed, until the person chooses', () => {
    const c = run([{ type: 'edited' }, { type: 'save-start' }, { type: 'conflict', stamp: 'theirs' }]);
    expect(c).toMatchObject({ status: 'conflict', conflictStamp: 'theirs' });
    expect(autosaveReducer(c, { type: 'edited' }).status).toBe('conflict');
    expect(autosaveReducer(c, { type: 'rebase', stamp: 'theirs', keepLocal: true })).toMatchObject({ status: 'dirty', stamp: 'theirs', conflictStamp: null });
    expect(autosaveReducer(c, { type: 'rebase', stamp: 'theirs', keepLocal: false })).toMatchObject({ status: 'saved', stamp: 'theirs' });
  });

  it('backs off 2 s, 4 s, 8 s… up to 30 s', () => {
    expect([1, 2, 3, 4, 10].map(retryDelayMs)).toEqual([2000, 4000, 8000, 16000, 30000]);
  });

  it('says what is happening in plain words', () => {
    const base = { lastSavedAt: 0, error: null };
    expect(saveLabel({ ...base, status: 'dirty' }, 0)).toBe('Modifications en cours…');
    expect(saveLabel({ ...base, status: 'saving' }, 0)).toBe('Enregistrement…');
    expect(saveLabel({ ...base, status: 'saved' }, 2000)).toBe('Enregistré à l’instant');
    expect(saveLabel({ ...base, status: 'saved' }, 30_000)).toBe('Enregistré il y a 30 s');
    expect(saveLabel({ ...base, status: 'saved' }, 180_000)).toBe('Enregistré il y a 3 min');
    expect(saveLabel({ ...base, status: 'conflict' }, 0)).toContain('Modifié ailleurs');
  });
});
