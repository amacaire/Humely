"use client";

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { History, Search } from 'lucide-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { auditActionLabel } from '../../../../lib/audit-labels';
import { ACTIVITY_KINDS, groupByBatch, type ActivityResponse } from '../../../../lib/portfolio-advanced';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { Pagination } from '../../../../components/ui/Pagination';
import { PortfolioNav } from '../../../../components/portfolio/PortfolioNav';

const input = 'h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900';
const when = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * "Mon activité" — what YOU did across your clients: the entries written under your own address, in the clients you still belong to. A colleague's actions are
 * not here, nor those of a client you left. Grouped actions are folded by batch.
 */
export default function ActivityPage() {
  const [kind, setKind] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { const id = setTimeout(() => { setSearch(searchInput); setPage(1); }, 250); return () => clearTimeout(id); }, [searchInput]);
  const qs = new URLSearchParams({ ...(kind ? { kind } : {}), ...(search ? { search } : {}), ...(page > 1 ? { page: String(page) } : {}) }).toString();
  const { data, isLoading, isError, isFetching, refetch } = useQuery<ActivityResponse>({ queryKey: ['portfolio-activity', qs], queryFn: () => apiFetch(`/portfolio/activity${qs ? `?${qs}` : ''}`), placeholderData: keepPreviousData });
  const groups = groupByBatch(data?.items ?? []);

  return (
    <div className="mx-auto max-w-[1450px] space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Mon activité</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Mes actions sur tous mes clients, de la plus récente à la plus ancienne.</p>
      </div>
      <PortfolioNav />
      <div className="flex flex-wrap items-center gap-2">
        <select value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }} aria-label="Type d’action" className={input}>{ACTIVITY_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</select>
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs"><Search size={14} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Rechercher un client" aria-label="Rechercher un client" className={`${input} w-full pl-8`} /></div>
        <span className="text-xs text-slate-600 dark:text-slate-400" aria-live="polite">{data ? `${data.total} action${data.total > 1 ? 's' : ''}` : ''}{isFetching && !isLoading ? ' …' : ''}</span>
      </div>
      {isLoading ? <p className="text-sm text-slate-600 dark:text-slate-400">Chargement…</p>
        : isError ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">Le journal n’a pas pu être chargé. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></div>
        : !data || data.items.length === 0 ? <EmptyState icon={History} title="Aucune action" description={kind || search ? 'Aucune action ne correspond à ces filtres.' : 'Vos actions sur vos clients apparaîtront ici.'} />
        : (
          <div className={`overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${isFetching ? 'opacity-70' : ''}`}>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {groups.map((g) => (
                <li key={g.key} className="px-4 py-3 sm:px-5">
                  {g.items.length > 1 && <p className="text-xs font-bold text-violet-800 dark:text-violet-300">{auditActionLabel(g.items[0].action)} · {g.items.length} clients · lot {g.batchId?.slice(0, 8)}</p>}
                  <ul className={g.items.length > 1 ? 'mt-1 space-y-1 border-l-2 border-slate-200 pl-3 dark:border-slate-700' : ''}>
                    {g.items.map((i) => (
                      <li key={i.id} className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                        <span className="min-w-0 text-slate-900 dark:text-slate-100">{g.items.length === 1 && <>{auditActionLabel(i.action)} · </>}<Link href={`/organizations/${i.clientId}`} className="font-semibold underline-offset-2 hover:underline">{i.clientName}</Link>{typeof i.detail.message === 'string' && <span className="text-slate-600 dark:text-slate-400"> — {i.detail.message}</span>}</span>
                        <span className="shrink-0 text-xs text-slate-600 dark:text-slate-400">{when(i.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
            {data.pages > 1 && <div className="border-t border-slate-100 dark:border-slate-800"><Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={setPage} /></div>}
          </div>
        )}
    </div>
  );
}
