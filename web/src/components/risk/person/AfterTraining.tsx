"use client";

import { Info } from 'lucide-react';
import type { EmployeeProfile } from '../../../lib/risk';
import { formatDay } from '../../../lib/risk-dashboard';
import { trainingSteps, trainingSummary } from '../../../lib/risk-report';
import { PANEL } from '../risk-ui';

const sign = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

/**
 * G — the index before and after each training, on ONE shared 0–100 axis: a hollow mark for before, a filled one for after, the line between them green when the index went
 * down (good), orange when it went up, grey when it did not move. Each row is a measured reading; the ones that could not be measured are counted apart, never drawn. It is an
 * observed change in time, never presented as the effect of the training — and never turned into an efficacy rate.
 */
export function AfterTraining({ interventions }: { interventions: EmployeeProfile['interventions'] }) {
  const { steps } = trainingSteps(interventions);
  const summary = trainingSummary(interventions);
  if (steps.length === 0 && summary.insufficient === 0) return null;
  return (
    <div className={`${PANEL} p-5 sm:p-6`}>
      {steps.length > 0 ? (
        <>
          <p className="text-[13px] leading-6 text-slate-800 dark:text-slate-200">
            <strong className="font-semibold">{steps.length} mesure{steps.length > 1 ? 's' : ''} avant / après formation :</strong>{' '}
            {summary.lower} avec un indice plus bas, {summary.higher} avec un indice plus haut{summary.same > 0 ? `, ${summary.same} inchangée${summary.same > 1 ? 's' : ''}` : ''}.
            {summary.insufficient > 0 && <> {summary.insufficient} autre{summary.insufficient > 1 ? 's' : ''} sans assez de données pour conclure.</>}
          </p>
          <ol className="mt-4 space-y-2.5" aria-label="Indice avant et après chaque formation">
            {steps.map((s) => {
              const tone = s.delta < 0 ? 'bg-emerald-500 dark:bg-emerald-400' : s.delta > 0 ? 'bg-orange-500 dark:bg-orange-400' : 'bg-slate-400';
              return (
                <li key={s.id} className="grid grid-cols-[5.5rem_minmax(0,1fr)_5.5rem] items-center gap-3 text-xs sm:grid-cols-[7rem_minmax(0,1fr)_7rem]">
                  <span className="text-slate-700 dark:text-slate-300">{s.completedAt ? formatDay(s.completedAt) : 'Formation'}</span>
                  <span className="relative block h-6" role="img" aria-label={`Indice ${s.before} avant, ${s.after} après : ${sign(s.delta)} point${Math.abs(s.delta) > 1 ? 's' : ''}`}>
                    <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-slate-200 dark:bg-slate-700" />
                    <span aria-hidden className={`absolute top-1/2 h-1 -translate-y-1/2 rounded-full ${tone}`} style={{ left: `${Math.min(s.before, s.after)}%`, width: `${Math.max(Math.abs(s.delta), 0.8)}%` }} />
                    <span aria-hidden className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-400 bg-white dark:bg-slate-900" style={{ left: `${s.before}%` }} />
                    <span aria-hidden className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white dark:border-slate-900 ${tone}`} style={{ left: `${s.after}%` }} />
                  </span>
                  <span className="text-right tabular-nums"><span className="text-slate-600 dark:text-slate-400">{s.before} → {s.after}</span> <span className={`font-bold ${s.delta < 0 ? 'text-emerald-700 dark:text-emerald-300' : s.delta > 0 ? 'text-orange-700 dark:text-orange-300' : 'text-slate-700 dark:text-slate-300'}`}>{sign(s.delta)}</span></span>
                </li>
              );
            })}
          </ol>
          <div className="mt-3 grid grid-cols-[5.5rem_minmax(0,1fr)_5.5rem] gap-3 text-[11px] text-slate-500 sm:grid-cols-[7rem_minmax(0,1fr)_7rem] dark:text-slate-400" aria-hidden>
            <span /><span className="flex justify-between tabular-nums"><span>0</span><span>50</span><span>100</span></span><span />
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400" aria-hidden><span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-slate-400" />Avant</span><span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-emerald-500" />Après, indice plus bas (favorable)</span><span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-orange-500" />Après, indice plus haut</span></p>
        </>
      ) : (
        <p className="text-[13px] leading-6 text-slate-700 dark:text-slate-300">{summary.insufficient} mesure{summary.insufficient > 1 ? 's' : ''} après formation, sans assez de données pour conclure.</p>
      )}
      <p className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs leading-5 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300"><Info size={13} aria-hidden className="mt-0.5 shrink-0 text-slate-500" />Une évolution observée, pas la preuve que la formation en est la cause : d’autres événements ont pu jouer. Indice de risque avant et après (plus bas = mieux), dans la fenêtre de mesure du modèle.</p>
    </div>
  );
}
