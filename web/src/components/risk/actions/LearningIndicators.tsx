"use client";

import { GraduationCap, Info } from 'lucide-react';
import { UI } from '../../../lib/learning-i18n';
import type { FlagType, LearningPath, LearningSummary } from '../../../lib/learning-types';
import { gapBetweenStartAndEnd } from '../../../lib/risk-actions';
import { PANEL } from '../risk-ui';

const PATH_LABEL: Record<LearningPath, string> = { DETECTED: 'Message signalé', CREDENTIAL: 'Formulaire rempli', CLICKED: 'Lien ouvert', VIEWED: 'Page consultée' };
const pct = (value: number | null) => (value === null ? '—' : `${value} %`);

/**
 * What happens AFTER a simulation, when a person follows the learning path offered. A secondary section, closed until asked: these indicators measure LEARNING and are
 * deliberately not part of the risk score — said at the top, not in a footnote. The duration is a gap between two moments, pauses included, never a working time.
 */
export function LearningIndicators({ summary }: { summary: LearningSummary }) {
  const empty = summary.opened === 0;
  const kpis: Array<[string, string, string?]> = [
    ['Parcours commencés', String(summary.opened)],
    ['Parcours terminés', String(summary.completed)],
    ['Taux de complétion', pct(summary.completionRate)],
    ['Réussite au quiz', pct(summary.quizCorrectRate)],
    ['Délai moyen début → fin', gapBetweenStartAndEnd(summary.averageSeconds), 'Pauses comprises : ce n’est pas un temps de travail effectif.'],
  ];
  return (
    <details className={`${PANEL} group`}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-5 py-4 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"><GraduationCap size={16} aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-950 dark:text-slate-100">Apprentissage après les simulations</span>
          <span className="block text-xs text-slate-600 dark:text-slate-400">{empty ? 'Aucun parcours commencé pour l’instant' : `${summary.opened} parcours commencés · ${summary.completed} terminés · ${pct(summary.completionRate)} de complétion`}</span>
        </span>
        <span className="text-xs font-semibold text-violet-700 group-open:hidden dark:text-violet-300">Afficher</span>
        <span className="hidden text-xs font-semibold text-violet-700 group-open:inline dark:text-violet-300">Masquer</span>
      </summary>

      <div className="space-y-5 border-t border-slate-100 px-5 py-5 sm:px-6 dark:border-slate-800">
        <p className="flex items-start gap-2 rounded-lg bg-violet-50 px-3 py-2.5 text-xs leading-5 text-violet-950 dark:bg-violet-500/10 dark:text-violet-100"><Info size={13} aria-hidden className="mt-0.5 shrink-0" /><span><strong className="font-semibold">Ces indicateurs mesurent l’apprentissage ; ils n’entrent pas dans le score de risque.</strong> Le score reste fondé sur les comportements observés, puis sur le retest.</span></p>

        {empty ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">Un parcours apparaît dès qu’une personne clique sur « Commencer » sur la page qui suit une simulation.</p>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
              {kpis.map(([label, value, note]) => (
                <div key={label}>
                  <dt className="text-xs font-medium text-slate-600 dark:text-slate-400">{label}</dt>
                  <dd className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight text-slate-950 dark:text-white">{value}</dd>
                  {note && <dd className="mt-0.5 text-[11px] leading-4 text-slate-600 dark:text-slate-400">{note}</dd>}
                </div>
              ))}
            </dl>
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <h5 className="text-xs font-semibold text-slate-950 dark:text-slate-100">Selon ce qui s’est passé</h5>
                <ul className="mt-2 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                  {summary.byPath.map((row) => <li key={row.path} className="flex justify-between gap-3"><span>{PATH_LABEL[row.path] ?? row.path}</span><span className="font-semibold tabular-nums">{row.completed} / {row.opened} terminé{row.completed > 1 ? 's' : ''}</span></li>)}
                </ul>
              </div>
              <div>
                <h5 className="text-xs font-semibold text-slate-950 dark:text-slate-100">Indices les plus déterminants</h5>
                <ul className="mt-2 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                  {summary.byFlagType.slice(0, 5).map((row) => <li key={row.type} className="flex justify-between gap-3"><span>{UI.fr.flagType[row.type as FlagType] ?? row.type}</span><span className="font-semibold tabular-nums">{row.sessions}</span></li>)}
                  {summary.byFlagType.length === 0 && <li className="text-slate-500 dark:text-slate-400">—</li>}
                </ul>
              </div>
            </div>
          </>
        )}
        <p className="text-[11px] leading-4 text-slate-600 dark:text-slate-400">Le délai est l’écart entre le début et la fin du parcours, pauses comprises : il peut s’étendre sur des heures ou des jours sans que la personne ait travaillé tout ce temps. Les scores d’indices et les réponses au quiz ne servent qu’à suivre l’apprentissage.</p>
      </div>
    </details>
  );
}
