"use client";

import { Award, HelpCircle, ShieldAlert } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import type { TrainingImpactSummary } from '../../lib/course-learning';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const MIN_RELIABLE_SAMPLE = 5;

/** The one view that joins three reports that already existed separately (campaign results, the
 * risk score, training completion) into the actual question a decision-maker asks: for people who
 * already clicked or gave up their credentials once, did training before the next campaign change
 * what happened the second time? Org-wide only — a single person's own journey already has its own
 * drill-down (EmployeeProfile's campaign + training history), this is the aggregate across everyone. */
export function TrainingImpactPanel() {
  const { data } = useQuery<TrainingImpactSummary>({ queryKey: ['training-reports', 'impact'], queryFn: () => apiFetch('/training-reports/impact') });
  if (!data) return null;

  const { trainedCount, trainedSafeRate, untrainedCount, untrainedSafeRate, pendingRetestCount } = data;
  const hasData = trainedCount > 0 || untrainedCount > 0;
  const smallSample = (trainedCount > 0 && trainedCount < MIN_RELIABLE_SAMPLE) || (untrainedCount > 0 && untrainedCount < MIN_RELIABLE_SAMPLE);

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
      <div className="flex items-center gap-1.5">
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">La formation réduit-elle la récidive ?</h3>
        <span title="Pour chaque personne ayant déjà cliqué ou soumis ses identifiants dans une campagne terminée, puis reçu une campagne suivante : a-t-elle été formée entre les deux, et a-t-elle recliqué cette fois-ci ?">
          <HelpCircle size={13} aria-hidden className="text-slate-300 dark:text-slate-600" />
        </span>
      </div>
      <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">Parmi les personnes déjà en situation de risque, comparées sur la campagne suivante.</p>

      {!hasData ? (
        <p className="mt-6 py-4 text-center text-sm text-slate-400 dark:text-slate-500">
          Pas encore assez de données — il faut au moins deux campagnes terminées touchant les mêmes personnes, l’une après l’autre.
          {pendingRetestCount > 0 && ` ${pendingRetestCount} personne${pendingRetestCount > 1 ? 's' : ''} à risque en attend déjà une prochaine.`}
        </p>
      ) : (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-500/10 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400"><Award size={14} aria-hidden />Formées avant le test suivant</div>
              <p className="mt-1.5 text-2xl font-bold text-slate-950 dark:text-slate-100">{trainedSafeRate === null ? '—' : pct(trainedSafeRate)}</p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">n’ont pas recliqué, sur {trainedCount} observation{trainedCount > 1 ? 's' : ''}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400"><ShieldAlert size={14} aria-hidden />Pas formées avant le test suivant</div>
              <p className="mt-1.5 text-2xl font-bold text-slate-950 dark:text-slate-100">{untrainedSafeRate === null ? '—' : pct(untrainedSafeRate)}</p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">n’ont pas recliqué, sur {untrainedCount} observation{untrainedCount > 1 ? 's' : ''}</p>
            </div>
          </div>
          {smallSample && <p className="mt-3 text-[11px] text-amber-700 dark:text-amber-500">Échantillon encore réduit — à interpréter avec prudence tant que davantage de campagnes n’ont pas eu lieu.</p>}
          {pendingRetestCount > 0 && <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">{pendingRetestCount} personne{pendingRetestCount > 1 ? 's' : ''} déjà à risque, en attente d’une prochaine campagne pour mesurer la suite.</p>}
        </>
      )}
    </section>
  );
}
