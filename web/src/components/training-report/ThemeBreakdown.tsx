import type { OverviewReport } from '../../lib/course-learning';
import { isSmallSample, SCORE_TEXT, scoreTone, themeRows } from '../../lib/training-report-model';
import { PROGRESS, surface } from './report-parts';

/**
 * Completion and score by course theme, the least advanced theme first (that is where follow-up is needed). Two different things are shown side by side and never merged: how
 * much of what was assigned is finished, and the average score of what was scored — finishing a course does not prove the subject is understood. A theme's score is "—" when
 * nothing in it was scored (never a zero), and each row says how many assignments it rests on.
 */
export function ThemeBreakdown({ overview }: { overview: OverviewReport }) {
  const rows = themeRows(overview.byCategory);
  const small = rows.filter((r) => isSmallSample(r.assigned));
  return (
    <section aria-labelledby="by-category" className={`${surface} flex flex-col p-5 sm:p-6`}>
      <h4 id="by-category" className="text-base font-semibold text-slate-950 dark:text-slate-50">Par thème</h4>
      <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Selon la catégorie des cours assignés, du thème le moins avancé au plus avancé.</p>
      {rows.length === 0 ? (
        <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">Aucun thème pour l’instant : il apparaît dès qu’un cours catégorisé est assigné.</p>
      ) : (
        <table className="mt-4 w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-medium text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <th scope="col" className="w-[38%] py-2 pr-3 font-medium">Thème</th>
              <th scope="col" className="py-2 pr-3 font-medium">Assignations terminées</th>
              <th scope="col" className="w-[5.5rem] py-2 text-right font-medium">Note moyenne</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((c) => (
              <tr key={c.category}>
                <th scope="row" className="py-3.5 pr-3 text-left align-top">
                  <span className="block text-sm font-semibold leading-5 text-slate-950 dark:text-slate-50">{c.category}</span>
                  <span className="mt-0.5 block text-xs font-normal text-slate-600 dark:text-slate-400">{c.assigned} assignation{c.assigned > 1 ? 's' : ''}</span>
                </th>
                <td className="py-3.5 pr-3 align-top">
                  <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className={`block h-full rounded-full ${PROGRESS.done.bar}`} style={{ width: `${Math.round(c.completionRate * 100)}%` }} /></span>
                  <span className="mt-1.5 block text-[13px] tabular-nums text-slate-800 dark:text-slate-200"><strong className="font-semibold text-slate-950 dark:text-slate-50">{c.completed} / {c.assigned}</strong> · {Math.round(c.completionRate * 100)}%</span>
                </td>
                <td className="py-3.5 text-right align-top text-sm tabular-nums">{c.avgScore === null ? <span className="text-slate-400 dark:text-slate-500" title="Aucune note dans ce thème pour l’instant">—</span> : <span className={`font-semibold ${SCORE_TEXT[scoreTone(c.avgScore)]}`}>{c.avgScore}%</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="mt-auto space-y-1.5 pt-4 text-xs leading-5 text-slate-600 dark:text-slate-400">
        <p>Terminer un cours ne prouve pas que le sujet est maîtrisé : lisez le taux de réalisation et la note séparément.</p>
        {small.length > 0 && <p>Moins de 5 assignations pour {small.map((s) => s.category).join(', ')} : à lire avec prudence.</p>}
      </div>
    </section>
  );
}
