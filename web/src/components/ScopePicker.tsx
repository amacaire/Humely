"use client";

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';

type Group = { id: string; name: string };

/**
 * Group-scoped access (docs/audits/permissions-audit.md §J action #17). `null` = every employee
 * (the default, unchanged behavior); an array = only employees in at least one of these groups.
 * Applies to employee-level views (employees, campaign recipients, training assignments, individual
 * risk scores) — never to organization-wide aggregates, which stay unscoped.
 */
export function ScopePicker({ value, onChange }: { value: string[] | null; onChange: (next: string[] | null) => void }) {
  const { data: groups = [] } = useQuery<Group[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups') });
  const restricted = value !== null;

  function toggle(id: string) {
    const current = value ?? [];
    onChange(current.includes(id) ? current.filter((g) => g !== id) : [...current, id]);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-600 dark:text-slate-400">
        <label className="flex items-center gap-2"><input type="radio" checked={!restricted} onChange={() => onChange(null)} className="accent-violet-600" />Tous les employés</label>
        <label className="flex items-center gap-2"><input type="radio" checked={restricted} onChange={() => onChange(value ?? [])} className="accent-violet-600" />Seulement certains groupes</label>
      </div>
      {restricted && (
        groups.length === 0 ? (
          <p className="text-xs text-amber-700">Aucun groupe n’existe encore — créez-en un dans Employés → Groupes.</p>
        ) : (
          <div className="grid gap-1.5 sm:grid-cols-2">
            {groups.map((g) => (
              <label key={g.id} className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">
                <input type="checkbox" checked={value!.includes(g.id)} onChange={() => toggle(g.id)} className="h-3.5 w-3.5 accent-violet-600" />
                {g.name}
              </label>
            ))}
          </div>
        )
      )}
      {restricted && value!.length === 0 && groups.length > 0 && <p className="text-xs text-amber-700">Aucun groupe coché : cette personne ne verra aucun employé.</p>}
      <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">S’applique aux fiches employés, destinataires de campagne, formations assignées et scores de risque individuels. Les statistiques globales de l’organisation restent visibles en entier.</p>
    </div>
  );
}
