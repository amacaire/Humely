"use client";

import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';

export type WizardEmployee = { id: string; email: string; firstName: string; lastName: string };
export type WizardGroup = { id: string; name: string; memberCount: number };

type Props = {
  employees: WizardEmployee[];
  groups: WizardGroup[];
  groupIds: string[];
  employeeIds: string[];
  onToggleGroup: (id: string) => void;
  onToggleEmployee: (id: string) => void;
  onSelectEmployees: (ids: string[]) => void;
  onClearEmployees: () => void;
};

/** Who receives the simulation: groups and/or individual people, with search and bulk selection. */
export function AudienceSection({ employees, groups, groupIds, employeeIds, onToggleGroup, onToggleEmployee, onSelectEmployees, onClearEmployees }: Props) {
  const [search, setSearch] = useState('');
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term ? employees.filter((e) => `${e.firstName} ${e.lastName} ${e.email}`.toLowerCase().includes(term)) : employees;
  }, [employees, search]);
  const allVisibleSelected = visible.length > 0 && visible.every((e) => employeeIds.includes(e.id));

  return (
    <div className="space-y-5">
      {groups.length > 0 && (
        <div>
          <p id="wizard-groups" className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-400">Groupes</p>
          <div role="group" aria-labelledby="wizard-groups" className="flex flex-wrap gap-2">
            {groups.map((group) => {
              const on = groupIds.includes(group.id);
              return (
                <button key={group.id} type="button" aria-pressed={on} onClick={() => onToggleGroup(group.id)} className={`min-h-9 rounded-full border px-3.5 text-xs font-medium outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 ${on ? 'border-violet-400 bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300' : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                  {group.name} <span className={on ? 'text-violet-500' : 'text-slate-400 dark:text-slate-500'}>· {group.memberCount}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">Personnes <span className="font-normal text-slate-400 dark:text-slate-500">· {employeeIds.length} sélectionnée{employeeIds.length > 1 ? 's' : ''}</span></p>
          <div className="flex gap-2 text-xs font-semibold">
            <button type="button" onClick={() => (allVisibleSelected ? onClearEmployees() : onSelectEmployees(visible.map((e) => e.id)))} disabled={visible.length === 0} className="rounded-lg px-2 py-1 text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-500/15 disabled:opacity-40">{allVisibleSelected ? 'Tout désélectionner' : search ? 'Sélectionner les résultats' : 'Tout sélectionner'}</button>
            {employeeIds.length > 0 && !allVisibleSelected && <button type="button" onClick={onClearEmployees} className="rounded-lg px-2 py-1 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">Effacer</button>}
          </div>
        </div>
        <div className="relative">
          <Search size={14} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un nom ou une adresse…" aria-label="Rechercher une personne" className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-violet-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
        </div>
        <div className="mt-2 max-h-64 overflow-y-auto rounded-xl border border-slate-100 dark:border-slate-800 p-1.5">
          {visible.map((employee) => (
            <label key={employee.id} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-violet-500">
              <input type="checkbox" checked={employeeIds.includes(employee.id)} onChange={() => onToggleEmployee(employee.id)} className="h-4 w-4 accent-violet-600" />
              <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-200">{employee.firstName} {employee.lastName}</span>
              <span className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">{employee.email}</span>
            </label>
          ))}
          {visible.length === 0 && <p className="px-2 py-6 text-center text-xs text-slate-400 dark:text-slate-500">{employees.length === 0 ? 'Aucun employé. Ajoutez-en depuis la page Employés.' : 'Aucun résultat.'}</p>}
        </div>
      </div>
    </div>
  );
}
