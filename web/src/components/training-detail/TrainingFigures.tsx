"use client";

import { pct } from '../automation-detail/automation-detail-model';
import { plural, type Figures } from './training-detail-model';

/**
 * The results, in one band of three figures (not four cards): what the programme has handed out, how much of it is finished, how well. Each figure says WHAT it counts; one that does not
 * exist yet says "pas encore de résultat" and why — never a 0 that would read as a bad result. The number of cycles is a fact of the page's header and history, not a figure to chase.
 */
export function TrainingFigures({ figures }: { figures: Figures }) {
  const none = <span className="text-slate-400 dark:text-slate-500">Pas encore de résultat</span>;
  const big = 'mt-1.5 text-3xl font-semibold tracking-tight text-slate-950 tabular-nums dark:text-slate-50';
  const label = 'text-sm font-medium text-slate-600 dark:text-slate-300';
  const note = 'mt-1 text-sm leading-5 text-slate-500 dark:text-slate-400';
  const cycles = figures.cyclesDone === 0 ? 'Aucun cycle exécuté pour le moment.' : figures.cyclesAssigning === 0 ? `${plural(figures.cyclesDone, 'cycle exécuté', 'cycles exécutés')}, aucun n’a assigné de formation.` : `${plural(figures.cyclesDone, 'cycle exécuté', 'cycles exécutés')}, dont ${figures.cyclesAssigning} ${figures.cyclesAssigning > 1 ? 'ont' : 'a'} assigné des formations.`;
  return (
    <section aria-label="Résultats du programme" className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <dl className="grid divide-y divide-slate-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-slate-800">
        <div className="p-5 sm:p-6">
          <dt className={label}>Formations assignées</dt>
          <dd className={big}>{figures.assigned}</dd>
          <dd className={note}>{cycles}</dd>
        </div>
        <div className="p-5 sm:p-6">
          <dt className={label}>Complétion</dt>
          <dd className={figures.completionRate === null ? `${big} !text-lg !font-medium` : big}>{figures.completionRate === null ? none : pct(figures.completionRate)}</dd>
          {figures.completionRate !== null && <dd aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className="block h-full rounded-full bg-emerald-500" style={{ width: `${Math.round(figures.completionRate * 100)}%` }} /></dd>}
          <dd className={note}>{figures.completionRate === null ? 'Disponible dès qu’une formation est assignée.' : `${plural(figures.completed, 'formation terminée', 'formations terminées')} sur ${figures.assigned} assignée${figures.assigned > 1 ? 's' : ''}, parmi les personnes encore dans l’organisation.`}</dd>
        </div>
        <div className="p-5 sm:p-6">
          <dt className={label}>Score moyen</dt>
          <dd className={figures.avgScore === null ? `${big} !text-lg !font-medium` : big}>{figures.avgScore === null ? none : `${figures.avgScore} %`}</dd>
          <dd className={note}>{figures.avgScore === null ? 'Apparaît quand une formation avec quiz est terminée.' : 'Moyenne des quiz des formations terminées.'}</dd>
        </div>
      </dl>
    </section>
  );
}
