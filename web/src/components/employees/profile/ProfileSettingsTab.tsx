"use client";

import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { Building2, Download, PowerOff, Power, ShieldAlert, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { apiFetch } from '../../../lib/api';
import { useT } from '../../../lib/i18n';
import { useToast } from '../../../lib/toast-context';
import type { EmployeeAbilities } from '../../../lib/employee-permissions';
import type { EmployeeDetail, GroupOption } from './types';

/** Editing lives in its own tab: a real form (name + groups) instead of inline toggles, then presence (pause / left) and the RGPD actions, each with what it does. */
export function ProfileSettingsTab({ employee, groups, can, onSaved, onToggleStatus, statusPending, onExport, onErase, onDelete }: { employee: EmployeeDetail; groups: GroupOption[]; can: EmployeeAbilities; onSaved: () => void; onToggleStatus: () => void; statusPending: boolean; onExport: () => void; onErase: () => void; onDelete: () => void }) {
  const t = useT();
  const toast = useToast();
  const [firstName, setFirstName] = useState(employee.firstName);
  const [lastName, setLastName] = useState(employee.lastName);
  const [email, setEmail] = useState(employee.email);
  const [department, setDepartment] = useState(employee.department ?? '');
  const [groupIds, setGroupIds] = useState(employee.groups.map((g) => g.id));
  // A person synced from a directory (Microsoft Entra, Google Workspace) keeps the directory's address: the next sync would overwrite a change made here.
  const emailLocked = Boolean(employee.externalId);
  const fromGoogle = employee.source === 'GOOGLE_WORKSPACE';
  const emailChanged = email.trim().toLowerCase() !== employee.email;
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const departmentChanged = department.trim().replace(/\s+/g, ' ') !== (employee.department ?? '');
  const dirty = firstName !== employee.firstName || lastName !== employee.lastName || emailChanged || departmentChanged || [...groupIds].sort().join() !== employee.groups.map((g) => g.id).sort().join();
  const canSubmit = dirty && Boolean(firstName.trim()) && Boolean(lastName.trim()) && emailValid;
  const save = useMutation({
    // The address is sent only when it changed, so saving names never trips over the address checks.
    mutationFn: () => apiFetch(`/employees/${employee.id}`, { method: 'PATCH', body: JSON.stringify({ firstName, lastName, groupIds, ...(emailChanged ? { email } : {}), ...(departmentChanged ? { department } : {}) }) }),
    onSuccess: () => { onSaved(); toast.success(t('Fiche mise à jour.')); },
    onError: (c) => toast.error(c instanceof Error ? c.message : t('Mise à jour impossible')),
  });
  const toggle = (id: string) => setGroupIds((cur) => (cur.includes(id) ? cur.filter((g) => g !== id) : [...cur, id]));
  const removePhoto = useMutation({
    mutationFn: () => apiFetch(`/employees/${employee.id}/avatar`, { method: 'DELETE' }),
    onSuccess: () => { onSaved(); toast.success(t('Photo retirée.')); },
    onError: (c) => toast.error(c instanceof Error ? c.message : t('Retrait impossible')),
  });
  const revokeLinks = useMutation({
    mutationFn: () => apiFetch<{ revoked: number }>(`/employees/${employee.id}/portal-links/revoke`, { method: 'POST' }),
    onSuccess: ({ revoked }) => toast.success(revoked > 0 ? t('Liens « Mon espace » coupés. La personne peut en demander un nouveau avec son adresse.') : t('Aucun lien actif pour cette personne.')),
    onError: (c) => toast.error(c instanceof Error ? c.message : t('Action impossible')),
  });
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {can.edit && <section aria-labelledby="employee-space-title" className="space-y-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 lg:col-span-2">
        <h3 id="employee-space-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Mon espace de cette personne')}</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">{employee.remindersEnabled === false ? t('Rappels de formation désactivés par la personne : les relances ne lui parviennent pas.') : t('Rappels de formation activés.')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={revokeLinks.isPending} onClick={() => revokeLinks.mutate()} className="min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50">{t('Couper ses liens d’accès')}</button>
          {employee.avatarUrl && <button type="button" disabled={removePhoto.isPending} onClick={() => removePhoto.mutate()} className="min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50">{t('Retirer sa photo')}</button>}
        </div>
      </section>}
      {can.edit && <form onSubmit={(e) => { e.preventDefault(); if (canSubmit) save.mutate(); }} className="space-y-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Informations')}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t('Prénom')}<input value={firstName} maxLength={120} onChange={(e) => setFirstName(e.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 text-sm font-normal text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400" /></label>
          <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t('Nom')}<input value={lastName} maxLength={120} onChange={(e) => setLastName(e.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 text-sm font-normal text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400" /></label>
        </div>
        <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">{t('Adresse e-mail')}
          <input type="email" value={email} maxLength={255} disabled={emailLocked} onChange={(e) => setEmail(e.target.value)} aria-describedby="employee-email-help" aria-invalid={!emailValid} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 text-sm font-normal text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400 disabled:bg-slate-50 disabled:text-slate-500 dark:disabled:bg-slate-800" />
          <span id="employee-email-help" className="mt-1 block font-normal text-slate-400 dark:text-slate-500">
            {emailLocked ? (fromGoogle ? t('Synchronisée depuis Google Workspace : corrigez-la dans l’annuaire.') : t('Synchronisée depuis Microsoft Entra : corrigez-la dans l’annuaire.')) : !emailValid ? t('Adresse e-mail invalide.') : emailChanged ? t('Les prochains e-mails partiront vers cette adresse ; l’historique est conservé.') : t('Corrigez-la en cas de faute de frappe.')}
          </span>
        </label>
        <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">{t('Département')}
          <input value={department} maxLength={255} disabled={emailLocked} onChange={(e) => setDepartment(e.target.value)} placeholder={t('Ex. Finance')} aria-describedby="employee-department-help" className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3 text-sm font-normal text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400 disabled:bg-slate-50 disabled:text-slate-500 dark:disabled:bg-slate-800" />
          <span id="employee-department-help" className="mt-1 block font-normal text-slate-400 dark:text-slate-500">{emailLocked ? (fromGoogle ? t('Repris de Google Workspace à chaque synchronisation.') : t('Repris de Microsoft Entra à chaque synchronisation.')) : t('Place automatiquement la personne dans le groupe de son département, s’il existe.')}</span>
        </label>
        <fieldset>
          <legend className="flex w-full items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">{t('Groupes')}<Link href="/employees/groups" className="font-semibold text-violet-700 hover:underline">{t('Gérer les groupes')}</Link></legend>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {groups.length === 0 && <p className="text-xs text-slate-400 dark:text-slate-500">{t("Aucun groupe dans l'organisation.")}</p>}
            {groups.filter((g) => !g.departmentRule).map((g) => <button key={g.id} type="button" aria-pressed={groupIds.includes(g.id)} onClick={() => toggle(g.id)} className={`min-h-9 rounded-full border px-3 text-xs font-medium ${groupIds.includes(g.id) ? 'border-violet-300 bg-violet-50 text-violet-700' : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>{g.name}</button>)}
            {/* Automatic groups: shown when the person is in one, never toggled — they follow the department. */}
            {groups.filter((g) => g.departmentRule && employee.groups.some((m) => m.id === g.id)).map((g) => <span key={g.id} title={t('Groupe automatique : suit le département')} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-violet-200 bg-violet-50/60 px-3 text-xs font-medium text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300"><Building2 size={12} aria-hidden />{g.name}<span className="text-[10px] font-bold uppercase">{t('auto')}</span></span>)}
          </div>
        </fieldset>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={!canSubmit || save.isPending} className="min-h-10 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40">{save.isPending ? t('Enregistrement…') : t('Enregistrer')}</button>
          {dirty && <button type="button" onClick={() => { setFirstName(employee.firstName); setLastName(employee.lastName); setEmail(employee.email); setDepartment(employee.department ?? ''); setGroupIds(employee.groups.map((g) => g.id)); }} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">{t('Annuler les changements')}</button>}
        </div>
      </form>}
      {(can.edit || can.remove) && <section className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900" aria-labelledby="presence-title">
        <h3 id="presence-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Présence')}</h3>
        <dl className="space-y-3 text-xs leading-5 text-slate-600 dark:text-slate-300">
          {can.edit && <div>
            <dt className="font-semibold text-slate-800 dark:text-slate-100">{employee.status === 'ACTIVE' ? t('Mettre en pause') : t('Réactiver')}</dt>
            <dd>{employee.status === 'ACTIVE' ? t('Congé, absence, prestataire : la personne ne reçoit plus ni campagne ni formation ni rappel, et ne compte plus dans votre abonnement. Sa fiche et ses résultats restent là ; elle reprend à la réactivation.') : t('La personne reprend les campagnes, les formations et les rappels, et compte de nouveau dans votre abonnement.')}</dd>
            <dd className="mt-2"><button type="button" onClick={onToggleStatus} disabled={statusPending} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">{employee.status === 'ACTIVE' ? <PowerOff size={13} aria-hidden /> : <Power size={13} aria-hidden />}{statusPending ? t('En cours…') : employee.status === 'ACTIVE' ? t('Mettre en pause') : t('Réactiver')}</button></dd>
          </div>}
          {can.remove && <div>
            <dt className="font-semibold text-slate-800 dark:text-slate-100">{t('Marquer comme partie')}</dt>
            <dd>{t('La personne quitte les listes actives, avec son historique : vous la retrouvez dans « Partis » et pouvez la restaurer. Elle ne reçoit plus rien et ne compte plus dans votre abonnement.')}</dd>
            <dd className="mt-2"><button type="button" onClick={onDelete} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-500/40 dark:hover:bg-rose-500/10"><Trash2 size={13} aria-hidden />{t('Marquer comme partie')}</button></dd>
          </div>}
        </dl>
      </section>}
      {(can.export || can.remove) && <section className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900" aria-labelledby="rgpd-title">
        <h3 id="rgpd-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Données personnelles (RGPD)')}</h3>
        <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Exportez toutes les données de cette personne, ou effacez-les définitivement : le nom, l’adresse, la photo, les groupes, l’historique et les points sont supprimés ; seules des statistiques sans nom sont conservées.')}</p>
        <div className="flex flex-wrap gap-2">
          {can.export && <button type="button" onClick={onExport} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><Download size={13} aria-hidden />{t('Exporter les données')}</button>}
          {can.remove && <button type="button" onClick={onErase} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"><ShieldAlert size={13} aria-hidden />{t('Effacer définitivement')}</button>}
        </div>
      </section>}
    </div>
  );
}
