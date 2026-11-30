'use client';

import { ArrowRight } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { retentionLabel } from '../../lib/privacy-view';

/**
 * What the retention rule does, in two moments. Before: the results of a campaign are attached to people, readable by those whose role allows it. After the chosen time, each night: the campaign's
 * figures stay, the link to the person goes — for good. With no limit (the default) there is no second moment: nothing is pseudonymised automatically.
 */
export function RetentionFlow({ months }: { months: number | null }) {
  const t = useT();
  const limited = months !== null;
  return (
    <figure aria-label={t('Ce que fait la durée de conservation')}>
      <div className="grid items-stretch gap-y-5 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-x-6">
        <div>
          <p className="text-[13px] font-semibold text-slate-600 dark:text-slate-400">{limited ? t('Pendant {duration}', { duration: retentionLabel(months) }) : t('Tant que la personne n’est pas effacée')}</p>
          <p className="mt-1.5 text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Résultats individuels')}</p>
          <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Rattachés à la personne : qui a cliqué, saisi ou signalé, son parcours pédagogique et, s’il est mesuré, son niveau de robustesse de mot de passe. Consultables selon les droits de chacun.')}</p>
        </div>
        <span aria-hidden className="hidden items-center text-slate-400 md:flex"><ArrowRight size={20} /></span>
        <div className="border-t border-slate-200 pt-5 md:border-l md:border-t-0 md:pl-6 md:pt-0 dark:border-slate-700">
          {limited ? (
            <>
              <p className="text-[13px] font-semibold text-slate-600 dark:text-slate-400">{t('Au-delà, chaque nuit : pseudonymisation')}</p>
              <dl className="mt-1.5 space-y-2 text-[13px] leading-5">
                <div><dt className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Conservé')}</dt><dd className="text-slate-600 dark:text-slate-400">{t('Les chiffres de la campagne : taux, score, entonnoir.')}</dd></div>
                <div><dt className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Supprimé')}</dt><dd className="text-slate-600 dark:text-slate-400">{t('Le lien avec la personne : plus rien ne dit qui a cliqué, saisi ou signalé. Le parcours pédagogique de cette campagne et le niveau de robustesse sont effacés.')}</dd></div>
              </dl>
            </>
          ) : (
            <>
              <p className="text-[13px] font-semibold text-slate-600 dark:text-slate-400">{t('Ensuite')}</p>
              <p className="mt-1.5 text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Aucune pseudonymisation automatique')}</p>
              <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Les résultats restent rattachés à la personne jusqu’à son effacement depuis sa fiche.')}</p>
            </>
          )}
        </div>
      </div>
    </figure>
  );
}
