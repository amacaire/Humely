"use client";

import { PRIORITY_META, type ActionCenterData, type ActionItem, type PriorityBand } from '../../../lib/risk';
import { priorityDistribution, synthesisSentence } from '../../../lib/risk-actions';
import { PANEL } from '../risk-ui';

/** One colour per level, stable everywhere on the page (the same meaning in the bar, the legend and the chips). No red for the lowest level. */
const SEGMENT: Record<PriorityBand, string> = { CRITICAL: 'bg-rose-500', HIGH: 'bg-orange-500', MEDIUM: 'bg-amber-400', LOW: 'bg-slate-300 dark:bg-slate-600' };

/**
 * A — the size of the work, in five seconds: how many actions are active, how they spread over the four priority levels (one bar, four counts — never four big
 * cards), and the sentence that says what it means. The total is the real number of active actions: set-aside and resolved ones are not in it.
 */
export function ActionsSummary({ data, items }: { data: ActionCenterData; items: ActionItem[] }) {
  const distribution = priorityDistribution(data.bands);
  const sentence = synthesisSentence(data.bands, items);
  return (
    <section aria-label="Synthèse des actions" className={`${PANEL} grid gap-x-10 gap-y-5 p-5 sm:p-6 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:items-center`}>
      <div>
        <p className="flex items-baseline gap-2">
          <span className="text-5xl font-bold leading-none tracking-tighter tabular-nums text-slate-950 dark:text-white">{distribution.total}</span>
          <span className="text-base font-semibold text-slate-700 dark:text-slate-200">action{distribution.total > 1 ? 's' : ''} active{distribution.total > 1 ? 's' : ''}</span>
        </p>
        <p className="mt-2.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{sentence}</p>
      </div>

      <div className="min-w-0">
        <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={`Répartition : ${distribution.segments.map((s) => `${s.count} ${PRIORITY_META[s.band].label.toLowerCase()}`).join(', ')}`}>
          {distribution.segments.filter((s) => s.count > 0).map((s) => <span key={s.band} className={`${SEGMENT[s.band]} first:rounded-l-full last:rounded-r-full`} style={{ width: `${s.share * 100}%` }} />)}
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          {distribution.segments.map((s) => {
            const meta = PRIORITY_META[s.band];
            return (
              <div key={s.band}>
                <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400"><span aria-hidden className={`h-2 w-2 rounded-full ${SEGMENT[s.band]}`} />{meta.label}</dt>
                <dd className={`mt-0.5 text-2xl font-bold tabular-nums ${s.count === 0 ? 'text-slate-500 dark:text-slate-400' : 'text-slate-950 dark:text-white'}`}>{s.count}</dd>
              </div>
            );
          })}
        </dl>
      </div>
    </section>
  );
}
