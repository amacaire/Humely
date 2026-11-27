"use client";

import { Info } from 'lucide-react';
import { SUPPORT_META, type SupportNeed } from '../../../lib/risk';
import { MEASURED_NEEDS, measuredCount, overviewSentences, type PeopleQuery, type PeopleSummary } from '../../../lib/risk-people';
import { FOCUS, PANEL } from '../risk-ui';
import { HATCH, NEED_FILL, NeedDot } from './need-style';

const SHORT: Record<SupportNeed, string> = { PRIORITY: 'Prioritaire', ADVISED: 'Conseillé', FOLLOW: 'À suivre', ON_TRACK: 'Sur la bonne voie', NOT_MEASURED: 'Pas encore mesuré' };

function Shortcut({ pressed, onClick, children, label }: { pressed: boolean; onClick: () => void; children: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={pressed} aria-label={label} className={`group flex min-h-[4.25rem] w-full flex-col items-start justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors ${FOCUS} ${pressed ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900 dark:border-violet-400 dark:bg-slate-800 dark:ring-violet-400' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800'}`}>{children}</button>
  );
}

/**
 * B — the shape of the whole population by need of support, drawn once and usable as the quickest filter. The people who are evaluated and the people who are
 * waiting for a first evaluation are two separate groups on purpose: no data is neither « safe » nor « at risk ». The counts are the server's (the whole population,
 * whatever the filters below), never a score made up for the occasion.
 */
export function PeopleOverview({ summary, query, onFilter }: { summary: PeopleSummary; query: PeopleQuery; onFilter: (patch: Partial<PeopleQuery>) => void }) {
  const measured = measuredCount(summary);
  const sentences = overviewSentences(summary);
  const toggle = (need: SupportNeed) => onFilter({ support: query.support === need ? '' : need, page: 1 });
  const parts = [...MEASURED_NEEDS.map((n) => ({ need: n as SupportNeed, count: summary[n] })), { need: 'NOT_MEASURED' as SupportNeed, count: summary.NOT_MEASURED }].filter((p) => p.count > 0);
  const extra = [
    { key: 'IMPROVING', label: 'En progression', count: summary.evolution?.IMPROVING ?? 0, pressed: query.trend === 'IMPROVING', apply: () => onFilter({ trend: query.trend === 'IMPROVING' ? '' : 'IMPROVING', page: 1 }) },
    { key: 'DETERIORATING', label: 'En recul', count: summary.evolution?.DECLINING ?? 0, pressed: query.trend === 'DETERIORATING', apply: () => onFilter({ trend: query.trend === 'DETERIORATING' ? '' : 'DETERIORATING', page: 1 }) },
    { key: 'LOW', label: 'Évaluation à confirmer', count: summary.fragile?.total ?? 0, pressed: query.reliability === 'LOW', apply: () => onFilter({ reliability: query.reliability === 'LOW' ? '' : 'LOW', page: 1 }) },
  ].filter((e) => e.count > 0 || e.pressed);

  return (
    <section aria-label="Vue d’ensemble des besoins d’accompagnement" className={`${PANEL} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <p className="flex items-baseline gap-2"><span className="text-4xl font-bold leading-none tracking-tight tabular-nums text-slate-950 dark:text-white">{summary.total}</span><span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{summary.total > 1 ? 'personnes' : 'personne'}</span></p>
        <p className="text-xs text-slate-600 dark:text-slate-400"><span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{measured}</span> évaluée{measured > 1 ? 's' : ''} · <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{summary.NOT_MEASURED}</span> en attente d’une première évaluation</p>
      </div>

      {/* The bar: the four needs of the people who are evaluated, then — apart, hatched — those who are not. */}
      <div className="mt-4 flex h-3 gap-0.5" role="img" aria-label={`Répartition : ${parts.map((p) => `${p.count} ${SUPPORT_META[p.need].label.toLowerCase()}`).join(', ')}`}>
        {parts.map((p, i) => (
          <span key={p.need} className={`min-w-[6px] ${i === 0 ? 'rounded-l-full' : ''} ${i === parts.length - 1 ? 'rounded-r-full' : ''} ${p.need === 'NOT_MEASURED' ? 'ml-1.5 border border-dashed border-slate-400' : NEED_FILL[p.need]}`} style={{ width: `${(p.count / summary.total) * 100}%`, ...(p.need === 'NOT_MEASURED' ? HATCH : {}) }} />
        ))}
      </div>

      <div className="mt-5 grid gap-x-6 gap-y-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,1fr)]">
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Évaluées : où concentrer l’accompagnement</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {MEASURED_NEEDS.map((need) => (
              <Shortcut key={need} pressed={query.support === need} onClick={() => toggle(need)} label={`${SUPPORT_META[need].label} : ${summary[need]} personne${summary[need] > 1 ? 's' : ''}. Filtrer la liste`}>
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200"><NeedDot need={need} />{SHORT[need]}</span>
                <span className="mt-1 flex items-baseline gap-2"><span className="text-2xl font-bold leading-none tabular-nums text-slate-950 dark:text-white">{summary[need]}</span>{(summary.fragile?.[need] ?? 0) > 0 && <span className="text-[11px] text-slate-600 dark:text-slate-400">dont {summary.fragile?.[need]} à confirmer</span>}</span>
              </Shortcut>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">En attente</p>
          <Shortcut pressed={query.support === 'NOT_MEASURED'} onClick={() => toggle('NOT_MEASURED')} label={`Pas encore mesuré : ${summary.NOT_MEASURED} personne${summary.NOT_MEASURED > 1 ? 's' : ''}. Filtrer la liste`}>
            <span className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200"><NeedDot need="NOT_MEASURED" />{SHORT.NOT_MEASURED}</span>
            <span className="mt-1 text-2xl font-bold leading-none tabular-nums text-slate-950 dark:text-white">{summary.NOT_MEASURED}</span>
          </Shortcut>
        </div>
      </div>

      {extra.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Autres raccourcis">
          <span className="mr-1 text-xs text-slate-600 dark:text-slate-400">Aussi :</span>
          {extra.map((e) => (
            <button key={e.key} type="button" onClick={e.apply} aria-pressed={e.pressed} className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold ${FOCUS} ${e.pressed ? 'border-slate-900 bg-slate-900 text-white dark:border-violet-500 dark:bg-violet-600' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'}`}>{e.label}<span className={`tabular-nums ${e.pressed ? '' : 'opacity-80'}`}>{e.count}</span></button>
          ))}
        </div>
      )}

      {(sentences.waiting || sentences.fragile) && (
        <div className="mt-5 space-y-1.5 border-t border-slate-100 pt-4 dark:border-slate-800">
          {[sentences.waiting, sentences.fragile].filter(Boolean).map((text) => <p key={text} className="flex items-start gap-2 text-xs leading-5 text-slate-600 dark:text-slate-400"><Info size={13} aria-hidden className="mt-0.5 shrink-0 text-slate-500" />{text}</p>)}
        </div>
      )}
    </section>
  );
}
