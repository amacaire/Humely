"use client";

import { useCallback, useEffect, useReducer, useRef } from 'react';
import { HttpError } from '../../lib/api';
import { autosaveReducer, initialAutosave, retryDelayMs, type AutosaveState } from '../../lib/studio/autosave';
import type { TemplateBlockDocument } from '../../lib/template-blocks';

// Drives the autosave state machine (lib/studio/autosave.ts) against the network. The rules it keeps:
//  • a document is saved ONLY when the server answered 2xx — the indicator never says "saved" on hope;
//  • one request in flight at a time; edits made meanwhile ride the next one;
//  • a conflict (409) stops everything until the person chooses; a refusal of the CONTENT (400) is shown, not retried — retrying
//    the same invalid document would only repeat the refusal; a network or server failure is retried with a growing delay;
//  • every edit is also mirrored to localStorage, so a crash or a closed tab does not lose the last seconds.

type Backup = { doc: TemplateBlockDocument; base: string; at: number };
const backupKey = (storageId: string) => `humely:studio-backup:${storageId}`;

export function readBackup(storageId: string): Backup | null {
  try {
    const raw = window.localStorage.getItem(backupKey(storageId));
    const parsed = raw ? (JSON.parse(raw) as Backup) : null;
    return parsed && parsed.doc && parsed.doc.version === 1 && typeof parsed.base === 'string' ? parsed : null;
  } catch { return null; }
}
function writeBackup(storageId: string, backup: Backup) { try { window.localStorage.setItem(backupKey(storageId), JSON.stringify(backup)); } catch { /* storage unavailable: the server save is the real one */ } }
export function clearBackup(storageId: string) { try { window.localStorage.removeItem(backupKey(storageId)); } catch { /* see above */ } }

export type SaveFn = (doc: TemplateBlockDocument, baseStamp: string) => Promise<{ updatedAt: string }>;

/** `extra`: anything saved with the document that is not part of it (the name, an e-mail's subject) — a change to it counts as an edit too. */
export function useAutosave({ doc, extra, initialStamp, save, storageId, delay = 1500 }: { doc: TemplateBlockDocument; extra: string; initialStamp: string; save: SaveFn; storageId: string; delay?: number }) {
  const [state, dispatch] = useReducer(autosaveReducer, initialStamp, initialAutosave);
  const stateRef = useRef<AutosaveState>(state);
  const docRef = useRef(doc);
  const savedDoc = useRef(doc);
  const savedExtra = useRef(extra);
  const extraRef = useRef(extra);
  const stamp = useRef(initialStamp);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const saveRef = useRef(save);
  // Refs follow the latest props/state after each render (read only by timers and event handlers, never during render).
  useEffect(() => { stateRef.current = state; stamp.current = state.stamp; saveRef.current = save; docRef.current = doc; extraRef.current = extra; });
  const runRef = useRef<() => Promise<void>>(async () => {});

  const schedule = useCallback((ms: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void runRef.current(), ms);
  }, []);

  const run = useCallback(async () => {
    if (inFlight.current || stateRef.current.status === 'conflict') return;
    const snapshot = docRef.current;
    const snapshotExtra = extraRef.current;
    if (snapshot === savedDoc.current && snapshotExtra === savedExtra.current) return;
    inFlight.current = true;
    dispatch({ type: 'save-start' });
    try {
      const result = await saveRef.current(snapshot, stamp.current);
      savedDoc.current = snapshot;
      savedExtra.current = snapshotExtra;
      stamp.current = result.updatedAt;
      dispatch({ type: 'save-ok', stamp: result.updatedAt, now: Date.now() });
      if (docRef.current === snapshot && extraRef.current === snapshotExtra) clearBackup(storageId);
      else schedule(300); // typed while saving
    } catch (cause) {
      if (cause instanceof HttpError && cause.status === 409 && cause.code === 'TEMPLATE_CONFLICT') {
        dispatch({ type: 'conflict', stamp: String((cause.details as { currentUpdatedAt?: string } | undefined)?.currentUpdatedAt ?? '') });
      } else {
        const permanent = cause instanceof HttpError && cause.status >= 400 && cause.status < 500 && ![408, 429].includes(cause.status);
        dispatch({ type: 'save-failed', message: cause instanceof Error ? cause.message : 'Enregistrement impossible' });
        // A refused document is not retried on a timer — it needs a change; the next edit schedules a new attempt.
        if (!permanent) schedule(retryDelayMs(stateRef.current.failures + 1));
      }
    } finally {
      inFlight.current = false;
    }
  }, [schedule, storageId]);
  useEffect(() => { runRef.current = run; });

  // An edit = the document moved on from the last one the server confirmed.
  useEffect(() => {
    if (doc === savedDoc.current && extra === savedExtra.current) return;
    dispatch({ type: 'edited' });
    schedule(delay);
    if (doc === savedDoc.current) return;
    const mirror = setTimeout(() => writeBackup(storageId, { doc, base: stamp.current, at: Date.now() }), 400);
    return () => clearTimeout(mirror);
  }, [doc, extra, delay, schedule, storageId]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // Leaving with unsaved work: warn, and flush when the tab goes to the background or the network comes back.
  useEffect(() => {
    const unsafe = () => ['dirty', 'saving', 'error', 'conflict'].includes(stateRef.current.status);
    const beforeUnload = (e: BeforeUnloadEvent) => { if (unsafe()) { e.preventDefault(); e.returnValue = ''; } };
    const visibility = () => { if (document.visibilityState === 'hidden' && stateRef.current.status === 'dirty') void runRef.current(); };
    const online = () => { if (stateRef.current.status === 'error') void runRef.current(); };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('online', online);
    return () => { window.removeEventListener('beforeunload', beforeUnload); document.removeEventListener('visibilitychange', visibility); window.removeEventListener('online', online); };
  }, []);

  const saveNow = useCallback(() => { if (timer.current) clearTimeout(timer.current); return run(); }, [run]);
  /** After a conflict (or a reload): the document the server holds becomes the baseline. */
  const rebase = useCallback((newStamp: string, keepLocal: boolean, serverDoc?: TemplateBlockDocument) => {
    if (!keepLocal && serverDoc) { savedDoc.current = serverDoc; savedExtra.current = extraRef.current; }
    stamp.current = newStamp;
    dispatch({ type: 'rebase', stamp: newStamp, keepLocal });
    if (keepLocal) schedule(200);
    else clearBackup(storageId);
  }, [schedule, storageId]);

  return { state, saveNow, rebase };
}
