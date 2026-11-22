"use client";

import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Check, Eye, Loader2, Redo2, Settings2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '../training/TrainingCard';
import type { TrainingStatus } from '../../lib/training';

export type SaveState = { status: 'idle' | 'saving' | 'saved' | 'error' | 'conflict'; savedAt: Date | null; /** An error the editor is retrying by itself (connection lost, server busy): nothing for the person to do yet. */ retrying?: boolean };

const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });

/** The one place that says whether the work is safe. Autosave is always on: this only tells the truth about it — saving, saved (only ever about what the server
 * confirmed), changes still waiting, a connection being retried, an error with a way to retry, or a conflict with another tab. */
function SaveIndicator({ state, onRetry, dirty }: { state: SaveState; onRetry: () => void; /** The document holds changes the server has not confirmed yet. */ dirty: boolean }) {
  if (state.status === 'saving') return <span className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"><Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />Enregistrement en cours…</span>;
  if (state.status === 'error' && state.retrying) return <button type="button" onClick={onRetry} title="Réessayer maintenant" className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline"><Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />Connexion instable — nouvelle tentative…</button>;
  if (state.status === 'error') return <button type="button" onClick={onRetry} className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"><AlertTriangle size={13} aria-hidden />Erreur d’enregistrement — Réessayer</button>;
  if (state.status === 'conflict') return <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400"><AlertTriangle size={13} aria-hidden />Modifié ailleurs — rechargez la page</span>;
  if (dirty) return <span className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-500" />Modifications en attente…</span>;
  if (state.status === 'saved' && state.savedAt) return <span className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"><Check size={13} className="text-emerald-600" aria-hidden />Enregistré à {time.format(state.savedAt)}</span>;
  return <span className="text-xs text-slate-400 dark:text-slate-500">Enregistrement automatique</span>;
}

const iconButton = 'flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 outline-none transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:pointer-events-none disabled:opacity-30';
const labelledButton = 'inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-[13px] font-semibold text-slate-600 dark:text-slate-300 outline-none transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400';

/** The title as a field: it reads as a heading and is edited in place; Enter or leaving the field saves it, Escape gives the previous one back. */
function StudioTitle({ title, onCommit, disabled }: { title: string; onCommit: (title: string) => void; disabled: boolean }) {
  const [draft, setDraft] = useState(title);
  const [seen, setSeen] = useState(title);
  // A title changed elsewhere (the settings, a refetch) replaces the draft — derived during render, not in an effect.
  if (seen !== title) { setSeen(title); setDraft(title); }
  const commit = () => {
    const next = draft.trim();
    if (!next) { setDraft(title); return; }
    if (next !== title) onCommit(next);
  };
  return (
    <input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setDraft(title); e.currentTarget.blur(); } }}
      maxLength={160}
      disabled={disabled}
      aria-label="Renommer la formation"
      placeholder="Formation sans titre"
      className="-mx-2 min-w-0 flex-1 truncate rounded-lg border border-transparent bg-transparent px-2 py-1 text-lg font-semibold leading-tight tracking-tight text-slate-950 dark:text-slate-50 outline-none placeholder:font-normal placeholder:text-slate-400 hover:border-slate-200 dark:hover:border-slate-700 focus:border-violet-400 focus:bg-white dark:focus:bg-slate-900 focus:ring-4 focus:ring-violet-100 dark:focus:ring-violet-500/20 disabled:hover:border-transparent sm:text-xl"
    />
  );
}

export function StudioTopBar({
  title, onTitleCommit, backHref, backLabel, status, saveState, onRetrySave, canUndo, canRedo, onUndo, onRedo, onSettings, onPreview, onPublish, hasUnsaved, readOnly,
}: {
  title: string;
  onTitleCommit: (title: string) => void;
  backHref: string;
  backLabel: string;
  status: TrainingStatus;
  saveState: SaveState;
  onRetrySave: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSettings: () => void;
  onPreview: () => void;
  onPublish: () => void;
  hasUnsaved: boolean;
  readOnly: boolean;
}) {
  // One line, in the same column as the content list below it: the way back, the title, the save state, the history, then the actions.
  return (
    <header className="px-3 pt-4 sm:px-4 xl:px-8">
      <div className="flex min-h-16 items-center gap-2 rounded-2xl border border-slate-200/80 bg-white px-3 py-3 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900 sm:gap-3 sm:px-3">
        <Link href={backHref} aria-label={backLabel} title={backLabel} className="flex size-9 shrink-0 items-center justify-center rounded-xl text-slate-500 outline-none transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"><ArrowLeft size={16} aria-hidden /></Link>

        <div className="flex min-w-0 flex-1 items-center gap-3">
          <StudioTitle title={title} onCommit={onTitleCommit} disabled={readOnly} />
          <div className="hidden shrink-0 items-center gap-2.5 md:flex" aria-live="polite">
            <StatusBadge status={status} />
            <SaveIndicator state={saveState} onRetry={onRetrySave} dirty={hasUnsaved} />
          </div>
        </div>

        {!readOnly && (
          <div role="group" aria-label="Historique des modifications" className="hidden shrink-0 items-center gap-0.5 sm:flex">
            <button type="button" onClick={onUndo} disabled={!canUndo} title="Annuler (Ctrl+Z)" aria-label="Annuler" className={iconButton}><Undo2 size={16} aria-hidden /></button>
            <button type="button" onClick={onRedo} disabled={!canRedo} title="Rétablir (Ctrl+Maj+Z)" aria-label="Rétablir" className={iconButton}><Redo2 size={16} aria-hidden /></button>
          </div>
        )}
        <span className="hidden h-5 w-px shrink-0 bg-slate-200 dark:bg-slate-700 sm:block" aria-hidden />
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <button type="button" onClick={onSettings} title="Réglages de la formation" aria-label="Réglages de la formation" className={labelledButton}><Settings2 size={15} aria-hidden /><span className="hidden lg:inline">Réglages</span></button>
          <button type="button" onClick={onPreview} title="Prévisualiser la formation" aria-label="Prévisualiser la formation" className={labelledButton}><Eye size={15} aria-hidden /><span className="hidden lg:inline">Prévisualiser</span></button>
        </div>
        <button type="button" onClick={onPublish} className="inline-flex min-h-9 shrink-0 items-center rounded-lg bg-violet-600 px-4 text-[13px] font-semibold text-white shadow-sm shadow-violet-600/25 outline-none transition-colors hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900">Publier</button>
      </div>
    </header>
  );
}
