"use client";

import { useT } from '../../lib/i18n';
import { SEGMENTS, type SegmentId } from '../../lib/employee-learning';
import type { SegmentCounts } from '../../lib/employee-list';

/**
 * "À traiter": the work queue as six counters that are also filters. Counts come from the server (active people only, same search / group /
 * department as the list). A training counter the member may not read is simply not shown — never a zero that would say "all is well".
 */
export function EmployeeSegments({ value, onChange, data, loading }: { value: SegmentId | ''; onChange: (next: SegmentId | '') => void; data?: SegmentCounts; loading: boolean }) {
  const t = useT();
  const visible = SEGMENTS.filter((s) => (data ? data.counts[s.id] !== null : !s.needsTraining));
  return (
    <div data-tour="emp-segments" role="group" aria-label={t('À traiter')} className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:thin]">
      <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{t('À traiter')}</span>
      {visible.map((segment) => {
        const count = data?.counts[segment.id];
        const active = value === segment.id;
        const urgent = (segment.id === 'overdue' || segment.id === 'invite_failed') && !active && (count ?? 0) > 0;
        const empty = !active && count === 0;
        return (
          <button
            key={segment.id}
            type="button"
            aria-pressed={active}
            title={t(segment.hint)}
            onClick={() => onChange(active ? '' : segment.id)}
            className={`inline-flex min-h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold outline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-violet-500 ${
              active ? 'border-slate-900 bg-slate-900 text-white dark:border-violet-500 dark:bg-violet-600'
              : urgent ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20'
              : empty ? 'border-slate-200 bg-white text-slate-400 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500 dark:hover:bg-slate-800'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {t(segment.label)}
            <span className={`tabular-nums ${active ? 'text-slate-300 dark:text-violet-100' : urgent ? 'text-rose-600 dark:text-rose-300' : 'text-slate-400 dark:text-slate-500'}`}>{loading && count === undefined ? '…' : count ?? '·'}</span>
          </button>
        );
      })}
    </div>
  );
}
