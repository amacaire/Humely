"use client";

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useT } from '../../lib/i18n';

/** Prev/next + page-size, not a full page-number strip — at real employee-directory scale (tens
 * of thousands of rows, hundreds of pages) enumerating every page number is noise no one clicks
 * through; a page indicator plus the two moves people actually use is the whole feature. */
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [25, 50, 100],
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
}) {
  const t = useT();
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-col items-center justify-between gap-3 px-6 py-3.5 sm:flex-row">
      <p className="text-xs text-slate-600 dark:text-slate-400">
        {total === 0 ? t('Aucun résultat') : (
          <>
            <span className="font-semibold text-slate-600 dark:text-slate-400">{from}–{to}</span> {t('sur')} <span className="font-semibold text-slate-600 dark:text-slate-400">{total}</span>
          </>
        )}
      </p>
      <div className="flex items-center gap-3">
        {onPageSizeChange && (
          <select
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="h-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 text-xs text-slate-600 dark:text-slate-400 outline-none focus:border-violet-300"
            aria-label={t('Éléments par page')}
          >
            {pageSizeOptions.map((size) => <option key={size} value={size}>{t('{size} / page', { size })}</option>)}
          </select>
        )}
        <div className="flex items-center gap-1">
          <button
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            aria-label={t('Page précédente')}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft size={15} />
          </button>
          <span className="min-w-[72px] text-center text-xs font-medium text-slate-500 dark:text-slate-400">{t('Page {page} / {pageCount}', { page, pageCount })}</span>
          <button
            onClick={() => onPageChange(page + 1)}
            disabled={page >= pageCount}
            aria-label={t('Page suivante')}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
