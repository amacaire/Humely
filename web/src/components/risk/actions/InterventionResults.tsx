"use client";

import { Info } from 'lucide-react';
import type { ActionCenterData } from '../../../lib/risk';
import { signed } from '../../../lib/risk-dashboard';
import { PANEL } from '../risk-ui';

/** One dot per measured case, filled when the person progressed: the proportion is read at a glance, and the denominator is never hidden. Past 24 cases a bar says the same. */
function Cases({ cases, improved }: { cases: number; improved: number }) {
  if (cases > 24) {
    return <span className="block h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className="block h-full rounded-full bg-emerald-500" style={{ width: `${(improved / cases) * 100}%` }} /></span>;
  }
  return (
    <span className="flex flex-wrap gap-1.5" aria-hidden>
      {Array.from({ length: cases }, (_, i) => <span key={i} className={`h-3 w-3 rounded-full ${i < improved ? 'bg-emerald-500' : 'border-2 border-slate-300 dark:border-slate-600'}`} />)}
    </span>
  );
}

/**
 * What was OBSERVED after past interventions: the number of cases measured, the average change of the maturity, how many people progressed, over which period.
 * A reading of the past with its method — never presented as proof that an intervention caused the change, and never extrapolated to people who did not follow one.
 */
export function InterventionResults({ effects, minGroupSize }: { effects: ActionCenterData['effects']; minGroupSize: number }) {
  const shown = effects.visible && effects.averageChange !== null && effects.improved !== null;
  return (
    <section aria-label="Ce que les interventions ont produit" className={`${PANEL} p-5 sm:p-6`}>
      {shown ? (
        <>
          <dl className="grid gap-x-10 gap-y-5 sm:grid-cols-3">
            <div>
              <dt className="text-xs font-medium text-slate-600 dark:text-slate-400">Évolution moyenne de la maturité</dt>
              <dd className="mt-1 text-4xl font-bold leading-none tracking-tight tabular-nums text-slate-950 dark:text-white">{signed(Math.round(effects.averageChange as number))}<span className="ml-1.5 text-base font-medium text-slate-500 dark:text-slate-400">points</span></dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-600 dark:text-slate-400">Personnes ayant progressé</dt>
              <dd className="mt-1 text-4xl font-bold leading-none tracking-tight tabular-nums text-slate-950 dark:text-white">{effects.improved}<span className="ml-1.5 text-base font-medium text-slate-500 dark:text-slate-400">sur {effects.cases}</span></dd>
              <dd className="mt-3"><Cases cases={effects.cases} improved={effects.improved as number} /></dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-600 dark:text-slate-400">Cas mesurés</dt>
              <dd className="mt-1 text-4xl font-bold leading-none tracking-tight tabular-nums text-slate-950 dark:text-white">{effects.cases}</dd>
              <dd className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">sur les {effects.periodDays} derniers jours</dd>
            </div>
          </dl>
          <p className="mt-5 text-[13px] leading-6 text-slate-700 dark:text-slate-300">Après une formation terminée, la maturité de ces personnes a évolué de {signed(Math.round(effects.averageChange as number))} points en moyenne ; {effects.improved} sur {effects.cases} ont progressé.</p>
        </>
      ) : (
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">Pas encore assez de cas mesurés ({effects.cases}) pour afficher un effet sans désigner de personnes. Les résultats apparaissent dès que {minGroupSize} cas au moins ont été mesurés après une intervention.</p>
      )}
      <p className="mt-3 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs leading-5 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300"><Info size={13} aria-hidden className="mt-0.5 shrink-0 text-slate-500" />Une évolution observée, pas une preuve que la formation en est la cause : d’autres événements ont pu jouer, et rien n’est dit des personnes qui n’ont pas suivi d’intervention.</p>
      <details className="mt-3 text-xs text-slate-600 dark:text-slate-400">
        <summary className="inline-flex cursor-pointer rounded font-semibold text-slate-700 outline-none hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300">Méthode et limites</summary>
        <p className="mt-2 leading-5"><span className="font-semibold">Méthode : </span>{effects.method}</p>
        <p className="mt-1.5 leading-5"><span className="font-semibold">Limites : </span>{effects.limits}</p>
      </details>
    </section>
  );
}
