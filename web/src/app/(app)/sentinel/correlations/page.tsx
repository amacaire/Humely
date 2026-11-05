"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { buttonClass, cardClass, Chip, FilterSelect, LoadError, Loading, PageHeader } from '../../../../components/sentinel/ui';
import { Pagination } from '../../../../components/ui/Pagination';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { CORRELATION_META, CORRELATION_METHOD, dateTime, type CorrelationStatus, type Paged } from '../../../../lib/sentinel';
import { useToast } from '../../../../lib/toast-context';

type Side = { id: string; displayName: string | null; principalName: string | null; accountName: string | null; enabled: boolean | null } | null;
type Row = { id: string; status: CorrelationStatus; method: string; confidence: number; adminDecision: 'CONFIRMED' | 'REJECTED' | null; decidedBy: string | null; decidedAt: string | null; cloud: Side; local: Side };

const name = (side: Side) => side?.displayName ?? side?.principalName ?? side?.accountName ?? 'Compte retiré';
const SideCell = ({ side, label }: { side: Side; label: string }) => (
  <div className="min-w-0">
    <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
    {side ? <Link href={`/sentinel/identities/${side.id}`} className="block truncate text-sm font-semibold text-slate-900 hover:underline dark:text-slate-100">{name(side)}</Link> : <p className="text-sm text-slate-500">Compte retiré</p>}
    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{side?.principalName ?? side?.accountName ?? ''}</p>
  </div>
);

export default function SentinelCorrelationsPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const client = useQueryClient();
  const canDecide = hasPermission('sentinel.admin');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ page: String(page), limit: '25', ...(status ? { status } : {}) });
  const query = useQuery<Paged<Row> & { counts: Record<string, number> }>({ queryKey: ['sentinel', 'correlations', params.toString()], queryFn: () => apiFetch(`/sentinel/correlations?${params}`), placeholderData: keepPreviousData });
  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'CONFIRMED' | 'REJECTED' | null }) => apiFetch(`/sentinel/correlations/${id}`, { method: 'PATCH', body: JSON.stringify({ decision }) }),
    onSuccess: () => { toast.success('Décision enregistrée dans le journal d’audit.'); void client.invalidateQueries({ queryKey: ['sentinel'] }); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Corrélations" description="Quels comptes cloud et locaux appartiennent à la même personne. Seuls les identifiants techniques de synchronisation peuvent confirmer ; un UPN seul ne suffit jamais, et un nom d’affichage ne compte pas." />
      <div className="flex flex-wrap items-center gap-3">
        <FilterSelect label="Statut" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: '', label: 'Tous les statuts' }, ...(Object.keys(CORRELATION_META) as CorrelationStatus[]).map((s) => ({ value: s, label: `${CORRELATION_META[s].label}${query.data?.counts?.[s] ? ` (${query.data.counts[s]})` : ''}` }))]} />
        <p className="text-xs text-slate-600 dark:text-slate-400">Les comptes synchronisés sans correspondant apparaissent dans les constats (contrôle « sans compte local retrouvé »).</p>
      </div>
      {query.isLoading ? <Loading /> : query.isError ? <LoadError error={query.error} onRetry={() => void query.refetch()} /> : query.data && query.data.data.length === 0 ? (
        <div className={`${cardClass} px-6 py-10 text-center`}><p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Aucune corrélation à afficher.</p><p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">Il faut une connexion Microsoft 365 et une connexion Active Directory collectées pour rapprocher des comptes.</p></div>
      ) : query.data && (
        <div className={`${cardClass} overflow-hidden`}>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {query.data.data.map((row) => (
              <li key={row.id} className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto] lg:items-center">
                <SideCell side={row.cloud} label="Compte cloud" />
                <SideCell side={row.local} label="Compte local" />
                <div className="min-w-0 text-xs text-slate-600 dark:text-slate-400">
                  <Chip meta={CORRELATION_META[row.status]} title={CORRELATION_META[row.status].help} />
                  <p className="mt-1">{CORRELATION_METHOD[row.method] ?? row.method} · confiance {row.confidence} / 100</p>
                  {row.adminDecision && <p className="mt-0.5">Décidé par {row.decidedBy}, le {dateTime(row.decidedAt)}</p>}
                  {row.cloud && row.local && row.cloud.enabled !== row.local.enabled && <p className="mt-0.5 text-amber-800 dark:text-amber-300">États différents entre les deux sources.</p>}
                </div>
                {canDecide && (
                  <div className="flex flex-wrap gap-2">
                    {row.status !== 'CONFIRMED' && <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ id: row.id, decision: 'CONFIRMED' })} className={buttonClass}>Confirmer</button>}
                    {row.status !== 'REJECTED' && <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ id: row.id, decision: 'REJECTED' })} className={buttonClass}>Rejeter</button>}
                    {row.adminDecision && <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ id: row.id, decision: null })} className={buttonClass}>Annuler ma décision</button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <Pagination page={query.data.page} pageSize={query.data.limit} total={query.data.total} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
