"use client";

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { LogOut, Search, UserPlus } from 'lucide-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { cellText, reachLine, type BulkRun, type PersonDetail, type TeamPerson, type TeamResponse } from '../../../../lib/portfolio-tools';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { Pagination } from '../../../../components/ui/Pagination';
import { BulkRunPanel } from '../../../../components/portfolio/BulkRunPanel';
import { InvitePanel, useRefreshPortfolio } from '../../../../components/portfolio/BulkPanels';
import { PageLoading, PortfolioShell } from '../../../../components/portfolio/PortfolioShell';
import { apiScopeParams, isAll } from '../../../../lib/portfolio-scope';
import { useScope } from '../../../../lib/use-scope';
import { Users } from 'lucide-react';

const input = 'h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900';
const CELL_TONE = { OWNER: 'text-violet-800 dark:text-violet-300', ADMIN: 'text-slate-900 dark:text-slate-100', ANALYST: 'text-slate-600 dark:text-slate-400' } as const;

/** A colleague leaves: the preview lists every client where their access would end and which ones refuse (rights, hierarchy, last owner). */
function OffboardPanel({ person, onClose }: { person: TeamPerson; onClose: () => void }) {
  const refresh = useRefreshPortfolio();
  const detail = useQuery<PersonDetail>({ queryKey: ['portfolio-team', 'person', person.userId], queryFn: () => apiFetch(`/portfolio/team/${person.userId}`) });
  const n = detail.data?.clients.length ?? person.counts.total;
  return (
    <BulkRunPanel
      open onClose={onClose}
      title={`Départ de ${person.name}`}
      description={`${person.email} perd son accès à ${n} client${n > 1 ? 's' : ''} en une seule action. Son compte reste ouvert, avec ce qu’il a ailleurs.`}
      ready={Boolean(detail.data) && n > 0} formKey={person.userId}
      run={(dryRun) => apiFetch<BulkRun>(`/portfolio/team/${person.userId}/offboard`, { method: 'POST', body: JSON.stringify({ dryRun }) })}
      applyLabel={`Retirer ${person.name} de ${n} client${n > 1 ? 's' : ''}`}
      previewLabel="Voir où l’accès serait retiré"
      danger onApplied={refresh}
      helper={<p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">Chaque client décide selon vos droits chez lui : on ne retire pas un propriétaire si vous n’êtes pas propriétaire, ni le dernier propriétaire d’un client. Ceux-là restent à traiter à la main.</p>}
    />
  );
}

/**
 * "Équipe du cabinet" — who works for which client, with which role. Read from the clients where the caller may see the team (« Voir les
 * utilisateurs »); changing anything goes through the grouped-action engine, which asks each client its own rules.
 */
function TeamPage() {
  const { scope } = useScope();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [inviting, setInviting] = useState(false);
  const [leaving, setLeaving] = useState<TeamPerson | null>(null);

  useEffect(() => { const id = setTimeout(() => { setSearch(searchInput); setPage(1); }, 250); return () => clearTimeout(id); }, [searchInput]);

  // The scope chooses the COLUMNS (which clients), the search chooses the ROWS (which people): two questions, two controls.
  const scoped = apiScopeParams(scope);
  const qs = new URLSearchParams({
    ...(search ? { search } : {}),
    ...(scoped.ids ? { clientIds: scoped.ids } : {}),
    ...(scoped.tag ? { tag: scoped.tag } : {}),
    ...(page > 1 ? { page: String(page) } : {}),
  }).toString();
  const { data, isLoading, isError, isFetching, refetch } = useQuery<TeamResponse>({ queryKey: ['portfolio-team', qs], queryFn: () => apiFetch(`/portfolio/team${qs ? `?${qs}` : ''}`), placeholderData: keepPreviousData });

  const columns = data?.clients ?? [];
  const withoutSecondOwner = columns.filter((c) => c.owners < 2).length;
  const waiting = columns.reduce((t, c) => t + c.pendingInvitations, 0);

  return (
    <PortfolioShell
      title="Équipe du cabinet"
      shown={data ? data.clientTotal : null}
      description="Qui a accès à quel client, avec quel rôle. Un compte peut avoir un rôle différent chez chaque client : la matrice montre l’accès, pas l’identité."
      actions={<button type="button" onClick={() => setInviting(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-950"><UserPlus size={14} aria-hidden />Inviter sur des clients</button>}
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
          <input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Rechercher une personne" aria-label="Rechercher une personne" className={`${input} w-full pl-8`} />
        </div>
        <span className="text-xs text-slate-600 dark:text-slate-400" aria-live="polite">{data ? `${data.total} personne${data.total > 1 ? 's' : ''}` : ''}{isFetching && !isLoading ? ' …' : ''}</span>
      </div>

      {isLoading ? <p className="text-sm text-slate-600 dark:text-slate-400">Chargement de l’équipe…</p>
        : isError ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">L’équipe n’a pas pu être chargée. <button type="button" onClick={() => void refetch()} className="font-semibold underline underline-offset-2">Réessayer</button></div>
        : data && data.clientTotal === 0 ? <EmptyState icon={Users} title="Aucune équipe à afficher" description={isAll(scope) ? 'Vous ne pouvez voir l’équipe d’aucun client : il faut le droit « Voir les utilisateurs » chez lui.' : 'Aucun client de ce périmètre dont vous puissiez voir l’équipe.'} />
        : data && (
          <>
            <p className="text-xs text-slate-700 dark:text-slate-300" aria-live="polite">
              {columns.length} client{columns.length > 1 ? 's' : ''} en colonnes{data.truncated ? ` sur ${data.clientTotal}` : ''} · {data.total} personne{data.total > 1 ? 's' : ''}
              {withoutSecondOwner > 0 && <span className="font-semibold text-amber-800 dark:text-amber-300"> · {withoutSecondOwner} client{withoutSecondOwner > 1 ? 's' : ''} sans second propriétaire</span>}
              {waiting > 0 && <span className="font-semibold text-violet-800 dark:text-violet-300"> · {waiting} invitation{waiting > 1 ? 's' : ''} en attente</span>}
            </p>
            {data.truncated && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Seuls les {data.maxColumns} premiers clients sur {data.clientTotal} sont en colonnes : réduisez le périmètre (étiquette ou clients choisis) pour voir les autres. Le résumé de chaque personne, lui, couvre tous les clients.</p>}
            <div className={`overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${isFetching ? 'opacity-70' : ''}`}>
              <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Matrice des accès : personnes en lignes, clients en colonnes">
                <table className="w-full min-w-max border-collapse text-left text-xs">
                  <caption className="sr-only">Rôle de chaque personne chez chaque client. « — » : aucun accès.</caption>
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800">
                      <th scope="col" className="sticky left-0 z-10 min-w-[220px] bg-white px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:bg-slate-900 dark:text-slate-400">Personne</th>
                      {data.clients.map((c) => (
                        <th key={c.id} scope="col" className="max-w-[150px] px-3 py-3 align-bottom text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          <Link href={`/organizations/${c.id}`} className="block truncate underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500" title={c.name}>{c.name}</Link>
                          {c.status !== 'ACTIVE' && <span className="block text-[10px] font-medium text-slate-600 dark:text-slate-400">Suspendu</span>}
                          <span className="block text-[10px] font-medium text-slate-600 dark:text-slate-400">{c.owners + c.admins + c.analysts} accès · {c.owners} prop.</span>
                          {c.owners < 2 && <span className="block text-[10px] font-semibold text-amber-800 dark:text-amber-300">{c.owners === 0 ? 'Aucun propriétaire' : 'Un seul propriétaire'}</span>}
                          {c.pendingInvitations > 0 && <span className="block text-[10px] font-semibold text-violet-800 dark:text-violet-300">{c.pendingInvitations} invitation{c.pendingInvitations > 1 ? 's' : ''} en attente</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.people.map((p) => (
                      <tr key={p.userId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <th scope="row" className="sticky left-0 z-10 min-w-[220px] bg-white px-4 py-2.5 text-left font-normal dark:bg-slate-900">
                          <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{p.name}{p.isYou && <span className="ml-1.5 text-[11px] font-medium text-violet-700 dark:text-violet-300">(vous)</span>}</span>
                          <span className="block truncate text-[11px] text-slate-600 dark:text-slate-400">{p.email}</span>
                          <span className="mt-0.5 block text-[11px] text-slate-600 dark:text-slate-400">{reachLine(p.counts)}</span>
                          {/* In the sticky first column: with many clients the matrix scrolls sideways, and the action must not scroll out of sight. */}
                          {!p.isYou && <button type="button" onClick={() => setLeaving(p)} aria-label={`Départ de ${p.name}`} className="mt-1 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-rose-700 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-rose-300 dark:hover:bg-rose-500/10"><LogOut size={12} aria-hidden />Départ</button>}
                        </th>
                        {data.clients.map((c) => { const cell = p.cells[c.id]; const t = cellText(cell); return <td key={c.id} className={`px-3 py-2.5 font-medium ${cell ? CELL_TONE[cell.role] : 'text-slate-400 dark:text-slate-500'}`}><span aria-hidden>{t.short}</span><span className="sr-only">{t.full}</span></td>; })}
                      </tr>
                    ))}
                    {data.people.length === 0 && <tr><td colSpan={data.clients.length + 1} className="px-4 py-6 text-center text-sm text-slate-600 dark:text-slate-400">Personne ne correspond à cette recherche.</td></tr>}
                  </tbody>
                </table>
              </div>
              {data.pages > 1 && <div className="border-t border-slate-100 dark:border-slate-800"><Pagination page={data.page} pageSize={25} total={data.total} onPageChange={setPage} /></div>}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">Pour modifier le rôle de quelqu’un chez un client, ouvrez ce client : <Link href="/organizations" className="font-semibold text-violet-700 underline underline-offset-2 dark:text-violet-300">Clients</Link> → Paramètres → Utilisateurs.</p>
          </>
        )}

      <InvitePanel open={inviting} onClose={() => setInviting(false)} />
      {leaving && <OffboardPanel person={leaving} onClose={() => setLeaving(null)} />}
    </PortfolioShell>
  );
}

export default function Page() {
  return <Suspense fallback={<PageLoading />}><TeamPage /></Suspense>;
}
