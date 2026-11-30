"use client";

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useLocale, useT } from '../../../../lib/i18n';
import { exposureProgressView } from '../../../../lib/privacy-view';
import type { ExposureOverview } from '../../../../lib/risk';
import { FactColumns } from '../../../../components/privacy/FactColumns';
import { SegmentedProgress } from '../../../../components/privacy/SegmentedProgress';
import { useExposureSettings } from '../../../../components/risk/use-exposure-settings';
import { SectionHead } from '../../../../components/settings/SectionHead';
import { FormPanel } from '../../../../components/simulations/FormBlocks';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { focusRing, primaryButton, quietButton } from '../../../../components/ui/button-styles';

const rowPad = 'px-5 py-6 sm:px-6';
const link = `inline-flex items-center gap-1 rounded text-sm font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300 ${focusRing}`;

/**
 * Configuration › Données & confidentialité › Fuites de données: the detection of employees whose e-mail address appears in a public data breach. OFF by default. Turning it on sends every active
 * employee's address to a third-party provider, so it goes through the same explicit, recorded acknowledgement as on the Risk page; turning it off deletes every stored result. The state shown is
 * what the API reports — who turned it on, when, how many people were analysed — never an estimate.
 */
export default function ExposureSettingsPage() {
  const t = useT();
  const locale = useLocale();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const { data, isLoading, isError, refetch } = useQuery<ExposureOverview>({ queryKey: ['exposure', 'overview'], queryFn: () => apiFetch('/exposure/overview') });
  const settings = useExposureSettings();
  const [confirmOff, setConfirmOff] = useState(false);
  const [ack, setAck] = useState(false);
  const progress = data?.progress ?? null;
  const view = exposureProgressView(progress);
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const who = data?.acknowledgedBy ?? t('un administrateur');

  return (
    <div className="space-y-10">
      {isLoading && <div role="status" className="h-48 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">{t('Chargement')}</span></div>}
      {isError && <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">{t('Impossible de charger ce réglage.')} <button type="button" onClick={() => void refetch()} className={`rounded font-semibold underline ${focusRing}`}>{t('Réessayer')}</button></p>}

      {data && (
        <section id="exposure-state" aria-labelledby="exposure-state-title" className="scroll-mt-28">
          <SectionHead id="exposure-state-title" title={t('Détection des fuites de données')} description={t('Repérer les collaborateurs dont l’adresse e-mail apparaît dans une fuite de données publique, pour leur demander de renouveler leurs mots de passe et d’activer l’authentification à deux facteurs.')} />
          <FormPanel>
            <div className={rowPad}>
              <p className="flex items-center gap-2.5" aria-live="polite">
                <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${data.enabled ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                <span className="text-lg font-semibold text-slate-950 dark:text-slate-100">{data.enabled ? t('Activée') : t('Désactivée')}</span>
                {data.enabled && view.state === 'running' && <span className="text-sm font-medium text-slate-600 dark:text-slate-400">· {t('analyse en cours')}</span>}
              </p>

              {data.enabled ? (
                <>
                  <dl className="mt-4 grid gap-x-8 gap-y-3 text-[13px] leading-5 sm:grid-cols-3">
                    <div><dt className="text-slate-600 dark:text-slate-400">{t('Activée par')}</dt><dd className="font-semibold text-slate-950 dark:text-slate-100">{who}</dd></div>
                    <div><dt className="text-slate-600 dark:text-slate-400">{t('Le')}</dt><dd className="font-semibold text-slate-950 dark:text-slate-100">{data.acknowledgedAt ? date(data.acknowledgedAt) : '—'}</dd></div>
                    <div><dt className="text-slate-600 dark:text-slate-400">{t('Dernière vérification')}</dt><dd className="font-semibold text-slate-950 dark:text-slate-100">{data.lastCheckedAt ? date(data.lastCheckedAt) : t('Pas encore')}</dd></div>
                  </dl>
                  <div className="mt-6">
                    {progress && view.state !== 'none' ? (
                      <>
                        <p className="mb-2.5 text-sm font-semibold text-slate-950 dark:text-slate-100">
                          {view.state === 'running' ? t('{checked} collaborateurs analysés sur {eligible}', { checked: progress.checked, eligible: progress.eligible }) : t('{count, plural, one {# collaborateur analysé} other {# collaborateurs analysés}} sur {eligible}', { count: progress.checked, eligible: progress.eligible })}
                        </p>
                        <SegmentedProgress progress={progress} />
                        {view.state === 'partial' && <p className="mt-3 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{t('Le service n’a pas pu répondre pour certaines adresses : elles ne sont pas considérées comme sûres, seulement non vérifiées.')}</p>}
                      </>
                    ) : <p className="text-sm text-slate-700 dark:text-slate-300">{t('Aucun collaborateur actif à analyser pour le moment.')}</p>}
                  </div>
                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <Link href="/risk/exposure" className={primaryButton}>{t('Voir les résultats')}<ArrowRight size={16} aria-hidden /></Link>
                    {canManage && <button type="button" disabled={settings.isPending} onClick={() => setConfirmOff(true)} className={`${quietButton} border-rose-200 text-rose-800 hover:bg-rose-50 dark:border-rose-500/40 dark:text-rose-200 dark:hover:bg-rose-500/10`}><Trash2 size={15} aria-hidden />{t('Désactiver et supprimer les résultats')}</button>}
                  </div>
                  <p className="mt-3 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Désactiver supprime tous les résultats stockés et arrête l’envoi des adresses. Vous pourrez réactiver la détection plus tard.')}</p>
                </>
              ) : (
                <>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-700 dark:text-slate-300">{t('Rien n’est transmis tant qu’un administrateur ne l’a pas activée : aucune adresse n’est envoyée à un prestataire.')}</p>
                  <div className="mt-6 border-t border-slate-100 pt-6 dark:border-slate-800">
                    <h3 className="text-[15px] font-semibold text-slate-950 dark:text-slate-100">{t('Avant de l’activer')}</h3>
                    <div className="mt-4">
                      <FactColumns label={t('Ce que fait la détection')} items={[
                        { title: t('Ce qui est transmis'), text: t('L’adresse e-mail de chaque collaborateur actif, envoyée à HackMyIP (qui interroge la base XposedOrNot). L’adresse figure dans la requête : elle peut apparaître dans les journaux du prestataire. Rien d’autre n’est envoyé.') },
                        { title: t('Ce qui est conservé'), text: t('Par personne : le nombre de fuites, un niveau, si un mot de passe en clair est concerné et 20 noms de services au plus. L’adresse n’est pas stockée ici. Renouvelé tous les 30 jours.') },
                        { title: t('Ce qui n’est pas fait'), text: t('Aucun mot de passe n’est vu ni testé. Ces résultats n’entrent pas dans le score de risque humain. Désactiver la fonction supprime tous les résultats.') },
                      ]} />
                    </div>
                  </div>
                  {canManage ? (
                    <div className="mt-6 border-t border-slate-100 pt-6 dark:border-slate-800">
                      <label className="flex max-w-2xl cursor-pointer items-start gap-3 text-sm leading-6 text-slate-800 dark:text-slate-200">
                        <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-1.5 h-4 w-4 shrink-0 accent-violet-600" />
                        <span>{t('Je confirme que l’organisation a informé ses collaborateurs (et consulté ses représentants si nécessaire) et qu’elle accepte que leurs adresses e-mail soient transmises à ce prestataire tiers. Ma confirmation est enregistrée.')}</span>
                      </label>
                      <button type="button" onClick={() => settings.mutate(true)} disabled={!ack || settings.isPending} className={`${primaryButton} mt-5`}>{settings.isPending ? t('Activation…') : t('Activer la détection')}</button>
                    </div>
                  ) : <p className="mt-6 border-t border-slate-100 pt-5 text-[13px] text-slate-600 dark:border-slate-800 dark:text-slate-400">{t('Seul un administrateur de l’organisation peut activer cette fonction.')}</p>}
                </>
              )}
            </div>
          </FormPanel>
        </section>
      )}

      {data && (
        <section id="exposure-privacy" aria-labelledby="exposure-privacy-title" className="scroll-mt-28">
          <SectionHead id="exposure-privacy-title" title={t('Confidentialité des résultats')} description={t('Ce que ces résultats deviennent, et qui peut les lire.')} />
          <FormPanel>
            <div className={rowPad}>
              <FactColumns label={t('Confidentialité des résultats')} items={[
                { title: t('Hors du score'), text: t('Ces résultats n’entrent pas dans le score de risque humain.') },
                { title: t('Supprimés avec les données'), text: t('À la désactivation, à l’effacement d’un collaborateur et avec la suppression de l’organisation.') },
                { title: t('Liste nominative'), text: <>{t('Réservée aux personnes autorisées à voir les scores individuels.')} {data.enabled && <strong className="font-semibold text-slate-800 dark:text-slate-200">{data.individualAccess ? t('Votre rôle le permet.') : t('Votre rôle ne le permet pas.')}</strong>}</> },
              ]} />
              <p className="mt-5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Les règles de protection des résultats et de conservation se règlent dans Risque humain.')} <Link href="/settings/organization/human-risk" className={link}>{t('Ouvrir Risque humain')}<ArrowRight size={13} aria-hidden /></Link></p>
            </div>
          </FormPanel>
        </section>
      )}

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
