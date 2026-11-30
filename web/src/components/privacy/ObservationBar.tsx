'use client';

import { useT } from '../../lib/i18n';
import { OBSERVATION_MAX, OBSERVATION_RECOMMENDED } from '../../lib/privacy-view';

/**
 * The observation window as a length: from the last sending to the day results become final, on a scale of the 90 days allowed, with the recommended duration marked. What happens at its end is
 * listed under it, as the API does it (score, PDF report e-mailed, later reactions not counted).
 */
export function ObservationBar({ days }: { days: number }) {
  const t = useT();
  const pct = Math.max(2, Math.min(100, (days / OBSERVATION_MAX) * 100));
  const tick = (OBSERVATION_RECOMMENDED / OBSERVATION_MAX) * 100;
  return (
    <figure aria-label={t('Durée de la période d’observation sur une échelle de {max} jours', { max: OBSERVATION_MAX })}>
      <div aria-hidden className="relative pt-5">
        <span className="absolute top-0 -translate-x-1/2 whitespace-nowrap text-xs text-slate-600 dark:text-slate-400" style={{ left: `${Math.min(86, Math.max(12, tick))}%` }}>{t('Recommandé : {count} j', { count: OBSERVATION_RECOMMENDED })}</span>
        <div className="relative h-5">
          <div className="absolute inset-x-0 top-2 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700" />
          <div className="absolute left-0 top-2 h-1.5 rounded-full bg-violet-500 transition-[width] duration-200 ease-out motion-reduce:transition-none" style={{ width: `${pct}%` }} />
          <span className="absolute top-1.5 -mt-0.5 h-3 w-px bg-slate-500 dark:bg-slate-400" style={{ left: `${tick}%` }} />
          <span className="absolute top-0.5 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-white bg-violet-600 shadow dark:border-slate-900" style={{ left: `${pct}%` }} />
        </div>
        <div className="mt-1 flex justify-between text-xs text-slate-600 dark:text-slate-400"><span>{t('Dernier envoi')}</span><span>{t('{count} j', { count: OBSERVATION_MAX })}</span></div>
      </div>
      <figcaption className="mt-5">
        <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-200">{t('À la fin des {count, plural, one {# jour} other {# jours}} :', { count: days })}</p>
        <ul className="mt-2 grid gap-x-6 gap-y-1.5 text-[13px] leading-5 text-slate-700 sm:grid-cols-3 dark:text-slate-300">
          <li className="flex gap-2"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />{t('Les résultats deviennent définitifs et le score est calculé.')}</li>
          <li className="flex gap-2"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />{t('Le rapport PDF est envoyé par e-mail.')}</li>
          <li className="flex gap-2"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />{t('Les réactions plus tardives ne sont plus comptées.')}</li>
        </ul>
      </figcaption>
    </figure>
  );
}
