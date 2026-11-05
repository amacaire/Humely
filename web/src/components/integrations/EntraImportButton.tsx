'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Cloud, UserPlus } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { DirectorySelectionDialog } from './DirectorySelectionDialog';
import { DirectorySyncDialog } from './DirectorySyncDialog';

type Status = { configured: boolean; connections: { id: string; tenantId: string; tenantName: string | null }[] };

/**
 * Entry point for the Microsoft 365 import, in the employees section. Without a connected directory it opens the connection
 * dialog; with one, it opens the picker so the administrator chooses who to import.
 */
export function EntraImportButton({ returnTo }: { returnTo?: string }) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const [connectOpen, setConnectOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const { data: status } = useQuery<Status>({
    queryKey: ['microsoft-integration'],
    queryFn: () => apiFetch('/integrations/microsoft'),
    enabled: canManage,
  });

  if (!canManage) return null;

  const connections = status?.connections ?? [];
  // A secondary action, styled like « Importer un CSV » next to it — the primary one is « Ajouter un employé ».
  const className = 'inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 [&>svg]:text-sky-600 dark:[&>svg]:text-sky-400';

  if (connections.length === 0) {
    return (
      <>
        <button type="button" onClick={() => setConnectOpen(true)} className={className}><Cloud size={15} aria-hidden />Connecter Microsoft 365</button>
        <DirectorySyncDialog open={connectOpen} onClose={() => setConnectOpen(false)} returnTo={returnTo} />
      </>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setPickerOpen(true)} className={className}><UserPlus size={15} aria-hidden />Importer depuis Microsoft 365</button>
      <DirectorySelectionDialog open={pickerOpen} onClose={() => setPickerOpen(false)} connections={connections} initialConnectionId={connections[0]?.id ?? null} />
    </>
  );
}
