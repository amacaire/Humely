"use client";

import { ArrowRight, FlaskConical, Info } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import type { SimulationResult, SimulatorOptions } from '../../lib/risk';

const signedPoints = (n: number) => (n === 0 ? '0 point' : `${n > 0 ? '+' : '−'}${Math.abs(n)} point${Math.abs(n) > 1 ? 's' : ''}`);

/**
 * "What if?" — a deterministic re-run of the model on modified data, shown as an ESTIMATE. The training effect on behaviour is only
 * estimated from the organisation's own measured results, and only when there are enough of them; otherwise it says so and assumes nothing.
 */
export function RiskSimulator() {
  const toast = useToast();
  const { data: options } = useQuery<SimulatorOptions>({ queryKey: ['risk', 'simulator'], queryFn: () => apiFetch('/risk/simulator') });
  const [completePending, setCompletePending] = useState(false);
  const [train, setTrain] = useState(false);
  const [people, setPeople] = useState(10);
  const run = useMutation({
    mutationFn: (): Promise<SimulationResult> => apiFetch('/risk/simulate', { method: 'POST', body: JSON.stringify({ completePendingTrainings: completePending, trainPriorityPeople: train ? people : 0 }) }),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Simulation impossible'),
  });
  if (!options || options.measuredPeople === 0) return null;

  const effect = options.measuredEffect;
  const maxPeople = Math.min(options.maxPeople, Math.max(1, options.priorityPeople));
  const canTrain = effect.sufficient && options.priorityPeople > 0;
  const nothing = !completePending && !(train && canTrain);
  const result = run.data;

  return (
    <section aria-labelledby="risk-simulator" className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"><FlaskConical size={17} aria-hidden /></span>
        <div>
          <h3 id="risk-simulator" className="text-sm font-semibold text-slate-900 dark:text-slate-100">Et si… ? Estimer l’effet d’une action <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">estimation</span></h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Le modèle est relancé sur des données modifiées, à partir de vos données actuelles. Rien n’est modifié ni enregistré.</p>
        </div>
      </div>

      <fieldset className="mt-4 space-y-3">
        <legend className="sr-only">Actions à simuler</legend>
        <label className={`flex items-start gap-3 rounded-xl border p-3 text-sm ${options.pendingTrainingPeople === 0 ? 'border-slate-100 dark:border-slate-800 opacity-60' : 'cursor-pointer border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
          <input type="checkbox" checked={completePending} disabled={options.pendingTrainingPeople === 0} onChange={(e) => setCompletePending(e.target.checked)} className="mt-1 h-4 w-4 accent-violet-600" />
          <span><span className="block font-semibold text-slate-800 dark:text-slate-200">Terminer les formations en attente</span><span className="block text-xs text-slate-500 dark:text-slate-400">{options.pendingTrainingPeople === 0 ? 'Aucune formation en attente chez des personnes mesurées.' : `${options.pendingTrainingPeople} personne${options.pendingTrainingPeople > 1 ? 's' : ''} concernée${options.pendingTrainingPeople > 1 ? 's' : ''}. Le modèle recalcule l’engagement en formation ; il ne suppose aucun changement de comportement.`}</span></span>
        </label>
        <div className={`rounded-xl border p-3 ${canTrain ? 'border-slate-200 dark:border-slate-800' : 'border-slate-100 dark:border-slate-800'}`}>
          <label className={`flex items-start gap-3 text-sm ${canTrain ? 'cursor-pointer' : 'opacity-60'}`}>
            <input type="checkbox" checked={train && canTrain} disabled={!canTrain} onChange={(e) => setTrain(e.target.checked)} className="mt-1 h-4 w-4 accent-violet-600" />
            <span><span className="block font-semibold text-slate-800 dark:text-slate-200">Former les personnes prioritaires</span><span className="block text-xs text-slate-500 dark:text-slate-400">{options.priorityPeople} personne{options.priorityPeople > 1 ? 's' : ''} à suivre en priorité.</span></span>
          </label>
          {canTrain ? (
            <div className="mt-2 flex items-center gap-2 pl-7 text-xs text-slate-500 dark:text-slate-400">
              <label htmlFor="sim-people">Nombre de personnes</label>
              <input id="sim-people" type="number" min={1} max={maxPeople} value={people} onChange={(e) => setPeople(Math.min(maxPeople, Math.max(1, Number(e.target.value) || 1)))} className="h-8 w-20 rounded-lg border border-slate-200 bg-white px-2 text-center text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
              <span>Effet appliqué : réduction moyenne mesurée chez vous, {effect.averageReduction} point{(effect.averageReduction ?? 0) > 1 ? 's' : ''} ({effect.interventions} interventions).</span>
            </div>
          ) : (
            <p className="mt-2 flex items-start gap-1.5 pl-7 text-xs text-amber-800 dark:text-amber-300"><Info size={13} aria-hidden className="mt-0.5 shrink-0" />Estimation indisponible : {effect.interventions} intervention{effect.interventions > 1 ? 's' : ''} mesurée{effect.interventions > 1 ? 's' : ''} sur {effect.required} nécessaires. Sans preuve mesurée chez vous, aucun effet n’est supposé.</p>
          )}
        </div>
      </fieldset>

      <button type="button" onClick={() => run.mutate()} disabled={nothing || run.isPending} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">{run.isPending ? 'Calcul…' : 'Estimer l’effet'}</button>

      <div aria-live="polite">
        {result && (
          <div className="mt-5 rounded-2xl bg-slate-50 dark:bg-slate-800 p-4">
            {result.before === null || result.after === null ? (
              <p className="text-sm text-slate-600 dark:text-slate-400">Pas assez de données pour estimer un score de l’organisation.</p>
            ) : (
              <>
                <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><span className="text-3xl font-bold tabular-nums text-slate-400 dark:text-slate-500">{result.before}</span><ArrowRight size={18} aria-hidden className="self-center text-slate-300 dark:text-slate-600" /><span className="text-3xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{result.after}</span><span className={`text-sm font-semibold ${(result.change ?? 0) < 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>{signedPoints(result.change ?? 0)} estimé</span></p>
                {(result.change ?? 0) === 0 && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Le modèle n’estime aucun effet sur le score avec ces actions : il ne prévoit un changement que pour ce qu’il sait mesurer.</p>}
              </>
            )}
            <ul className="mt-3 space-y-1 text-xs text-slate-500 dark:text-slate-400">{result.scenarios.map((s) => <li key={s.key}><span className="font-semibold text-slate-600 dark:text-slate-400">{s.key === 'COMPLETE_PENDING_TRAININGS' ? 'Formations en attente' : 'Personnes prioritaires'} ({s.people}) : </span>{s.note}</li>)}</ul>
            <p className="mt-3 border-t border-slate-200 dark:border-slate-800 pt-3 text-[11px] leading-4 text-slate-400 dark:text-slate-500">{result.disclaimer}</p>
          </div>
        )}
      </div>
    </section>
  );
}
