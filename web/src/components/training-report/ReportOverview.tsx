import { ArrowDown } from 'lucide-react';
import type { OverviewReport } from '../../lib/course-learning';
import { DEFAULT_STALE_DAYS, followUpSummary, SCORE_TEXT, scoreTone } from '../../lib/training-report-model';
import type { StaleAssignment } from '../../lib/course-learning';
import { PROGRESS, surface } from './report-parts';

const PARTS = [
  { key: 'done', label: 'Terminées', style: PROGRESS.done },
  { key: 'inProgress', label: 'En cours ou à recommencer', style: PROGRESS.inProgress },
  { key: 'notStarted', label: 'Pas commencées', style: PROGRESS.notStarted },
] as const;

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const label = 'text-[13px] font-medium text-slate-600 dark:text-slate-400';
const figureBase = 'mt-1 text-4xl font-semibold tabular-nums tracking-tight';
const figure = `${figureBase} text-slate-950 dark:text-slate-50`;
const caption = 'mt-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400';

/**
 * Where training stands, read in a few seconds, in three figures that each say what they count — organisation-wide, from the API's own aggregation, never from the rows on screen:
 * the share of ASSIGNMENTS finished (one person × one course; never "people") with the split behind it, the average score with its own denominator (an assignment without a
 * score is not a zero), and how many PEOPLE are to be followed up (at the default threshold, whatever the list below is set to).
 */
export function ReportOverview({ overview, followUps }: { overview: OverviewReport; followUps: { rows: StaleAssignment[] | undefined; isError: boolean } }) {
  const { totals, participation } = overview;
  const summary = followUps.rows ? followUpSummary(followUps.rows) : null;
  return (
    <section aria-label="Vue d’ensemble" className={`${surface} grid divide-y divide-slate-200 dark:divide-slate-800 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)_minmax(0,1fr)] lg:divide-x lg:divide-y-0`}>
      <div className="min-w-0 p-5 sm:p-6">
        <p className={label}>Assignations terminées</p>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
          <span className={`${figure} mt-0`}>{Math.round(totals.completionRate * 100)}%</span>
          <span className="text-sm text-slate-600 dark:text-slate-400">{totals.completed} sur {plural(totals.assigned, 'assignation', 'assignations')} <span className="whitespace-nowrap">(une personne × un cours)</span></span>
        </p>
        <div aria-hidden className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          {PARTS.map((p) => participation[p.key] > 0 && <span key={p.key} className={`h-full ${p.style.bar}`} style={{ width: `${(100 * participation[p.key]) / participation.total}%` }} />)}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-[13px] text-slate-700 dark:text-slate-300">
          {PARTS.map((p) => (
            <li key={p.key} className="flex items-center gap-2"><span aria-hidden className={`size-2.5 rounded-full ${p.style.dot}`} />{p.label}<strong className="font-semibold tabular-nums text-slate-950 dark:text-slate-50">{participation[p.key]}</strong></li>
          ))}
        </ul>
      </div>

      <div className="min-w-0 p-5 sm:p-6">
        <p className={label}>Note moyenne</p>
        <p className={`${figureBase} ${totals.avgScore === null ? 'text-slate-950 dark:text-slate-50' : SCORE_TEXT[scoreTone(totals.avgScore)]}`}>{totals.avgScore === null ? '—' : `${totals.avgScore}%`}</p>
        <p className={caption}>
          {totals.scored === 0 ? 'Aucune note pour l’instant : elle apparaît dès qu’un cours avec quiz est terminé.' : `Meilleure note de chaque assignation notée (${totals.scored}). Une assignation sans note n’est pas comptée comme zéro.`}
        </p>
      </div>

      <div className="min-w-0 p-5 sm:p-6">
        <p className={label}>Personnes à relancer</p>
        {followUps.isError ? <p className={`${caption} mt-3`}>Le calcul n’a pas pu se charger.</p> : summary === null ? <div role="status" aria-label="Chargement" className="mt-2 h-10 w-16 animate-pulse rounded-lg bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /> : (
          <>
            <p className={`${figure} ${summary.people > 0 ? 'text-amber-700 dark:text-amber-400' : ''}`}>{summary.people}</p>
            <p className={caption}>
              {summary.people === 0 ? `Personne n’attend depuis ${DEFAULT_STALE_DAYS} jours ou plus.` : `${plural(summary.assignments, 'assignation non terminée', 'assignations non terminées')} depuis au moins ${DEFAULT_STALE_DAYS} jours.`}
            </p>
            {summary.people > 0 && <a href="#relances" className="mt-2 inline-flex min-h-8 items-center gap-1 text-[13px] font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">Voir la liste<ArrowDown size={13} aria-hidden /></a>}
          </>
        )}
      </div>
    </section>
  );
}
