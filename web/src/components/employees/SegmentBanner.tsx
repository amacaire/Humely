"use client";

import { Mail, MousePointerClick, X } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { SEGMENTS, type SegmentId } from '../../lib/employee-learning';

/**
 * Says why these people are listed when a summary figure is the filter — what the figure means, how many it covers — and offers the next step on exactly those
 * people: remind them (training segments, with the server's preview before anything is sent) or select them all to act on them from the bar.
 */
export function SegmentBanner({ segment, total, onClear, onRemind, onSelectAll }: { segment: SegmentId; total: number; onClear: () => void; onRemind?: () => void; onSelectAll?: () => void }) {
  const t = useT();
  const info = SEGMENTS.find((s) => s.id === segment);
  if (!info) return null;
  const people = t('{count, plural, one {# personne} other {# personnes}}', { count: total });
  return (
    <div role="region" aria-label={t('Filtre : {label}', { label: t(info.label) })} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-b border-violet-100 bg-violet-50/60 px-4 py-3 dark:border-violet-500/20 dark:bg-violet-500/10 md:px-6">
      <div className="min-w-0 flex-1 basis-64">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t(info.label)} <span className="font-normal text-slate-600 dark:text-slate-300">· {people}</span></p>
        <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-300">{t(info.hint)}. {t('Seules les personnes actives sont comptées.')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {onRemind && total > 0 && <button type="button" onClick={onRemind} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white outline-none hover:bg-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"><Mail size={13} aria-hidden />{t('Relancer ces personnes')}</button>}
        {onSelectAll && total > 0 && <button type="button" onClick={onSelectAll} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><MousePointerClick size={13} aria-hidden />{t('Les sélectionner')}</button>}
        <button type="button" onClick={onClear} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-slate-600 outline-none hover:bg-white/70 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800"><X size={13} aria-hidden />{t('Retirer le filtre')}</button>
      </div>
    </div>
  );
}
