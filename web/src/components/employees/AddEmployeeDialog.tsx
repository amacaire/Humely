"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Check, CheckCircle2, Loader2, Mail, UserPlus } from 'lucide-react';
import { apiFetch, HttpError } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { useToast } from '../../lib/toast-context';
import { emailState, extractEmail, knownDepartments, matchDepartment, missingFields, missingSentence, type RequiredField } from '../../lib/employee-add';
import { Field, FieldIcon, inputClass } from '../ui/FormField';
import { Modal } from '../ui/Modal';
import { ArrivalCoursesNotice } from './ArrivalCoursesNotice';
import { DepartmentCombobox } from './DepartmentCombobox';
import { GroupPicker } from './GroupPicker';

type GroupChoice = { id: string; name: string; memberCount?: number; departmentRule?: string | null };
type Department = { department: string; count: number };

/**
 * Adds one person. The identity comes first and alone (first name, last name, the address that identifies them); what is optional — where they belong,
 * which groups — comes after, quieter. Everything said under a field is about THAT field: an address is judged when you leave it (and says it exists
 * already, from the API), a department says what it does (joins an automatic group, is known, is new), the button says what is missing. The mandatory
 * courses are assigned at once (ArrivalCoursesNotice). « Ajouter une autre personne ensuite » keeps the dialog open for a series, and says who was added.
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
  const [touched, setTouched] = useState<Partial<Record<RequiredField, boolean>>>({});
  const [serverError, setServerError] = useState('');
  const [notice, setNotice] = useState('');
  const [added, setAdded] = useState('');
  const [another, setAnother] = useState(false);
  const firstNameRef = useRef<HTMLInputElement>(null);
  const lastNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  // Set the instant a submission starts, before React has re-rendered: two clicks in the same breath send one request, not two.
  const submitting = useRef(false);
  const noticeRef = useRef<HTMLParagraphElement>(null);

  const manualGroups = useMemo(() => groups.filter((group) => !group.departmentRule), [groups]);
  // The departments that really exist: people are in them, or an automatic group follows them.
  const { data: inUse = [], isLoading: departmentsLoading } = useQuery<Department[]>({ queryKey: ['employees', 'departments'], queryFn: () => apiFetch('/employees/departments'), enabled: open, staleTime: 60_000 });
  const known = useMemo(() => knownDepartments(inUse, groups), [inUse, groups]);
  // A member limited to some groups adds people INTO those groups (the server enforces it): say where the person will land, before the click.
  const { data: placement } = useQuery<{ limited: boolean; groups: Array<{ id: string; name: string; automatic: boolean }> }>({ queryKey: ['employees', 'placement'], queryFn: () => apiFetch('/employees/placement'), enabled: open, staleTime: 60_000 });
  const scopeGroups = placement?.limited ? placement.groups : [];
  const onlyGroup = scopeGroups.length === 1 && !scopeGroups[0].automatic ? scopeGroups[0] : null;

  const missing = missingFields({ firstName, lastName, email });
  const ready = missing.length === 0;
  const state = emailState(email);
  const show = (field: RequiredField) => Boolean(touched[field]);
  const fieldError: Record<RequiredField, string> = {
    firstName: show('firstName') && missing.includes('firstName') ? t('Indiquez son prénom.') : '',
    lastName: show('lastName') && missing.includes('lastName') ? t('Indiquez son nom.') : '',
    email: serverError || (show('email') && state === 'empty' ? t('Indiquez son adresse e-mail professionnelle.') : show('email') && state === 'invalid' ? t('Cette adresse e-mail n’est pas valide : il manque peut-être le @ ou le domaine.') : ''),
  };
  const touchedAny = Object.values(touched).some(Boolean);

  // A person added in the series is announced for a few seconds, then the line goes: the form below is already the next person's.
  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(''), 7000);
    return () => clearTimeout(timer);
  }, [added]);

  // A message about the whole form appears under the fields: bring it into view if the person had scrolled up.
  useEffect(() => { if (notice) noticeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [notice]);

  const reset = () => { setEmail(''); setFirstName(''); setLastName(''); setDepartment(''); setGroupIds([]); setTouched({}); setServerError(''); setNotice(''); };

  const create = useMutation({
    onSettled: () => { submitting.current = false; },
    mutationFn: () => {
      const typed = matchDepartment(department, known);
      const stored = typed.kind === 'empty' ? '' : typed.canonical;
      return apiFetch<{ restored?: boolean; placedIn?: string | null }>('/employees', { method: 'POST', body: JSON.stringify({ email: extractEmail(email), firstName: firstName.trim(), lastName: lastName.trim(), groupIds, ...(stored ? { department: stored } : {}) }) });
    },
    onSuccess: (created) => {
      const name = `${firstName.trim()} ${lastName.trim()}`;
      const said = created?.restored ? t('{name} est de retour, avec son historique.', { name }) : created?.placedIn ? t('{name} a rejoint votre organisation, dans le groupe « {group} ».', { name, group: created.placedIn }) : t('{name} a rejoint votre organisation.', { name });
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
      reset();
      if (another) {
        setAdded(said);
        requestAnimationFrame(() => firstNameRef.current?.focus());
      } else {
        toast.success(said);
        onClose();
      }
    },
    onError: (cause) => {
      const message = cause instanceof Error && cause.message ? cause.message : t('Création impossible');
      // "Already exists" and "invalid address" belong to the address field; anything else (quota, rights, a group that is gone, the server) is said above the buttons.
      if (cause instanceof HttpError && (cause.status === 409 || cause.status === 400) && /e-mail|adresse|existe déjà/i.test(message) && !/abonnement|plafond/i.test(message)) { setServerError(message); emailRef.current?.focus(); }
      else {
        setNotice(message);
        if (cause instanceof HttpError && /groupe/i.test(message)) void queryClient.invalidateQueries({ queryKey: ['groups'] });
      }
    },
  });

  const toggle = (id: string) => setGroupIds((current) => (current.includes(id) ? current.filter((g) => g !== id) : [...current, id]));
  const close = () => { if (!create.isPending) onClose(); };

  function submit() {
    if (create.isPending || submitting.current) return;
    if (!ready) {
      // Enter on an incomplete form: say what is missing and go to the first of it, rather than do nothing.
      setTouched({ firstName: true, lastName: true, email: true });
      (missing[0] === 'firstName' ? firstNameRef : missing[0] === 'lastName' ? lastNameRef : emailRef).current?.focus();
      return;
    }
    submitting.current = true; setNotice(''); setAdded('');
    create.mutate();
  }

  const markTouched = (field: RequiredField) => setTouched((current) => ({ ...current, [field]: true }));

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
          <label className="flex min-h-10 cursor-pointer select-none items-center gap-2 text-[13px] text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={another} onChange={(e) => setAnother(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-400 dark:border-slate-600" />
            {t('Ajouter une autre personne ensuite')}
          </label>
          <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
            <button type="button" onClick={close} disabled={create.isPending} className="inline-flex min-h-11 flex-none items-center justify-center rounded-xl px-4 text-sm font-semibold text-slate-600 outline-none transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800">{t('Annuler')}</button>
            <button type="submit" form="add-employee-form" aria-disabled={!ready || create.isPending} aria-describedby={!ready && touchedAny && missing.some((field) => !fieldError[field]) ? 'add-missing' : undefined} onClick={(event) => { if (!ready) { event.preventDefault(); submit(); } }} className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 sm:flex-none dark:focus-visible:ring-offset-slate-900 ${ready ? 'bg-slate-950 text-white shadow-sm hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500' : 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-500'} ${create.isPending ? 'cursor-wait' : ''}`}>
              {create.isPending ? <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Check size={15} aria-hidden />}
              {create.isPending ? t('Ajout en cours…') : t('Ajouter l’employé')}
            </button>
          </div>
        </>
      }
    >
      <form id="add-employee-form" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-6">
        {added && <p role="status" className="pt-fade flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200"><CheckCircle2 size={16} aria-hidden className="shrink-0" />{added}</p>}

        <section aria-label={t('Identité')} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="add-first-name" label={t('Prénom')} error={fieldError.firstName}>
              <input id="add-first-name" ref={firstNameRef} data-autofocus value={firstName} maxLength={120} required aria-required onChange={(e) => setFirstName(e.target.value)} onBlur={() => firstName && markTouched('firstName')} autoComplete="off" placeholder={t('Marie')} aria-invalid={Boolean(fieldError.firstName)} aria-describedby={fieldError.firstName ? 'add-first-name-error' : undefined} className={inputClass({ invalid: Boolean(fieldError.firstName) })} />
            </Field>
            <Field id="add-last-name" label={t('Nom')} error={fieldError.lastName}>
              <input id="add-last-name" ref={lastNameRef} value={lastName} maxLength={120} required aria-required onChange={(e) => setLastName(e.target.value)} onBlur={() => lastName && markTouched('lastName')} autoComplete="off" placeholder={t('Dupont')} aria-invalid={Boolean(fieldError.lastName)} aria-describedby={fieldError.lastName ? 'add-last-name-error' : undefined} className={inputClass({ invalid: Boolean(fieldError.lastName) })} />
            </Field>
          </div>
          <Field id="add-email" label={t('E-mail professionnel')} error={fieldError.email}>
            <div className="relative">
              <FieldIcon><Mail size={15} /></FieldIcon>
              <input id="add-email" ref={emailRef} type="email" inputMode="email" value={email} maxLength={255} required aria-required onChange={(e) => { setEmail(e.target.value); setServerError(''); }} onBlur={() => { if (email.trim()) { markTouched('email'); const cleaned = extractEmail(email); if (cleaned !== email) setEmail(cleaned); } }} autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder={t('prenom.nom@entreprise.fr')} aria-invalid={Boolean(fieldError.email)} aria-describedby={fieldError.email ? 'add-email-error' : undefined} className={`${inputClass({ invalid: Boolean(fieldError.email), icon: true }).replace('h-10', 'h-11')} pr-10 ${state === 'valid' && !fieldError.email ? 'border-emerald-400 dark:border-emerald-500/60' : ''}`} />
              <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
                {fieldError.email ? <AlertCircle size={16} className="text-rose-600 dark:text-rose-400" /> : state === 'valid' ? <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400" /> : null}
              </span>
            </div>
          </Field>
        </section>

        <section aria-labelledby="add-belonging" className="space-y-5 border-t border-slate-100 pt-5 dark:border-slate-800">
          <h4 id="add-belonging" className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Rattachement')}</h4>
          <Field id="add-department" label={t('Département')} optional>
            <DepartmentCombobox id="add-department" value={department} onChange={setDepartment} known={known} loading={departmentsLoading} />
          </Field>
          {manualGroups.length > 0 && <GroupPicker groups={manualGroups} selected={groupIds} onToggle={toggle} onClear={() => setGroupIds([])} />}
          {placement?.limited && (
            <p role="note" className="rounded-lg bg-violet-50 px-3 py-2 text-[13px] leading-5 text-violet-900 dark:bg-violet-500/10 dark:text-violet-200">
              {onlyGroup
                ? t('Votre accès est limité au groupe « {group} » : la personne y sera ajoutée.', { group: onlyGroup.name })
                : scopeGroups.length > 0
                  ? t('Votre accès est limité à certains groupes : placez la personne dans l’un d’eux ({groups}).', { groups: scopeGroups.map((g) => g.name).join(', ') })
                  : t('Votre accès ne couvre aucun groupe : vous ne pouvez pas ajouter de personne.')}
            </p>
          )}
        </section>

        <ArrivalCoursesNotice people={1} />

        {notice && <p ref={noticeRef} role="alert" className="flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-3 text-sm leading-5 text-rose-900 dark:bg-rose-500/10 dark:text-rose-200"><AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0" />{notice}</p>}
        {!ready && touchedAny && missing.some((field) => !fieldError[field]) && <p id="add-missing" role="status" className="text-[13px] text-slate-600 dark:text-slate-400">{missingSentence(missing, t)}</p>}
      </form>
    </Modal>
  );
}
