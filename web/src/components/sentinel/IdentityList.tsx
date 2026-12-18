"use client";

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { KIND_LABEL, MFA_META, type IdentityRow, type MfaStatus, type Overview, type Paged } from '../../lib/sentinel';
import { activeIdentityFilters, clearIdentityFilters, identityFiltersQuery, identityListQuery, inventoryEmpty, LIST_RETURN_KEY, parseIdentityFilters, plural, SERVICE_LABEL, SOURCE_LABEL, sourceStates, withIdentityFilter, type IdentityFilterKey, type IdentityFilters } from '../../lib/sentinel-identities';
import { Pagination } from '../ui/Pagination';
import { ActiveFilters, ListSkeleton } from './findings-list';
import { IdentityCards, IdentityTable, SourceStrip } from './identity-table';
import { buttonClass, cardClass, FilterSelect, LoadError, Loading, SearchBox } from './ui';

/** One retry, not three: an error after a few seconds beats a long skeleton; « Réessayer » stays. */
const ONE_RETRY = 1;
const SOURCE_OPTIONS = [{ value: '', label: 'Toutes les sources' }, ...Object.entries(SOURCE_LABEL).map(([value, label]) => ({ value, label }))];
const MFA_OPTIONS = [{ value: '', label: 'Tous les états MFA' }, ...(Object.keys(MFA_META) as MfaStatus[]).map((v) => ({ value: v, label: `MFA : ${MFA_META[v].label}` }))];
const STATE_OPTIONS = [{ value: '', label: 'Actifs et désactivés' }, { value: 'true', label: 'Actifs' }, { value: 'false', label: 'Désactivés' }];
const KIND_OPTIONS = [{ value: '', label: 'Tous les types' }, ...Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))];
const SERVICE_OPTIONS = [{ value: '', label: 'Comptes de service : tous' }, ...Object.entries(SERVICE_LABEL).map(([value, label]) => ({ value, label }))];

/**
 * The account inventory, as collected: one row per account per directory, never merged. Filtered, ordered and paged by the server
 * (GET /sentinel/identities); the address holds every filter, so the overview's links and a reload land on the same view.
 */
export function IdentityList({ privilegedOnly = false }: { privilegedOnly?: boolean }) {
  return <Suspense fallback={<Loading />}><Inventory privilegedOnly={privilegedOnly} /></Suspense>;
}

function Toggle({ label, checked, onChange, help }: { label: string; checked: boolean; onChange: (value: boolean) => void; help: string }) {
  return (
    <label title={help} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 has-[:checked]:border-violet-300 has-[:checked]:bg-violet-50 has-[:checked]:text-violet-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:has-[:checked]:border-violet-500/40 dark:has-[:checked]:bg-violet-500/10 dark:has-[:checked]:text-violet-200">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-violet-700" />
      {label}
    </label>
  );
}

function Inventory({ privilegedOnly }: { privilegedOnly: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const filters = useMemo(() => parseIdentityFilters(new URLSearchParams(params.toString())), [params]);
  const [input, setInput] = useState(filters.search);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Next keeps useSearchParams in step with the History API: no server round trip for a filter.
  const go = (next: IdentityFilters) => window.history.replaceState(null, '', `${window.location.pathname}${identityFiltersQuery(next)}`);
  // Every change starts from the address, not from the last render: two quick changes in a row both stay.
  const current = () => parseIdentityFilters(new URLSearchParams(window.location.search));
  const change = (key: IdentityFilterKey) => (value: string | boolean) => go(withIdentityFilter(current(), key, value));
  const onSearch = (value: string) => {
    setInput(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => go(withIdentityFilter(current(), 'search', value.trim().slice(0, 120))), 300);
  };
  const remove = (key: IdentityFilterKey) => { if (key === 'search') setInput(''); go(withIdentityFilter(current(), key, typeof filters[key] === 'boolean' ? false : '')); };
  const clear = () => { setInput(''); go(clearIdentityFilters(current())); };

  // The detail page goes back to this exact view.
  const queryString = identityFiltersQuery(filters);
  useEffect(() => {
    try { window.sessionStorage.setItem(LIST_RETURN_KEY, `${window.location.pathname}${queryString}`); } catch { /* storage off: the back link falls back to the plain list */ }
  }, [queryString]);

  const listQuery = identityListQuery(filters, privilegedOnly);
  const query = useQuery<Paged<IdentityRow>>({ queryKey: ['sentinel', 'identities', listQuery], queryFn: () => apiFetch(`/sentinel/identities?${listQuery}`), placeholderData: keepPreviousData, retry: ONE_RETRY });
  // The directories behind the list, and how fresh each one is. Optional: the list stands without it.
  const overview = useQuery<Overview>({ queryKey: ['sentinel', 'overview'], queryFn: () => apiFetch('/sentinel/overview'), retry: ONE_RETRY });
  const connections = overview.data?.connections;
  const connectionLabel = connections?.find((c) => c.id === filters.connectionId)?.label ?? null;
  const active = activeIdentityFilters(filters, connectionLabel, privilegedOnly);
  // A directory filter only when the source filter cannot say the same: two directories of one kind.
  const kinds = (connections ?? []).map((c) => c.kind);
  const showDirectory = Boolean(filters.connectionId) || kinds.some((k, i) => kinds.indexOf(k) !== i);
  const directoryOptions = [{ value: '', label: 'Tous les annuaires' }, ...(connections ?? []).map((c) => ({ value: c.id, label: `${c.label} (${SOURCE_LABEL[c.kind]})` }))];

  const rows = query.data?.data ?? [];
  const listEmpty = query.isSuccess && !query.isPlaceholderData && rows.length === 0;
  const hrefOf = (row: IdentityRow) => `/sentinel/identities/${row.id}`;
  const empty = inventoryEmpty(active.length, overview.data ? connections : null, privilegedOnly);
  const noun = privilegedOnly ? ['compte privilégié', 'comptes privilégiés'] : ['compte', 'comptes'];

  return (
    <div className="space-y-3">
      <SourceStrip states={sourceStates(connections)} />
      <section className={`${cardClass} overflow-hidden`} aria-label={privilegedOnly ? 'Liste des comptes privilégiés' : 'Liste des comptes'}>
        <div className="space-y-3 border-b border-slate-100 px-4 py-3 sm:px-5 dark:border-slate-800">
          <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-center [&_select]:w-full sm:[&_select]:w-auto min-[480px]:[&>label:first-child]:col-span-2">
            <SearchBox value={input} onChange={onSearch} label="Rechercher un compte par nom, UPN ou sAMAccountName" placeholder="Nom ou identifiant…" />
            <FilterSelect label="Source" value={filters.source} onChange={change('source')} options={SOURCE_OPTIONS} />
            {showDirectory && <FilterSelect label="Annuaire" value={filters.connectionId} onChange={change('connectionId')} options={directoryOptions} />}
            <FilterSelect label="MFA" value={filters.mfa} onChange={change('mfa')} options={MFA_OPTIONS} />
            <FilterSelect label="État du compte" value={filters.enabled} onChange={change('enabled')} options={STATE_OPTIONS} />
            <FilterSelect label="Type de compte" value={filters.kind} onChange={change('kind')} options={KIND_OPTIONS} />
            <FilterSelect label="Compte de service" value={filters.serviceAccount} onChange={change('serviceAccount')} options={SERVICE_OPTIONS} />
            {!privilegedOnly && <Toggle label="Privilégiés seulement" checked={filters.privileged} onChange={change('privileged')} help="Comptes détenant un rôle d’annuaire suivi ou membres d’un groupe sensible, tels qu’observés." />}
            <Toggle label="Inclure les absents de la source" checked={filters.includeMissing} onChange={change('includeMissing')} help="Comptes vus lors d’une collecte précédente, mais plus renvoyés par l’annuaire (supprimés, ou hors du périmètre lu)." />
          </div>
          <ActiveFilters items={active} onRemove={remove} onClear={clear} />
        </div>

        {query.isLoading ? <ListSkeleton label="Chargement des comptes" /> : query.isError ? (
          <div className="p-4"><LoadError error={query.error} onRetry={() => void query.refetch()} /></div>
        ) : listEmpty && (query.data?.total ?? 0) > 0 ? (
          <Empty title="Cette page est vide" text={`Ces filtres donnent ${plural(query.data?.total ?? 0, noun[0], noun[1])}, sur moins de pages.`}>
            <button type="button" onClick={() => go({ ...filters, page: 1 })} className={buttonClass}>Revenir à la première page</button>
          </Empty>
        ) : listEmpty ? (
          <Empty title={empty.title} text={empty.text}>
            {empty.reset && <button type="button" onClick={clear} className={buttonClass}>Effacer les filtres</button>}
            {empty.connections && <Link href="/sentinel/connections" className={buttonClass}>Connexions</Link>}
          </Empty>
        ) : query.data && (
          <div aria-busy={query.isFetching} className={query.isPlaceholderData ? 'opacity-60 transition-opacity' : ''}>
            <p className="px-4 pb-1 pt-3 text-xs text-slate-500 sm:px-5 dark:text-slate-400" aria-live="polite">
              <span className="font-semibold text-slate-700 dark:text-slate-300">{plural(query.data.total, noun[0], noun[1])}</span>
              {' '}· un compte par annuaire, triés par nom{filters.includeMissing ? ' · absents de la source inclus' : ''}
            </p>
            <IdentityTable rows={rows} hrefOf={hrefOf} onOpen={(row) => router.push(hrefOf(row))} />
            <IdentityCards rows={rows} hrefOf={hrefOf} />
            <div className="border-t border-slate-100 dark:border-slate-800">
              <Pagination page={query.data.page} pageSize={query.data.limit} total={query.data.total} onPageChange={(page) => go({ ...current(), page })} onPageSizeChange={(limit) => go({ ...current(), limit, page: 1 })} />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function Empty({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{title}</p>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">{text}</p>
      <div className="mt-4 flex justify-center gap-2">{children}</div>
    </div>
  );
}
