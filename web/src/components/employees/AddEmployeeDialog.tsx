"use client";

import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Check, Loader2, Mail, UserPlus } from 'lucide-react';
import { apiFetch, HttpError } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { useToast } from '../../lib/toast-context';
import { Field, FieldIcon, inputClass } from '../ui/FormField';
import { Modal } from '../ui/Modal';
import { ArrivalCoursesNotice } from './ArrivalCoursesNotice';

type GroupChoice = { id: string; name: string; memberCount?: number };
type Department = { department: string; count: number };
// The same address check as the profile's form: what `type="email"` would refuse, said in words before the click instead of after.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const sectionTitle = 'text-xs font-semibold text-slate-500 dark:text-slate-400';

/**
 * Adds one person. Two quiet sections — who they are (name, address), where they belong (department, groups) — and a footer that says what happens next.
 * The mandatory courses of the organisation are assigned to them at once (ArrivalCoursesNotice). The address is checked as you leave the field; an address
 * that already exists is said under the field, where it can be fixed. "Ajouter une autre personne ensuite" keeps the dialog open for a series of additions.
 */
export function AddEmployeeDialog({ open, onClose, groups }: { open: boolean; onClose: () => void; groups: GroupChoice[] }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [department, setDepartment] = useState('');
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [emailTouched, setEmailTouched] = useState(false);
  const [serverError, setServerError] = useState('');
  const [another, setAnother] = useState(false);
  const firstNameRef = useRef<HTMLInputElement>(null);
  // Set the instant a submission starts, before React has re-rendered: two clicks in the same breath send one request, not two.
  const submitting = useRef(false);

  // The departments already in use are offered as suggestions: "Finance" is picked, not retyped as "finance" or "Fin.".
  const { data: departments = [] } = useQuery<Department[]>({ queryKey: ['employees', 'departments'], queryFn: () => apiFetch('/employees/departments'), enabled: open, staleTime: 60_000 });

  const emailValid = EMAIL.test(email.trim());
  const emailError = serverError || (emailTouched && email.trim() && !emailValid ? t('Cette adresse e-mail n’est pas valide.') : '');
  const ready = Boolean(firstName.trim() && lastName.trim() && emailValid);

  const reset = () => { setEmail(''); setFirstName(''); setLastName(''); setDepartment(''); setGroupIds([]); setEmailTouched(false); setServerError(''); };

  const create = useMutation({
    onSettled: () => { submitting.current = false; },
    mutationFn: () => apiFetch<{ restored?: boolean }>('/employees', { method: 'POST', body: JSON.stringify({ email, firstName, lastName, groupIds, ...(department.trim() ? { department: department.trim() } : {}) }) }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
      reset();
      toast.success(created?.restored ? t('Employé restauré, avec son historique.') : t('Employé ajouté.'));
      if (another) requestAnimationFrame(() => firstNameRef.current?.focus());
      else onClose();
    },
    onError: (cause) => {
      const message = cause instanceof Error ? cause.message : t('Création impossible');
      // "Already exists" and "invalid address" belong to the address field; anything else (quota, rights, server) is a notice.
      if (cause instanceof HttpError && (cause.status === 409 || cause.status === 400) && /e-mail|adresse|existe déjà/i.test(message) && !/abonnement|plafond/i.test(message)) setServerError(message);
      else toast.error(message);
    },
  });
  const toggle = (id: string) => setGroupIds((current) => (current.includes(id) ? current.filter((g) => g !== id) : [...current, id]));
  const close = () => { if (!create.isPending) onClose(); };

  return (
    <Modal
      open={open}
      onClose={close}
      variant="form"
      width="lg"
      icon={<UserPlus size={18} />}
      title={t('Ajouter un employé')}
      description={t('Il recevra les prochaines campagnes et formations qui le ciblent.')}
      footer={
        <>
          <label className="flex cursor-pointer select-none items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={another} onChange={(e) => setAnother(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-400 dark:border-slate-600" />
            {t('Ajouter une autre personne ensuite')}
          </label>
          <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
            <button type="button" onClick={close} className="min-h-10 flex-1 rounded-xl px-4 text-sm font-semibold text-slate-600 outline-none sm:flex-none transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800">{t('Annuler')}</button>
            <button type="submit" form="add-employee-form" disabled={!ready || create.isPending} className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 sm:flex-none text-sm font-semibold text-white shadow-sm outline-none transition-colors hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900">
              {create.isPending ? <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Check size={15} aria-hidden />}
              {create.isPending ? t('Ajout…') : t('Ajouter')}
            </button>
          </div>
        </>
      }
    >
      <form id="add-employee-form" noValidate onSubmit={(e) => { e.preventDefault(); if (!ready || create.isPending || submitting.current) return; submitting.current = true; create.mutate(); }} className="space-y-5">
        <section aria-labelledby="add-identity" className="space-y-4">
          <h4 id="add-identity" className={sectionTitle}>{t('Identité')}</h4>
          <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2">
            <Field id="add-first-name" label={t('Prénom')}>
              <input id="add-first-name" ref={firstNameRef} data-autofocus value={firstName} maxLength={120} onChange={(e) => setFirstName(e.target.value)} autoComplete="off" placeholder={t('Marie')} className={inputClass()} />
            </Field>
            <Field id="add-last-name" label={t('Nom')}>
              <input id="add-last-name" value={lastName} maxLength={120} onChange={(e) => setLastName(e.target.value)} autoComplete="off" placeholder={t('Dupont')} className={inputClass()} />
            </Field>
          </div>
          <Field id="add-email" label={t('E-mail professionnel')} error={emailError}>
            <div className="relative">
              <FieldIcon><Mail size={15} /></FieldIcon>
              <input id="add-email" type="email" inputMode="email" value={email} maxLength={255} onChange={(e) => { setEmail(e.target.value); setServerError(''); }} onBlur={() => setEmailTouched(true)} autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder={t('prenom.nom@entreprise.fr')} aria-invalid={Boolean(emailError)} aria-describedby={emailError ? 'add-email-error' : undefined} className={inputClass({ invalid: Boolean(emailError), icon: true })} />
            </div>
          </Field>
        </section>

        <section aria-labelledby="add-belonging" className="space-y-4 border-t border-slate-100 pt-5 dark:border-slate-800">
          <h4 id="add-belonging" className={sectionTitle}>{t('Rattachement')}</h4>
          <Field id="add-department" label={t('Département')} optional hint={t('La personne rejoint le groupe automatique de ce département, s’il existe.')}>
            <div className="relative">
              <FieldIcon><Building2 size={15} /></FieldIcon>
              <input id="add-department" list="add-department-options" value={department} maxLength={255} onChange={(e) => setDepartment(e.target.value)} autoComplete="off" placeholder={t('Ex. Finance')} aria-describedby="add-department-hint" className={inputClass({ icon: true })} />
              <datalist id="add-department-options">{departments.map((d) => <option key={d.department} value={d.department} />)}</datalist>
            </div>
          </Field>
          {groups.length > 0 && (
            <fieldset>
              <legend className="mb-1.5 flex w-full items-baseline justify-between gap-3">
                <span className="text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Groupes')}</span>
                <span className="text-xs text-slate-400 dark:text-slate-500">{groupIds.length > 0 ? t('{count, plural, one {# sélectionné} other {# sélectionnés}}', { count: groupIds.length }) : t('Facultatif')}</span>
              </legend>
              <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                {groups.map((g) => {
                  const on = groupIds.includes(g.id);
                  return (
                    <button key={g.id} type="button" aria-pressed={on} onClick={() => toggle(g.id)} className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 ${on ? 'border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-500/50 dark:bg-violet-500/15 dark:text-violet-200' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                      {on && <Check size={12} aria-hidden strokeWidth={3} />}{g.name}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}
        </section>
        <ArrivalCoursesNotice people={1} />
      </form>
    </Modal>
  );
}

