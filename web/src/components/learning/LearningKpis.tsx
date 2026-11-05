"use client";

import { GraduationCap } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { UI } from '../../lib/learning-i18n';
import type { FlagType, LearningPath, LearningSummary } from '../../lib/learning-types';

const PATH_LABEL: Record<LearningPath, string> = { DETECTED: 'Message signalé', CREDENTIAL: 'Formulaire rempli', CLICKED: 'Lien ouvert', VIEWED: 'Page consultée' };
const pct = (value: number | null) => (value === null ? '—' : `${value} %`);
const duration = (seconds: number | null) => (seconds === null ? '—' : seconds < 90 ? `≈ ${seconds} s` : `≈ ${Math.round(seconds / 60)} min`);

/** Learning effectiveness. Counts only; the "spot the clues" score and quiz answers are never part of the risk score. */
export function LearningSummaryCard({ summary, title = 'Apprentissage post-simulation' }: { summary: LearningSummary; title?: string }) {
  const empty = summary.opened === 0;
  return (
    <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6" aria-label={title}>
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"><GraduationCap size={16} aria-hidden /></span>
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
      </div>
      {empty ? (
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Aucun parcours d’apprentissage commencé pour l’instant. Ils apparaissent dès qu’une personne clique sur « Commencer » sur la page qui suit une simulation.</p>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ['Parcours commencés', String(summary.opened)],
              ['Parcours terminés', String(summary.completed)],
              ['Taux de complétion', pct(summary.completionRate)],
              ['Durée moyenne (approx.)', duration(summary.averageSeconds)],
              ['Réussite au quiz', pct(summary.quizCorrectRate)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3">
                <dt className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{label}</dt>
                <dd className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Selon le comportement</h4>
              <ul className="mt-2 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                {summary.byPath.map((row) => <li key={row.path} className="flex justify-between"><span>{PATH_LABEL[row.path] ?? row.path}</span><span className="font-semibold tabular-nums">{row.completed} / {row.opened} terminé{row.completed > 1 ? 's' : ''}</span></li>)}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Indices les plus déterminants</h4>
              <ul className="mt-2 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                {summary.byFlagType.slice(0, 5).map((row) => <li key={row.type} className="flex justify-between"><span>{UI.fr.flagType[row.type as FlagType] ?? row.type}</span><span className="font-semibold">{row.sessions}</span></li>)}
                {summary.byFlagType.length === 0 && <li className="text-slate-400 dark:text-slate-500">—</li>}
              </ul>
            </div>
          </div>
          <p className="mt-4 text-[11px] leading-4 text-slate-500 dark:text-slate-400">La durée est une approximation : l’écart entre le début et la fin du parcours, pauses comprises. Ces indicateurs mesurent l’apprentissage ; ils n’entrent pas dans le score de risque, qui reste fondé sur les comportements observés puis sur le retest.</p>
        </>
      )}
    </section>
  );
}

export function CampaignLearningCard({ campaignId }: { campaignId: string }) {
  const { data } = useQuery<LearningSummary & { reached: number }>({ queryKey: ['campaign-learning', campaignId], queryFn: () => apiFetch(`/campaigns/${campaignId}/report/learning`), retry: false });
  if (!data) return null;
  return (
    <div className="space-y-1.5">
      <LearningSummaryCard summary={data} />
      {data.reached > 0 && <p className="px-1 text-xs text-slate-500 dark:text-slate-400">{data.reached} destinataire(s) à qui la page a été proposée · {data.opened} parcours commencé(s).</p>}
    </div>
  );
}
