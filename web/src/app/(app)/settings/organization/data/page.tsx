"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, CheckCircle2, Download, Info, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { apiFetch, apiFetchKeepSession } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useLocale, useT } from '../../../../../lib/i18n';
import { daysUntil, DELETION_GRACE_DAYS, exportFileName, formatBytes, graceElapsed, summariseExport, type ExportSummary } from '../../../../../lib/privacy-view';
import { useToast } from '../../../../../lib/toast-context';
import { DeletionRequestDialog } from '../../../../../components/privacy/DeletionRequestDialog';
import { Disclosure } from '../../../../../components/privacy/Disclosure';
import { ThresholdDiagram } from '../../../../../components/privacy/ThresholdDiagram';
import { SectionHead } from '../../../../../components/settings/SectionHead';
import { FormPanel } from '../../../../../components/simulations/FormBlocks';
import { focusRing, panel, primaryButton, quietButton } from '../../../../../components/ui/button-styles';

type Organization = { id: string; name: string; country: string };
type DeletionStatus = { requestedAt: string; requestedBy: string | null; scheduledDeletionAt: string } | null;
type ExportDone = { summary: ExportSummary | null; fileName: string; size: number; at: Date };

const link = `inline-flex items-center gap-1 rounded text-sm font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300 ${focusRing}`;
const rowPad = 'px-5 py-6 sm:px-6';
const title = 'text-[15px] font-semibold text-slate-950 dark:text-slate-100';

/**
 * Configuration › Données & confidentialité › Données & droits: what the organisation decides about its people's data. The threshold that protects collective figures (set in Risque humain, read here),
 * the rights of a person (all exercised from their file), the French-law resources, the complete export (portability) and the request to delete the organisation. The backend enforces every rule:
 * export = settings + employee-export permissions on the whole organisation, audited; deletion = an owner, the organisation's name and the account's password, then 30 days before the Humely team may act.
 */
export default function OrganizationDataPage() {
  const t = useT();
  const locale = useLocale();
  const { hasPermission, user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const canExport = hasPermission('employees.export');
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: organization } = useQuery<Organization>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me') });
  const { data: deletion } = useQuery<DeletionStatus>({ queryKey: ['organization', 'deletion-request'], queryFn: () => apiFetch('/organizations/me/deletion-request') });
  const privacy = useQuery<{ minGroupSize: number }>({ queryKey: ['privacy-settings'], queryFn: () => apiFetch('/settings/privacy'), enabled: hasPermission('organization.settings.manage'), retry: false });
  const [exportDone, setExportDone] = useState<ExportDone | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [deletionError, setDeletionError] = useState<string | null>(null);

  const exportAll = useMutation({
    mutationFn: () => apiFetch<unknown>('/organizations/me/export'),
    onMutate: () => { setExportError(null); },
    onSuccess: (data) => {
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const fileName = exportFileName(organization?.name, new Date());
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportDone({ summary: summariseExport(data), fileName, size: blob.size, at: new Date() });
    },
    onError: (cause) => { setExportDone(null); setExportError(cause instanceof Error ? cause.message : t('Export impossible')); },
  });

  const requestDeletion = useMutation({
    // A wrong password is answered 401 by the API: it is shown in the dialog, it must not end the session.
    mutationFn: (body: { confirmName: string; password: string }) => apiFetchKeepSession('/organizations/me/deletion-request', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => { setAsking(false); setDeletionError(null); void queryClient.invalidateQueries({ queryKey: ['organization', 'deletion-request'] }); toast.success(t('Suppression demandée. Les administrateurs ont été prévenus.')); },
    onError: (cause) => setDeletionError(cause instanceof Error ? cause.message : t('Demande impossible')),
  });
  const cancelDeletion = useMutation({
    mutationFn: () => apiFetch('/organizations/me/deletion-request', { method: 'DELETE' }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['organization', 'deletion-request'] }); toast.success(t('Demande de suppression annulée.')); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Annulation impossible')),
  });

  const fmt = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const counts = exportDone?.summary;
  const contents: Array<{ key: string; name: string; fields: string; count?: number }> = [
    { key: 'organization', name: t('Organisation'), fields: t('nom, identifiant, date de création') },
    { key: 'members', name: t('Membres'), fields: t('nom, e-mail, rôle, statut'), count: counts?.members },
    { key: 'employees', name: t('Employés'), fields: t('nom, e-mail, statut'), count: counts?.employees },
    { key: 'groups', name: t('Groupes'), fields: t('noms'), count: counts?.groups },
    { key: 'campaigns', name: t('Campagnes'), fields: t('nom, statut, dates'), count: counts?.campaigns },
    { key: 'training', name: t('Formations assignées'), fields: t('statut, dates'), count: counts?.trainingAssignments },
  ];
  const now = new Date();

  return (
    <div className="space-y-10">
      <section id="data-rules" aria-labelledby="data-rules-title" className="scroll-mt-28">
        <SectionHead id="data-rules-title" title={t('Règles de confidentialité')} description={t('Ce qui protège les personnes quand les résultats sont regroupés.')} />
        <FormPanel>
          <div className={rowPad}>
            <h3 className={title}>{t('Seuil de confidentialité')}</h3>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Taille minimale d’un groupe dont les résultats sont affichés : en dessous, les chiffres collectifs sont masqués.')}</p>
            <p className="mt-4"><span className="block text-xs font-medium text-slate-600 dark:text-slate-400">{t('Actuellement')}</span><span className="text-2xl font-semibold tabular-nums text-slate-950 dark:text-slate-100">{privacy.data ? t('{count, plural, one {# personne} other {# personnes}}', { count: privacy.data.minGroupSize }) : '—'}</span></p>
            {privacy.data && <div className="mt-6"><ThresholdDiagram min={privacy.data.minGroupSize} /></div>}
            <p className="mt-6 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Ce seuil s’applique aux rapports, au risque humain et à la Cyber League, côté serveur.')} <Link href="/settings/organization/human-risk#hr-threshold" className={link}>{t('Modifier le seuil')}<ArrowRight size={13} aria-hidden /></Link></p>
          </div>
        </FormPanel>
      </section>

      <section id="data-rights" aria-labelledby="data-rights-title" className="scroll-mt-28">
        <SectionHead id="data-rights-title" title={t('Droits des collaborateurs')} description={t('Chaque personne peut demander à accéder à ses données ou à les faire effacer. Tout se fait depuis sa fiche.')} />
        <FormPanel>
          <div className={rowPad}>
            <dl className="grid gap-x-8 gap-y-6 md:grid-cols-3">
              <div><dt className={title}>{t('Droit d’accès')}</dt><dd className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{t('La fiche d’une personne rassemble les informations que Humely détient sur elle.')}</dd></div>
              <div><dt className={title}>{t('Export de ses données')}</dt><dd className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{t('« Exporter les données » depuis sa fiche remet ses données personnelles dans un fichier.')}</dd></div>
              <div><dt className={title}>{t('Effacement')}</dt><dd className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{t('« Effacer les données personnelles » depuis sa fiche, après confirmation. Action irréversible.')}</dd></div>
            </dl>
            <p className="mt-5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Ces actions suivent vos permissions : exporter les données des employés, supprimer des employés.')}</p>
            <div className="mt-3">
              <Disclosure label={t('Ce que l’effacement supprime et conserve')}>
                <ul className="max-w-2xl list-disc space-y-1.5 pl-5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">
                  <li>{t('Le nom et l’adresse e-mail sont anonymisés ; la photo, les groupes, l’historique et les points de la Cyber League sont supprimés.')}</li>
                  <li>{t('Ses liens personnels (formations, Mon espace, Cyber League) cessent de fonctionner.')}</li>
                  <li>{t('Les statistiques agrégées des campagnes déjà envoyées sont conservées, sans nom.')}</li>
                </ul>
              </Disclosure>
            </div>
            <p className="mt-5"><Link href="/employees" className={link}>{t('Ouvrir la liste des employés')}<ArrowRight size={13} aria-hidden /></Link></p>
          </div>
        </FormPanel>
      </section>

      {organization?.country === 'FR' && (
        <section id="data-compliance" aria-labelledby="data-compliance-title" className="scroll-mt-28">
          <SectionHead id="data-compliance-title" title={t('Conformité France')} description={t('Des ressources pour préparer l’information des salariés et du CSE au sujet de la Cyber League.')} />
          <FormPanel>
            <div className={rowPad}>
              <ul className="grid gap-x-8 gap-y-4 md:grid-cols-2">
                <li><p className={title}>{t('Note d’information des salariés')}</p><p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Un modèle à adapter pour informer les collaborateurs de ce que mesure la Cyber League.')}</p></li>
                <li><p className={title}>{t('Note pour le CSE')}</p><p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Un modèle à adapter pour informer et consulter les représentants du personnel.')}</p></li>
              </ul>
              <p className="mt-5 flex items-start gap-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400"><Info size={14} aria-hidden className="mt-0.5 shrink-0" />{t('Ces modèles sont des points de départ : ils ne garantissent pas la conformité et doivent être adaptés à votre situation.')}</p>
              <p className="mt-4"><Link href="/gamification/conformite#compliance-notices" className={link}>{t('Ouvrir les modèles de notes')}<ArrowRight size={13} aria-hidden /></Link></p>
            </div>
          </FormPanel>
        </section>
      )}

      <section id="data-export" aria-labelledby="data-export-title" className="scroll-mt-28">
        <SectionHead id="data-export-title" title={t('Exporter toutes les données')} description={t('La portabilité : l’ensemble des données de l’organisation, dans un seul fichier.')} />
        <FormPanel>
          <div className={rowPad}>
            <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,15rem)]">
              <div>
                <h3 className={title}>{t('Ce que contient le fichier')}</h3>
                <ul className="mt-3 divide-y divide-slate-100 text-sm dark:divide-slate-800">
                  {contents.map((c) => (
                    <li key={c.key} className="flex items-baseline justify-between gap-4 py-2">
                      <span><span className="font-semibold text-slate-900 dark:text-slate-100">{c.name}</span> <span className="text-slate-600 dark:text-slate-400">· {c.fields}</span></span>
                      {c.count !== undefined && <span className="hub-reveal shrink-0 font-semibold tabular-nums text-slate-950 dark:text-slate-100">{c.count}</span>}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Non inclus : le détail des événements de campagne (clics, saisies, lectures) et les indicateurs calculés.')}</p>
              </div>
              <dl className="space-y-4 text-[13px] leading-5">
                <div><dt className="font-semibold text-slate-900 dark:text-slate-100">{t('Format')}</dt><dd className="text-slate-600 dark:text-slate-400">{t('JSON, lisible par un humain comme par une machine.')}</dd></div>
                <div><dt className="font-semibold text-slate-900 dark:text-slate-100">{t('À conserver en lieu sûr')}</dt><dd className="text-slate-600 dark:text-slate-400">{t('Le fichier contient des données personnelles.')}</dd></div>
                <div><dt className="font-semibold text-slate-900 dark:text-slate-100">{t('Journal d’audit')}</dt><dd className="text-slate-600 dark:text-slate-400">{t('Chaque export y est inscrit.')}</dd></div>
              </dl>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-slate-100 pt-6 dark:border-slate-800">
              <button type="button" onClick={() => exportAll.mutate()} disabled={!canExport || exportAll.isPending} aria-describedby="data-export-state" className={primaryButton}>
                <Download size={16} aria-hidden />{exportAll.isPending ? t('Préparation de l’export…') : t('Exporter toutes les données (JSON)')}
              </button>
              {!canExport && <p className="text-[13px] font-medium text-amber-800 dark:text-amber-300">{t('Nécessite aussi la permission « Exporter les données employés ».')}</p>}
            </div>
            <div id="data-export-state" aria-live="polite" className="mt-4">
              {exportError && <p role="alert" className="flex items-start gap-2 text-sm font-medium text-rose-700 dark:text-rose-300"><AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />{t('L’export n’a pas pu être produit : {message}', { message: exportError })}</p>}
              {exportDone && (
                <p role="status" className="hub-reveal flex items-start gap-2 text-sm leading-6 text-emerald-900 dark:text-emerald-200">
                  <CheckCircle2 size={16} aria-hidden className="mt-1 shrink-0" />
                  <span>{t('Export téléchargé : {file} ({size}) à {time}. Il est inscrit au journal d’audit.', { file: exportDone.fileName, size: formatBytes(exportDone.size), time: exportDone.at.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })}</span>
                </p>
              )}
            </div>
          </div>
        </FormPanel>
      </section>

      <section id="data-danger" aria-labelledby="data-danger-title" className="scroll-mt-28">
        <SectionHead id="data-danger-title" title={t('Zone de danger')} description={t('Supprimer l’organisation et toutes ses données : le droit à l’effacement, à l’échelle de l’organisation.')} />
        <div className={`${panel} border-rose-200 dark:border-rose-500/30 ${rowPad}`}>
          {deletion ? (
            <div role="status">
              <h3 className={title}>{t('Suppression demandée')}</h3>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-700 dark:text-slate-300">{t('Demandée le {requested}{who}. Sans annulation, l’organisation et toutes ses données seront supprimées automatiquement dans la nuit qui suit le {date}.', { requested: fmt(deletion.requestedAt), who: deletion.requestedBy ? ` ${t('par {who}', { who: deletion.requestedBy })}` : '', date: fmt(deletion.scheduledDeletionAt) })}</p>
              <div className="mt-5 max-w-xl">
                <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><div className="h-full rounded-full bg-rose-500" style={{ width: `${Math.round(graceElapsed(deletion.requestedAt, deletion.scheduledDeletionAt, now) * 100)}%` }} /></div>
                <p className="mt-2 text-[13px] font-semibold text-slate-900 dark:text-slate-100">{t('{count, plural, one {Il reste # jour pour annuler} other {Il reste # jours pour annuler}}', { count: daysUntil(deletion.scheduledDeletionAt, now) })} <span className="font-normal text-slate-600 dark:text-slate-400">· {t('sur {count} jours', { count: DELETION_GRACE_DAYS })}</span></p>
              </div>
              <p className="mt-4 max-w-2xl text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Tous les administrateurs ont été prévenus, et le seront de nouveau 7 jours puis 1 jour avant. Pensez à exporter les données avant cette date.')}</p>
              {isOwner
                ? <button type="button" onClick={() => cancelDeletion.mutate()} disabled={cancelDeletion.isPending} className={`${quietButton} mt-5`}>{cancelDeletion.isPending ? t('Annulation…') : t('Annuler la demande')}</button>
                : <p className="mt-4 text-[13px] text-slate-700 dark:text-slate-300">{t('Seul un propriétaire de l’organisation peut annuler cette demande.')}</p>}
            </div>
          ) : (
            <div>
              <h3 className={title}>{t('Supprimer l’organisation')}</h3>
              <ol className="mt-4 grid gap-x-8 gap-y-4 text-[13px] leading-5 md:grid-cols-3">
                <li><span className="block font-semibold text-slate-900 dark:text-slate-100">{t('1 · La demande')}</span><span className="text-slate-600 dark:text-slate-400">{t('Un propriétaire la fait. Rien n’est supprimé et tous les administrateurs sont prévenus.')}</span></li>
                <li><span className="block font-semibold text-slate-900 dark:text-slate-100">{t('2 · {count} jours pour annuler', { count: DELETION_GRACE_DAYS })}</span><span className="text-slate-600 dark:text-slate-400">{t('Un propriétaire peut annuler la demande à tout moment.')}</span></li>
                <li><span className="block font-semibold text-slate-900 dark:text-slate-100">{t('3 · La suppression définitive')}</span><span className="text-slate-600 dark:text-slate-400">{t('Automatique, sans validation de personne : l’organisation et toutes ses données (employés, campagnes, résultats, formations, réglages) sont supprimées. Irréversible.')}</span></li>
              </ol>
              {isOwner ? (
                <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
                  <button type="button" onClick={() => { setDeletionError(null); setAsking(true); }} className={`${quietButton} border-rose-300 text-rose-800 hover:bg-rose-50 dark:border-rose-500/50 dark:text-rose-200 dark:hover:bg-rose-500/10`}><Trash2 size={16} aria-hidden />{t('Demander la suppression de l’organisation…')}</button>
                  <p className="text-[13px] text-slate-600 dark:text-slate-400">{t('Vous pourrez exporter les données avant de confirmer.')}</p>
                </div>
              ) : <p className="mt-5 text-sm text-slate-700 dark:text-slate-300">{t('Seul un propriétaire de l’organisation peut en demander la suppression.')}</p>}
            </div>
          )}
        </div>
      </section>

      {organization && asking && (
        <DeletionRequestDialog
          open={asking}
          onClose={() => setAsking(false)}
          organizationName={organization.name}
          onExport={() => exportAll.mutate()}
          exporting={exportAll.isPending}
          exported={Boolean(exportDone)}
          onSubmit={(confirmName, password) => requestDeletion.mutate({ confirmName, password })}
          pending={requestDeletion.isPending}
          error={deletionError}
        />
      )}
    </div>
  );
}
