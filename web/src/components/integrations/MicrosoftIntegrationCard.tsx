'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Cloud, Loader2, Plus, RefreshCw, Unplug, UserPlus } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { DirectorySyncDialog } from './DirectorySyncDialog';
import { DirectorySelectionDialog } from './DirectorySelectionDialog';
import { jobSummary, useMicrosoftJob } from './useMicrosoftJob';

type Connection = { id: string; tenantId: string; tenantName: string | null; syncStatus: string; connectedAt: string; lastSyncAt: string | null; lastSyncStatus: string | null; lastSyncErrorCode: string | null; autoSyncEnabled: boolean; autoSyncIntervalHours: number; nextAutoSyncAt: string | null; importedCount: number };

/** Cadences of the automatic sync — same values the API accepts (microsoft-sync-rules.ts). Switching it off is a separate switch. */
const AUTO_SYNC_OPTIONS = [
  { value: 1, label: 'Toutes les heures' },
  { value: 6, label: 'Toutes les 6 heures' },
  { value: 24, label: 'Une fois par jour' },
] as const;
type Status = { configured: boolean; connections: Connection[] };

/** Short, business-level messages. Raw Microsoft details never reach the screen. */
const CODE_MESSAGES: Record<string, string> = {
  NOT_CONFIGURED: 'L’intégration Microsoft 365 n’est pas activée sur ce serveur.',
  CONSENT_DENIED: 'L’autorisation a été refusée. Un administrateur Microsoft doit accepter l’accès.',
  CONSENT_REQUIRED: 'Un administrateur Microsoft doit autoriser Humely à lire l’annuaire, puis réessayer.',
  INVALID_STATE: 'Cette connexion a expiré ou a déjà été utilisée. Relancez la connexion.',
  STATE_EXPIRED: 'La connexion a pris trop de temps. Relancez la connexion.',
  TENANT_ALREADY_LINKED: 'Cet annuaire est déjà relié à une autre organisation Humely.',
  ALREADY_CONNECTED: 'Cet annuaire est déjà relié à votre organisation.',
  PERMISSION_DENIED: 'Nous n’avons pas l’autorisation de lire les utilisateurs de votre annuaire.',
  RATE_LIMITED: 'Microsoft limite temporairement les demandes. Réessayez dans quelques minutes.',
  GRAPH_UNAVAILABLE: 'Microsoft 365 est momentanément indisponible. Réessayez dans quelques minutes.',
  TIMEOUT: 'Microsoft 365 n’a pas répondu à temps. Réessayez dans quelques minutes.',
  SYNC_FAILED: 'La synchronisation a échoué. Réessayez, ou contactez le support si le problème persiste.',
  SYNC_IN_PROGRESS: 'Une synchronisation est déjà en cours pour cet annuaire.',
};

const formatDate = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

function StatusBadge({ label, tone }: { label: string; tone: 'ok' | 'busy' | 'error' }) {
  const style = { ok: 'bg-emerald-50 text-emerald-700', busy: 'bg-violet-50 text-violet-700', error: 'bg-rose-50 text-rose-700' }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{label}</span>;
}

/** The directories connected to the organisation, one row per tenant, with the actions for each. */
export function MicrosoftIntegrationCard() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const [connectOpen, setConnectOpen] = useState(false);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [syncJobId, setSyncJobId] = useState<string | null>(null);
  const [notice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get('microsoft') === 'connected') return { tone: 'ok', text: 'L’annuaire est relié. Choisissez les collaborateurs à importer.' };
    const failed = params.get('microsoft_error');
    return failed ? { tone: 'error', text: CODE_MESSAGES[failed] ?? CODE_MESSAGES.SYNC_FAILED } : null;
  });

  const { data: status, isLoading, isError, refetch } = useQuery<Status>({ queryKey: ['microsoft-integration'], queryFn: () => apiFetch('/integrations/microsoft') });
  const connections = status?.connections ?? [];

  // Clean the address bar once the result has been shown.
  useEffect(() => {
    if (!notice) return;
    window.history.replaceState(null, '', window.location.pathname);
    void queryClient.invalidateQueries({ queryKey: ['microsoft-integration'] });
  }, [notice, queryClient]);

  const sync = useMutation({
    mutationFn: (connectionId: string) => apiFetch<{ jobId: string }>(`/integrations/microsoft/connections/${connectionId}/sync`, { method: 'POST' }),
    onSuccess: ({ jobId }) => setSyncJobId(jobId),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Synchronisation impossible'),
  });

  const job = useMicrosoftJob(syncJobId);
  useEffect(() => {
    if (job.data?.status === 'COMPLETED') {
      void queryClient.invalidateQueries({ queryKey: ['microsoft-integration'] });
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
    }
  }, [job.data?.status, queryClient]);

  const disconnect = useMutation({
    mutationFn: (connectionId: string) => apiFetch(`/integrations/microsoft/connections/${connectionId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Annuaire déconnecté. Les collaborateurs déjà importés restent dans Humely.');
      void queryClient.invalidateQueries({ queryKey: ['microsoft-integration'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Déconnexion impossible'),
  });

  const autoSync = useMutation({
    mutationFn: ({ connectionId, enabled, intervalHours }: { connectionId: string; enabled: boolean; intervalHours?: number }) =>
      apiFetch(`/integrations/microsoft/connections/${connectionId}/auto-sync`, { method: 'PATCH', body: JSON.stringify({ enabled, ...(intervalHours ? { intervalHours } : {}) }) }),
    onSuccess: (_data, { enabled }) => {
      toast.success(enabled ? 'Synchronisation automatique enregistrée.' : 'Synchronisation automatique désactivée. Utilisez « Mettre à jour » pour synchroniser à la main.');
      void queryClient.invalidateQueries({ queryKey: ['microsoft-integration'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Réglage impossible'),
  });

  const syncRunning = job.data?.status === 'QUEUED' || job.data?.status === 'RUNNING' || sync.isPending;

  return (
    <section aria-labelledby="directories-title" className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="relative overflow-hidden bg-[linear-gradient(to_bottom_left,rgba(79,57,246,0.16),#ffffff_55%)] px-6 pb-5 pt-6 dark:bg-[linear-gradient(to_bottom_left,rgba(79,57,246,0.24),#0f172a_60%)]">
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white dark:bg-slate-900 text-[#4F39F6] shadow-sm ring-1 ring-slate-200 dark:text-[#a5a0ff] dark:ring-slate-700"><Cloud size={22} aria-hidden /></span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#4F39F6] dark:text-[#a5a0ff]">Microsoft 365 · Entra ID</p>
              <h2 id="directories-title" className="mt-0.5 text-base font-bold text-slate-900 dark:text-slate-100">Annuaires connectés</h2>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">Choisissez les collaborateurs à importer. Ensuite, Humely tient leur fiche à jour tout seul : nom, adresse et départs.</p>
            </div>
          </div>
          {canManage && (
            <button type="button" onClick={() => setConnectOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800">
              <Plus size={16} aria-hidden />Ajouter un annuaire
            </button>
          )}
        </div>
      </div>

      <div className="space-y-5 p-6">
        {notice && (
          <p role="status" className={`flex items-start gap-2 rounded-xl p-3 text-sm ${notice.tone === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
            {notice.tone === 'ok' ? <CheckCircle2 size={16} aria-hidden className="mt-0.5 shrink-0" /> : <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />}
            {notice.text}
          </p>
        )}
        {isLoading && <div role="status" className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">Chargement…</span></div>}
        {isError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">Impossible de charger les annuaires. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></p>}
        {status?.configured === false && (
          <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />Le serveur n’est pas encore relié à Microsoft Entra. Cliquez sur « Ajouter un annuaire » pour voir comment le configurer.</p>
        )}

        {status && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Annuaire</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Statut</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Collaborateurs</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Synchronisation</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {connections.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">Aucun annuaire connecté.{canManage ? ' Ajoutez Microsoft 365 pour importer vos collaborateurs.' : ' Un administrateur doit le connecter.'}</td></tr>
                )}
                {connections.map((connection) => {
                  const running = syncRunning && syncJobId !== null && connection.syncStatus === 'RUNNING';
                  const failed = connection.lastSyncStatus === 'FAILED';
                  return (
                    <tr key={connection.id} className="align-middle">
                      <td className="px-4 py-4">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{connection.tenantName ?? 'Annuaire Microsoft 365'}</p>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{connection.tenantId}</p>
                      </td>
                      <td className="px-4 py-4">
                        {running || connection.syncStatus === 'RUNNING' ? <StatusBadge label="Synchronisation…" tone="busy" /> : failed ? <StatusBadge label="Erreur" tone="error" /> : <StatusBadge label="Connecté" tone="ok" />}
                        {failed && connection.lastSyncErrorCode && <p className="mt-1 max-w-xs text-xs text-rose-700">{CODE_MESSAGES[connection.lastSyncErrorCode] ?? CODE_MESSAGES.SYNC_FAILED}</p>}
                      </td>
                      <td className="px-4 py-4 font-semibold text-slate-900 dark:text-slate-100">{connection.importedCount}</td>
                      <td className="px-4 py-4 text-slate-700 dark:text-slate-300">
                        <p>Dernière : {connection.lastSyncAt ? formatDate(connection.lastSyncAt) : 'jamais'}</p>
                        <div className="mt-2 flex items-center gap-2">
                          {/* An explicit on/off switch: turning the automatic sync off is a decision of its own, not a cadence. */}
                          <button
                            type="button"
                            role="switch"
                            aria-checked={connection.autoSyncEnabled}
                            aria-label={`Synchronisation automatique de ${connection.tenantName ?? 'cet annuaire'}`}
                            disabled={!canManage || autoSync.isPending}
                            onClick={() => autoSync.mutate({ connectionId: connection.id, enabled: !connection.autoSyncEnabled })}
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-60 ${connection.autoSyncEnabled ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-700'}`}
                          >
                            <span aria-hidden className={`inline-block h-4 w-4 rounded-full bg-white shadow transition ${connection.autoSyncEnabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
                          </button>
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Synchronisation automatique</span>
                        </div>
                        {connection.autoSyncEnabled ? (
                          <>
                            <select
                              value={connection.autoSyncIntervalHours}
                              disabled={!canManage || autoSync.isPending}
                              onChange={(e) => autoSync.mutate({ connectionId: connection.id, enabled: true, intervalHours: Number(e.target.value) })}
                              aria-label={`Fréquence de la synchronisation automatique de ${connection.tenantName ?? 'cet annuaire'}`}
                              className="mt-1.5 h-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-none focus:border-violet-300 disabled:opacity-60"
                            >
                              {AUTO_SYNC_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                            </select>
                            {connection.nextAutoSyncAt && connection.importedCount > 0 && (
                              <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">Prochaine : {new Date(connection.nextAutoSyncAt) <= new Date() ? 'dans quelques minutes' : formatDate(connection.nextAutoSyncAt)}</p>
                            )}
                          </>
                        ) : (
                          <p className="mt-1 max-w-[16rem] text-[11px] text-amber-700 dark:text-amber-300">Désactivée : les arrivées, changements et départs ne sont repris que lorsque vous cliquez sur « Mettre à jour ».</p>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap justify-end gap-2">
                          <button type="button" disabled={!canManage} onClick={() => setPickerFor(connection.id)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"><UserPlus size={14} aria-hidden />Choisir les collaborateurs</button>
                          <button type="button" disabled={!canManage || syncRunning} onClick={() => sync.mutate(connection.id)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-violet-200 hover:text-violet-700 disabled:opacity-50">
                            {running ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <RefreshCw size={14} aria-hidden />}Mettre à jour
                          </button>
                          <button type="button" disabled={!canManage || disconnect.isPending} onClick={() => { if (window.confirm('Déconnecter cet annuaire ?\n\nLes collaborateurs déjà importés resteront dans Humely. La mise à jour sera arrêtée.')) disconnect.mutate(connection.id); }} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Unplug size={14} aria-hidden />Déconnecter</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {syncJobId && job.data && (
          <div role="status" className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-sm">
            {job.data.status === 'FAILED' ? <p className="text-rose-700">{CODE_MESSAGES[job.data.errorCode ?? ''] ?? CODE_MESSAGES.SYNC_FAILED}</p>
              : job.data.status === 'COMPLETED' ? <p className="font-semibold text-emerald-800">Mise à jour terminée : {jobSummary(job.data)}</p>
              : <p className="text-slate-600 dark:text-slate-400">Mise à jour en cours… Vous pouvez quitter cette page.</p>}
          </div>
        )}

        {!canManage && <p className="text-xs text-slate-500 dark:text-slate-400">Seuls les administrateurs peuvent connecter un annuaire ou importer des collaborateurs.</p>}
      </div>

      <DirectorySyncDialog open={connectOpen} onClose={() => setConnectOpen(false)} />
      <DirectorySelectionDialog open={pickerFor !== null} onClose={() => setPickerFor(null)} connections={connections} initialConnectionId={pickerFor} />
    </section>
  );
}
