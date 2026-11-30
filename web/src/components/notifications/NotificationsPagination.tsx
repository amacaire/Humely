'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { lastPage, PAGE_SIZES, pageWindow } from '../../lib/notifications-view';

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-violet-400';
const step = `inline-flex h-10 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent dark:text-slate-200 dark:hover:bg-slate-800 dark:disabled:text-slate-600 ${focusRing}`;

type Props = { page: number; size: number; total: number; onPage: (page: number) => void; onSize: (size: number) => void };

/** "1–25 sur 41", the pages one can go to, and how many to show at once. Previous / next are always there; numbers are left out on a phone. */
export function NotificationsPagination({ page, size, total, onPage, onSize }: Props) {
  const t = useT();
  const count = lastPage(total, size);
  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  if (total === 0) return null;

  return (
    <nav aria-label={t('Pagination des notifications')} className="flex flex-col items-center justify-between gap-3 sm:flex-row">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{from}–{to}</span> {t('sur')} <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{total}</span>
      </p>

      <div className="flex items-center gap-1">
        <button type="button" onClick={() => onPage(page - 1)} disabled={page <= 1} className={step}><ChevronLeft size={16} aria-hidden />{t('Précédent')}</button>
        <ol className="hidden items-center gap-0.5 sm:flex">
          {pageWindow(page, count).map((n, i) => n === null
            ? <li key={`gap-${i}`} aria-hidden className="w-6 text-center text-slate-400">…</li>
            : (
              <li key={n}>
                <button type="button" onClick={() => onPage(n)} aria-label={t('Page {n}', { n })} aria-current={n === page ? 'page' : undefined} className={`h-10 min-w-10 rounded-lg px-2 text-sm font-semibold tabular-nums ${focusRing} ${n === page ? 'bg-slate-950 text-white dark:bg-violet-600' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'}`}>{n}</button>
              </li>
            ))}
        </ol>
        <span className="px-2 text-sm tabular-nums text-slate-600 sm:hidden dark:text-slate-400">{t('Page {page} sur {count}', { page, count })}</span>
        <button type="button" onClick={() => onPage(page + 1)} disabled={page >= count} className={step}>{t('Suivant')}<ChevronRight size={16} aria-hidden /></button>
      </div>

      <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
        <span className="sr-only sm:not-sr-only">{t('Afficher')}</span>
        <select value={size} onChange={(event) => onSize(Number(event.target.value))} aria-label={t('Notifications par page')} className={`h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 ${focusRing}`}>
          {PAGE_SIZES.map((n) => <option key={n} value={n}>{t('{n} par page', { n })}</option>)}
        </select>
      </label>
    </nav>
  );
}
