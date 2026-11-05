"use client";

import { Users } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import type { Overview } from '../../../../lib/risk';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { GroupsTable } from '../../../../components/risk/GroupsTable';
import { PrivacyNote } from '../../../../components/risk/PrivacyNote';

/** Risk group by group. A group with fewer than 5 measured people is never detailed (nobody can be singled out). */
export default function RiskGroupsPage() {
  const { data, isLoading, isError, refetch } = useQuery<Overview>({ queryKey: ['risk', 'overview', '90d', null], queryFn: () => apiFetch('/risk/overview?period=90d') });
  const groups = data?.groups ?? [];
  return (
    <div className="space-y-5">
      <header className="min-w-0">
        <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Risque par groupe</h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">Comparez vos équipes. Un groupe n’a de score qu’à partir de {data?.minGroupSize ?? 5} personnes mesurées, pour que personne ne soit identifiable.</p>
      </header>
      {isLoading && <div role="status" aria-label="Chargement" className="h-48 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}
      {isError && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">Impossible de charger les groupes. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></p>}
      {data && groups.length === 0 && <EmptyState icon={Users} title="Aucun groupe à comparer" description="Créez des groupes d’employés (services, sites…) pour comparer leur risque." />}
      {groups.length > 0 && <GroupsTable groups={groups} minGroupSize={data?.minGroupSize ?? 5} />}
      <PrivacyNote />
    </div>
  );
}
