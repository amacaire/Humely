"use client";

import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, Download, EyeOff, Scale, Trash2, Users } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';
import { useLocale, useT } from '../../../../../lib/i18n';
import { SettingsPageHeader } from '../../../../../components/settings/SettingsPageHeader';
import { HelpLink } from '../../../../../components/help/HelpLink';

type Organization = { id: string; name: string; country: string };
type DeletionStatus = { requestedAt: string; requestedBy: string | null; scheduledDeletionAt: string } | null;

const card = 'rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6';
const secondaryButton = 'inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-offset-2 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:cursor-not-allowed disabled:opacity-40';
const inputClass = 'h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-400/20';

/**
 * "Données & confidentialité": what a DPO looks for, in one place — the full export (portability), the organisation's deletion
 * (erasure), and where the other data rules live (confidentiality threshold, employees' data rights, French labour-law kit).
 * The backend enforces every rule: export = settings + employee-export permissions on the whole organisation (audited);
 * deletion = OWNER, the organisation's name typed and the account's password.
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

  const exportAll = useMutation({
    mutationFn: () => apiFetch<unknown>('/organizations/me/export'),
    onSuccess: (data) => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `export-${(organization?.name ?? 'organisation').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(t('Export téléchargé. Il est inscrit au journal d’audit.'));
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Export impossible')),
  });

  const [confirming, setConfirming] = useState(false);
  const [typedName, setTypedName] = useState('');
  const [password, setPassword] = useState('');
  const [deletionError, setDeletionError] = useState<string | null>(null);
  const resetDialog = () => { setConfirming(false); setTypedName(''); setPassword(''); setDeletionError(null); };
  const normalise = (v: string) => v.replace(/\s+/g, ' ').trim().toLocaleLowerCase(locale);
  const nameOk = Boolean(organization) && normalise(typedName) === normalise(organization!.name);

  const requestDeletion = useMutation({
    mutationFn: () => apiFetch('/organizations/me/deletion-request', { method: 'POST', body: JSON.stringify({ confirmName: typedName, password }) }),
    onSuccess: () => { resetDialog(); void queryClient.invalidateQueries({ queryKey: ['organization', 'deletion-request'] }); toast.success(t('Suppression demandée. Les administrateurs ont été prévenus.')); },
    onError: (cause) => setDeletionError(cause instanceof Error ? cause.message : t('Demande impossible')),
  });
  const cancelDeletion = useMutation({
    mutationFn: () => apiFetch('/organizations/me/deletion-request', { method: 'DELETE' }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['organization', 'deletion-request'] }); toast.success(t('Demande de suppression annulée.')); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Annulation impossible')),
  });

  const fmt = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="space-y-6">
      <SettingsPageHeader title={t('Données & confidentialité')} description={t('Portabilité, effacement et règles de confidentialité des données de votre organisation.')} actions={<HelpLink slug="donnees-et-rgpd" label={t('Guide : export, effacement et suppression')} />} />

      <section aria-labelledby="data-rules" className={card}>
        <h3 id="data-rules" className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Règles de confidentialité')}</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <Link href="/settings/organization/human-risk" className="group flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-4 hover:border-violet-300">
            <EyeOff size={16} aria-hidden className="mt-0.5 shrink-0 text-violet-600" />
            <span><span className="flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Seuil de confidentialité')}<ArrowRight size={13} aria-hidden /></span><span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{t('Taille minimale d’un groupe dont les résultats sont affichés (rapports, risque humain, Cyber League).')}</span></span>
          </Link>
          <Link href="/employees" className="group flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-4 hover:border-violet-300">
            <Users size={16} aria-hidden className="mt-0.5 shrink-0 text-violet-600" />
            <span><span className="flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Droits d’un collaborateur')}<ArrowRight size={13} aria-hidden /></span><span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{t('Accès (export) et effacement des données d’une personne : depuis sa fiche.')}</span></span>
          </Link>
          {organization?.country === 'FR' && (
            <Link href="/gamification/conformite" className="group flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-4 hover:border-violet-300">
              <Scale size={16} aria-hidden className="mt-0.5 shrink-0 text-violet-600" />
              <span><span className="flex items-center gap-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Conformité France')}<ArrowRight size={13} aria-hidden /></span><span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{t('Information des salariés et du CSE pour la Cyber League (modèles de notes).')}</span></span>
            </Link>
          )}
        </div>
      </section>

      <section aria-labelledby="data-export" className={card}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h3 id="data-export" className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Exporter toutes les données')}</h3>
            <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Organisation, membres, employés, groupes, campagnes et formations, au format JSON (portabilité). Le fichier contient des données personnelles : conservez-le en lieu sûr. Chaque export est inscrit au journal d’audit.')}</p>
            {!canExport && <p className="mt-2 text-xs font-medium text-amber-800 dark:text-amber-300">{t('Nécessite aussi la permission « Exporter les données employés ».')}</p>}
          </div>
          <button type="button" onClick={() => exportAll.mutate()} disabled={!canExport || exportAll.isPending} className={secondaryButton}><Download size={14} aria-hidden />{exportAll.isPending ? t('Préparation…') : t('Exporter')}</button>
        </div>
      </section>

      <section aria-labelledby="data-danger" className="overflow-hidden rounded-2xl border border-rose-200 dark:border-rose-900">
        <div className="flex items-center gap-2.5 border-b border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-6 py-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300"><AlertTriangle size={15} aria-hidden /></span>
          <div>
            <h3 id="data-danger" className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Zone de danger')}</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">{t('Suppression définitive de l’organisation et de toutes ses données (droit à l’effacement).')}</p>
          </div>
        </div>
        <div className="space-y-4 bg-white dark:bg-slate-900 p-6">
          {deletion ? (
            <div className="space-y-3">
              <p role="status" className="text-sm text-rose-700 dark:text-rose-300">{t('Suppression demandée le {requested} — elle pourra être exécutée par l’équipe Humely à partir du', { requested: fmt(deletion.requestedAt) })} <strong>{fmt(deletion.scheduledDeletionAt)}</strong>{t(', sauf annulation d’ici là.')}</p>
              {isOwner && <button type="button" onClick={() => cancelDeletion.mutate()} disabled={cancelDeletion.isPending} className={secondaryButton}>{t('Annuler la demande')}</button>}
            </div>
          ) : !isOwner ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">{t('Seul un propriétaire de l’organisation peut en demander la suppression.')}</p>
          ) : !confirming ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="max-w-2xl">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Supprimer l’organisation')}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Toutes les données (employés, campagnes, résultats, formations, réglages) sont supprimées après un délai de 30 jours, pendant lequel un propriétaire peut annuler. Tous les administrateurs sont prévenus. Pensez à exporter les données avant.')}</p>
              </div>
              <button type="button" onClick={() => setConfirming(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-800 px-4 text-sm font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"><Trash2 size={14} aria-hidden />{t('Demander la suppression…')}</button>
            </div>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); if (nameOk && password) requestDeletion.mutate(); }} className="space-y-4" aria-labelledby="deletion-confirm-title">
              <p id="deletion-confirm-title" className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Confirmer la demande de suppression')}</p>
              <div>
                <label htmlFor="deletion-name" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Saisissez le nom de l’organisation :')} <strong className="select-all font-bold text-slate-900 dark:text-slate-100">{organization?.name}</strong></label>
                <input id="deletion-name" value={typedName} onChange={(e) => setTypedName(e.target.value)} autoComplete="off" className={inputClass} />
              </div>
              <div>
                <label htmlFor="deletion-password" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Votre mot de passe')}</label>
                <input id="deletion-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className={inputClass} />
              </div>
              {deletionError && <p role="alert" className="text-sm font-medium text-rose-600">{deletionError}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={!nameOk || !password || requestDeletion.isPending} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 size={14} aria-hidden />{requestDeletion.isPending ? t('Envoi…') : t('Demander la suppression')}</button>
                <button type="button" onClick={resetDialog} className={secondaryButton}>{t('Annuler')}</button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
