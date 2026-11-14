"use client";

import { Users } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import type { Overview } from '../../../../lib/risk';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { GroupsTable } from '../../../../components/risk/GroupsTable';
import { PrivacyNote } from '../../../../components/risk/PrivacyNote';

/** Maturity group by group. A group measured on too few people — or deducible from other figures shown — is never detailed (nobody can be singled out). */
export default function RiskGroupsPage() {
  const { data, isLoading, isError, refetch } = useQuery<Overview>({ queryKey: ['risk', 'overview', '90d', null], queryFn: () => apiFetch('/risk/overview?period=90d') });
  const groups = data?.groups ?? [];
  return (
    <div className="space-y-5">
      <header className="min-w-0">
        <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Groupes</h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">Où la maturité est la plus basse, équipe par équipe. Un groupe n’est affiché qu’à partir de {data?.minGroupSize ?? 5} personnes mesurées, et pas s’il permettrait de retrouver les résultats de quelques personnes à partir d’autres chiffres.</p>
      </header>
      {isLoading && <div role="status" aria-label="Chargement" className="h-48 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}
      {isError && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">Impossible de charger les groupes. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></p>}
      {data && groups.length === 0 && <EmptyState icon={Users} title="Aucun groupe à comparer" description="Créez des groupes de collaborateurs (services, sites…) pour suivre leur maturité." />}
      {groups.length > 0 && <GroupsTable groups={groups} minGroupSize={data?.minGroupSize ?? 5} />}
      <PrivacyNote minGroupSize={data?.minGroupSize} />
    </div>
  );
}
