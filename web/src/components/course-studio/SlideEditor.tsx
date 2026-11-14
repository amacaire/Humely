"use client";

import { Timer } from 'lucide-react';
import { MAX_MIN_READ_SECONDS, type SlideItem } from '../../lib/course-content';
import type { TrainingScopeConfig } from '../../lib/training-scope';
import { RichTextEditor } from './RichTextEditor';

const titleClass = 'mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/60 px-3.5 py-2.5 text-xl font-bold text-slate-950 dark:text-slate-100 outline-none transition-colors placeholder:font-normal placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-violet-400 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-500/20';
const DEFAULT_MIN_READ_SECONDS = 10;

/** A slide is simply a title and one rich-text field — usecure/uLearn's own shape, not a set of structured layouts. Rendered
 * as one bounded "document": a title band, then the content editor, then this slide's own settings — so it reads as a
 * distinct writing surface against the page instead of fields floating with no visible edge (the card itself is drawn by
 * the caller, Studio.tsx). */
export function SlideEditor({ item, onChange, scope, trainingId }: { item: SlideItem; onChange: (item: SlideItem) => void; scope: TrainingScopeConfig; trainingId: string }) {
  const timed = Boolean(item.minReadSeconds);
  return (
    <div>
      <div className="border-b border-slate-100 dark:border-slate-800 p-5 sm:p-6">
        <label htmlFor="slide-title" className="block text-xs font-semibold text-slate-500 dark:text-slate-400">Titre</label>
        <input id="slide-title" value={item.title} onChange={(e) => onChange({ ...item, title: e.target.value })} maxLength={200} autoFocus={!item.title && !item.content} placeholder="Titre du texte" className={titleClass} />
      </div>
      <RichTextEditor value={item.content} onChange={(content) => onChange({ ...item, content })} scope={scope} trainingId={trainingId} />
      <div className="border-t border-slate-100 dark:border-slate-800 p-5 sm:p-6">
        <label className="flex items-start justify-between gap-3">
          <span className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300"><Timer size={14} aria-hidden /></span>
            <span>
              <span className="block text-sm font-semibold text-slate-800 dark:text-slate-200">Temps de lecture minimal</span>
              <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">Le bouton « Suivant » reste désactivé le temps choisi, pour laisser la personne vraiment lire ce texte.</span>
            </span>
          </span>
          <input type="checkbox" role="switch" checked={timed} onChange={(e) => onChange({ ...item, minReadSeconds: e.target.checked ? DEFAULT_MIN_READ_SECONDS : undefined })} className="mt-1 h-5 w-9 shrink-0 accent-violet-600" />
        </label>
        {timed && (
          <div className="mt-3 flex items-center gap-2 pl-[38px]">
            <input
              type="number"
              min={1}
              max={MAX_MIN_READ_SECONDS}
              value={item.minReadSeconds}
              onChange={(e) => {
                const n = Math.round(Number(e.target.value));
                onChange({ ...item, minReadSeconds: Number.isFinite(n) ? Math.min(MAX_MIN_READ_SECONDS, Math.max(1, n)) : 1 });
              }}
              className="h-10 w-24 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 dark:focus:ring-violet-500/20"
            />
            <span className="text-sm text-slate-500 dark:text-slate-400">secondes</span>
          </div>
        )}
      </div>
    </div>
  );
}
