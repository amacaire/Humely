import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { useT } from '../../../lib/i18n';
import type { IntegrationsSummary as Summary } from '../../../lib/integrations-status';
import { panel, textButton } from './ui';

/**
 * The state of all connections at a glance — three figures and, only when there is something to do, the list of what needs a person with a way
 * to reach each row. Every figure is counted from the connections themselves; with nothing connected the band is not shown at all.
 * `environmentsReadable` is false when Sentinel cannot be read (no permission): its figure is then left out rather than shown as zero.
 */
export function IntegrationsSummary({ summary, environmentsReadable }: { summary: Summary; environmentsReadable: boolean }) {
  const t = useT();
  if (summary.empty) return null;
  const figures = [
    { label: t('Annuaires connectés'), value: String(summary.directories), sub: t('{count, plural, one {# collaborateur importé} other {# collaborateurs importés}}', { count: summary.imported }) },
    { label: t('Synchronisations'), value: summary.directories === 0 ? '—' : `${summary.directoriesHealthy}/${summary.directories}`, sub: summary.directories === 0 ? t('Aucun annuaire') : t('à jour ou en cours') },
    ...(environmentsReadable ? [{ label: t('Environnements observés'), value: String(summary.environments), sub: summary.environments === 0 ? t('Aucun environnement') : t('{count} à jour', { count: summary.environmentsHealthy }) }] : []),
  ];

  return (
    <section aria-label={t('État des intégrations')} className={panel}>
      <dl className={`grid divide-y divide-slate-100 sm:divide-x sm:divide-y-0 dark:divide-slate-800 ${figures.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        {figures.map((figure) => (
          <div key={figure.label} className="px-5 py-4">
            <dt className="text-xs font-semibold text-slate-600 dark:text-slate-400">{figure.label}</dt>
            <dd className="mt-1 flex items-baseline gap-2"><span className="text-2xl font-semibold tabular-nums tracking-tight text-slate-950 dark:text-slate-100">{figure.value}</span><span className="text-[13px] text-slate-600 dark:text-slate-400">{figure.sub}</span></dd>
          </div>
        ))}
      </dl>
      {summary.attention.length === 0 ? (
        <p className="flex items-center gap-2 border-t border-slate-100 px-5 py-3 text-sm font-medium text-emerald-800 dark:border-slate-800 dark:text-emerald-300"><CheckCircle2 size={16} aria-hidden />{t('Aucune intervention nécessaire.')}</p>
      ) : (
        <div className="border-t border-slate-100 dark:border-slate-800">
          <h2 className="px-5 pt-3 text-xs font-semibold text-slate-700 dark:text-slate-300">{t('À traiter')} · {summary.attention.length}</h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {summary.attention.map((item) => {
              const Icon = item.tone === 'error' ? XCircle : AlertTriangle;
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                  <Icon size={18} aria-hidden className={`shrink-0 ${item.tone === 'error' ? 'text-rose-600 dark:text-rose-300' : 'text-amber-600 dark:text-amber-300'}`} />
                  <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{item.title}</p><p className="text-[13px] leading-5 text-slate-600 dark:text-slate-400">{item.detail}</p></div>
                  <a href={`#${item.anchor}`} className={textButton}>{t('Voir')}</a>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
