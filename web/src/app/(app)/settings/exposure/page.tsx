"use client";

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, DatabaseZap, ShieldCheck, Trash2 } from 'lucide-react';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useLocale, useT } from '../../../../lib/i18n';
import type { ExposureOverview } from '../../../../lib/risk';
import { ExposureConsent } from '../../../../components/risk/ExposureConsent';
import { useExposureSettings } from '../../../../components/risk/use-exposure-settings';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { useState } from 'react';

/**
 * Organisation setting: data-breach monitoring. OFF by default. Turning it on sends every active employee's e-mail address to a third-party
 * provider, so it goes through the same explicit, recorded consent as on the Risk page; turning it off deletes every stored result.
 */
export default function ExposureSettingsPage() {
  const t = useT();
  const locale = useLocale();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const { data, isLoading, isError, refetch } = useQuery<ExposureOverview>({ queryKey: ['exposure', 'overview'], queryFn: () => apiFetch('/exposure/overview') });
  const settings = useExposureSettings();
  const [confirmOff, setConfirmOff] = useState(false);
  const progress = data?.progress;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Fuites de données')}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{t('Activez ou désactivez la détection des collaborateurs dont l’adresse e-mail apparaît dans une fuite de données publique. C’est désactivé par défaut : rien n’est transmis tant que vous ne l’activez pas.')}</p>
      </div>

      {isLoading && <div role="status" aria-label={t('Chargement')} className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}
      {isError && <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">{t('Impossible de charger ce réglage.')} <button type="button" onClick={() => void refetch()} className="font-semibold underline">{t('Réessayer')}</button></p>}

      {data && (
        <section aria-label={t('État de la détection')} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-start gap-3">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${data.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}><DatabaseZap size={19} aria-hidden /></span>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{data.enabled ? t('Détection des fuites de données : activée') : t('Détection des fuites de données : désactivée')}</p>
              <p className="mt-0.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
                {data.enabled
                  ? [
                    data.acknowledgedAt
                      ? t('Activée par {who} le {date}.', { who: data.acknowledgedBy ?? t('un administrateur'), date: new Date(data.acknowledgedAt).toLocaleDateString(locale) })
                      : t('Activée par {who}.', { who: data.acknowledgedBy ?? t('un administrateur') }),
                    progress && `${t('{count, plural, one {# collaborateur analysé} other {# collaborateurs analysés}} sur {eligible}', { count: progress.checked, eligible: progress.eligible })}${progress.pending > 0 ? ` ${t('(analyse en cours)')}` : ''}.`,
                  ].filter(Boolean).join(' ')
                  : t('Aucune adresse n’est transmise à un prestataire.')}
              </p>
            </div>
          </div>
          {data.enabled && (
            <div className="flex flex-wrap gap-2">
              <Link href="/risk/exposure" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400">{t('Voir les résultats')}<ArrowRight size={12} aria-hidden /></Link>
              {canManage && <button type="button" disabled={settings.isPending} onClick={() => setConfirmOff(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 text-xs font-semibold text-rose-600 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-300 disabled:opacity-50"><Trash2 size={13} aria-hidden />{t('Désactiver et supprimer les résultats')}</button>}
            </div>
          )}
        </section>
      )}

      {data && !data.enabled && <ExposureConsent canManage={canManage} onEnable={() => settings.mutate(true)} pending={settings.isPending} />}

      <p className="flex items-start gap-2 rounded-2xl bg-slate-50 dark:bg-slate-800 p-4 text-xs leading-5 text-slate-600 dark:text-slate-400"><ShieldCheck size={14} aria-hidden className="mt-0.5 shrink-0 text-emerald-600" />{t('Ces résultats n’entrent pas dans le score de risque humain. Ils sont supprimés à la désactivation, à l’effacement d’un collaborateur et avec l’organisation. Seules les personnes autorisées à voir les scores individuels peuvent lire la liste nominative.')}</p>
      <ConfirmDialog
        open={confirmOff}
        onClose={() => setConfirmOff(false)}
        onConfirm={() => { setConfirmOff(false); settings.mutate(false); }}
        title={t('Désactiver la détection des fuites ?')}
        consequences={[t('Tous les résultats stockés sont supprimés.'), t('Plus aucune adresse e-mail n’est transmise au service de détection.'), t('Vous pourrez réactiver la détection plus tard (un nouvel accord sera demandé).')]}
        confirmLabel={t('Désactiver et supprimer')}
        pending={settings.isPending}
      />
    </div>
  );
}
