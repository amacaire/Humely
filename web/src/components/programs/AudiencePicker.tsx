"use client";

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Search, Users, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';

export type AudienceValue = {
  type: 'ALL_EMPLOYEES' | 'SELECTION';
  groupIds: string[];
  employeeIds: string[];
};

type Group = { id: string; name: string; memberCount: number };
type Employee = { id: string; firstName: string; lastName: string; email: string };

const MAX_LISTED_PEOPLE = 300;

function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

/** The people list endpoint answers either a bare array or a paginated object, depending on the query. */
export function asList<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  const obj = value as { data?: T[]; items?: T[] } | null;
  return obj?.data ?? obj?.items ?? [];
}

function initials(person: Employee) {
  return `${person.firstName.charAt(0)}${person.lastName.charAt(0)}`.toUpperCase();
}

function Checkbox({ checked }: { checked: boolean }) {
  return (
    <span aria-hidden className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${checked ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'}`}>
      {checked && <Check size={11} strokeWidth={3} />}
    </span>
  );
}

export function AudiencePicker({ value, onChange }: { value: AudienceValue; onChange: (next: AudienceValue) => void }) {
  const [tab, setTab] = useState<'groups' | 'people'>('groups');
  const [search, setSearch] = useState('');
  const { data: groups = [] } = useQuery<Group[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups') });
  const { data: employeesRaw } = useQuery<unknown>({ queryKey: ['employees', 'picker'], queryFn: () => apiFetch('/employees') });
  const employees = useMemo(() => asList<Employee>(employeesRaw), [employeesRaw]);

  const term = search.trim().toLowerCase();
  const visibleGroups = groups.filter((g) => !term || g.name.toLowerCase().includes(term));
  const visiblePeople = useMemo(() => {
    const matching = search.trim() ? employees.filter((e) => `${e.firstName} ${e.lastName} ${e.email}`.toLowerCase().includes(search.trim().toLowerCase())) : employees;
    return matching.slice(0, MAX_LISTED_PEOPLE);
  }, [employees, search]);

  const set = (patch: Partial<AudienceValue>) => onChange({ ...value, ...patch });
  const chosenGroups = groups.filter((g) => value.groupIds.includes(g.id));
  const chosenPeople = employees.filter((e) => value.employeeIds.includes(e.id));
  const selectionCount = value.groupIds.length + value.employeeIds.length;

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Type d'audience" className="grid gap-3 sm:grid-cols-2">
        {([
          { key: 'ALL_EMPLOYEES', title: 'Tout le personnel', text: 'Chaque cycle concerne toutes les personnes actives.' },
          { key: 'SELECTION', title: 'Groupes et personnes', text: 'Choisissez précisément qui est concerné.' },
        ] as const).map((option) => {
          const active = value.type === option.key;
          return (
            <button
              key={option.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => set({ type: option.key })}
              className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${active ? 'border-violet-400 bg-violet-50/60 ring-1 ring-violet-200' : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
            >
              <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-violet-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}><Users size={15} aria-hidden /></span>
              <span className="min-w-0">
                <span className={`block text-sm font-semibold ${active ? 'text-violet-800' : 'text-slate-800 dark:text-slate-200'}`}>{option.title}</span>
                <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{option.text}</span>
              </span>
            </button>
          );
        })}
      </div>

      {value.type === 'SELECTION' && (
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800 px-3 py-2.5">
            {selectionCount === 0 && <p className="text-xs text-slate-400 dark:text-slate-500">Aucune cible pour le moment.</p>}
            {chosenGroups.map((g) => (
              <span key={g.id} className="inline-flex items-center gap-1 rounded-full bg-violet-100 py-0.5 pl-2.5 pr-1 text-[11px] font-semibold text-violet-800">
                {g.name}
                <button type="button" aria-label={`Retirer le groupe ${g.name}`} onClick={() => set({ groupIds: toggle(value.groupIds, g.id) })} className="rounded-full p-0.5 hover:bg-violet-200"><X size={11} /></button>
              </span>
            ))}
            {chosenPeople.map((e) => (
              <span key={e.id} className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-slate-900 py-0.5 pl-2.5 pr-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 ring-1 ring-slate-200 dark:ring-slate-700">
                {e.firstName} {e.lastName}
                <button type="button" aria-label={`Retirer ${e.firstName} ${e.lastName}`} onClick={() => set({ employeeIds: toggle(value.employeeIds, e.id) })} className="rounded-full p-0.5 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={11} /></button>
              </span>
            ))}
          </div>

          <div className="flex flex-col gap-2 border-b border-slate-100 dark:border-slate-800 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
            <div role="tablist" aria-label="Choisir dans" className="flex gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
              {([
                ['groups', `Groupes (${groups.length})`],
                ['people', `Personnes (${employees.length})`],
              ] as const).map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`rounded-md px-3 py-1 text-xs font-semibold ${tab === key ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'}`}>{label}</button>
              ))}
            </div>
            <label className="relative">
              <Search size={13} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tab === 'groups' ? 'Rechercher un groupe' : 'Rechercher une personne'} aria-label={tab === 'groups' ? 'Rechercher un groupe' : 'Rechercher une personne'} className="w-full rounded-lg border border-slate-200 dark:border-slate-800 py-1.5 pl-8 pr-3 text-xs sm:w-56" />
            </label>
          </div>

          <ul className="max-h-72 divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto" role="listbox" aria-multiselectable="true" aria-label={tab === 'groups' ? 'Groupes' : 'Personnes'}>
            {tab === 'groups' && visibleGroups.map((g) => {
              const checked = value.groupIds.includes(g.id);
              return (
                <li key={g.id}>
                  <button type="button" role="option" aria-selected={checked} onClick={() => set({ groupIds: toggle(value.groupIds, g.id) })} className={`flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 ${checked ? 'bg-violet-50/40' : ''}`}>
                    <Checkbox checked={checked} />
                    <span className="flex-1 text-sm text-slate-800 dark:text-slate-200">{g.name}</span>
                    <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">{g.memberCount} pers.</span>
                  </button>
                </li>
              );
            })}
            {tab === 'groups' && visibleGroups.length === 0 && <li className="px-3 py-6 text-center text-xs text-slate-400 dark:text-slate-500">{groups.length === 0 ? 'Aucun groupe créé.' : 'Aucun groupe ne correspond.'}</li>}

            {tab === 'people' && visiblePeople.map((e) => {
              const checked = value.employeeIds.includes(e.id);
              return (
                <li key={e.id}>
                  <button type="button" role="option" aria-selected={checked} onClick={() => set({ employeeIds: toggle(value.employeeIds, e.id) })} className={`flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 ${checked ? 'bg-violet-50/40' : ''}`}>
                    <Checkbox checked={checked} />
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400">{initials(e)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-slate-800 dark:text-slate-200">{e.firstName} {e.lastName}</span>
                      <span className="block truncate text-[11px] text-slate-400 dark:text-slate-500">{e.email}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {tab === 'people' && visiblePeople.length === 0 && <li className="px-3 py-6 text-center text-xs text-slate-400 dark:text-slate-500">{employees.length === 0 ? 'Aucune personne active.' : 'Aucune personne ne correspond.'}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
