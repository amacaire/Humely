"use client";

import { Check } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { pilotSummary, type SegmentId } from '../../lib/employee-learning';
import type { SegmentCounts } from '../../lib/employee-list';

/** The number's colour only carries urgency; the label and the count always say what it is. */
const URGENT: Partial<Record<SegmentId, string>> = {
  overdue: 'text-rose-600 dark:text-rose-400',
  invite_failed: 'text-rose-600 dark:text-rose-400',
  never_started: 'text-amber-700 dark:text-amber-400',
  incomplete: 'text-amber-700 dark:text-amber-400',
};

/**
 * The summary above the list, in one surface and two zones: « À traiter » (what needs someone to act) and « Organisation » (what only describes the
 * organisation). Every figure is also a filter — the server counts exactly the people the filter then lists. A counter at zero is plain text (nothing
 * to open); a training counter the member may not read is absent, never shown as zero.
 */
export function EmployeePilot({ value, onChange, data, loading, withTraining, scoped = false }: { value: SegmentId | ''; onChange: (next: SegmentId | '') => void; data?: SegmentCounts; loading: boolean; withTraining: boolean; scoped?: boolean }) {
  const t = useT();
  const { zones, nothingToDo } = pilotSummary(data?.counts, withTraining);
  if (zones.length === 0) return null;
  return (
    <section data-tour="emp-segments" aria-label={t('Synthèse')} style={{ '--pilot-cols': zones.map((z) => `minmax(0,${z.items.length}fr)`).join(' ') } as React.CSSProperties} className="grid overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 xl:[grid-template-columns:var(--pilot-cols)]">
      {zones.map((zone, zoneIndex) => (
        <div key={zone.id} role="group" aria-labelledby={`pilot-${zone.id}`} className={zoneIndex > 0 ? 'border-t border-slate-100 dark:border-slate-800 xl:border-l xl:border-t-0' : ''}>
          <div className="flex items-baseline justify-between gap-3 px-5 pt-4">
            <h3 id={`pilot-${zone.id}`} className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{t(zone.label)}{scoped && zone.id === 'attention' && <span className="ml-2 font-normal normal-case tracking-normal">· {t('selon vos filtres')}</span>}</h3>
            {zone.id === 'attention' && nothingToDo && <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400"><Check size={13} aria-hidden />{t('Rien à traiter')}</span>}
          </div>
          <div className={`grid gap-px px-2 pb-2 pt-1 ${zone.items.length >= 4 ? 'grid-cols-2 sm:grid-cols-4' : zone.items.length === 3 ? 'grid-cols-3' : zone.items.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {zone.items.map((item) => {
              const count = item.count;
              const active = value === item.id;
              const pending = count === undefined || count === null;
              const actionable = active || (typeof count === 'number' && count > 0);
              const tone = typeof count === 'number' && count > 0 ? URGENT[item.id] ?? 'text-slate-900 dark:text-slate-100' : 'text-slate-300 dark:text-slate-600';
              const figure = <span className={`block text-[1.75rem] font-semibold leading-none tabular-nums tracking-tight ${tone}`}>{pending ? (loading ? <span aria-hidden className="inline-block h-6 w-6 animate-pulse rounded bg-slate-100 align-middle dark:bg-slate-800 motion-reduce:animate-none" /> : '·') : count}</span>;
              const label = <span className="mt-1.5 block text-[13px] font-medium leading-tight text-slate-600 dark:text-slate-300">{t(item.label)}</span>;
              const base = 'relative block min-h-[4.5rem] rounded-xl px-3 py-2.5 text-left';
              if (!actionable) {
                return <div key={item.id} title={t(item.hint)} className={base}>{figure}{label}<span className="sr-only">{pending ? '' : t('Personne à traiter')}</span></div>;
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  title={t(item.hint)}
                  onClick={() => onChange(active ? '' : item.id)}
                  className={`${base} outline-offset-[-2px] transition-colors focus-visible:outline-2 focus-visible:outline-violet-500 ${active ? 'bg-violet-50 ring-1 ring-inset ring-violet-300 dark:bg-violet-500/15 dark:ring-violet-500/50' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                >
                  {figure}{label}
                  {active && <span className="absolute inset-x-3 bottom-1.5 h-0.5 rounded-full bg-violet-500" aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
