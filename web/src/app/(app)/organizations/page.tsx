"use client";

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useRef, useState, type ElementType } from 'react';
import { Check, Download, Loader2, Plus, Search, Star, Tag, Users, X } from 'lucide-react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { useToast } from '../../../lib/toast-context';
import { useEnterOrganization } from '../../../lib/use-enter-organization';
import { roleLabelOf } from '../../../lib/portfolio';
import {
  DEFAULT_FILTERS, SORT_OPTIONS, SUBSCRIPTION_OPTIONS, activityLabel, createdLabel, hasActiveFilters, toQueryString, visibleSignals,
  type Filters, type PortfolioItem, type PortfolioResponse, type StatusFilter,
} from '../../../lib/portfolio-view';
import { COMMERCIAL_LABEL, COMMERCIAL_OPTIONS, MAX_SELECTION, addIds, overLimit, removeIds, selectionLabel, selectionState, toggleId, type CommercialStatus } from '../../../lib/portfolio-tools';
import { downloadPortfolioReport } from '../../../lib/portfolio-download';
import { OrgAvatar } from '../../../components/OrgAvatar';
import { InvitePanel, SettingsPanel, StatusPanel } from '../../../components/portfolio/BulkPanels';
import { PageLoading, PortfolioShell } from '../../../components/portfolio/PortfolioShell';
import { apiScopeParams, isAll } from '../../../lib/portfolio-scope';
import { useScope } from '../../../lib/use-scope';
import { CreateOrganizationModal } from '../../../components/CreateOrganizationModal';
import { EmptyState } from '../../../components/analytics/EmptyState';
import { Pagination } from '../../../components/ui/Pagination';
import { SignalLine, StatusBadge } from '../../../components/portfolio/Signals';

/** The filters earn their place from here on (the same threshold as the sidebar's switcher) — or as soon as one is in use. */
const TOOLS_FROM = 6;
const select = 'h-10 max-w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900';

function PortfolioRowItem({ org, compact = false, now, currentId, busyId, failureMessage, onEnter, onTag, selecting = false, selected = false, onToggle, onFavorite }: {
  org: PortfolioItem; compact?: boolean; now: Date; currentId: string | null | undefined; busyId: string | null; failureMessage: string | null;
  onEnter: (org: PortfolioItem, destination: 'home' | 'settings') => void; onTag: (tag: string) => void;
  selecting?: boolean; selected?: boolean; onToggle?: (id: string) => void; onFavorite?: (org: PortfolioItem) => void;
}) {
  const current = org.id === currentId;
  const manages = org.role === 'OWNER' || org.role === 'ADMIN';
  const opening = busyId === org.id;
  const { shown, hidden } = visibleSignals(org.attention, compact ? 4 : 2);
  const activity = activityLabel(org.lastActivityAt, now);
  const own = failureMessage;
  // In selection mode the name area is a label for the checkbox: clicking the row selects it, and the row's own actions step aside.
  const Left: ElementType = selecting ? 'label' : 'div';
  return (
    <li aria-current={current ? 'true' : undefined} className={`group relative px-4 py-3.5 transition-colors focus-within:bg-slate-50 hover:bg-slate-50/70 sm:px-5 dark:focus-within:bg-slate-800/50 dark:hover:bg-slate-800/40 ${current ? 'bg-violet-50/50 dark:bg-violet-500/5' : ''}`}>
      {current && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-violet-600" />}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Left className={`flex min-w-0 flex-1 basis-64 items-center gap-3 ${selecting ? 'cursor-pointer' : ''}`}>
          {selecting && <input type="checkbox" checked={selected} onChange={() => onToggle?.(org.id)} aria-label={`Sélectionner ${org.name}`} className="h-5 w-5 shrink-0 rounded border-slate-300 text-violet-600" />}
          <OrgAvatar id={org.id} name={org.name} size="md" logoUrl={org.logoUrl} />
          <div className="min-w-0">
            <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100" title={org.name}>{org.name}</span>
              {current && <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-violet-700 dark:text-violet-300"><Check size={12} aria-hidden />Actuelle</span>}
              <StatusBadge status={org.status} />
              {org.commercialStatus && <span className="inline-flex shrink-0 items-center rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-800 dark:bg-violet-500/15 dark:text-violet-200" title="Votre statut commercial (privé)">{COMMERCIAL_LABEL[org.commercialStatus as CommercialStatus] ?? org.commercialStatus}</span>}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {roleLabelOf(org)} · {org.memberCount} membre{org.memberCount > 1 ? 's' : ''}
              {org.employeeCount !== null && <> · {org.employeeCount} collaborateur{org.employeeCount > 1 ? 's' : ''}</>}
              {activity && <> · {activity}</>}
              {org.homonym && <> · {createdLabel(org.createdAt)}</>}
            </p>
            {(shown.length > 0 || org.productAccess === false && !org.subscription) && (
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                {shown.map((s) => <SignalLine key={s.code} signal={s} />)}
                {hidden > 0 && <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">+{hidden}</span>}
                {org.productAccess === false && !org.subscription && <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">Accès suspendu — contactez un administrateur</span>}
              </p>
            )}
            {!compact && org.tags.length > 0 && (
              <p className="mt-1 flex flex-wrap items-center gap-1.5">
                {org.tags.map((t) => <button key={t} type="button" onClick={() => onTag(t)} className="relative z-10 inline-flex min-h-9 items-center gap-1 rounded-full bg-slate-100 px-2.5 text-[11px] sm:min-h-6 sm:px-2 font-medium text-slate-600 outline-none hover:bg-slate-200 focus-visible:ring-2 focus-visible:ring-violet-500 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700" aria-label={`Filtrer sur l’étiquette ${t}`}><Tag size={10} aria-hidden />{t}</button>)}
              </p>
            )}
          </div>
        </Left>

        <div className="flex min-w-0 flex-wrap items-center gap-1 pl-12 sm:flex-nowrap sm:gap-2 sm:pl-0">
          {onFavorite && <button type="button" onClick={() => onFavorite(org)} aria-pressed={org.favorite} aria-label={org.favorite ? `Désépingler ${org.name}` : `Épingler ${org.name}`} title={org.favorite ? 'Épinglé' : 'Épingler'} className="relative z-10 inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 sm:h-9 sm:w-9 dark:text-slate-400 dark:hover:bg-slate-800"><Star size={15} aria-hidden className={org.favorite ? 'fill-amber-400 text-amber-500' : ''} /></button>}
          <Link href={`/organizations/${org.id}`} aria-label={`Fiche de ${org.name}`} className="relative z-10 inline-flex min-h-10 items-center rounded-lg px-3 text-xs font-semibold text-slate-600 outline-none hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 sm:min-h-9 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100">Fiche</Link>
          {manages && !selecting && (
            <button type="button" onClick={() => onEnter(org, 'settings')} disabled={busyId !== null} aria-label={`Paramètres de ${org.name}`} className="relative z-10 inline-flex min-h-10 items-center rounded-lg px-3 text-xs font-semibold text-slate-600 outline-none hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 sm:min-h-9 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100">Paramètres</button>
          )}
          {/* The whole row is its hit area (the ::after), the label is its accessible name. */}
          {!selecting && <button type="button" onClick={() => onEnter(org, 'home')} disabled={busyId !== null} aria-label={current ? `Ouvrir le tableau de bord de ${org.name}` : `Ouvrir ${org.name}`} className={`inline-flex min-h-10 min-w-[7.5rem] items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold outline-none after:absolute after:inset-0 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-9 dark:focus-visible:ring-offset-slate-900 ${current ? 'border border-slate-200 text-slate-700 hover:bg-white dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800' : 'bg-slate-950 text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500'}`}>
            {opening ? <><Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />Ouverture…</> : current ? 'Tableau de bord' : 'Ouvrir'}
          </button>}
        </div>
      </div>
      {own && <p role="alert" className="relative z-10 mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">{own}</p>}
    </li>
  );
}

/**
 * "Mes organisations" — the portfolio of an account that belongs to several (a consultancy, a reseller) and, for everyone else, the one
 * organisation they are in. Searched, filtered, sorted and paged BY THE SERVER (GET /portfolio): the browser never holds, nor decides about,
 * clients it is not showing. What needs attention comes from the API, only for the clients the person manages. Entering a client is an
 * explicit click; nothing is shown as open before the API re-issued the session (lib/use-enter-organization.ts).
 */
function OrganizationsPage() {
  const { user } = useAuth();
  const { scope, setScope } = useScope();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [panel, setPanel] = useState<null | 'invite' | 'status' | 'settings'>(null);
  const [exporting, setExporting] = useState<null | 'csv' | 'pdf'>(null);
  const [loadingAll, setLoadingAll] = useState(false);
  const actionBar = useRef<HTMLDivElement>(null);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, page: 1, ...patch }));

  // The search box is typed fast: the server is asked once the person pauses.
  useEffect(() => {
    const id = setTimeout(() => setFilters((f) => (f.search === searchInput ? f : { ...f, search: searchInput, page: 1 })), 250);
    return () => clearTimeout(id);
  }, [searchInput]);

  // The scope (tag or chosen clients, from the URL) narrows what the server lists; it is a filter of the caller's OWN clients.
  const params = new URLSearchParams(toQueryString(filters).replace(/^\?/, ''));
  for (const [k, v] of Object.entries(apiScopeParams(scope))) params.set(k, v);
  const query = params.toString() ? `?${params.toString()}` : '';
  const { data, isLoading, isError, isFetching, refetch } = useQuery<PortfolioResponse>({
    queryKey: ['portfolio', query],
    queryFn: () => apiFetch(`/portfolio${query}`),
    placeholderData: keepPreviousData,
  });
  const { enter, busyId, failure, notice, clearNotice } = useEnterOrganization(() => void refetch());
  const refreshLists = () => { for (const key of ['portfolio', 'portfolio-all-clients']) void queryClient.invalidateQueries({ queryKey: [key] }); };
  const favoriteMutation = useMutation({
    mutationFn: (org: PortfolioItem) => apiFetch(`/portfolio/${org.id}/private`, { method: 'PUT', body: JSON.stringify({ favorite: !org.favorite }) }),
    onSuccess: refreshLists,
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  const pageIds = data?.items.map((i) => i.id) ?? [];
  const pageState = selectionState(selected, pageIds);
  const pageBox = useRef<HTMLInputElement>(null);
  useEffect(() => { if (pageBox.current) pageBox.current.indeterminate = pageState === 'some'; }, [pageState]);
  const stopSelecting = () => { setSelecting(false); setSelected(new Set()); };
  async function selectAllResults() {
    setLoadingAll(true);
    try { setSelected(new Set((await apiFetch<{ ids: string[] }>(`/portfolio/ids${query}`)).ids)); } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Sélection impossible'); } finally { setLoadingAll(false); }
  }
  async function exportSelection(format: 'csv' | 'pdf') {
    setExporting(format);
    try {
      const out = await downloadPortfolioReport(format, [...selected]);
      toast.success(`Fichier ${format.toUpperCase()} téléchargé (${out.clients} client${out.clients > 1 ? 's' : ''}${out.excluded ? `, ${out.excluded} non repris : droits insuffisants` : ''}).`);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Téléchargement impossible'); } finally { setExporting(null); }
  }
  const selectedIds = [...selected];

  const now = useMemo(() => new Date(), []);
  const counters = data?.counters;
  const total = counters ? counters.total + counters.archived : 0;
  const narrowed = hasActiveFilters(filters) || !isAll(scope);
  const showTools = total >= TOOLS_FROM || narrowed;
  const showCounters = Boolean(counters) && (total >= 2 || Boolean(user?.canCreateOrganizations));
  const showQueue = !narrowed && filters.page === 1 && (data?.queue.length ?? 0) > 0;

  const chip = (label: string, count: number | undefined, active: boolean, onClick: () => void, key: string) => (
    <button key={key} type="button" onClick={onClick} aria-pressed={active} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${active ? 'border-slate-900 bg-slate-900 text-white dark:border-violet-500 dark:bg-violet-600' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
      {label}{count !== undefined && <span className={`tabular-nums ${active ? 'text-white' : 'text-slate-500 dark:text-slate-400'}`}>{count}</span>}
    </button>
  );

  const people = counters && counters.total > 0
    ? <>{counters.total > 1 ? `${counters.total} organisations` : '1 organisation'}
        {counters.members > 0 && ` · ${counters.members.toLocaleString('fr-FR')} membre${counters.members > 1 ? 's' : ''}`}
        {counters.employeeClients > 0 && ` · ${counters.employees.toLocaleString('fr-FR')} collaborateur${counters.employees > 1 ? 's' : ''}${counters.employeeClients < counters.total ? ` (${counters.employeeClients} client${counters.employeeClients > 1 ? 's' : ''} que vous gérez)` : ''}`}
        {counters.attention > 0 && <span className="font-semibold text-rose-700 dark:text-rose-300"> · {counters.attention} à traiter</span>}</>
    : undefined;

  return (
    <PortfolioShell
      title="Mes organisations" description={people} tools={showCounters} shown={data ? data.total : null}
      actions={<>
        {showCounters && (
          <button type="button" onClick={() => (selecting ? stopSelecting() : setSelecting(true))} aria-pressed={selecting} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-4 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${selecting ? 'border-violet-400 bg-violet-50 text-violet-900 dark:border-violet-500 dark:bg-violet-500/10 dark:text-violet-100' : 'border-slate-300 text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800'}`}>{selecting ? 'Terminer la sélection' : 'Sélectionner'}</button>
        )}
        {user?.canCreateOrganizations && (
          <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-950"><Plus size={14} aria-hidden />Créer une organisation</button>
        )}
      </>}
    >
      {showCounters && counters && (
        <div role="group" aria-label="Filtrer par situation" className="flex flex-wrap gap-2">
          {chip('Toutes', counters.total, !narrowed, () => { setSearchInput(''); setScope({ tag: null, ids: [] }); setFilters({ ...DEFAULT_FILTERS, sort: filters.sort, pageSize: filters.pageSize }); }, 'all')}
          {counters.attention > 0 && chip('À traiter', counters.attention, filters.attention, () => set({ attention: !filters.attention }), 'attention')}
          {counters.paymentLate > 0 && chip('Paiement en retard', counters.paymentLate, filters.subscription === 'PAYMENT_LATE', () => set({ subscription: filters.subscription === 'PAYMENT_LATE' ? '' : 'PAYMENT_LATE' }), 'late')}
          {chip('Épinglés', undefined, filters.favorite, () => set({ favorite: !filters.favorite }), 'favorite')}
          {counters.suspended > 0 && chip('Suspendues', counters.suspended, filters.status === 'SUSPENDED', () => set({ status: filters.status === 'SUSPENDED' ? 'OPEN' : 'SUSPENDED' }), 'suspended')}
          {counters.archived > 0 && chip('Archivées', counters.archived, filters.status === 'ARCHIVED', () => set({ status: filters.status === 'ARCHIVED' ? 'OPEN' : 'ARCHIVED' }), 'archived')}
        </div>
      )}

      {showTools && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
            <input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Rechercher une organisation" aria-label="Rechercher une organisation" className={`${select} w-full pl-8`} />
          </div>
          <select value={filters.subscription} onChange={(e) => set({ subscription: e.target.value as Filters['subscription'] })} aria-label="Filtrer par abonnement" className={select}>
            {SUBSCRIPTION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select value={filters.commercial} onChange={(e) => set({ commercial: e.target.value })} aria-label="Filtrer par statut commercial" className={select}>
            <option value="">Tous les statuts commerciaux</option>
            {COMMERCIAL_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            <option value="NONE">Sans statut</option>
          </select>
          <select value={filters.status} onChange={(e) => set({ status: e.target.value as StatusFilter })} aria-label="Filtrer par état" className={select}>
            <option value="OPEN">Actives et suspendues</option>
            <option value="ACTIVE">Actives</option>
            <option value="SUSPENDED">Suspendues</option>
            <option value="ARCHIVED">Archivées</option>
            <option value="ALL">Toutes, archivées comprises</option>
          </select>
          <select value={filters.sort} onChange={(e) => set({ sort: e.target.value as Filters['sort'] })} aria-label="Trier les organisations" className={select}>
            {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          {narrowed && (
            <button type="button" onClick={() => { setSearchInput(''); setScope({ tag: null, ids: [] }); setFilters({ ...DEFAULT_FILTERS, sort: filters.sort, pageSize: filters.pageSize }); }} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300"><X size={12} aria-hidden />Effacer les filtres</button>
          )}
          <span className="text-xs text-slate-600 dark:text-slate-400" aria-live="polite">{data ? `${data.total} résultat${data.total > 1 ? 's' : ''}` : ''}{isFetching && !isLoading ? ' …' : ''}</span>
        </div>
      )}

      {notice && (
        <p role="alert" className="flex items-start justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <span>{notice}</span>
          <button type="button" onClick={clearNotice} className="shrink-0 rounded text-xs font-semibold underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-violet-500">Fermer</button>
        </p>
      )}

      {/* Said aloud while the session is being re-issued for the organisation. */}
      <p role="status" aria-live="polite" className="sr-only">{busyId ? `Ouverture de ${[...(data?.items ?? []), ...(data?.queue ?? [])].find((o) => o.id === busyId)?.name ?? 'l’organisation'}…` : ''}</p>

      {showQueue && data && (
        <section aria-labelledby="queue-title" className="overflow-hidden rounded-2xl border border-rose-200 bg-white dark:border-rose-500/30 dark:bg-slate-900">
          <h3 id="queue-title" className="border-b border-rose-100 bg-rose-50/60 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-200">À traiter · {data.queue.length}{counters && counters.attention > data.queue.length ? ` sur ${counters.attention}` : ''}</h3>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">{data.queue.map((org) => <PortfolioRowItem key={org.id} org={org} compact now={now} currentId={user?.tenantId} busyId={busyId} failureMessage={failure?.id === org.id ? failure.message : null} onEnter={enter} onTag={(tag) => setScope({ tag, ids: [] })} onFavorite={(o) => favoriteMutation.mutate(o)} />)}</ul>
        </section>
      )}

      {isLoading ? (
        <ul aria-hidden className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex animate-pulse items-center gap-3 px-5 py-4 motion-reduce:animate-none">
              <span className="h-9 w-9 rounded-lg bg-slate-100 dark:bg-slate-800" />
              <span className="flex-1 space-y-2"><span className="block h-3 w-40 rounded bg-slate-100 dark:bg-slate-800" /><span className="block h-2.5 w-56 rounded bg-slate-50 dark:bg-slate-800/60" /></span>
            </li>
          ))}
        </ul>
      ) : isError ? (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          Vos organisations n’ont pas pu être chargées. <button type="button" onClick={() => void refetch()} className="font-semibold underline underline-offset-2">Réessayer</button>
        </div>
      ) : data && total === 0 ? (
        <EmptyState icon={Users} title="Aucune organisation" description="Votre compte n’a plus accès à aucune organisation. Demandez une invitation à un administrateur." />
      ) : data && data.items.length === 0 ? (
        <EmptyState icon={Search} title="Aucune organisation ne correspond" description="Modifiez la recherche ou les filtres." action={<button type="button" onClick={() => { setSearchInput(''); setScope({ tag: null, ids: [] }); setFilters({ ...DEFAULT_FILTERS, sort: filters.sort, pageSize: filters.pageSize }); }} className="text-xs font-semibold text-violet-700 underline underline-offset-2 dark:text-violet-300">Effacer les filtres</button>} />
      ) : data && (
        <div className={`overflow-hidden rounded-2xl border border-slate-200 bg-white transition-opacity dark:border-slate-800 dark:bg-slate-900 ${isFetching ? 'opacity-70' : ''}`}>
          {selecting && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/40 sm:px-5">
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                <input ref={pageBox} type="checkbox" checked={pageState === 'all'} onChange={() => setSelected(pageState === 'all' ? removeIds(selected, pageIds) : addIds(selected, pageIds))} className="h-4 w-4 rounded border-slate-300 text-violet-600" />
                Sélectionner cette page ({pageIds.length})
              </label>
              {data.total > pageIds.length && <button type="button" onClick={() => void selectAllResults()} disabled={loadingAll} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 dark:text-violet-300 dark:hover:bg-violet-500/10">{loadingAll && <Loader2 size={12} className="animate-spin motion-reduce:animate-none" aria-hidden />}Sélectionner les {data.total} résultats</button>}
            </div>
          )}
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">{data.items.map((org) => <PortfolioRowItem key={org.id} org={org} now={now} currentId={user?.tenantId} busyId={busyId} failureMessage={failure?.id === org.id ? failure.message : null} onEnter={enter} onTag={(tag) => setScope({ tag, ids: [] })} selecting={selecting} selected={selected.has(org.id)} onToggle={(id) => setSelected((cur) => toggleId(cur, id))} onFavorite={(o) => favoriteMutation.mutate(o)} />)}</ul>
          {data.pages > 1 || data.total > 25 ? (
            <div className="border-t border-slate-100 dark:border-slate-800">
              <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} onPageSizeChange={(pageSize) => setFilters((f) => ({ ...f, pageSize, page: 1 }))} />
            </div>
          ) : null}
        </div>
      )}

      {selecting && (
        <div ref={actionBar} role="region" aria-label="Actions sur la sélection" className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
          <span className={`text-sm font-semibold ${overLimit(selected.size) ? 'text-rose-700 dark:text-rose-300' : 'text-slate-800 dark:text-slate-200'}`} aria-live="polite">{selectionLabel(selected.size)}{overLimit(selected.size) ? ` — au plus ${MAX_SELECTION} à la fois` : ''}</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['invite', 'status', 'settings'] as const).map((k) => (
              <button key={k} type="button" disabled={selected.size === 0 || overLimit(selected.size)} onClick={() => setPanel(k)} className="inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-3.5 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800">{k === 'invite' ? 'Inviter' : k === 'status' ? 'Changer l’état' : 'Appliquer des réglages'}</button>
            ))}
            {(['csv', 'pdf'] as const).map((f) => (
              <button key={f} type="button" disabled={selected.size === 0 || exporting !== null} onClick={() => void exportSelection(f)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800">
                {exporting === f ? <Loader2 size={12} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Download size={12} aria-hidden />}Exporter {f.toUpperCase()}
              </button>
            ))}
            <button type="button" onClick={stopSelecting} className="inline-flex min-h-10 items-center rounded-xl px-3 text-xs font-semibold text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-300 dark:hover:bg-slate-800">Terminer</button>
          </div>
        </div>
      )}
      <InvitePanel open={panel === 'invite'} onClose={() => setPanel(null)} fixedIds={selectedIds} />
      <StatusPanel open={panel === 'status'} onClose={() => setPanel(null)} ids={selectedIds} />
      <SettingsPanel open={panel === 'settings'} onClose={() => setPanel(null)} ids={selectedIds} />
      <CreateOrganizationModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </PortfolioShell>
  );
}

export default function Page() {
  return <Suspense fallback={<PageLoading />}><OrganizationsPage /></Suspense>;
}
