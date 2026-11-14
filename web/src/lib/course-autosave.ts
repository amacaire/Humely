// The reliability rules around the Course Studio's autosave, as pure functions (the editor only wires them): which failures are
// worth retrying by themselves, how long to wait, and the local copy that lets a person get their unsaved work back after a crash,
// a closed tab or a conflict. Nothing here ever claims something was saved: "saved" still only follows the server's answer.

import type { CourseDocument } from './course-content';

/** Waits between automatic retries of a save that failed for a transient reason. After the last one the editor stops and says so. */
export const SAVE_RETRY_DELAYS_MS = [2_000, 6_000, 15_000] as const;

/** The delay before retry number `failuresSoFar` (1 = the first failure), or null when the automatic retries are used up. */
export function retryDelayMs(failuresSoFar: number): number | null {
  return SAVE_RETRY_DELAYS_MS[failuresSoFar - 1] ?? null;
}

/**
 * Transient = the same document may well go through a moment later: the network is down (fetch rejects with a TypeError, never an
 * HttpError), a gateway timed out, the server is busy or overloaded. Anything else (400 invalid, 401 session, 403, 409 conflict,
 * 413 too big…) will fail again identically, so it is never retried by itself — that was the endless "Échec — Réessayer" loop.
 */
export function isTransientSaveError(cause: unknown): boolean {
  const status = cause && typeof cause === 'object' && 'status' in cause ? (cause as { status: unknown }).status : undefined;
  if (typeof status === 'number') return status === 408 || status === 425 || status === 429 || status >= 500;
  return cause instanceof TypeError || (cause instanceof Error && /network|failed to fetch|load failed/i.test(cause.message));
}

// --- the local copy of unsaved work -----------------------------------------------------------------------------------------

export type CourseBackup = { v: 1; baseRevision: number; savedAt: number; doc: CourseDocument };
// localStorage holds a few MB per origin: a copy bigger than this is not attempted (the server limit is MAX_COURSE_CONTENT_BYTES).
export const MAX_BACKUP_CHARS = 1_800_000;

export const backupKey = (apiBase: string, trainingId: string) => `course-studio-backup:${apiBase}:${trainingId}`;

export function encodeBackup(doc: CourseDocument, baseRevision: number, now: number): string | null {
  const raw = JSON.stringify({ v: 1, baseRevision, savedAt: now, doc } satisfies CourseBackup);
  return raw.length > MAX_BACKUP_CHARS ? null : raw;
}

/** Tolerant on purpose: a corrupted, foreign or older entry is simply "no backup", never an error on the page. */
export function decodeBackup(raw: string | null): CourseBackup | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CourseBackup> | null;
    if (!parsed || parsed.v !== 1 || typeof parsed.baseRevision !== 'number' || typeof parsed.savedAt !== 'number') return null;
    const doc = parsed.doc as CourseDocument | undefined;
    if (!doc || doc.version !== 1 || !Array.isArray(doc.sections) || !Array.isArray(doc.objectives)) return null;
    return { v: 1, baseRevision: parsed.baseRevision, savedAt: parsed.savedAt, doc };
  } catch {
    return null;
  }
}

export type Recovery = { backup: CourseBackup; /** The draft on the server has moved on since the local copy was taken. */ serverMovedOn: boolean };

/**
 * Whether to offer the local copy back: only when it really differs from what the server holds. `serverMovedOn` tells the person that
 * restoring it replaces a newer version (someone else saved in between) — their explicit choice, never automatic.
 */
export function recoveryFor(backup: CourseBackup | null, serverRevision: number, serverDoc: CourseDocument): Recovery | null {
  if (!backup) return null;
  if (JSON.stringify(backup.doc) === JSON.stringify(serverDoc)) return null;
  return { backup, serverMovedOn: backup.baseRevision !== serverRevision };
}

// --- storage access (best-effort: a private window or blocked storage just means no local copy) ------------------------------

export function readBackup(key: string): CourseBackup | null {
  try { return decodeBackup(window.localStorage.getItem(key)); } catch { return null; }
}
export function writeBackup(key: string, doc: CourseDocument, baseRevision: number): boolean {
  const raw = encodeBackup(doc, baseRevision, Date.now());
  if (raw === null) return false;
  try { window.localStorage.setItem(key, raw); return true; } catch { return false; }
}
export function clearBackup(key: string): void {
  try { window.localStorage.removeItem(key); } catch { /* nothing to clear */ }
}
