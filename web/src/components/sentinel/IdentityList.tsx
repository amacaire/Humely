"use client";

import { useQuery } from '@tanstack/react-query';
import { keepPreviousData } from '@tanstack/react-query';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { ASSIGNMENT_LABEL, CORRELATION_META, KIND_LABEL, MFA_META, shortDate, type IdentityRow, type MfaStatus, type Paged } from '../../lib/sentinel';
import { Pagination } from '../ui/Pagination';
import { cardClass, Chip, FilterSelect, LoadError, Loading, MfaChip, SearchBox } from './ui';

const stateLabel = (enabled: boolean | null) => (enabled === null ? 'État inconnu' : enabled ? 'Actif' : 'Désactivé');

/** Inventory, filtered by the server: only one page ever reaches the browser. */
export function IdentityList({ privilegedOnly = false }: { privilegedOnly?: boolean }) {
  const [source, setSource] = useState('');
  const [mfa, setMfa] = useState('');
  const [enabled, setEnabled] = useState('');
  const [kind, setKind] = useState('');
  const [search, setSearch] = useState('');
  const [input, setInput] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSearch = (value: string) => {
    setInput(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { setSearch(value); setPage(1); }, 300);
  };
  const set = (setter: (v: string) => void) => (value: string) => { setter(value); setPage(1); };
  const params = new URLSearchParams({ page: String(page), limit: String(limit), ...(privilegedOnly ? { privileged: 'true' } : {}), ...(source ? { source } : {}), ...(mfa ? { mfa } : {}), ...(enabled ? { enabled } : {}), ...(kind ? { kind } : {}), ...(search ? { search } : {}) });
  const query = useQuery<Paged<IdentityRow>>({ queryKey: ['sentinel', 'identities', params.toString()], queryFn: () => apiFetch(`/sentinel/identities?${params}`), placeholderData: keepPreviousData });
  const filtered = Boolean(source || mfa || enabled || kind || search);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={input} onChange={onSearch} label="Rechercher un compte" />
        <FilterSelect label="Source" value={source} onChange={set(setSource)} options={[{ value: '', label: 'Toutes les sources' }, { value: 'ENTRA', label: 'Microsoft 365' }, { value: 'AD', label: 'Active Directory' }]} />
        <FilterSelect label="MFA" value={mfa} onChange={set(setMfa)} options={[{ value: '', label: 'Tous les états MFA' }, ...(Object.keys(MFA_META) as MfaStatus[]).map((v) => ({ value: v, label: MFA_META[v].label }))]} />
        <FilterSelect label="État" value={enabled} onChange={set(setEnabled)} options={[{ value: '', label: 'Actifs et désactivés' }, { value: 'true', label: 'Actifs' }, { value: 'false', label: 'Désactivés' }]} />
        <FilterSelect label="Type" value={kind} onChange={set(setKind)} options={[{ value: '', label: 'Tous les types' }, ...Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))]} />
      </div>
      {query.isLoading ? <Loading /> : query.isError ? <LoadError error={query.error} onRetry={() => void query.refetch()} /> : query.data && query.data.data.length === 0 ? (
        <div className={`${cardClass} px-6 py-10 text-center`}>
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{filtered ? 'Aucun compte ne correspond à ces filtres.' : privilegedOnly ? 'Aucun compte privilégié observé.' : 'Aucun compte collecté pour l’instant.'}</p>
          {privilegedOnly && !filtered && <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">Cela ne prouve pas qu’il n’y en a pas : vérifiez que les rôles et groupes ont bien été collectés, dans la page Connexions.</p>}
        </div>
      ) : query.data && (
        <div className={`${cardClass} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <caption className="sr-only">Comptes collectés</caption>
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <tr><th scope="col" className="px-4 py-3">Compte</th><th scope="col" className="px-4 py-3">Environnement</th><th scope="col" className="px-4 py-3">MFA</th><th scope="col" className="px-4 py-3">Privilèges</th><th scope="col" className="px-4 py-3">Dernière activité</th><th scope="col" className="px-4 py-3 text-right">Constats</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {query.data.data.map((row) => (
                  <tr key={row.id} className="align-top hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="max-w-64 px-4 py-3">
                      <Link href={`/sentinel/identities/${row.id}`} className="block truncate font-semibold text-slate-900 hover:underline dark:text-slate-100">{row.displayName ?? row.accountName ?? row.principalName ?? 'Sans nom'}</Link>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">{row.principalName ?? row.accountName ?? '—'}</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{KIND_LABEL[row.kind]} · {stateLabel(row.enabled)}{row.serviceAccount === 'SUSPECTED' ? ' · Compte de service suspecté' : ''}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400"><p>{row.environment}</p>{row.correlation && <p className="mt-1"><Chip meta={CORRELATION_META[row.correlation]} title={CORRELATION_META[row.correlation].help} /></p>}</td>
                    <td className="px-4 py-3"><MfaChip status={row.mfaStatus} /></td>
                    <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">{row.privileges.length === 0 ? <span className="text-slate-400">—</span> : row.privileges.slice(0, 3).map((p) => <p key={`${p.name}-${p.assignment}`}>{p.name} <span className="text-slate-500 dark:text-slate-400">({ASSIGNMENT_LABEL[p.assignment] ?? p.assignment}{p.via.length ? `, via ${p.via.join(' → ')}` : ''})</span></p>)}{row.privileges.length > 3 && <p className="text-slate-500">+ {row.privileges.length - 3}</p>}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600 dark:text-slate-400" title={row.lastActivitySource === 'AD_LAST_LOGON_TIMESTAMP' ? 'lastLogonTimestamp : date approximative, répliquée jusqu’à 14 jours plus tard' : undefined}>{row.lastActivityAt ? `${row.lastActivitySource === 'AD_LAST_LOGON_TIMESTAMP' ? '≈ ' : ''}${shortDate(row.lastActivityAt)}` : 'Non connue'}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-800 dark:text-slate-200">{row.openFindings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={query.data.page} pageSize={query.data.limit} total={query.data.total} onPageChange={setPage} onPageSizeChange={(size) => { setLimit(size); setPage(1); }} />
        </div>
      )}
    </div>
  );
}
