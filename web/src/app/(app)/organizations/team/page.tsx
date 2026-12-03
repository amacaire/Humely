"use client";

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { ChevronDown, LogOut, UserPlus } from 'lucide-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { cellText, type BulkRun, type PersonDetail, type TeamClient, type TeamPerson, type TeamResponse } from '../../../../lib/portfolio-tools';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { Pagination } from '../../../../components/ui/Pagination';
import { BulkRunPanel } from '../../../../components/portfolio/BulkRunPanel';
import { useRefreshPortfolio } from '../../../../components/portfolio/BulkPanels';
import { InvitePanel } from '../../../../components/portfolio/invite/InvitePanel';
import { PageLoading, PortfolioShell } from '../../../../components/portfolio/PortfolioShell';
import { Note, SearchField, StateLabel, TableShell, ViewSwitch, focus, panel } from '../../../../components/portfolio/kit';
import { apiScopeParams, isAll } from '../../../../lib/portfolio-scope';
import { useScope } from '../../../../lib/use-scope';
import { Users } from 'lucide-react';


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

type TeamView = 'PEOPLE' | 'CLIENTS' | 'MATRIX';
const VIEWS: Array<{ value: TeamView; label: string; hint: string }> = [
  { value: 'PEOPLE', label: 'Par personne', hint: 'Sur combien de clients chacun intervient, et avec quel rôle' },
  { value: 'CLIENTS', label: 'Par client', hint: 'Qui a accès à chaque client, et où il n’y a qu’un propriétaire' },
  { value: 'MATRIX', label: 'Matrice', hint: 'Le croisement complet : personnes en lignes, clients en colonnes' },
];
const ROLE_ORDER = ['OWNER', 'ADMIN', 'ANALYST'] as const;
const ROLE_NAME = { OWNER: 'Propriétaire', ADMIN: 'Administrateur', ANALYST: 'Analyste' } as const;
const ROLE_PLURAL = { OWNER: 'propriétaire', ADMIN: 'admin', ANALYST: 'analyste' } as const;
const ROLE_BAR = { OWNER: 'bg-violet-600', ADMIN: 'bg-slate-700 dark:bg-slate-300', ANALYST: 'bg-slate-300 dark:bg-slate-600' } as const;
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/** How a person's access splits between the three roles — a bar and the words; the roles that mean administration are the darker ones. */
function RoleMix({ counts }: { counts: TeamPerson['counts'] }) {
  const parts = ROLE_ORDER.map((r) => ({ role: r, n: counts[r] })).filter((p) => p.n > 0);
  return (
    <div>
      <div aria-hidden className="flex h-1.5 w-full max-w-[9rem] overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">{parts.map((p) => <span key={p.role} className={ROLE_BAR[p.role]} style={{ width: `${(p.n / counts.total) * 100}%` }} />)}</div>
      <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300">{parts.map((p) => `${p.n} ${p.n > 1 && p.role !== 'ANALYST' && p.role !== 'ADMIN' ? 'propriétaires' : ROLE_PLURAL[p.role] + (p.n > 1 && p.role !== 'OWNER' ? 's' : '')}`).join(' · ')}</p>
    </div>
  );
}

/** Where one person has access, grouped by role — read when the row is opened (the list itself only carries counts). */
function PersonWhere({ person }: { person: TeamPerson }) {
  const detail = useQuery<PersonDetail>({ queryKey: ['portfolio-team', 'person', person.userId], queryFn: () => apiFetch(`/portfolio/team/${person.userId}`) });
  if (detail.isLoading) return <p role="status" className="px-5 pb-4 text-xs text-slate-600 dark:text-slate-400">Chargement…</p>;
  if (detail.isError || !detail.data) return <p role="alert" className="px-5 pb-4 text-xs text-rose-700 dark:text-rose-300">Les accès de cette personne n’ont pas pu être chargés. <button type="button" onClick={() => void detail.refetch()} className="font-semibold underline">Réessayer</button></p>;
  return (
    <div className="grid gap-x-8 gap-y-3 px-5 pb-4 pt-1 sm:grid-cols-3">
      {ROLE_ORDER.map((role) => {
        const list = detail.data.clients.filter((c) => c.role === role);
        if (list.length === 0) return null;
        return (
          <div key={role}>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{ROLE_NAME[role]} · {list.length}</p>
            <ul className="mt-1 space-y-0.5 text-sm">{list.map((c) => <li key={c.id}><Link href={`/organizations/${c.id}`} className={`text-slate-900 hover:underline dark:text-slate-100 ${focus} rounded`}>{c.name}</Link>{c.customRoleName && <span className="text-xs text-slate-600 dark:text-slate-400"> · {c.customRoleName}</span>}{c.status !== 'ACTIVE' && <span className="text-xs text-slate-600 dark:text-slate-400"> · suspendu</span>}</li>)}</ul>
          </div>
        );
      })}
    </div>
  );
}

function PersonRow({ person, clientTotal, onLeave }: { person: TeamPerson; clientTotal: number; onLeave: (p: TeamPerson) => void }) {
  const [open, setOpen] = useState(false);
  const everywhere = clientTotal > 1 && person.counts.total === clientTotal;
  return (
    <li>
      <div className="grid items-center gap-x-5 gap-y-2 px-4 py-3 sm:px-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.6fr)_11rem]">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-800 dark:bg-violet-500/20 dark:text-violet-200">{initials(person.name) || '?'}</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-950 dark:text-slate-100">{person.name}{person.isYou && <span className="ml-1.5 text-xs font-medium text-violet-700 dark:text-violet-300">(vous)</span>}</p>
            <p className="truncate text-xs text-slate-600 dark:text-slate-400">{person.email}</p>
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{person.counts.total} client{person.counts.total > 1 ? 's' : ''}{everywhere && <span className="ml-1.5 text-xs font-normal text-slate-600 dark:text-slate-400">· tous</span>}</p>
          <RoleMix counts={person.counts} />
        </div>
        <div className="flex items-center gap-1 lg:justify-end">
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={`inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-sm font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10 ${focus}`}>Détail<ChevronDown size={14} aria-hidden className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} /><span className="sr-only"> des accès de {person.name}</span></button>
          {!person.isYou && <button type="button" onClick={() => onLeave(person)} aria-label={`Départ de ${person.name}`} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10 ${focus}`}><LogOut size={14} aria-hidden />Départ</button>}
        </div>
      </div>
      {open && <PersonWhere person={person} />}
    </li>
  );
}

/** One client and who is in it: how many of each role, where there is only one owner — and, among the clients shown as columns, the people themselves. */
function ClientTeamRow({ client, people }: { client: TeamClient; people: TeamPerson[] }) {
  const here = people.filter((p) => p.cells[client.id]).sort((a, b) => ROLE_ORDER.indexOf(a.cells[client.id].role) - ROLE_ORDER.indexOf(b.cells[client.id].role));
  const ownerNote = client.owners === 0 ? 'Aucun propriétaire' : client.owners === 1 ? 'Un seul propriétaire' : null;
  return (
    <li className="grid gap-x-5 gap-y-1.5 px-4 py-3 sm:px-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1.4fr)_minmax(0,2.2fr)] lg:items-center">
      <div className="min-w-0">
        <Link href={`/organizations/${client.id}`} className={`text-sm font-semibold text-slate-950 hover:underline dark:text-slate-100 ${focus} rounded`}>{client.name}</Link>
        {client.status !== 'ACTIVE' && <span className="ml-2 text-xs text-slate-600 dark:text-slate-400">Suspendu</span>}
        {client.pendingInvitations > 0 && <p className="text-xs text-violet-800 dark:text-violet-300">{client.pendingInvitations} invitation{client.pendingInvitations > 1 ? 's' : ''} en attente</p>}
      </div>
      <div>
        <p className="text-sm text-slate-800 dark:text-slate-200">{client.owners} propriétaire{client.owners > 1 ? 's' : ''} · {client.admins} admin{client.admins > 1 ? 's' : ''} · {client.analysts} analyste{client.analysts > 1 ? 's' : ''}</p>
        {ownerNote && <StateLabel tone="warn" className="!text-xs">{ownerNote}</StateLabel>}
      </div>
      <p className="text-sm text-slate-700 dark:text-slate-300">
        {here.length === 0 ? <span className="text-xs text-slate-600 dark:text-slate-400">—</span> : here.slice(0, 5).map((p, i) => <span key={p.userId}>{i > 0 && ', '}<span className={p.cells[client.id].role === 'OWNER' ? 'font-semibold text-violet-800 dark:text-violet-300' : ''}>{p.name}</span><span className="text-xs text-slate-600 dark:text-slate-400"> ({cellText(p.cells[client.id]).short.toLowerCase()})</span></span>)}
        {here.length > 5 && <span className="text-xs text-slate-600 dark:text-slate-400"> +{here.length - 5}</span>}
      </p>
    </li>
  );
}

const CELL_TONE = { OWNER: 'text-violet-800 dark:text-violet-300', ADMIN: 'text-slate-900 dark:text-slate-100', ANALYST: 'text-slate-600 dark:text-slate-400' } as const;

/** The full crossing: people in rows, clients in columns. Useful to compare a few clients, unreadable past a dozen — hence the other two views. */
function Matrix({ data, busy }: { data: TeamResponse; busy: boolean }) {
  return (
    <TableShell label="Matrice des accès : personnes en lignes, clients en colonnes" busy={busy}>
      <table className="w-full min-w-max border-collapse text-left text-xs">
        <caption className="sr-only">Rôle de chaque personne chez chaque client. « — » : aucun accès.</caption>
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-800">
            <th scope="col" className="sticky left-0 z-10 min-w-[200px] bg-white px-4 py-3 text-xs font-semibold text-slate-600 dark:bg-slate-900 dark:text-slate-400">Personne</th>
            {data.clients.map((c) => (
              <th key={c.id} scope="col" className="max-w-[150px] px-3 py-3 align-bottom text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Link href={`/organizations/${c.id}`} className={`block truncate hover:underline ${focus} rounded`} title={c.name}>{c.name}</Link>
                {c.owners < 2 && <span className="block text-[11px] font-semibold text-amber-800 dark:text-amber-300">{c.owners === 0 ? 'Aucun propriétaire' : 'Un seul propriétaire'}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {data.people.map((p) => (
            <tr key={p.userId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
              <th scope="row" className="sticky left-0 z-10 min-w-[200px] bg-white px-4 py-2.5 text-left font-normal dark:bg-slate-900">
                <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{p.name}{p.isYou && <span className="ml-1.5 text-xs font-medium text-violet-700 dark:text-violet-300">(vous)</span>}</span>
                <span className="block truncate text-xs text-slate-600 dark:text-slate-400">{p.email}</span>
              </th>
              {data.clients.map((c) => { const cell = p.cells[c.id]; const t = cellText(cell); return <td key={c.id} className={`px-3 py-2.5 font-medium ${cell ? CELL_TONE[cell.role] : 'text-slate-400 dark:text-slate-500'}`}><span title={t.full}>{t.short}</span></td>; })}
            </tr>
          ))}
          {data.people.length === 0 && <tr><td colSpan={data.clients.length + 1} className="px-4 py-6 text-center text-sm text-slate-600 dark:text-slate-400">Personne ne correspond à cette recherche.</td></tr>}
        </tbody>
      </table>
    </TableShell>
  );
}

/**
 * "Équipe du cabinet" — who works for which client, with which role. Read from the clients where the caller may see the team (« Voir les utilisateurs »); changing anything goes
 * through the grouped-action engine, which asks each client its own rules. Three readings of the same crossing: by person (how far each one reaches), by client (who is in each,
 * and where there is a single owner), and the full matrix. No role is changed from here: that stays in each client's settings.
 */
function TeamPage() {
  const { scope } = useScope();
  const [view, setView] = useState<TeamView>('PEOPLE');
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
  const singleOwner = columns.filter((c) => c.owners < 2);
  const waiting = columns.reduce((t, c) => t + c.pendingInvitations, 0);
  const scopeNote = data?.truncated ? ` (parmi les ${columns.length} premiers clients affichés)` : '';
  const description = data && data.clientTotal > 0
    ? <>{data.total} personne{data.total > 1 ? 's' : ''} sur {data.clientTotal} client{data.clientTotal > 1 ? 's' : ''}.{singleOwner.length > 0 && <> <strong className="font-semibold text-amber-800 dark:text-amber-300">{singleOwner.length} client{singleOwner.length > 1 ? 's n’ont' : ' n’a'} pas de second propriétaire{scopeNote}.</strong></>}{waiting > 0 && ` ${waiting} invitation${waiting > 1 ? 's' : ''} en attente.`}</>
    : 'Qui a accès à quel client, avec quel rôle.';

  return (
    <PortfolioShell
      title="Équipe du cabinet"
      shown={data ? data.clientTotal : null}
      description={description}
      actions={<button type="button" onClick={() => setInviting(true)} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500 ${focus}`}><UserPlus size={15} aria-hidden />Inviter des collaborateurs</button>}
    >
      <div className="flex flex-wrap items-center gap-3">
        <ViewSwitch label="Lecture de l’équipe" value={view} onChange={setView} options={VIEWS} />
        <SearchField id="team-search" label="Rechercher une personne" value={searchInput} onChange={setSearchInput} placeholder="Rechercher une personne" />
        <span className="text-sm text-slate-600 dark:text-slate-400" aria-live="polite">{isFetching && !isLoading ? 'Mise à jour…' : ''}</span>
      </div>
      <Note>{VIEWS.find((v) => v.value === view)?.hint}. Les rôles se modifient chez chaque client (Paramètres → Utilisateurs), jamais d’ici.</Note>

      {isLoading ? <p role="status" className="text-sm text-slate-600 dark:text-slate-400">Chargement de l’équipe…</p>
        : isError ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">L’équipe n’a pas pu être chargée. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></div>
        : data && data.clientTotal === 0 ? <EmptyState icon={Users} title="Aucune équipe à afficher" description={isAll(scope) ? 'Vous ne pouvez voir l’équipe d’aucun client : il faut le droit « Voir les utilisateurs » chez lui.' : 'Aucun client de ce périmètre ne vous permet de voir son équipe.'} />
        : data && (
          <>
            {data.truncated && view !== 'PEOPLE' && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Seuls les {data.maxColumns} premiers clients sur {data.clientTotal} sont détaillés ici : réduisez le périmètre (étiquette ou clients choisis) pour voir les autres. La lecture « Par personne » couvre tous les clients.</p>}
            {view === 'MATRIX' ? <Matrix data={data} busy={isFetching} /> : (
              <div className={`${panel} overflow-hidden transition-opacity motion-reduce:transition-none ${isFetching ? 'opacity-70' : ''}`}>
                {view === 'PEOPLE' ? (
                  data.people.length === 0 ? <p className="px-5 py-6 text-center text-sm text-slate-600 dark:text-slate-400">Personne ne correspond à cette recherche.</p>
                    : <ul className="divide-y divide-slate-100 dark:divide-slate-800" aria-label="Personnes du cabinet">{data.people.map((p) => <PersonRow key={p.userId} person={p} clientTotal={data.clientTotal} onLeave={setLeaving} />)}</ul>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800" aria-label="Clients et leurs accès">{columns.map((c) => <ClientTeamRow key={c.id} client={c} people={data.people} />)}</ul>
                )}
                {data.pages > 1 && <div className="border-t border-slate-100 dark:border-slate-800"><Pagination page={data.page} pageSize={25} total={data.total} onPageChange={setPage} /></div>}
              </div>
            )}
            {view === 'MATRIX' && data.pages > 1 && <div className={`${panel} overflow-hidden`}><Pagination page={data.page} pageSize={25} total={data.total} onPageChange={setPage} /></div>}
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
