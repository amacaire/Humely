'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { useT } from '../../../lib/i18n';
import { buildIntegrationsSummary, directoryState, environmentState, type ReportSource } from '../../../lib/integrations-status';
import type { ConnectionList } from '../../../lib/sentinel';
import { directoryMessage } from '../directory-providers';
import { DirectoriesSection } from './DirectoriesSection';
import { IdentitySecuritySection } from './IdentitySecuritySection';
import { IntegrationsSummary } from './IntegrationsSummary';
import { MailSection } from './MailSection';
import { useDirectoryProvider } from './use-directory-provider';

/**
 * The whole Integrations page. It reads each source ONCE (both directories, Sentinel's environments, the real reports of the mailbox button) with
 * the query keys the rest of the product already uses, so a connection made elsewhere shows here at once; the sections only render.
 */
export function IntegrationsHub() {
  const t = useT();
  const { hasPermission } = useAuth();
  const microsoft = useDirectoryProvider('microsoft');
  const google = useDirectoryProvider('google');

  // Sentinel: same key and route as the Sentinel pages. Hidden without its permission.
  const canSeeSentinel = hasPermission('sentinel.view');
  const sentinel = useQuery<ConnectionList>({ queryKey: ['sentinel', 'connections'], queryFn: () => apiFetch('/sentinel/connections'), enabled: canSeeSentinel, retry: false });

  // Real reports only (a simulation reported with the button is a campaign event, not listed): count and last date, from the report list.
  const canSeeReports = hasPermission('reports.view');
  const reports = useQuery<Array<{ source: ReportSource; createdAt: string }>>({ queryKey: ['report-button', 'reports'], queryFn: () => apiFetch('/report-button/reports'), enabled: canSeeReports, retry: false, staleTime: 30_000 });

  const summary = buildIntegrationsSummary({
    directories: [microsoft, google].flatMap((p) => p.connections.map((c) => {
      const state = directoryState(c, p.isSyncing(c.id));
      return { id: c.id, name: c.tenantName ?? t(p.info.fallbackName), providerLabel: p.info.label, state, importedCount: c.importedCount, errorDetail: state.key === 'failed' ? directoryMessage(p.provider, c.lastSyncErrorCode) : undefined };
    })),
    environments: sentinel.data ? sentinel.data.connections.map((c) => ({ id: c.id, label: c.label, state: environmentState(c) })) : null,
  });

  const canManage = hasPermission('organization.settings.manage');
  const loading = microsoft.isLoading || google.isLoading;

  return (
    <div className="space-y-12">
      {!loading && <IntegrationsSummary summary={summary} environmentsReadable={canSeeSentinel && Boolean(sentinel.data)} />}
      <DirectoriesSection providers={[microsoft, google]} />
      {canSeeSentinel && <IdentitySecuritySection query={sentinel} canManage={canManage} />}
      <MailSection canManage={canManage} reports={{ loading: canSeeReports && reports.isLoading, error: canSeeReports && reports.isError, items: canSeeReports ? reports.data ?? null : null }} />
    </div>
  );
}
