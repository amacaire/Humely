"use client";

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import type { TrainingImpactSummary } from '../../lib/course-learning';
import { isSmallSample, MIN_RELIABLE_SAMPLE, readImpact } from '../../lib/training-report-model';
import { surface } from './report-parts';

const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`);
/** Hatching = "few observations": a lighter-weight mark for a rate that rests on little, so it cannot be mistaken for a firm figure. */
const HATCH = { backgroundImage: 'repeating-linear-gradient(135deg, rgba(255,255,255,0.45) 0 3px, transparent 3px 7px)' };

function Row({ label, rate, count, tone }: { label: string; rate: number | null; count: number; tone: 'trained' | 'untrained' }) {
  const small = isSmallSample(count);
  return (
    <div className="grid items-center gap-x-5 gap-y-2 sm:grid-cols-[11.5rem_minmax(0,1fr)_6.5rem]">
      <div>
        <p className="text-sm font-semibold text-slate-950 dark:text-slate-50">{label}</p>
        <p className="text-[13px] text-slate-600 dark:text-slate-400">{count > 0 ? `sur ${count} observation${count > 1 ? 's' : ''}` : 'aucune observation'}</p>
      </div>
      <div className="relative h-8" aria-hidden>
        <span className="absolute inset-0 rounded-md bg-slate-100 dark:bg-slate-800" />
        {rate !== null && <span className={`absolute inset-y-0 left-0 rounded-md ${tone === 'trained' ? 'bg-violet-600 dark:bg-violet-500' : 'bg-slate-500 dark:bg-slate-400'}`} style={{ width: `${Math.max(rate * 100, 1)}%`, ...(small ? HATCH : {}) }} />}
      </div>
      <p className="sm:text-right">
        <span className="text-3xl font-semibold tabular-nums tracking-tight text-slate-950 dark:text-slate-50">{pct(rate)}</span>
        <span className="ml-2 text-xs text-slate-600 sm:ml-0 sm:block dark:text-slate-400">{rate === null ? 'pas de mesure' : 'n’ont pas recliqué'}</span>
      </p>
    </div>
  );
}

/**
 * The one view that joins three reports that already existed separately (campaign results, the risk score, training completion) into the question a decision-maker asks: for
 * people who already clicked or gave up their credentials once, did training before the next campaign change what happened the second time? Org-wide only.
 *
 * Read with care, and the panel says so: two rates on one 0–100% scale with the number of observations beside each, a hatched bar when a side rests on fewer than five, the
 * observed gap in plain words, and — always — that this is an association observed, not proof that training caused it. A missing rate is "—", never a zero.
 */
export function TrainingImpactPanel() {
  const { data, isError, refetch } = useQuery<TrainingImpactSummary>({ queryKey: ['training-reports', 'impact'], queryFn: () => apiFetch('/training-reports/impact') });
  if (isError) return <p role="alert" className={`${surface} px-5 py-4 text-sm text-slate-700 dark:text-slate-300`}>La comparaison formés / non formés n’a pas pu se charger. <button type="button" onClick={() => void refetch()} className="font-semibold text-violet-700 underline dark:text-violet-300">Réessayer</button></p>;
  if (!data) return <div role="status" aria-label="Chargement de la comparaison" className="h-56 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />;

  const r = readImpact(data);
  const anyHatched = isSmallSample(r.trained.count) || isSmallSample(r.untrained.count);
  const gap = r.gapPoints === null ? null : r.ahead === 'equal' ? 'Les deux groupes sont au même niveau.' : `Écart observé : ${r.gapPoints} point${r.gapPoints > 1 ? 's' : ''} en faveur des personnes ${r.ahead === 'trained' ? 'formées' : 'non formées'}.`;

  return (
    <section aria-labelledby="impact-title" className={`${surface} p-5 sm:p-6`}>
      <h4 id="impact-title" className="text-base font-semibold text-slate-950 dark:text-slate-50">La formation réduit-elle la récidive ?</h4>
      <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Parmi les personnes déjà en situation de risque, comparées sur la campagne suivante.</p>
      <details className="group mt-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400">
        <summary className="inline-flex min-h-8 cursor-pointer list-none items-center font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">Comment c’est calculé</summary>
        <p className="mt-1 max-w-3xl">Pour chaque personne ayant déjà cliqué ou soumis ses identifiants dans une campagne terminée, puis ciblée par une campagne suivante : a-t-elle été formée entre les deux, et a-t-elle recliqué cette fois-ci ? Chaque personne comptée est une observation.</p>
      </details>

      {!r.hasData ? (
        <p className="mt-6 max-w-3xl text-sm leading-6 text-slate-700 dark:text-slate-300">
          Pas encore assez de données — il faut au moins deux campagnes terminées touchant les mêmes personnes, l’une après l’autre.
          {data.pendingRetestCount > 0 && ` ${data.pendingRetestCount} personne${data.pendingRetestCount > 1 ? 's' : ''} à risque en attend déjà une prochaine.`}
        </p>
      ) : (
        <>
          <div role="group" aria-label="Part des personnes qui n’ont pas recliqué, selon qu’elles ont été formées ou non" className="mt-6 space-y-5">
            <Row label="Formées avant le test suivant" rate={r.trained.rate} count={r.trained.count} tone="trained" />
            <Row label="Pas formées avant le test suivant" rate={r.untrained.rate} count={r.untrained.count} tone="untrained" />
            <div aria-hidden className="grid items-center gap-x-5 sm:grid-cols-[11.5rem_minmax(0,1fr)_6.5rem]">
              <span className="max-sm:hidden" />
              <div className="relative h-4 text-xs tabular-nums text-slate-600 dark:text-slate-400">
                <span className="absolute left-0">0%</span><span className="absolute left-1/2 -translate-x-1/2">50%</span><span className="absolute right-0">100%</span>
              </div>
            </div>
          </div>

          {gap && <p className="mt-5 text-sm font-medium text-slate-900 dark:text-slate-100">{gap}</p>}

          <div className="mt-4 space-y-2 border-l-[3px] border-amber-500 pl-4 text-[13px] leading-5 text-slate-700 dark:text-slate-300">
            {r.smallSample && <p><strong className="font-semibold text-slate-900 dark:text-slate-100">Échantillon encore réduit</strong> — à interpréter avec prudence tant que davantage de campagnes n’ont pas eu lieu.{anyHatched ? ` Barre hachurée : moins de ${MIN_RELIABLE_SAMPLE} observations.` : ''}</p>}
            <p>Cette comparaison montre une association observée : elle ne prouve pas que la formation est la cause de la différence.</p>
          </div>
          {data.pendingRetestCount > 0 && <p className="mt-3 text-[13px] text-slate-600 dark:text-slate-400">{data.pendingRetestCount} personne{data.pendingRetestCount > 1 ? 's' : ''} déjà à risque, en attente d’une prochaine campagne pour mesurer la suite.</p>}
        </>
      )}
    </section>
  );
}
