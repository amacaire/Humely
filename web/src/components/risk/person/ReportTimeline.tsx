"use client";

import { Eye, Flag, GraduationCap, KeyRound, Mail, MousePointerClick, TrendingDown, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import type { EmployeeProfile } from '../../../lib/risk';
import { TIMELINE_FILTERS, TIMELINE_FILTER_LABEL, countsByFilter, timelineDays, type TimelineFilter } from '../../../lib/risk-report';
import { FOCUS, PANEL } from '../risk-ui';

const KIND: Record<string, { icon: LucideIcon; tone: string }> = {
  SENT: { icon: Mail, tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  VISITED: { icon: Eye, tone: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  CLICKED: { icon: MousePointerClick, tone: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  FORM_SUBMITTED: { icon: KeyRound, tone: 'bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300' },
  REPORTED: { icon: Flag, tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  TRAINING_ASSIGNED: { icon: GraduationCap, tone: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' },
  TRAINING_COMPLETED: { icon: GraduationCap, tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  OUTCOME: { icon: TrendingDown, tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
};
const PAGE = 12;
const dayLabel = (day: string) => { const t = new Date(`${day}T00:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); return t.charAt(0).toUpperCase() + t.slice(1); };

/**
 * H — the history of simulations and trainings, as it happened: grouped by the day each event took place (never by the day of a measure), most recent first, one icon per kind.
 * Only the latest are shown at first; the rest is one click away, and a filter by kind is there for when the history is long. No event is ever dropped.
 */
export function ReportTimeline({ timeline }: { timeline: EmployeeProfile['timeline'] }) {
  const [filter, setFilter] = useState<TimelineFilter>('all');
  const [limit, setLimit] = useState(PAGE);
  const counts = countsByFilter(timeline);
  const { days, shown, total } = timelineDays(timeline, filter, limit);
  if (timeline.length === 0) return <p className={`${PANEL} px-6 py-8 text-center text-sm text-slate-700 dark:text-slate-300`}>Aucun événement pour le moment.</p>;
  return (
    <div className={`${PANEL} p-5 sm:p-6`}>
      <div role="group" aria-label="Filtrer l’historique par type" className="flex flex-wrap gap-2">
        {TIMELINE_FILTERS.filter((f) => f === 'all' || counts[f] > 0).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => { setFilter(f); setLimit(PAGE); }} className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold ${FOCUS} ${filter === f ? 'border-slate-900 bg-slate-900 text-white dark:border-violet-500 dark:bg-violet-600' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'}`}>{TIMELINE_FILTER_LABEL[f]}<span className={`tabular-nums ${filter === f ? '' : 'opacity-80'}`}>{counts[f]}</span></button>
        ))}
      </div>

      <ol className="mt-5 space-y-6" aria-label="Événements, du plus récent au plus ancien">
        {days.map((d) => (
          <li key={d.day}>
            <h5 className="text-xs font-semibold text-slate-950 dark:text-slate-100">{dayLabel(d.day)}</h5>
            <ul className="mt-2.5 space-y-2">
              {d.events.map((e, i) => {
                const meta = KIND[e.kind] ?? KIND.SENT;
                const Icon = meta.icon;
                return (
                  <li key={`${e.at}-${e.kind}-${i}`} className="flex items-center gap-3 text-[13px]">
                    <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${meta.tone}`}><Icon size={13} /></span>
                    <span className="min-w-0 flex-1 leading-5"><span className="font-medium text-slate-900 dark:text-slate-100">{e.label}</span>{e.detail && <span className="text-slate-600 dark:text-slate-400"> · {e.detail}</span>}</span>
                    <time dateTime={e.at} className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{new Date(e.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
        <p className="text-xs text-slate-600 dark:text-slate-400" aria-live="polite">{shown} événement{shown > 1 ? 's' : ''} sur {total}</p>
        {shown < total && <button type="button" onClick={() => setLimit((n) => n + PAGE * 2)} className={`inline-flex min-h-9 items-center rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800 ${FOCUS}`}>Afficher la suite ({Math.min(PAGE * 2, total - shown)} de plus)</button>}
      </div>
    </div>
  );
}
