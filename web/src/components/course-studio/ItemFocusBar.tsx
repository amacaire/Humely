"use client";

import { ArrowLeft, Check, ChevronLeft, ChevronRight, Copy, Eye, Loader2, Save, Trash2 } from 'lucide-react';
import { ITEM_TYPE_LABEL, type CourseItemType } from '../../lib/course-content';

const ghostButton = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40 disabled:hover:bg-white dark:disabled:hover:bg-slate-900';
const primaryButton = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 text-xs font-semibold text-white outline-none hover:bg-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2';

/** The header of the single-item editor: what is being edited, the way back to the list, the walkthrough
 * (previous/next across every item, not just one section) and the item's own actions. Flat, no card — the editor below
 * takes the full width, the same layout as usecure/uLearn's slide screen. */
export function ItemFocusBar({
  itemType, title, index, total, onBack, onPrev, onNext, onPreview, onDuplicate, onRemove, onSave, saveStatus, canSave,
}: {
  itemType: CourseItemType;
  title: string;
  index: number;
  total: number;
  onBack: () => void;
  onPrev: () => void;
  onNext: () => void;
  onPreview: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onSave: () => void;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error' | 'conflict';
  canSave: boolean;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 truncate text-xl font-bold text-slate-900 dark:text-slate-100">
          Modifier <span className="text-violet-600">{ITEM_TYPE_LABEL[itemType]}</span>{title.trim() ? <span className="font-medium text-slate-500 dark:text-slate-400"> — {title.trim()}</span> : null}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onSave} disabled={!canSave || saveStatus === 'saving'} className={`${primaryButton} disabled:opacity-60`}>
            {saveStatus === 'saving' ? <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden /> : saveStatus === 'saved' ? <Check size={14} aria-hidden /> : <Save size={14} aria-hidden />}
            {saveStatus === 'saving' ? 'Enregistrement…' : saveStatus === 'error' ? 'Réessayer d’enregistrer' : saveStatus === 'saved' ? 'Enregistré' : 'Enregistrer'}
          </button>
          <button type="button" onClick={onBack} className={ghostButton}><ArrowLeft size={14} aria-hidden />Retour au contenu du cours</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <button type="button" onClick={onPrev} disabled={index <= 0} className="inline-flex min-h-9 items-center gap-1.5 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800 disabled:opacity-40 disabled:hover:bg-white dark:disabled:hover:bg-slate-900"><ChevronLeft size={14} aria-hidden />Contenu précédent</button>
          <span className="border-x border-slate-200 dark:border-slate-800 px-3 text-[11px] font-medium text-slate-400 dark:text-slate-500">{index + 1} / {total}</span>
          <button type="button" onClick={onNext} disabled={index >= total - 1} className="inline-flex min-h-9 items-center gap-1.5 px-3 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:bg-violet-50 disabled:text-slate-600 dark:disabled:text-slate-400 disabled:opacity-40 disabled:hover:bg-white dark:disabled:hover:bg-slate-900">Contenu suivant<ChevronRight size={14} aria-hidden /></button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onPreview} className={ghostButton}><Eye size={14} aria-hidden />Prévisualiser ce contenu</button>
          <button type="button" onClick={onDuplicate} className={ghostButton}><Copy size={14} aria-hidden />Dupliquer</button>
          <button type="button" onClick={onRemove} className={`${ghostButton} !text-rose-600 hover:!bg-rose-50`}><Trash2 size={14} aria-hidden />Supprimer</button>
        </div>
      </div>
    </div>
  );
}
