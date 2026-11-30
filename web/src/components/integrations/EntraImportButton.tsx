'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Cloud, UserPlus } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useT } from '../../lib/i18n';
import { readDirectoryReturn, withoutDirectoryReturn, type DirectoryReturn } from '../../lib/directory-connect';
import { DirectorySelectionDialog } from './DirectorySelectionDialog';
import { DirectorySyncDialog } from './DirectorySyncDialog';
import { DIRECTORY_PROVIDERS, type DirectoryConnection, type DirectoryProvider } from './directory-providers';

/** Where the consent comes back to: the employees page, which reads the outcome (api: RETURN_TARGETS). */
const RETURN_HERE = '/employees?directory=1';

type Status = { configured: boolean; connections: { id: string; tenantId: string; tenantName: string | null; authStatus?: string }[] };

/**
 * Entry point for the directory import, in the employees section, for Microsoft 365 and Google Workspace alike. Without a connected directory it opens
 * the connection dialog (both providers offered); with one or more, it opens the picker on them so the administrator chooses who to import. A Google
 * directory waiting for a new authorisation is left out of the picker (its card on the integrations page says how to renew it).
 * The consent started here comes back to /employees?directory=1 (api: RETURN_TARGETS): the outcome is shown in the connection dialog, then cleaned
 * from the address, and « Choisir les collaborateurs » opens the picker on the directory just connected.
 */
export function DirectoryImportButton({ returnTo, className: extra = '' }: { returnTo?: string; className?: string }) {
  const t = useT();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const [connectOpen, setConnectOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Read once at the first render (the page is client-only behind the session check), then removed from the address so a refresh does not replay it.
  const [back, setBack] = useState<DirectoryReturn | null>(() => (typeof window === 'undefined' ? null : readDirectoryReturn(window.location.search)));
  useEffect(() => {
    if (!readDirectoryReturn(window.location.search)) return;
    window.history.replaceState(null, '', `${window.location.pathname}${withoutDirectoryReturn(window.location.search)}`);
  }, []);

  const microsoft = useQuery<Status>({ queryKey: DIRECTORY_PROVIDERS.microsoft.statusKey, queryFn: () => apiFetch(DIRECTORY_PROVIDERS.microsoft.apiBase), enabled: canManage });
  const google = useQuery<Status>({ queryKey: DIRECTORY_PROVIDERS.google.statusKey, queryFn: () => apiFetch(DIRECTORY_PROVIDERS.google.apiBase), enabled: canManage });

  if (!canManage) return null;
  // The statuses are awaited so the dialog knows at once whether a directory is connected (and « Choisir les collaborateurs » can be offered).
  const settled = !microsoft.isLoading && !google.isLoading;

  const tag = (provider: DirectoryProvider, status: Status | undefined): DirectoryConnection[] => (status?.connections ?? []).filter((c) => c.authStatus !== 'REAUTH_REQUIRED').map((c) => ({ id: c.id, tenantId: c.tenantId, tenantName: c.tenantName, provider }));
  const connections = [...tag('microsoft', microsoft.data), ...tag('google', google.data)];
  const providers = new Set(connections.map((c) => c.provider));
  const only = providers.size === 1 ? DIRECTORY_PROVIDERS[connections[0].provider!] : null;
  // A secondary action, styled like « Importer un CSV » next to it — the primary one is « Ajouter un employé ».
  const className = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 [&>svg]:text-sky-600 dark:[&>svg]:text-sky-400';
  const classes = `${className} ${extra}`;

  if (connections.length === 0) {
    return (
      <>
        <button type="button" onClick={() => setConnectOpen(true)} className={classes}><Cloud size={15} aria-hidden />{t('Connecter un annuaire')}</button>
        <DirectorySyncDialog open={connectOpen} onClose={() => setConnectOpen(false)} returnTo={returnTo ?? RETURN_HERE} />
        {back && <DirectorySyncDialog key="return" open={settled} onClose={() => setBack(null)} initialResult={back} onChooseUsers={() => setPickerOpen(true)} returnTo={RETURN_HERE} />}
      </>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setPickerOpen(true)} className={classes}><UserPlus size={15} aria-hidden />{only ? t('Importer depuis {provider}', { provider: only.label }) : t('Importer depuis un annuaire')}</button>
      <DirectorySelectionDialog open={pickerOpen} onClose={() => setPickerOpen(false)} connections={connections} initialConnectionId={connections[0]?.id ?? null} />
      {back && <DirectorySyncDialog key="return" open={settled} onClose={() => setBack(null)} initialResult={back} onChooseUsers={() => setPickerOpen(true)} returnTo={RETURN_HERE} />}
    </>
  );
}

/** Former name, kept for the existing call sites. */
export const EntraImportButton = DirectoryImportButton;
