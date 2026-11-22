'use client';

import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { useEntitlements } from '../../lib/entitlements';
import { AI_MONTHLY_REQUESTS } from '../../lib/commercial/catalog';
import { currentLocale, tx, useT } from '../../lib/i18n';

const FEATURE_LABEL: Record<string, string> = { assistant: tx('Assistant (chat)'), 'templates.generate': tx('Génération de modèles'), 'templates.optimize': tx('Optimisation d’un brief'), 'templates.suggest': tx('Amélioration d’un modèle') };
const PERIOD_LABEL = { DAY: tx('Aujourd’hui'), MONTH: tx('Ce mois-ci') };
const renews = (iso: string) => new Date(iso).toLocaleDateString(currentLocale(), { day: 'numeric', month: 'long', timeZone: 'UTC' });

/**
 * What the organisation has used of its AI requests, per window, and what is left. Shows usage and limits only: never what a request costs Humely, which means
 * nothing to a customer. Limits that are not set are shown as "illimité" (the platform still keeps a daily technical safeguard, mentioned plainly).
 */
export function AiUsagePanel() {
  const t = useT();
  const { data } = useEntitlements();
  const usage = data?.quotas['ai.requests'];
  if (!usage) return null;
  return (
    <section aria-labelledby="ai-usage-title" className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"><Sparkles size={17} aria-hidden /></span>
        <div>
          <h3 id="ai-usage-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Utilisation de l’assistant')}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('Chaque message, génération ou optimisation compte pour une requête.')}</p>
        </div>
      </div>
      <ul className="mt-4 space-y-4">
        {usage.windows.map((w) => {
          const percent = w.limit ? Math.min(100, Math.round((w.used / w.limit) * 100)) : 0;
          return (
            <li key={w.period}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium text-slate-800 dark:text-slate-200">{t(PERIOD_LABEL[w.period])}</span>
                <span className="text-slate-600 dark:text-slate-400">{w.limit === null ? t('{count, plural, one {# utilisée sur illimité} other {# utilisées sur illimité}}', { count: w.used }) : t('{count, plural, one {# utilisée sur {limit}} other {# utilisées sur {limit}}}', { count: w.used, limit: w.limit })}</span>
              </div>
              {w.limit !== null && (
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t('{period} : {percent} % utilisé', { period: t(PERIOD_LABEL[w.period]), percent })}>
                  <div className={`h-full rounded-full ${percent >= 100 ? 'bg-rose-500' : percent >= 80 ? 'bg-amber-500' : 'bg-violet-500'}`} style={{ width: `${percent}%` }} />
                </div>
              )}
              {w.limit !== null && w.used >= w.limit && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{t('Limite atteinte : elle se renouvelle le {date}.', { date: renews(w.resetsAt) })}</p>}
              {w.period === 'MONTH' && w.limit !== null && percent >= 80 && data?.effectivePlan === 'essentiel' && (
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t('L’offre Pro en inclut {count} par mois.', { count: AI_MONTHLY_REQUESTS.pro })} <Link href="/settings/organization/subscription#offres" className="font-semibold text-indigo-600 underline underline-offset-2">{t('Comparer les offres')}</Link></p>
              )}
            </li>
          );
        })}
      </ul>
      {Object.keys(usage.byFeature).length > 0 && (
        <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Ce mois-ci, par usage')}</p>
          <ul className="mt-1.5 grid gap-1 text-xs text-slate-600 dark:text-slate-400 sm:grid-cols-2">
            {Object.entries(usage.byFeature).map(([k, n]) => <li key={k} className="flex justify-between gap-3"><span>{FEATURE_LABEL[k] ? t(FEATURE_LABEL[k]) : k}</span><span className="font-medium text-slate-800 dark:text-slate-200">{n}</span></li>)}
          </ul>
        </div>
      )}
      <p className="mt-4 text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Une limite quotidienne technique protège la plateforme contre une utilisation anormale ; elle n’est jamais atteinte dans un usage normal.')}</p>
    </section>
  );
}
