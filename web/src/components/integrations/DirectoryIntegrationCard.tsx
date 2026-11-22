'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Cloud, KeyRound, Loader2, Plus, RefreshCw, Unplug, UserPlus } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { currentLocale, tr, tx, useT } from '../../lib/i18n';
import { DirectorySyncDialog } from './DirectorySyncDialog';
import { DirectorySelectionDialog } from './DirectorySelectionDialog';
import { jobSummary, useDirectoryJob } from './useMicrosoftJob';
import { DIRECTORY_PROVIDERS, directoryMessage, type DirectoryProvider } from './directory-providers';

/** Google adds `domain`, `authorizedEmail` and `authStatus` (its access is an administrator's grant, which can be withdrawn). */
type Connection = { id: string; tenantId: string; tenantName: string | null; syncStatus: string; connectedAt: string; lastSyncAt: string | null; lastSyncStatus: string | null; lastSyncErrorCode: string | null; autoSyncEnabled: boolean; autoSyncIntervalHours: number; nextAutoSyncAt: string | null; importedCount: number; domain?: string; authorizedEmail?: string | null; authStatus?: 'OK' | 'REAUTH_REQUIRED' };

/** Cadences of the automatic sync — same values the API accepts (integrations/microsoft/microsoft-sync-rules.ts, shared by Google). Switching it off is a separate switch. */
const AUTO_SYNC_OPTIONS = [
  { value: 1, label: tx('Toutes les heures') },
  { value: 6, label: tx('Toutes les 6 heures') },
  { value: 24, label: tx('Une fois par jour') },
] as const;
type Status = { configured: boolean; connections: Connection[] };


const formatDate = (iso: string) => new Date(iso).toLocaleString(currentLocale(), { dateStyle: 'short', timeStyle: 'short' });

function StatusBadge({ label, tone }: { label: string; tone: 'ok' | 'busy' | 'error' }) {
  const style = { ok: 'bg-emerald-50 text-emerald-700', busy: 'bg-violet-50 text-violet-700', error: 'bg-rose-50 text-rose-700' }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{label}</span>;
}

/** The directories of ONE provider connected to the organisation, one row per directory, with the actions for each. Raw provider details never reach the screen. */
export function DirectoryIntegrationCard({ provider }: { provider: DirectoryProvider }) {
  const t = useT();
  const info = DIRECTORY_PROVIDERS[provider];
  const message = (code: string | null | undefined) => directoryMessage(provider, code);
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const [connectOpen, setConnectOpen] = useState(false);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [syncJobId, setSyncJobId] = useState<string | null>(null);
  const [reconnect, setReconnect] = useState<{ domain: string; key: number } | null>(null);
  const [notice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get(info.successParam) === 'connected') return { tone: 'ok', text: tr('L’annuaire est relié. Choisissez les collaborateurs à importer.') };
    if (params.get(info.successParam) === 'renewed') return { tone: 'ok', text: tr('L’autorisation est renouvelée : la synchronisation reprend.') };
    const failed = params.get(info.errorParam);
    return failed ? { tone: 'error', text: message(failed) } : null;
  });

  const { data: status, isLoading, isError, refetch } = useQuery<Status>({ queryKey: info.statusKey, queryFn: () => apiFetch(info.apiBase) });
  const connections = status?.connections ?? [];

  // Clean the address bar once the result has been shown.
  useEffect(() => {
    if (!notice) return;
    // Only this provider's parameters are removed: the other card may still have to read its own.
    const params = new URLSearchParams(window.location.search);
    params.delete(info.successParam);
    params.delete(info.errorParam);
    const rest = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
    void queryClient.invalidateQueries({ queryKey: info.statusKey });
  }, [notice, queryClient, info]);

  const sync = useMutation({
    mutationFn: (connectionId: string) => apiFetch<{ jobId: string }>(`${info.apiBase}/connections/${connectionId}/sync`, { method: 'POST' }),
    onSuccess: ({ jobId }) => setSyncJobId(jobId),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : tr('Synchronisation impossible')),
  });

  const job = useDirectoryJob(provider, syncJobId);
  useEffect(() => {
    if (job.data?.status === 'COMPLETED' || job.data?.status === 'FAILED') {
      void queryClient.invalidateQueries({ queryKey: info.statusKey });
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
    }
  }, [job.data?.status, queryClient, info]);

  const disconnect = useMutation({
    mutationFn: (connectionId: string) => apiFetch(`${info.apiBase}/connections/${connectionId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success(provider === 'google' ? tr('Annuaire déconnecté et autorisation retirée chez Google. Les collaborateurs déjà importés restent dans Humely.') : tr('Annuaire déconnecté. Les collaborateurs déjà importés restent dans Humely.'));
      void queryClient.invalidateQueries({ queryKey: info.statusKey });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : tr('Déconnexion impossible')),
  });

  const autoSync = useMutation({
    mutationFn: ({ connectionId, enabled, intervalHours }: { connectionId: string; enabled: boolean; intervalHours?: number }) =>
      apiFetch(`${info.apiBase}/connections/${connectionId}/auto-sync`, { method: 'PATCH', body: JSON.stringify({ enabled, ...(intervalHours ? { intervalHours } : {}) }) }),
    onSuccess: (_data, { enabled }) => {
      toast.success(enabled ? tr('Synchronisation automatique enregistrée.') : tr('Synchronisation automatique désactivée. Utilisez « Mettre à jour » pour synchroniser à la main.'));
      void queryClient.invalidateQueries({ queryKey: info.statusKey });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : tr('Réglage impossible')),
  });

  const syncRunning = job.data?.status === 'QUEUED' || job.data?.status === 'RUNNING' || sync.isPending;

  return (
    <section aria-labelledby={`directories-title-${provider}`} className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="relative overflow-hidden bg-[linear-gradient(to_bottom_left,rgba(79,57,246,0.16),#ffffff_55%)] px-6 pb-5 pt-6 dark:bg-[linear-gradient(to_bottom_left,rgba(79,57,246,0.24),#0f172a_60%)]">
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white dark:bg-slate-900 text-[#4F39F6] shadow-sm ring-1 ring-slate-200 dark:text-[#a5a0ff] dark:ring-slate-700"><Cloud size={22} aria-hidden /></span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#4F39F6] dark:text-[#a5a0ff]">{t(info.eyebrow)}</p>
              <h2 id={`directories-title-${provider}`} className="mt-0.5 text-base font-bold text-slate-900 dark:text-slate-100">{provider === 'google' ? t('Annuaires Google Workspace connectés') : t('Annuaires connectés')}</h2>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{t('Choisissez les collaborateurs à importer. Ensuite, Humely tient leur fiche à jour tout seul : nom, adresse et départs.')}</p>
            </div>
          </div>
          {canManage && (
            <button type="button" onClick={() => setConnectOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800">
              <Plus size={16} aria-hidden />{t('Ajouter un annuaire')}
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
        {isLoading && <div role="status" className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">{t('Chargement…')}</span></div>}
        {isError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{t('Impossible de charger les annuaires.')} <button type="button" onClick={() => void refetch()} className="font-semibold underline">{t('Réessayer')}</button></p>}
        {status?.configured === false && (
          <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />{provider === 'google' ? t('Le serveur n’est pas encore relié à Google Workspace.') : t('Le serveur n’est pas encore relié à Microsoft Entra.')} {t('Cliquez sur « Ajouter un annuaire » pour voir comment le configurer.')}</p>
        )}

        {status && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            {/* Fixed column widths: long identifiers wrap inside their cell instead of pushing the actions out of view. */}
            <table className="w-full text-left text-sm max-md:block md:min-w-[600px] md:table-fixed">
              <colgroup className="max-md:hidden"><col className="w-[31%]" /><col className="w-[20%]" /><col className="w-[29%]" /><col className="w-[20%]" /></colgroup>
              <thead className="max-md:hidden bg-slate-50 dark:bg-slate-800 text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">{t('Annuaire')}</th>
                  <th scope="col" className="px-4 py-3 font-semibold">{t('Statut')}</th>
                  <th scope="col" className="px-4 py-3 font-semibold">{t('Synchronisation')}</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">{t('Actions')}</th>
                </tr>
              </thead>
              {/* Below the tablet width a row reads as a stacked card (one block per cell), so every action stays in view on a phone. */}
              <tbody className="max-md:block divide-y divide-slate-100 dark:divide-slate-800">
                {connections.length === 0 && (
                  <tr className="max-md:block"><td colSpan={4} className="max-md:block px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t('Aucun annuaire {provider} connecté.', { provider: info.label })} {canManage ? t('Ajoutez {provider} pour importer vos collaborateurs.', { provider: info.label }) : t('Un administrateur doit le connecter.')}</td></tr>
                )}
                {connections.map((connection) => {
                  const running = syncRunning && syncJobId !== null && connection.syncStatus === 'RUNNING';
                  const failed = connection.lastSyncStatus === 'FAILED';
                  const reauth = connection.authStatus === 'REAUTH_REQUIRED';
                  const name = connection.tenantName ?? t(info.fallbackName);
                  return (
                    <tr key={connection.id} className="align-middle max-md:block max-md:py-2 [&>td]:max-md:block [&>td]:max-md:py-2">
                      <td className="px-4 py-4">
                        <p className="font-semibold text-slate-900 [overflow-wrap:anywhere] dark:text-slate-100">{name}</p>
                        <p className="font-mono text-[11px] text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">{connection.tenantId}</p>
                        {connection.authorizedEmail && <p className="mt-0.5 text-[11px] text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">{t('Autorisé par {email}', { email: connection.authorizedEmail })}</p>}
                      </td>
                      <td className="px-4 py-4">
                        {reauth ? <StatusBadge label={t('Reconnexion requise')} tone="error" /> : running || connection.syncStatus === 'RUNNING' ? <StatusBadge label={t('Synchronisation…')} tone="busy" /> : failed ? <StatusBadge label={t('Erreur')} tone="error" /> : <StatusBadge label={t('Connecté')} tone="ok" />}
                        {reauth ? <p className="mt-1 text-xs text-rose-700">{message('REAUTH_REQUIRED')}</p> : failed && connection.lastSyncErrorCode && <p className="mt-1 text-xs text-rose-700">{message(connection.lastSyncErrorCode)}</p>}
                        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400"><span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{connection.importedCount}</span> {t('{count, plural, one {collaborateur importé} other {collaborateurs importés}}', { count: connection.importedCount })}</p>
                      </td>
                      <td className="px-4 py-4 text-slate-700 dark:text-slate-300">
                        <p>{t('Dernière : {date}', { date: connection.lastSyncAt ? formatDate(connection.lastSyncAt) : t('jamais') })}</p>
                        <div className="mt-2 flex items-center gap-2">
                          {/* An explicit on/off switch: turning the automatic sync off is a decision of its own, not a cadence. */}
                          <button
                            type="button"
                            role="switch"
                            aria-checked={connection.autoSyncEnabled}
                            aria-label={t('Synchronisation automatique de {name}', { name })}
                            disabled={!canManage || autoSync.isPending}
                            onClick={() => autoSync.mutate({ connectionId: connection.id, enabled: !connection.autoSyncEnabled })}
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-60 ${connection.autoSyncEnabled ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-700'}`}
                          >
                            <span aria-hidden className={`inline-block h-4 w-4 rounded-full bg-white shadow transition ${connection.autoSyncEnabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
                          </button>
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Synchronisation automatique')}</span>
                        </div>
                        {connection.autoSyncEnabled ? (
                          <>
                            <select
                              value={connection.autoSyncIntervalHours}
                              disabled={!canManage || autoSync.isPending}
                              onChange={(e) => autoSync.mutate({ connectionId: connection.id, enabled: true, intervalHours: Number(e.target.value) })}
                              aria-label={t('Fréquence de la synchronisation automatique de {name}', { name })}
                              className="mt-1.5 h-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-none focus:border-violet-300 disabled:opacity-60"
                            >
                              {AUTO_SYNC_OPTIONS.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
                            </select>
                            {!reauth && connection.nextAutoSyncAt && connection.importedCount > 0 && (
                              <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">{t('Prochaine : {date}', { date: new Date(connection.nextAutoSyncAt) <= new Date() ? t('dans quelques minutes') : formatDate(connection.nextAutoSyncAt) })}</p>
                            )}
                          </>
                        ) : (
                          <p className="mt-1 max-w-[16rem] text-[11px] text-amber-700 dark:text-amber-300">{t('Désactivée : les arrivées, changements et départs ne sont repris que lorsque vous cliquez sur « Mettre à jour ».')}</p>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        {/* One action per line: the table stays within the card instead of pushing its last column out of view. */}
                        <div className="flex flex-col items-stretch gap-2 max-md:flex-row max-md:flex-wrap [&>button]:justify-center">
                          {reauth ? (
                            <button type="button" disabled={!canManage} onClick={() => setReconnect({ domain: connection.domain ?? connection.tenantName ?? '', key: Date.now() })} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"><KeyRound size={14} aria-hidden />{t('Reconnecter')}</button>
                          ) : (
                            <button type="button" disabled={!canManage} onClick={() => setPickerFor(connection.id)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"><UserPlus size={14} aria-hidden />{t('Choisir les collaborateurs')}</button>
                          )}
                          <button type="button" disabled={!canManage || syncRunning || reauth} onClick={() => sync.mutate(connection.id)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-violet-200 hover:text-violet-700 disabled:opacity-50">
                            {running ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <RefreshCw size={14} aria-hidden />}{t('Mettre à jour')}
                          </button>
                          <button type="button" disabled={!canManage || disconnect.isPending} onClick={() => { if (window.confirm(`${t('Déconnecter {name} ?', { name })}\n\n${t('Les collaborateurs déjà importés resteront dans Humely. La mise à jour sera arrêtée.')}${provider === 'google' ? ` ${t('L’autorisation donnée à Humely sera retirée chez Google.')}` : ''}`)) disconnect.mutate(connection.id); }} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Unplug size={14} aria-hidden />{t('Déconnecter')}</button>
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
            {job.data.status === 'FAILED' ? <p className="text-rose-700">{message(job.data.errorCode)}</p>
              : job.data.status === 'COMPLETED' ? <p className="font-semibold text-emerald-800">{t('Mise à jour terminée : {summary}', { summary: jobSummary(job.data) })}</p>
              : <p className="text-slate-600 dark:text-slate-400">{t('Mise à jour en cours… Vous pouvez quitter cette page.')}</p>}
          </div>
        )}

        {!canManage && <p className="text-xs text-slate-500 dark:text-slate-400">{t('Seuls les administrateurs peuvent connecter un annuaire ou importer des collaborateurs.')}</p>}
      </div>

      <DirectorySyncDialog key={`add-${provider}`} open={connectOpen} onClose={() => setConnectOpen(false)} initialProvider={provider} />
      {reconnect && <DirectorySyncDialog key={`renew-${reconnect.key}`} open onClose={() => setReconnect(null)} initialProvider={provider} initialDomain={reconnect.domain} />}
      <DirectorySelectionDialog open={pickerFor !== null} onClose={() => setPickerFor(null)} connections={connections.map((c) => ({ ...c, provider }))} initialConnectionId={pickerFor} />
    </section>
  );
}
