"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { useToast } from '../../lib/toast-context';
import { Modal } from '../ui/Modal';
import { MemberPicker } from './MemberPicker';
import type { DepartmentSummary } from './DepartmentGroupsPanel';

export type CreatedGroup = { id: string; name: string; memberCount: number };

/**
 * One step: name the group AND pick its first members. `initialIds` lets other screens start from a selection ("create a group
 * with these 12 people"). The group and its members are created by a single API call.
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
  // 'department': an automatic group — everyone of one department, kept up to date (members are not picked by hand).
  // Starting from a selection ("a group with these 12 people") is always a hand-picked group.
  const [mode, setMode] = useState<'manual' | 'department'>('manual');
  const [department, setDepartment] = useState('');
  const { data: departments = [] } = useQuery<DepartmentSummary[]>({ queryKey: ['group-departments'], queryFn: () => apiFetch('/groups/departments'), enabled: initialIds.length === 0 });
  const free = departments.filter((d) => !d.group);
  const known = departments.find((d) => d.department.toLowerCase() === department.trim().toLowerCase());

  const create = useMutation({
    mutationFn: () => apiFetch<CreatedGroup>('/groups', { method: 'POST', body: JSON.stringify(mode === 'department' ? { name: name.trim(), departmentRule: department.trim() } : { name: name.trim(), employeeIds: [...selected] }) }),
    onSuccess: (group) => {
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['group-departments'] });
      toast.success(group.memberCount > 0 ? t('Groupe « {name} » créé avec {people}.', { name: group.name, people: t('{count, plural, one {# personne} other {# personnes}}', { count: group.memberCount }) }) : t('Groupe « {name} » créé.', { name: group.name }));
      onClose();
      onCreated?.(group);
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Création impossible')),
  });
  const valid = name.trim().length > 0 && (mode === 'manual' || department.trim().length > 0);

  return (
    <Modal
      open
      onClose={onClose}
      width="lg"
      title={t('Nouveau groupe')}
      description={t('Donnez-lui un nom et choisissez ses premiers membres. Vous pourrez en ajouter ou en retirer à tout moment.')}
      footer={<><button type="button" onClick={onClose} className="min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">{t('Annuler')}</button><button type="submit" form="create-group-form" disabled={!valid || create.isPending} className="min-h-10 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40">{create.isPending ? t('Création…') : mode === 'department' ? (known ? t('{count, plural, one {Créer avec # personne} other {Créer avec # personnes}}', { count: known.count }) : t('Créer le groupe automatique')) : selected.size > 0 ? t('{count, plural, one {Créer avec # personne} other {Créer avec # personnes}}', { count: selected.size }) : t('Créer le groupe')}</button></>}
    >
      <form id="create-group-form" onSubmit={(e) => { e.preventDefault(); if (valid) create.mutate(); }} className="space-y-5">
        <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">{t('Nom du groupe')}
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder={t('Ex. Finance, Direction, Nouveaux arrivants…')} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-sm font-normal text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400" />
        </label>
        {initialIds.length === 0 && (
          <fieldset>
            <legend className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{t('Membres')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {([
                { value: 'manual', title: t('Je choisis les membres'), text: t('Vous ajoutez et retirez les personnes vous-même.') },
                { value: 'department', title: t('Tout un département (automatique)'), text: t('Le groupe suit le département : arrivées et changements sont repris seuls.') },
              ] as const).map((option) => (
                <label key={option.value} className={`cursor-pointer rounded-xl border p-3 text-sm ${mode === option.value ? 'border-violet-400 bg-violet-50/60 dark:bg-violet-500/10' : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'}`}>
                  <input type="radio" name="group-mode" value={option.value} checked={mode === option.value} onChange={() => setMode(option.value)} className="sr-only" />
                  <span className="block font-semibold text-slate-900 dark:text-slate-100">{option.title}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-slate-500 dark:text-slate-400">{option.text}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {mode === 'department' ? (
          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">{t('Département')}
            <input
              list="group-department-options"
              value={department}
              maxLength={255}
              onChange={(e) => { const next = e.target.value; if (!name.trim() || name.trim() === department.trim()) setName(next.slice(0, 120)); setDepartment(next); }}
              placeholder={t('Ex. Finance')}
              className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-sm font-normal text-slate-900 dark:text-slate-100 outline-none focus:border-violet-400"
            />
            <datalist id="group-department-options">{free.map((d) => <option key={d.department} value={d.department}>{t('{count, plural, one {# personne} other {# personnes}}', { count: d.count })}</option>)}</datalist>
            <span className="mt-1 block font-normal text-slate-400 dark:text-slate-500">
              {known ? (known.group ? t('Le groupe « {name} » suit déjà ce département.', { name: known.group.name }) : t('{people} aujourd’hui, et toutes celles qui rejoindront ce département.', { people: t('{count, plural, one {# personne} other {# personnes}}', { count: known.count }) })) : department.trim() ? t('Personne n’a encore ce département : le groupe se remplira dès qu’une fiche, un import ou l’annuaire l’indiquera.') : free.length > 0 ? t('Départements connus : {list}', { list: `${free.slice(0, 4).map((d) => d.department).join(', ')}${free.length > 4 ? '…' : ''}` }) : t('Le département vient de la fiche de chaque personne, de l’import CSV ou de votre annuaire (Microsoft Entra, Google Workspace).')}
            </span>
          </label>
        ) : (
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{t('Membres')} <span className="font-normal text-slate-400 dark:text-slate-500">{t('· facultatif')}</span></p>
            <MemberPicker selected={selected} onChange={setSelected} preselectedCount={initialIds.length} />
          </div>
        )}
      </form>
    </Modal>
  );
}
