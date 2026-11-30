'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useT } from '../../lib/i18n';
import { useConfigurationDiagnostic } from './use-configuration-diagnostic';
import { ActionList } from './overview/ActionList';
import { ActivityTimeline, type AuditPage } from './overview/ActivityTimeline';
import { ConfigurationStatus } from './overview/ConfigurationStatus';
import { InPlaceList } from './overview/InPlaceList';
import { SettingsMap } from './overview/SettingsMap';

/**
 * The front door of Configuration: where the organisation stands, what to do first, what would be wise, what already works, what changed lately and
 * where each setting lives — in that order. Every line is a fact read from the product (lib/settings-diagnostic.ts); a member sees only what their
 * permissions let them read, and nothing is ever shown for a fact that could not be read.
 */
export function ConfigurationOverview() {
  const t = useT();
  const { hasPermission } = useAuth();
  const diagnostic = useConfigurationDiagnostic();
  const canAudit = hasPermission('administration.audit.view');
  const audit = useQuery<AuditPage>({ queryKey: ['audit-log', 'recent'], queryFn: () => apiFetch('/audit-log?page=1&limit=50'), enabled: canAudit, staleTime: 30_000, retry: false });

  const attention = diagnostic.items.filter((i) => i.state === 'attention');
  const advice = diagnostic.items.filter((i) => i.state === 'advice');
  const ok = diagnostic.items.filter((i) => i.state === 'ok');
  const readable = diagnostic.items.length > 0;

  return (
    <div className="space-y-10">
      {diagnostic.loading && !readable && (
        <div role="status" className="space-y-3"><span className="sr-only">{t('Chargement…')}</span><div className="h-44 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><div className="h-24 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /></div>
      )}
      {readable && (
        <>
          <ConfigurationStatus items={diagnostic.items} />
          <ActionList id="ov-todo" tone="attention" title={t('À traiter')} items={attention} />
          <ActionList id="ov-advice" tone="advice" title={t('Recommandé')} intro={t('Des améliorations utiles, sans urgence.')} items={advice} />
          <InPlaceList items={ok} />
        </>
      )}
      {!diagnostic.loading && !readable && <p className="rounded-2xl border border-slate-200/80 bg-white p-5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">{t('Aucun état à afficher pour vos droits actuels. Les rubriques ci-dessous sont celles que vous pouvez ouvrir.')}</p>}
      {canAudit && <ActivityTimeline query={audit} />}
      <SettingsMap items={diagnostic.items} />
    </div>
  );
}
