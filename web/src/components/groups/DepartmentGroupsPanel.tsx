"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus, Sparkles } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { useToast } from '../../lib/toast-context';

export type DepartmentSummary = { department: string; count: number; group: { id: string; name: string } | null };
type CreatedFromDepartments = { created: Array<{ id: string; name: string; memberCount: number }>; skipped: Array<{ department: string; reason: string }> };

/**
 * "One group per department" in one click. Departments come from the people themselves (Microsoft Entra, CSV import or typed
 * by hand); each group created here is automatic — it follows the department, now and at every later change or sync.
 * Shown only while some department has no group yet.
 */
export function DepartmentGroupsPanel({ onCreated }: { onCreated?: (groupId: string) => void }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: departments = [] } = useQuery<DepartmentSummary[]>({ queryKey: ['group-departments'], queryFn: () => apiFetch('/groups/departments') });
  const missing = departments.filter((d) => !d.group);

  const create = useMutation({
    mutationFn: (list: string[]) => apiFetch<CreatedFromDepartments>('/groups/from-departments', { method: 'POST', body: JSON.stringify({ departments: list }) }),
    onSuccess: (result) => {
      for (const key of ['groups', 'group-departments', 'employees', 'group-members']) void queryClient.invalidateQueries({ queryKey: [key] });
      if (result.created.length > 0) toast.success(result.created.length === 1 ? t('Groupe « {name} » créé avec {people}.', { name: result.created[0].name, people: t('{count, plural, one {# personne} other {# personnes}}', { count: result.created[0].memberCount }) }) : t('{count} groupes automatiques créés.', { count: result.created.length }));
      for (const skip of result.skipped) toast.error(t('{department} : {reason}', { department: skip.department, reason: skip.reason }));
      if (result.created.length === 1) onCreated?.(result.created[0].id);
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Création impossible')),
  });

  if (missing.length === 0) return null;
  return (
    <section aria-labelledby="departments-title" className="rounded-2xl border border-violet-100 bg-violet-50/50 p-5 dark:border-violet-500/20 dark:bg-violet-500/5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="departments-title" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><Sparkles size={15} aria-hidden className="text-violet-600" />{t('Des départements n’ont pas encore de groupe')}</h3>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Un groupe automatique réunit tout le département et se met à jour seul : arrivée, changement de service ou synchronisation de l’annuaire. Pratique pour cibler une campagne ou comparer les résultats par service.')}</p>
        </div>
        {missing.length > 1 && (
          <button type="button" onClick={() => create.mutate(missing.map((d) => d.department))} disabled={create.isPending} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-slate-950 px-3.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"><Plus size={15} aria-hidden />{t('Créer les {count} groupes', { count: missing.length })}</button>
        )}
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {missing.map((d) => (
          <li key={d.department}>
            <button type="button" onClick={() => create.mutate([d.department])} disabled={create.isPending} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-violet-300 hover:text-violet-700 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <Building2 size={13} aria-hidden />{d.department}<span className="font-normal text-slate-400 dark:text-slate-500">{d.count}</span><Plus size={12} aria-hidden className="text-violet-600" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
