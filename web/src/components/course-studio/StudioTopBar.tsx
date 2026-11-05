"use client";

import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Eye, Loader2, Redo2, Save, Undo2 } from 'lucide-react';
import { StatusBadge } from '../training/TrainingCard';
import type { TrainingStatus } from '../../lib/training';

export type SaveState = { status: 'idle' | 'saving' | 'saved' | 'error' | 'conflict'; savedAt: Date | null };

const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });

function SaveIndicator({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state.status === 'saving') return <span className="flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500"><Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />Sauvegarde…</span>;
  if (state.status === 'error') return <button type="button" onClick={onRetry} className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"><AlertTriangle size={13} aria-hidden />Échec — Réessayer</button>;
  if (state.status === 'conflict') return <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400"><AlertTriangle size={13} aria-hidden />Modifié ailleurs — rechargez la page</span>;
  if (state.status === 'saved' && state.savedAt) return <span className="text-xs text-slate-400 dark:text-slate-500">Enregistré à {time.format(state.savedAt)}</span>;
  return <span className="text-xs text-slate-300 dark:text-slate-600">Brouillon</span>;
}

/** Off by default is autosave itself (always on unless the person turns it off) — this is the switch that does it, next
 * to the save indicator so the relationship between "autosave off" and "the Enregistrer button now matters" is visible. */
function AutosaveToggle({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  return (
    <label className="flex cursor-pointer select-none items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={onToggle}
        title={enabled ? 'Enregistrement automatique activé — cliquez pour le désactiver' : 'Enregistrement automatique désactivé — cliquez pour l’activer'}
        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-1 ${enabled ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-700'}`}
      >
        <span className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-sm transition-transform ${enabled ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
      </button>
      Enregistrement auto
    </label>
  );
}

export function StudioTopBar({
  title, backHref, backLabel, status, saveState, onRetrySave, canUndo, canRedo, onUndo, onRedo, onPreview, onPublish,
  autosaveEnabled, onToggleAutosave, hasUnsaved, onSave, readOnly,
}: {
  title: string;
  backHref: string;
  backLabel: string;
  status: TrainingStatus;
  saveState: SaveState;
  onRetrySave: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onPreview: () => void;
  onPublish: () => void;
  autosaveEnabled: boolean;
  onToggleAutosave: () => void;
  hasUnsaved: boolean;
  onSave: () => void;
  readOnly: boolean;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-[0_1px_0_rgba(15,23,42,0.03)] xl:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <Link href={backHref} aria-label={backLabel} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 dark:text-slate-500 outline-none hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-300 focus-visible:ring-2 focus-visible:ring-violet-400"><ArrowLeft size={16} aria-hidden /></Link>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-slate-950 dark:text-slate-100">{title || 'Formation sans titre'}</p>
          <div className="mt-0.5 flex items-center gap-2"><StatusBadge status={status} /><SaveIndicator state={saveState} onRetry={onRetrySave} /></div>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {!readOnly && <AutosaveToggle enabled={autosaveEnabled} onToggle={onToggleAutosave} />}
        <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden />
        <button type="button" onClick={onUndo} disabled={!canUndo} title="Annuler (Ctrl+Z)" aria-label="Annuler" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 outline-none hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-30"><Undo2 size={16} aria-hidden /></button>
        <button type="button" onClick={onRedo} disabled={!canRedo} title="Rétablir (Ctrl+Maj+Z)" aria-label="Rétablir" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 outline-none hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-30"><Redo2 size={16} aria-hidden /></button>
        <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden />
        {!readOnly && (
          <button type="button" onClick={onSave} disabled={!hasUnsaved || saveState.status === 'saving'} title="Enregistrer (Ctrl+S)" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-none transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white dark:disabled:hover:bg-slate-900">
            {saveState.status === 'saving' ? <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Save size={14} aria-hidden />}Enregistrer
          </button>
        )}
        <button type="button" onClick={onPreview} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-none transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400"><Eye size={14} aria-hidden />Prévisualiser</button>
        <button type="button" onClick={onPublish} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-950 dark:bg-violet-600 px-4 text-xs font-semibold text-white outline-none transition-colors hover:bg-slate-800 dark:hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400">Publier</button>
      </div>
    </header>
  );
}
