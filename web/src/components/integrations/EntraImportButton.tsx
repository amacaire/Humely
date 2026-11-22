'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Cloud, UserPlus } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useT } from '../../lib/i18n';
import { DirectorySelectionDialog } from './DirectorySelectionDialog';
import { DirectorySyncDialog } from './DirectorySyncDialog';
import { DIRECTORY_PROVIDERS, type DirectoryConnection, type DirectoryProvider } from './directory-providers';

type Status = { configured: boolean; connections: { id: string; tenantId: string; tenantName: string | null; authStatus?: string }[] };

/**
 * Entry point for the directory import, in the employees section, for Microsoft 365 and Google Workspace alike. Without a connected directory it opens
 * the connection dialog (both providers offered); with one or more, it opens the picker on them so the administrator chooses who to import. A Google
 * directory waiting for a new authorisation is left out of the picker (its card on the integrations page says how to renew it).
 */
export function DirectoryImportButton({ returnTo }: { returnTo?: string }) {
  const t = useT();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const [connectOpen, setConnectOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const microsoft = useQuery<Status>({ queryKey: DIRECTORY_PROVIDERS.microsoft.statusKey, queryFn: () => apiFetch(DIRECTORY_PROVIDERS.microsoft.apiBase), enabled: canManage });
  const google = useQuery<Status>({ queryKey: DIRECTORY_PROVIDERS.google.statusKey, queryFn: () => apiFetch(DIRECTORY_PROVIDERS.google.apiBase), enabled: canManage });

  if (!canManage) return null;

  const tag = (provider: DirectoryProvider, status: Status | undefined): DirectoryConnection[] => (status?.connections ?? []).filter((c) => c.authStatus !== 'REAUTH_REQUIRED').map((c) => ({ id: c.id, tenantId: c.tenantId, tenantName: c.tenantName, provider }));
  const connections = [...tag('microsoft', microsoft.data), ...tag('google', google.data)];
  const providers = new Set(connections.map((c) => c.provider));
  const only = providers.size === 1 ? DIRECTORY_PROVIDERS[connections[0].provider!] : null;
  // A secondary action, styled like « Importer un CSV » next to it — the primary one is « Ajouter un employé ».
  const className = 'inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 [&>svg]:text-sky-600 dark:[&>svg]:text-sky-400';

  if (connections.length === 0) {
    return (
      <>
        <button type="button" onClick={() => setConnectOpen(true)} className={className}><Cloud size={15} aria-hidden />{t('Connecter un annuaire')}</button>
        <DirectorySyncDialog open={connectOpen} onClose={() => setConnectOpen(false)} returnTo={returnTo} />
      </>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setPickerOpen(true)} className={className}><UserPlus size={15} aria-hidden />{only ? t('Importer depuis {provider}', { provider: only.label }) : t('Importer depuis un annuaire')}</button>
      <DirectorySelectionDialog open={pickerOpen} onClose={() => setPickerOpen(false)} connections={connections} initialConnectionId={connections[0]?.id ?? null} />
    </>
  );
}

/** Former name, kept for the existing call sites. */
export const EntraImportButton = DirectoryImportButton;
