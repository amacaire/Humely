"use client";

import Link from 'next/link';
import { Lock } from 'lucide-react';
import { useT } from '../../lib/i18n';

/**
 * In place of the reaction chart, the score curve and the recent campaigns for a member without "Voir les statistiques
 * détaillées" (analytics.detailed.view): the API withheld them — they are not empty, and saying "aucune campagne" next to
 * a score would contradict it. Only links the member can actually open are offered.
 */
export function RestrictedDetails({ canCampaigns, canReports }: { canCampaigns: boolean; canReports: boolean }) {
  const t = useT();
  return (
    <section aria-labelledby="restricted-title" className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
      <h3 id="restricted-title" className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-slate-100"><Lock size={14} aria-hidden className="text-slate-400" />{t('Le détail des résultats n’est pas inclus dans votre accès')}</h3>
      <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-500 dark:text-slate-400">
        {t('Vous voyez le score et ses chiffres clés. La répartition des réactions, l’évolution campagne par campagne et les dernières campagnes demandent la permission « Voir les statistiques détaillées », qu’un administrateur de l’organisation peut vous accorder.')}
      </p>
      {(canCampaigns || canReports) && (
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
          {canReports && <Link href="/simulation/reports" className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-400">{t('Résultats de simulation')} →</Link>}
          {canCampaigns && <Link href="/campaigns" className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-400">{t('Voir les campagnes')} →</Link>}
        </div>
      )}
    </section>
  );
}
