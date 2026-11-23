import type { TrendPoint } from '../../lib/course-learning';
import { trendBars, trendIsReliable } from '../../lib/training-report-model';
import { PROGRESS, surface } from './report-parts';

/**
 * Completions per month — the month a result was obtained, not the month of the assignment — with the average score of that month beside it. Monthly counts only: the
 * rate would need a denominator that does not mean much split by completion month. Fewer than three months, or too few completions, and the panel says it is a first sketch.
 */
export function TrendPanel({ points }: { points: TrendPoint[] }) {
  const bars = trendBars(points);
  const reliable = trendIsReliable(points);
  const total = points.reduce((sum, p) => sum + p.completed, 0);
  return (
    <section aria-labelledby="trend-title" className={`${surface} p-5 sm:p-6`}>
      <h4 id="trend-title" className="text-base font-semibold text-slate-950 dark:text-slate-50">Évolution des formations terminées</h4>
      <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Assignations terminées par mois, avec la note moyenne du mois.</p>
      {bars.length === 0 ? (
        <p className="mt-6 text-sm leading-6 text-slate-700 dark:text-slate-300">Aucune formation terminée pour l’instant : l’évolution apparaîtra dès les premiers résultats.</p>
      ) : (
        <>
          <ol aria-label="Terminées par mois" className="mt-5 space-y-3">
            {bars.map((b) => (
              <li key={b.period} className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[9.5rem_minmax(0,1fr)_11rem]">
                <span className="text-sm capitalize text-slate-800 dark:text-slate-200">{b.label}</span>
                <span aria-hidden className="relative block h-6 overflow-hidden rounded-md bg-slate-100 dark:bg-slate-800">
                  <span className={`absolute inset-y-0 left-0 rounded-md ${PROGRESS.done.bar}`} style={{ width: `${Math.max(b.share * 100, 3)}%` }} />
                </span>
                <span className="flex items-baseline justify-between gap-3 whitespace-nowrap text-[13px] tabular-nums sm:justify-end">
                  <span><strong className="font-semibold text-slate-950 dark:text-slate-50">{b.completed}</strong> terminée{b.completed > 1 ? 's' : ''}</span>
                  <span className="text-slate-600 dark:text-slate-400">{b.avgScore === null ? 'pas de note' : `note ${b.avgScore}%`}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-5 border-l-[3px] border-amber-500 pl-4 text-[13px] leading-5 text-slate-700 dark:text-slate-300">
            {reliable
              ? <p>{total} résultats sur {bars.length} mois. Un mois sans barre n’a eu aucune fin de formation : ce n’est pas une valeur nulle.</p>
              : <p><strong className="font-semibold text-slate-900 dark:text-slate-100">Premier aperçu</strong> : {total} résultat{total > 1 ? 's' : ''} sur {bars.length} mois seulement. {bars.length < 3 ? 'Une tendance se lit sur trois mois ou plus.' : 'Il faut une dizaine de résultats pour lire une tendance.'}</p>}
          </div>
        </>
      )}
    </section>
  );
}
