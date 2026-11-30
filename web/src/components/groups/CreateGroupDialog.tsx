"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, FolderPlus, Loader2 } from 'lucide-react';
import { apiFetch, HttpError } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { useToast } from '../../lib/toast-context';
import { chooseDepartment, formProblems, GROUP_NAME_MAX, MAX_NEW_GROUP_MEMBERS, recapSentence, type GroupDepartment } from '../../lib/group-create';
import { Modal } from '../ui/Modal';
import { DepartmentRuleField } from './DepartmentRuleField';
import { GroupModeChoice, type GroupMode } from './GroupModeChoice';
import { MemberPicker } from './MemberPicker';

export type CreatedGroup = { id: string; name: string; memberCount: number };

/**
 * A group is made in one screen, in the order a person decides: its name, how it is composed (by hand, or following a department), then who is in it. A
 * hand-made group shows its members as they are chosen; an automatic one shows the department's people instead of asking to choose any. The footer says,
 * in one line, what is about to be created. `initialIds` lets other screens start from a selection ("a group with these 12 people"): then the group is
 * always hand-made. The group and its members are created by a single API call.
 */
export function CreateGroupDialog({ open, ...rest }: { open: boolean; onClose: () => void; onCreated?: (group: CreatedGroup) => void; initialIds?: string[] }) {
  // Mounted only while open: every opening starts from a clean form (name empty, selection = initialIds).
  return open ? <CreateGroupForm {...rest} /> : null;
}

function CreateGroupForm({ onClose, onCreated, initialIds = [] }: { onClose: () => void; onCreated?: (group: CreatedGroup) => void; initialIds?: string[] }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialIds));
  const [mode, setMode] = useState<GroupMode>('manual');
  const [department, setDepartment] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const [nameError, setNameError] = useState('');
  const [departmentError, setDepartmentError] = useState('');
  const [notice, setNotice] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  // Set the instant a submission starts, before React has re-rendered: two clicks in the same breath send one request, not two.
  const submitting = useRef(false);
  const fromSelection = initialIds.length > 0;

  const { data: departments = [], isLoading: departmentsLoading } = useQuery<GroupDepartment[]>({ queryKey: ['group-departments'], queryFn: () => apiFetch('/groups/departments'), enabled: !fromSelection });
  const choice = chooseDepartment(department, departments);
  const state = { name, mode, department, members: selected.size };
  const problems = formProblems(state, departments);
  const valid = !problems.name && !problems.department && !problems.tooMany;
  const showNameError = nameError || ((nameTouched || attempted) && problems.name ? t('Donnez un nom au groupe.') : '');
  const showDepartmentError = departmentError || (problems.department === 'taken' && choice.kind === 'taken' ? t('Le groupe « {name} » suit déjà ce département : un département ne peut avoir qu’un groupe automatique.', { name: choice.groupName }) : attempted && problems.department === 'empty' ? t('Choisissez le département que ce groupe doit suivre.') : '');

  useEffect(() => { if (notice) noticeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [notice]);

  const create = useMutation({
    onSettled: () => { submitting.current = false; },
    mutationFn: () => apiFetch<CreatedGroup>('/groups', { method: 'POST', body: JSON.stringify(mode === 'department' ? { name: name.trim(), departmentRule: department.trim() } : { name: name.trim(), employeeIds: [...selected] }) }),
    onSuccess: (group) => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['group-departments'] });
      void queryClient.invalidateQueries({ queryKey: ['picker'] });
      toast.success(group.memberCount > 0 ? t('Groupe « {name} » créé avec {people}.', { name: group.name, people: t('{count, plural, one {# personne} other {# personnes}}', { count: group.memberCount }) }) : t('Groupe « {name} » créé.', { name: group.name }));
      onClose();
      onCreated?.(group);
    },
    onError: (cause) => {
      const message = cause instanceof Error && cause.message ? cause.message : t('Création impossible');
      // « Same name » belongs to the name field, « department already followed » to the department field; anything else (rights, a limit, the server) is said above the buttons.
      if (cause instanceof HttpError && cause.status === 409 && /nom/i.test(message)) { setNameError(message); nameRef.current?.focus(); }
      else if (cause instanceof HttpError && cause.status === 409 && /département/i.test(message)) setDepartmentError(message);
      else setNotice(message);
    },
  });

  function submit() {
    if (create.isPending || submitting.current) return;
    setAttempted(true);
    if (!valid) { if (problems.name) nameRef.current?.focus(); return; }
    submitting.current = true; setNotice('');
    create.mutate();
  }

  const close = () => { if (!create.isPending) onClose(); };

  return (
    <Modal
      open
      onClose={close}
      closeOnBackdrop={false}
      variant="form"
      width="wide"
      icon={<FolderPlus size={18} />}
      title={t('Nouveau groupe')}
      description={t('Réunissez des personnes pour cibler une campagne ou une formation en un clic.')}
      footer={
        <>
          <p aria-live="polite" className="min-w-0 max-w-full text-[13px] leading-5 text-slate-600 sm:max-w-md dark:text-slate-400"><span className="font-semibold text-slate-900 dark:text-slate-100">{t('Vous créez :')}</span> {recapSentence(state, departments, t)}</p>
          <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
            <button type="button" onClick={close} disabled={create.isPending} className="inline-flex min-h-11 flex-none items-center justify-center rounded-xl px-4 text-sm font-semibold text-slate-600 outline-none transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800">{t('Annuler')}</button>
            <button type="submit" form="create-group-form" aria-disabled={!valid || create.isPending} onClick={(event) => { if (!valid) { event.preventDefault(); submit(); } }} className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 sm:flex-none dark:focus-visible:ring-offset-slate-900 ${valid ? 'bg-slate-950 text-white shadow-sm hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500' : 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-500'} ${create.isPending ? 'cursor-wait' : ''}`}>
              {create.isPending ? <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Check size={15} aria-hidden />}
              {create.isPending ? t('Création…') : t('Créer le groupe')}
            </button>
          </div>
        </>
      }
    >
      <form id="create-group-form" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-7">
        <div>
          <label htmlFor="group-name" className="block text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Nom du groupe')}</label>
          <input id="group-name" ref={nameRef} data-autofocus required aria-required value={name} onChange={(e) => { setName(e.target.value); setNameError(''); }} onBlur={() => name && setNameTouched(true)} maxLength={GROUP_NAME_MAX} autoComplete="off" placeholder={t('Ex. Finance, Direction, Nouveaux arrivants…')} aria-invalid={Boolean(showNameError)} aria-describedby={showNameError ? 'group-name-error' : undefined} className={`mt-2 h-12 w-full rounded-xl border bg-white px-4 text-base text-slate-950 outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-slate-500 focus:ring-4 motion-reduce:transition-none sm:text-[15px] dark:bg-slate-950 dark:text-slate-100 ${showNameError ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/10' : 'border-slate-200 focus:border-violet-400 focus:ring-violet-500/10 dark:border-slate-700'}`} />
          {showNameError && <p id="group-name-error" role="alert" className="mt-1.5 text-[13px] font-medium text-rose-700 dark:text-rose-300">{showNameError}</p>}
        </div>

        {!fromSelection && <GroupModeChoice value={mode} onChange={(next) => { setMode(next); setNotice(''); }} disabled={create.isPending} />}

        {mode === 'department' ? (
          <div className="pt-fade">
            <DepartmentRuleField value={department} onChange={(next) => { if (!name.trim() || name.trim() === department.trim()) setName(next.slice(0, GROUP_NAME_MAX)); setDepartment(next); setDepartmentError(''); }} known={departments} loading={departmentsLoading} error={showDepartmentError} />
          </div>
        ) : (
          <section aria-labelledby="group-members" className="pt-fade">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
              <h3 id="group-members" className="text-sm font-semibold text-slate-950 dark:text-slate-100">{fromSelection ? t('Membres de départ') : t('Membres')}</h3>
              <p className="text-[13px] text-slate-600 dark:text-slate-400">{fromSelection ? t('Vous pouvez compléter ou retirer des personnes avant de créer le groupe.') : t('Facultatif : vous pourrez en ajouter ensuite.')}</p>
            </div>
            <MemberPicker selected={selected} onChange={setSelected} initialIds={initialIds} />
            {problems.tooMany && <p role="alert" className="mt-3 flex items-start gap-2 text-[13px] font-medium text-rose-700 dark:text-rose-300"><AlertCircle size={14} aria-hidden className="mt-0.5 shrink-0" />{t('Un groupe peut compter {max} personnes au plus à sa création. Retirez-en, vous pourrez en ajouter d’autres ensuite.', { max: MAX_NEW_GROUP_MEMBERS })}</p>}
          </section>
        )}

        {notice && <p ref={noticeRef} role="alert" className="flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-3 text-sm leading-5 text-rose-900 dark:bg-rose-500/10 dark:text-rose-200"><AlertCircle size={16} aria-hidden className="mt-0.5 shrink-0" />{notice}</p>}
      </form>
    </Modal>
  );
}
