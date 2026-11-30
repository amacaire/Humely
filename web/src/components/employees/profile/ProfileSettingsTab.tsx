"use client";

import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { BellOff, BellRing, Building2, Check, Download, Loader2, Lock, Power, PowerOff, ShieldAlert, Trash2, X } from 'lucide-react';
import { apiFetch } from '../../../lib/api';
import { useT } from '../../../lib/i18n';
import { useToast } from '../../../lib/toast-context';
import type { EmployeeAbilities } from '../../../lib/employee-permissions';
import { Field, FieldIcon, inputClass } from '../../ui/FormField';
import { Modal } from '../../ui/Modal';
import { FilterSelect } from '../FilterSelect';
import type { EmployeeDetail, GroupOption } from './types';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const secondary = 'inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800';

/** One block of the settings: what it is about on the left, the controls on the right. Sections are told apart by space and a hairline, not by a box each. */
function Section({ id, title, description, children }: { id: string; title: string; description?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-x-12 gap-y-4 py-7 md:grid-cols-[13rem_minmax(0,1fr)]">
      <div>
        <h3 id={id} className="text-sm font-semibold text-slate-950 dark:text-slate-100">{title}</h3>
        {description && <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{description}</p>}
      </div>
      <div className="min-w-0 max-w-xl">{children}</div>
    </section>
  );
}

/** A line of the settings: a title, what it does, the one control. `note` is the reassurance (« Réversible »). */
function Row({ title, note, text, action }: { title: string; note?: string; text: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1 basis-64">
        <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-slate-900 dark:text-slate-100">{title}{note && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{note}</span>}</p>
        <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{text}</p>
      </div>
      {action}
    </div>
  );
}

/**
 * Everything that can be changed about one person, in the order of how often it is: who they are and where they belong (one form, one save), their personal
 * space, their presence (pause is reversible, leaving is restorable — two different things, told apart), and — set apart — their personal data. Saving is never
 * implied: the bar says « non enregistrées », « enregistrement », « enregistré » or what went wrong, from the server's answer.
 */
export function ProfileSettingsTab({ employee, groups, can, onSaved, onToggleStatus, statusPending, onExport, onErase, onDelete, onDirtyChange }: {
  employee: EmployeeDetail; groups: GroupOption[]; can: EmployeeAbilities; onSaved: () => void; onToggleStatus: () => void; statusPending: boolean; onExport: () => void; onErase: () => void; onDelete: () => void; onDirtyChange?: (dirty: boolean) => void;
}) {
  const t = useT();
  const toast = useToast();
  const formId = useId();
  const [firstName, setFirstName] = useState(employee.firstName);
  const [lastName, setLastName] = useState(employee.lastName);
  const [email, setEmail] = useState(employee.email);
  const [department, setDepartment] = useState(employee.department ?? '');
  const [groupIds, setGroupIds] = useState(employee.groups.map((g) => g.id));
  const [touched, setTouched] = useState({ first: false, last: false, email: false });
  const [saved, setSaved] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);
  // A person synced from a directory (Microsoft Entra, Google Workspace) keeps the directory's address: the next sync would overwrite a change made here.
  const emailLocked = Boolean(employee.externalId);
  const fromGoogle = employee.source === 'GOOGLE_WORKSPACE';
  const emailChanged = email.trim().toLowerCase() !== employee.email;
  const emailValid = EMAIL.test(email.trim());
  const departmentChanged = department.trim().replace(/\s+/g, ' ') !== (employee.department ?? '');
  const dirty = firstName !== employee.firstName || lastName !== employee.lastName || emailChanged || departmentChanged || [...groupIds].sort().join() !== employee.groups.map((g) => g.id).sort().join();
  const valid = Boolean(firstName.trim()) && Boolean(lastName.trim()) && emailValid;
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => { if (!saved) return; const id = setTimeout(() => setSaved(false), 3500); return () => clearTimeout(id); }, [saved]);

  const save = useMutation({
    // The address is sent only when it changed, so saving names never trips over the address checks.
    mutationFn: () => apiFetch(`/employees/${employee.id}`, { method: 'PATCH', body: JSON.stringify({ firstName, lastName, groupIds, ...(emailChanged ? { email } : {}), ...(departmentChanged ? { department } : {}) }) }),
    onSuccess: () => { onSaved(); setSaved(true); toast.success(t('Fiche mise à jour.')); },
    onError: (c) => toast.error(c instanceof Error ? c.message : t('Mise à jour impossible')),
  });
  const reset = () => { setFirstName(employee.firstName); setLastName(employee.lastName); setEmail(employee.email); setDepartment(employee.department ?? ''); setGroupIds(employee.groups.map((g) => g.id)); setTouched({ first: false, last: false, email: false }); save.reset(); };
  const removePhoto = useMutation({
    mutationFn: () => apiFetch(`/employees/${employee.id}/avatar`, { method: 'DELETE' }),
    onSuccess: () => { onSaved(); toast.success(t('Photo retirée.')); },
    onError: (c) => toast.error(c instanceof Error ? c.message : t('Retrait impossible')),
  });
  const revokeLinks = useMutation({
    mutationFn: () => apiFetch<{ revoked: number }>(`/employees/${employee.id}/portal-links/revoke`, { method: 'POST' }),
    onSuccess: ({ revoked }) => { setRevokeOpen(false); toast.success(revoked > 0 ? t('Liens « Mon espace » coupés. La personne peut en demander un nouveau avec son adresse.') : t('Aucun lien actif pour cette personne.')); },
    onError: (c) => toast.error(c instanceof Error ? c.message : t('Action impossible')),
  });

  const manualGroups = groups.filter((g) => !g.departmentRule);
  const autoGroups = groups.filter((g) => g.departmentRule && employee.groups.some((m) => m.id === g.id));
  const chosen = manualGroups.filter((g) => groupIds.includes(g.id));
  const addable = manualGroups.filter((g) => !groupIds.includes(g.id));
  const paused = employee.status === 'INACTIVE';
  const firstError = touched.first && !firstName.trim() ? t('Le prénom est obligatoire.') : null;
  const lastError = touched.last && !lastName.trim() ? t('Le nom est obligatoire.') : null;
  const emailError = !emailLocked && touched.email && !emailValid ? t('Adresse e-mail invalide.') : null;
  const barVisible = can.edit && (dirty || save.isPending || save.isError || saved);

  return (
    <div className="space-y-10">
      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white px-5 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 md:px-7">
        {can.edit && (
          <form id={formId} noValidate onSubmit={(e) => { e.preventDefault(); setTouched({ first: true, last: true, email: true }); if (dirty && valid && !save.isPending) save.mutate(); }} className="divide-y divide-slate-100 dark:divide-slate-800">
            <Section id="settings-identity" title={t('Informations personnelles')} description={t('Ce que voient les rapports et les e-mails.')}>
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="emp-first" label={t('Prénom')} error={firstError}><input id="emp-first" value={firstName} maxLength={120} autoComplete="off" onChange={(e) => { setFirstName(e.target.value); save.reset(); }} onBlur={() => setTouched((x) => ({ ...x, first: true }))} aria-invalid={Boolean(firstError)} aria-describedby={firstError ? 'emp-first-error' : undefined} className={inputClass({ invalid: Boolean(firstError) })} /></Field>
                  <Field id="emp-last" label={t('Nom')} error={lastError}><input id="emp-last" value={lastName} maxLength={120} autoComplete="off" onChange={(e) => { setLastName(e.target.value); save.reset(); }} onBlur={() => setTouched((x) => ({ ...x, last: true }))} aria-invalid={Boolean(lastError)} aria-describedby={lastError ? 'emp-last-error' : undefined} className={inputClass({ invalid: Boolean(lastError) })} /></Field>
                </div>
                <Field id="emp-email" label={t('Adresse e-mail')} error={emailError} hint={emailLocked ? (fromGoogle ? t('Synchronisée depuis Google Workspace : corrigez-la dans l’annuaire.') : t('Synchronisée depuis Microsoft Entra : corrigez-la dans l’annuaire.')) : emailChanged ? t('Les prochains e-mails partiront vers cette adresse ; l’historique est conservé.') : t('Corrigez-la en cas de faute de frappe.')}>
                  <input id="emp-email" type="email" inputMode="email" value={email} maxLength={255} disabled={emailLocked} autoComplete="off" spellCheck={false} onChange={(e) => { setEmail(e.target.value); save.reset(); }} onBlur={() => setTouched((x) => ({ ...x, email: true }))} aria-invalid={Boolean(emailError)} aria-describedby={emailError ? 'emp-email-error' : 'emp-email-hint'} className={inputClass({ invalid: Boolean(emailError) })} />
                </Field>
                <Field id="emp-department" label={t('Département')} optional hint={emailLocked ? (fromGoogle ? t('Repris de Google Workspace à chaque synchronisation.') : t('Repris de Microsoft Entra à chaque synchronisation.')) : t('Place automatiquement la personne dans le groupe de son département, s’il existe.')}>
                  <div className="relative"><FieldIcon><Building2 size={15} /></FieldIcon><input id="emp-department" value={department} maxLength={255} disabled={emailLocked} autoComplete="off" placeholder={t('Ex. Finance')} onChange={(e) => { setDepartment(e.target.value); save.reset(); }} aria-describedby="emp-department-hint" className={inputClass({ icon: true })} /></div>
                </Field>
              </div>
            </Section>

            <Section id="settings-groups" title={t('Groupes')} description={<>{t('Les groupes reçoivent les campagnes et les formations ensemble.')} <Link href="/employees/groups" className="font-medium text-violet-700 hover:underline dark:text-violet-300">{t('Gérer les groupes')}</Link></>}>
              <ul aria-label={t('Groupes de la personne')} className="flex flex-wrap gap-2">
                {chosen.map((g) => (
                  <li key={g.id} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-slate-100 py-0.5 pl-3 pr-1 text-sm font-medium text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                    {g.name}
                    <button type="button" aria-label={t('Retirer du groupe {name}', { name: g.name })} onClick={() => { setGroupIds((cur) => cur.filter((id) => id !== g.id)); save.reset(); }} className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 outline-none hover:bg-slate-200 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"><X size={13} aria-hidden /></button>
                  </li>
                ))}
                {autoGroups.map((g) => <li key={g.id} title={t('Groupe automatique : suit le département')} className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-violet-50 px-3 text-sm font-medium text-violet-800 dark:bg-violet-500/10 dark:text-violet-200"><Lock size={12} aria-hidden />{g.name}<span className="sr-only"> — {t('groupe automatique, suit le département')}</span></li>)}
                {chosen.length === 0 && autoGroups.length === 0 && <li className="text-sm text-slate-500 dark:text-slate-400">{t('Aucun groupe')}</li>}
              </ul>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                {addable.length > 0 ? <FilterSelect label={t('Ajouter à un groupe')} value="" options={addable.map((g) => ({ value: g.id, label: g.name }))} onChange={(id) => { if (id) { setGroupIds((cur) => [...cur, id]); save.reset(); } }} emptyLabel={t('Aucun groupe trouvé')} /> : <p className="text-xs text-slate-500 dark:text-slate-400">{manualGroups.length === 0 ? t('Aucun groupe dans l’organisation.') : t('Elle est déjà dans tous les groupes.')}</p>}
                {autoGroups.length > 0 && <p className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400"><Lock size={11} aria-hidden />{t('Un groupe avec un cadenas suit le département.')}</p>}
              </div>
            </Section>
          </form>
        )}

        {can.edit && (
          <Section id="settings-space" title={t('Espace personnel')} description={t('« Mon espace » : la page où la personne retrouve ses formations.')}>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              <Row
                title={t('Rappels de formation')}
                text={`${employee.remindersEnabled === false ? t('Désactivés par la personne : les relances ne lui parviennent pas.') : t('Activés : la personne reçoit les relances de ses formations.')} ${t('Ce réglage appartient à la personne : elle le change depuis son espace.')}`}
                action={<span className={`inline-flex min-h-8 items-center gap-1.5 text-sm font-medium ${employee.remindersEnabled === false ? 'text-slate-500 dark:text-slate-400' : 'text-emerald-700 dark:text-emerald-300'}`}>{employee.remindersEnabled === false ? <BellOff size={15} aria-hidden /> : <BellRing size={15} aria-hidden />}{employee.remindersEnabled === false ? t('Désactivés') : t('Activés')}</span>}
              />
              <Row title={t('Liens d’accès')} text={t('Si un lien a fuité, coupez-les tous. La personne pourra en demander un nouveau avec son adresse.')} action={<button type="button" onClick={() => setRevokeOpen(true)} className={secondary}>{t('Couper ses liens d’accès')}</button>} />
              {employee.avatarUrl && <Row title={t('Photo')} text={t('Retire une photo inadaptée sans avoir à le demander à la personne.')} action={<button type="button" disabled={removePhoto.isPending} onClick={() => removePhoto.mutate()} className={secondary}>{t('Retirer sa photo')}</button>} />}
            </div>
          </Section>
        )}

        {(can.edit || can.remove) && (
          <Section id="settings-presence" title={t('Présence')} description={t('Deux choses différentes : une absence, ou un départ.')}>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {can.edit && <Row
                title={paused ? t('Réactiver') : t('Mettre en pause')}
                note={t('Réversible')}
                text={paused ? t('La personne reprend les campagnes, les formations et les rappels, et compte de nouveau dans votre abonnement.') : t('Congé, absence, prestataire : la personne ne reçoit plus ni campagne ni formation ni rappel, et ne compte plus dans votre abonnement. Sa fiche et ses résultats restent là ; elle reprend à la réactivation.')}
                action={<button type="button" onClick={onToggleStatus} disabled={statusPending} className={secondary}>{paused ? <Power size={14} aria-hidden /> : <PowerOff size={14} aria-hidden />}{paused ? t('Réactiver') : t('Mettre en pause')}</button>}
              />}
              {can.remove && <Row
                title={t('Marquer comme partie')}
                note={t('Restaurable')}
                text={t('La personne quitte les listes actives, avec son historique : vous la retrouvez dans « Partis » et pouvez la restaurer. Elle ne reçoit plus rien et ne compte plus dans votre abonnement.')}
                action={<button type="button" onClick={onDelete} className={secondary}><Trash2 size={14} aria-hidden />{t('Marquer comme partie…')}</button>}
              />}
            </div>
          </Section>
        )}
      </div>

      {(can.export || can.remove) && (
        <section aria-labelledby="settings-rgpd" className="rounded-2xl border border-amber-200/80 bg-amber-50/40 px-5 py-6 dark:border-amber-500/20 dark:bg-amber-500/5 md:px-7">
          <div className="grid gap-x-12 gap-y-4 md:grid-cols-[13rem_minmax(0,1fr)]">
            <div>
              <h3 id="settings-rgpd" className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Données personnelles (RGPD)')}</h3>
              <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Les droits de la personne sur ses données.')}</p>
            </div>
            <div className="max-w-xl divide-y divide-amber-200/60 dark:divide-amber-500/20">
              {can.export && <Row title={t('Exporter les données')} text={t('Télécharge toutes les données de cette personne (fiche, simulations, formations) dans un fichier.')} action={<button type="button" onClick={onExport} className={secondary}><Download size={14} aria-hidden />{t('Exporter les données')}</button>} />}
              {can.remove && <Row title={t('Effacer définitivement')} note={t('Irréversible')} text={t('Le nom, l’adresse, la photo, les groupes, l’historique et les points sont supprimés ; seules des statistiques sans nom sont conservées. Une confirmation est demandée.')} action={<button type="button" onClick={onErase} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-white px-4 text-sm font-semibold text-amber-900 outline-none transition-colors hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-amber-400 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-amber-500/10"><ShieldAlert size={14} aria-hidden />{t('Effacer définitivement')}</button>} />}
            </div>
          </div>
        </section>
      )}

      {barVisible && (
        <div role="region" aria-label={t('Enregistrement de la fiche')} className="sticky bottom-4 z-[45] mx-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xl shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-900">
          <p role={save.isError ? 'alert' : 'status'} className="flex min-w-0 items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            {save.isPending ? <><Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" />{t('Enregistrement…')}</>
              : save.isError ? <span className="font-medium text-rose-700 dark:text-rose-300">{t('Échec de l’enregistrement : {message}', { message: save.error instanceof Error ? save.error.message : t('Mise à jour impossible') })}</span>
              : dirty ? <><span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />{valid ? t('Modifications non enregistrées') : t('Corrigez les champs signalés pour enregistrer')}</>
              : <><Check size={15} aria-hidden className="text-emerald-600" />{t('Modifications enregistrées')}</>}
          </p>
          {(dirty || save.isError) && (
            <div className="flex items-center gap-2">
              <button type="button" onClick={reset} disabled={save.isPending} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800">{t('Annuler les changements')}</button>
              <button type="submit" form={formId} disabled={!dirty || !valid || save.isPending} className="min-h-10 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900">{save.isError ? t('Réessayer') : t('Enregistrer')}</button>
            </div>
          )}
        </div>
      )}

      <Modal
        open={revokeOpen}
        onClose={() => { if (!revokeLinks.isPending) setRevokeOpen(false); }}
        title={t('Couper les liens d’accès de cette personne ?')}
        footer={<>
          <button type="button" onClick={() => setRevokeOpen(false)} disabled={revokeLinks.isPending} className="min-h-10 rounded-lg border border-slate-200 px-3.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{t('Annuler')}</button>
          <button type="button" onClick={() => revokeLinks.mutate()} disabled={revokeLinks.isPending} className="min-h-10 rounded-lg bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500">{revokeLinks.isPending ? t('En cours…') : t('Couper les liens')}</button>
        </>}
      >
        <ul className="list-disc space-y-1 pl-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
          <li>{t('Tous ses liens personnels « Mon espace » cessent de fonctionner.')}</li>
          <li>{t('Elle peut en demander un nouveau avec son adresse e-mail.')}</li>
        </ul>
      </Modal>
    </div>
  );
}
