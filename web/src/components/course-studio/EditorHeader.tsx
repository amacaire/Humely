"use client";

import { AlertTriangle, ArrowLeft, ChevronLeft, ChevronRight, Copy, Eye, Trash2, XCircle } from 'lucide-react';
import type { ItemIssue } from '../../lib/course-completion';
import { ActionMenu, type ActionMenuItem } from './ActionMenu';

/**
 * The header of the content being edited: what it is and its title, and the secondary actions (preview this content, duplicate, delete) in one discreet menu. Beside the plan (wide screens)
 * that is all; on a narrow screen, where the plan is another screen, it also carries the way back and the walk to the previous / next content. What blocks or weakens this
 * content is said right under it, in words.
 */
export function EditorHeader({ kindLabel, title, issues, index, total, showNavigation, readOnly, extraActions = [], onBack, onPrev, onNext, onPreview, onDuplicate, onRemove }: {
  kindLabel: string;
  title: string;
  issues: ItemIssue[];
  index: number;
  total: number;
  /** Narrow screens: the plan is not beside the editor, so the way back and the walk through the contents live here. */
  showNavigation: boolean;
  readOnly: boolean;
  /** Further actions for this content (Humely staff: turn an activity into a library template). */
  extraActions?: ActionMenuItem[];
  onBack: () => void;
  onPrev: () => void;
  onNext: () => void;
  onPreview: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const shown = issues.filter((i) => i.level !== 'suggestion');
  return (
    <div className="space-y-3">
      {showNavigation && <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-slate-500 outline-none hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400"><ArrowLeft size={13} aria-hidden />Retour au contenu de la formation</button>}
      <div className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 truncate text-xl font-bold text-slate-900 dark:text-slate-100">
          <span className="text-violet-600">{kindLabel}</span>{title.trim() ? <span className="font-medium text-slate-500 dark:text-slate-400"> — {title.trim()}</span> : null}
        </h1>
        <div className="shrink-0">
          <ActionMenu label="Actions sur ce contenu" items={[{ label: 'Prévisualiser ce contenu', icon: Eye, onSelect: onPreview }, { label: 'Dupliquer', icon: Copy, onSelect: onDuplicate, disabled: readOnly }, { label: 'Supprimer', icon: Trash2, onSelect: onRemove, danger: true, disabled: readOnly }, ...extraActions]} buttonClassName="border border-slate-200 dark:border-slate-800" />
        </div>
      </div>
      {showNavigation && (
        <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <button type="button" onClick={onPrev} disabled={index <= 0} className="inline-flex min-h-9 items-center gap-1 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800 disabled:opacity-40"><ChevronLeft size={14} aria-hidden />Précédent</button>
          <span className="border-x border-slate-200 dark:border-slate-800 px-3 text-[11px] font-medium text-slate-400 dark:text-slate-500">{index + 1} / {total}</span>
          <button type="button" onClick={onNext} disabled={index >= total - 1} className="inline-flex min-h-9 items-center gap-1 px-3 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:bg-violet-50 disabled:text-slate-600 dark:disabled:text-slate-400 disabled:opacity-40 disabled:hover:bg-white dark:disabled:hover:bg-slate-900">Suivant<ChevronRight size={14} aria-hidden /></button>
        </div>
      )}
      {shown.length > 0 && (
        <ul className="space-y-1.5" aria-label="Ce qui reste à faire pour ce contenu">
          {shown.map((issue) => (
            <li key={issue.message} className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs ${issue.level === 'blocking' ? 'bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'}`}>
              {issue.level === 'blocking' ? <XCircle size={14} className="mt-px shrink-0" aria-hidden /> : <AlertTriangle size={14} className="mt-px shrink-0" aria-hidden />}
              <span><span className="font-semibold">{issue.level === 'blocking' ? 'À compléter : ' : 'À vérifier : '}</span>{issue.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
