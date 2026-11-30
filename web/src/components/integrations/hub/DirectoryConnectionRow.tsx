'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { ChevronDown, KeyRound, Loader2, RefreshCw, Unplug, UserPlus } from 'lucide-react';
import { currentLocale, tx, useT } from '../../../lib/i18n';
import { directoryState, type DirectoryConnectionData } from '../../../lib/integrations-status';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { jobSummary } from '../useMicrosoftJob';
import { directoryMessage } from '../directory-providers';
import { IntegrationStatus } from './IntegrationStatus';
import type { DirectoryProviderState } from './use-directory-provider';
import { dangerTextButton, primaryButton, quietButton, textButton } from './ui';

/** The cadences the API accepts for the automatic sync (shared by Microsoft and Google). Switching it off is a separate decision. */
const AUTO_SYNC_OPTIONS = [
  { value: 1, label: tx('Toutes les heures') },
  { value: 6, label: tx('Toutes les 6 heures') },
  { value: 24, label: tx('Une fois par jour') },
] as const;

const formatDate = (iso: string) => new Date(iso).toLocaleString(currentLocale(), { dateStyle: 'short', timeStyle: 'short' });

/**
 * One connected directory. What matters is on the surface — its name, its state in a sentence, who is imported and when it last ran — and the two
 * things one does most: choose the people to import and update now. The rest (automatic sync, disconnecting) opens under « Réglages ».
 */
export function DirectoryConnectionRow({ state, connection, onChoose, onReconnect }: { state: DirectoryProviderState; connection: DirectoryConnectionData; onChoose: () => void; onReconnect: () => void }) {
  const t = useT();
  const settingsId = useId();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { info, provider, canManage } = state;
  const name = connection.tenantName ?? t(info.fallbackName);
  const syncing = state.isSyncing(connection.id);
  const status = directoryState(connection, syncing);
  const lastJob = state.lastJob?.connectionId === connection.id ? state.lastJob.job : null;

  // What the status means, in one sentence, only when there is something to say.
  const detail = status.key === 'reauth' ? directoryMessage(provider, 'REAUTH_REQUIRED')
    : status.key === 'failed' ? directoryMessage(provider, connection.lastSyncErrorCode)
    : status.key === 'to-finish' ? t('Seules les personnes que vous choisissez entrent dans Humely.')
    : status.key === 'running' ? t('Vous pouvez quitter cette page : la synchronisation continue.')
    : connection.lastSyncAt ? t('Dernière synchronisation : {date}', { date: formatDate(connection.lastSyncAt) }) : null;

  const importedLabel = t('{count, plural, one {# collaborateur importé} other {# collaborateurs importés}}', { count: connection.importedCount });
  const cadence = AUTO_SYNC_OPTIONS.find((option) => option.value === connection.autoSyncIntervalHours);
  const reauth = status.key === 'reauth';

  return (
    <li id={`dir-${connection.id}`} className="scroll-mt-28 px-5 py-5 sm:pl-[4.75rem]">
      <div className="grid gap-x-8 gap-y-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="min-w-0">
          <h4 className="text-[15px] font-semibold text-slate-950 [overflow-wrap:anywhere] dark:text-slate-100">{name}</h4>
          <p className="mt-0.5 font-mono text-xs text-slate-600 [overflow-wrap:anywhere] dark:text-slate-400">{connection.tenantId}</p>
          {connection.authorizedEmail && <p className="mt-0.5 text-xs text-slate-600 [overflow-wrap:anywhere] dark:text-slate-400">{t('Autorisé par {email}', { email: connection.authorizedEmail })}</p>}
        </div>
        <div className="min-w-0">
          <IntegrationStatus tone={status.tone} label={status.label} />
          {detail && <p className={`mt-0.5 max-w-sm text-[13px] leading-5 ${status.tone === 'error' || status.tone === 'attention' ? 'text-slate-800 dark:text-slate-200' : 'text-slate-600 dark:text-slate-400'}`}>{detail}</p>}
        </div>
      </div>

      <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">
        {connection.importedCount > 0
          ? <Link href="/employees" className="font-semibold text-slate-950 underline-offset-2 hover:underline dark:text-slate-100">{importedLabel}</Link>
          : <span className="font-semibold text-slate-950 dark:text-slate-100">{importedLabel}</span>}
        <span aria-hidden className="mx-2 text-slate-300 dark:text-slate-600">·</span>
        {connection.autoSyncEnabled
          ? <span>{t('Synchronisation automatique : {cadence}', { cadence: (cadence ? t(cadence.label) : `${connection.autoSyncIntervalHours} h`).toLocaleLowerCase(currentLocale()) })}{!reauth && connection.nextAutoSyncAt && connection.importedCount > 0 ? ` · ${t('prochaine : {date}', { date: new Date(connection.nextAutoSyncAt) <= new Date() ? t('dans quelques minutes') : formatDate(connection.nextAutoSyncAt) })}` : ''}</span>
          : <span className="font-medium text-amber-800 dark:text-amber-300">{t('Synchronisation automatique désactivée')}</span>}
      </p>

      {lastJob && (
        <p role="status" className={`mt-3 text-sm ${lastJob.status === 'FAILED' ? 'font-medium text-rose-700 dark:text-rose-300' : 'text-slate-700 dark:text-slate-300'}`}>
          {lastJob.status === 'FAILED' ? directoryMessage(provider, lastJob.errorCode)
            : lastJob.status === 'COMPLETED' ? t('Synchronisation terminée : {summary}', { summary: jobSummary(lastJob) })
            : t('Synchronisation en cours…')}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {reauth ? (
          <button type="button" disabled={!canManage} onClick={onReconnect} className={primaryButton}><KeyRound size={16} aria-hidden />{t('Reconnecter {name}', { name: info.label })}</button>
        ) : (
          <button type="button" disabled={!canManage} onClick={onChoose} className={status.key === 'to-finish' ? primaryButton : quietButton}><UserPlus size={16} aria-hidden />{connection.importedCount === 0 ? t('Choisir les collaborateurs') : t('Importer d’autres collaborateurs')}</button>
        )}
        <button type="button" disabled={!canManage || syncing || reauth} onClick={() => state.sync.mutate(connection.id)} className={quietButton}>
          {syncing ? <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <RefreshCw size={16} aria-hidden />}{syncing ? t('Synchronisation…') : t('Synchroniser maintenant')}
        </button>
        <button type="button" aria-expanded={open} aria-controls={settingsId} onClick={() => setOpen((value) => !value)} className={`${textButton} sm:ml-auto`}>
          {t('Réglages')}<ChevronDown size={16} aria-hidden className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && (
        <div id={settingsId} className="hub-reveal mt-4 space-y-5 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p id={`${settingsId}-auto`} className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Synchronisation automatique')}</p>
                <p className="mt-0.5 max-w-md text-[13px] leading-5 text-slate-600 dark:text-slate-400">{connection.autoSyncEnabled ? t('Humely reprend les changements et les départs de lui-même, à la fréquence choisie.') : t('Désactivée : les arrivées, changements et départs ne sont repris que lorsque vous cliquez sur « Synchroniser maintenant ».')}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={connection.autoSyncEnabled}
                aria-labelledby={`${settingsId}-auto`}
                disabled={!canManage || state.autoSync.isPending}
                onClick={() => state.autoSync.mutate({ connectionId: connection.id, enabled: !connection.autoSyncEnabled })}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full outline-none transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:opacity-60 dark:focus-visible:ring-offset-slate-900 ${connection.autoSyncEnabled ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-600'}`}
              >
                <span aria-hidden className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${connection.autoSyncEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
            {connection.autoSyncEnabled && (
              <div className="mt-3">
                <label htmlFor={`${settingsId}-freq`} className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Fréquence')}</label>
                <select
                  id={`${settingsId}-freq`}
                  value={connection.autoSyncIntervalHours}
                  disabled={!canManage || state.autoSync.isPending}
                  onChange={(event) => state.autoSync.mutate({ connectionId: connection.id, enabled: true, intervalHours: Number(event.target.value) })}
                  className="mt-1 block h-10 w-full max-w-xs rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {AUTO_SYNC_OPTIONS.map((option) => <option key={option.value} value={option.value}>{t(option.label)}</option>)}
                </select>
              </div>
            )}
          </div>
          <div className="border-t border-slate-200 pt-4 dark:border-slate-700">
            <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Déconnecter cet annuaire')}</p>
            <p className="mt-0.5 max-w-md text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Les collaborateurs déjà importés restent dans Humely. La mise à jour s’arrête.')}</p>
            <button type="button" disabled={!canManage || state.disconnect.isPending} onClick={() => setConfirming(true)} className={`${dangerTextButton} -ml-2 mt-1`}><Unplug size={16} aria-hidden />{t('Déconnecter {name}', { name })}</button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); state.disconnect.mutate(connection.id); }}
        pending={state.disconnect.isPending}
        title={t('Déconnecter {name} ?', { name })}
        consequences={[
          t('Les collaborateurs déjà importés restent dans Humely.'),
          t('Leurs fiches ne seront plus mises à jour : les départs ne seront plus repris.'),
          provider === 'google' ? t('L’autorisation donnée à Humely sera retirée chez Google.') : t('Le consentement donné chez Microsoft n’est pas retiré : supprimez l’application dans Entra pour le révoquer.'),
        ]}
        confirmLabel={t('Déconnecter')}
        tone="warning"
      />
    </li>
  );
}
