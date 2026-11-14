import { describe, expect, it } from 'vitest';
import { decodeBackup, encodeBackup, isTransientSaveError, MAX_BACKUP_CHARS, recoveryFor, retryDelayMs, SAVE_RETRY_DELAYS_MS } from './course-autosave';
import type { CourseDocument } from './course-content';
import { HttpError } from './api';

const doc = (title = 'a'): CourseDocument => ({ version: 1, objectives: [], sections: [{ id: 's', title: '', items: [{ id: 'i', type: 'SLIDE', title, content: '' }] }] });

describe('isTransientSaveError', () => {
  it('retries a network failure (fetch rejects with a TypeError), a timeout, an overload and a server error', () => {
    expect(isTransientSaveError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isTransientSaveError(new Error('Network request failed'))).toBe(true);
    for (const status of [408, 425, 429, 500, 502, 503, 504]) expect(isTransientSaveError(new HttpError('x', status))).toBe(true);
  });
  it('never retries what would fail again identically: invalid, session, forbidden, conflict, too big', () => {
    for (const status of [400, 401, 403, 404, 409, 413, 422]) expect(isTransientSaveError(new HttpError('x', status))).toBe(false);
    expect(isTransientSaveError(new Error('Contenu invalide'))).toBe(false);
    expect(isTransientSaveError(undefined)).toBe(false);
  });
});

describe('retryDelayMs', () => {
  it('backs off, then gives up after the last automatic retry', () => {
    expect(retryDelayMs(1)).toBe(SAVE_RETRY_DELAYS_MS[0]);
    expect(retryDelayMs(2)).toBeGreaterThan(retryDelayMs(1)!);
    expect(retryDelayMs(SAVE_RETRY_DELAYS_MS.length)).toBe(SAVE_RETRY_DELAYS_MS.at(-1));
    expect(retryDelayMs(SAVE_RETRY_DELAYS_MS.length + 1)).toBeNull();
  });
});

describe('the local backup', () => {
  it('round-trips a document with the revision it was based on', () => {
    const raw = encodeBackup(doc(), 7, 1000)!;
    expect(decodeBackup(raw)).toEqual({ v: 1, baseRevision: 7, savedAt: 1000, doc: doc() });
  });
  it('is not attempted for a document too big for local storage', () => {
    const big = doc('x'.repeat(MAX_BACKUP_CHARS));
    expect(encodeBackup(big, 1, 1)).toBeNull();
  });
  it('reads a missing, corrupted, foreign or malformed entry as "no backup", never as an error', () => {
    expect(decodeBackup(null)).toBeNull();
    expect(decodeBackup('{not json')).toBeNull();
    expect(decodeBackup(JSON.stringify({ v: 2, baseRevision: 1, savedAt: 1, doc: doc() }))).toBeNull();
    expect(decodeBackup(JSON.stringify({ v: 1, baseRevision: 'x', savedAt: 1, doc: doc() }))).toBeNull();
    expect(decodeBackup(JSON.stringify({ v: 1, baseRevision: 1, savedAt: 1, doc: { version: 3, sections: [], objectives: [] } }))).toBeNull();
    expect(decodeBackup(JSON.stringify({ v: 1, baseRevision: 1, savedAt: 1, doc: { version: 1, sections: 'x', objectives: [] } }))).toBeNull();
  });
});

describe('recoveryFor', () => {
  const backup = (d: CourseDocument, baseRevision: number) => decodeBackup(encodeBackup(d, baseRevision, 5))!;
  it('offers nothing when there is no backup, or when it equals what the server holds', () => {
    expect(recoveryFor(null, 3, doc())).toBeNull();
    expect(recoveryFor(backup(doc('same'), 3), 3, doc('same'))).toBeNull();
  });
  it('offers the local copy when it differs, and says whether the server moved on since', () => {
    expect(recoveryFor(backup(doc('local'), 3), 3, doc('server'))).toMatchObject({ serverMovedOn: false });
    expect(recoveryFor(backup(doc('local'), 3), 5, doc('server'))).toMatchObject({ serverMovedOn: true });
  });
});
