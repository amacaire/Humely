'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { apiFetchNullable } from '../../lib/api-nullable';
import { useAuth } from '../../lib/auth-context';
import { useEntitlements } from '../../lib/entitlements';
import { useLocale } from '../../lib/i18n';
import { attentionBySection, buildDiagnostic, type DiagnosticFacts } from '../../lib/settings-diagnostic';
import { DIRECTORY_PROVIDERS } from '../integrations/directory-providers';
import { directoryState, type DirectoryConnectionData } from '../../lib/integrations-status';
import { EMAIL_DOMAIN_KEY, fetchEmailDomain } from '../../lib/email-domain';
import { canAccessConfiguration } from './settings-nav';

type DirectoryStatus = { connections: DirectoryConnectionData[] };
const quiet = { staleTime: 60_000, retry: false, refetchOnWindowFocus: false } as const;

/**
 * The state of the organisation's configuration, read from the same queries the pages use (same keys: opening a page after the menu has read it
 * costs nothing). A fact the member may not read is not asked for; a fact that failed to load is left out, never guessed.
 */
export function useConfigurationDiagnostic() {
  const { hasPermission } = useAuth();
  const locale = useLocale();
  const access = canAccessConfiguration(hasPermission);
  const manage = hasPermission('organization.settings.manage');

  const org = useQuery<NonNullable<DiagnosticFacts['org']>>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me'), enabled: access && manage, ...quiet });
  const smtp = useQuery<DiagnosticFacts['smtp']>({ queryKey: ['smtp-config'], queryFn: () => apiFetchNullable<NonNullable<DiagnosticFacts['smtp']>>('/settings/smtp'), enabled: access && hasPermission('smtp.view'), ...quiet });
  const domain = useQuery<DiagnosticFacts['domain']>({ queryKey: EMAIL_DOMAIN_KEY, queryFn: fetchEmailDomain, enabled: access && manage, ...quiet });
  const privacy = useQuery<NonNullable<DiagnosticFacts['privacy']>>({ queryKey: ['privacy-settings'], queryFn: () => apiFetch('/settings/privacy'), enabled: access && manage, ...quiet });
  const microsoft = useQuery<DirectoryStatus>({ queryKey: DIRECTORY_PROVIDERS.microsoft.statusKey, queryFn: () => apiFetch(DIRECTORY_PROVIDERS.microsoft.apiBase), enabled: access && manage, ...quiet });
  const google = useQuery<DirectoryStatus>({ queryKey: DIRECTORY_PROVIDERS.google.statusKey, queryFn: () => apiFetch(DIRECTORY_PROVIDERS.google.apiBase), enabled: access && manage, ...quiet });
  const entitlements = useEntitlements();

  const items = useMemo(() => {
    const both = [microsoft.data, google.data];
    const known = both.every((d) => d !== undefined);
    const connections = both.flatMap((d) => d?.connections ?? []);
    return buildDiagnostic({
      can: hasPermission,
      locale,
      org: org.data,
      smtp: smtp.isSuccess ? smtp.data ?? null : undefined,
      domain: domain.isSuccess ? domain.data ?? null : undefined,
      entitlements: entitlements.data,
      privacy: privacy.data,
      // The same reading of a connection as the Integrations page (lib/integrations-status.ts): one rule, not two.
      directories: known ? (() => {
        const states = connections.map((c) => directoryState(c).key);
        return { connected: connections.length, failing: states.filter((k) => k === 'reauth' || k === 'failed').length, toFinish: states.filter((k) => k === 'to-finish').length, imported: connections.reduce((sum, c) => sum + c.importedCount, 0) };
      })() : undefined,
    });
  }, [hasPermission, locale, org.data, smtp.isSuccess, smtp.data, domain.isSuccess, domain.data, entitlements.data, privacy.data, microsoft.data, google.data]);

  const loading = [org, smtp, domain, privacy, microsoft, google].some((q) => q.isLoading) || entitlements.isLoading;
  return { items, attentionBySection: attentionBySection(items), loading };
}
