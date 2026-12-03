"use client";

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Loader2, MoreHorizontal, Plus, Search, SlidersHorizontal, Star, Tag, Users, X } from 'lucide-react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { useToast } from '../../../lib/toast-context';
import { useEnterOrganization } from '../../../lib/use-enter-organization';
import { roleLabelOf } from '../../../lib/portfolio';
import {
  DEFAULT_FILTERS, SORT_OPTIONS, SUBSCRIPTION_OPTIONS, activityLabel, riskCell, createdLabel, hasActiveFilters, needsAttention, situationSignals, subscriptionCell, toQueryString, visibleSignals,
  type Filters, type PortfolioItem, type PortfolioResponse, type StatusFilter,
} from '../../../lib/portfolio-view';
import { COMMERCIAL_LABEL, COMMERCIAL_OPTIONS, MAX_SELECTION, addIds, overLimit, removeIds, selectionLabel, selectionState, toggleId, type CommercialStatus } from '../../../lib/portfolio-tools';
import { downloadPortfolioReport } from '../../../lib/portfolio-download';
import { OrgAvatar } from '../../../components/OrgAvatar';
import { SettingsPanel, StatusPanel } from '../../../components/portfolio/BulkPanels';
import { InvitePanel } from '../../../components/portfolio/invite/InvitePanel';
import { PageLoading, PortfolioShell } from '../../../components/portfolio/PortfolioShell';
import { apiScopeParams, isAll } from '../../../lib/portfolio-scope';
import { useScope } from '../../../lib/use-scope';
import { CreateOrganizationModal } from '../../../components/CreateOrganizationModal';
import { EmptyState } from '../../../components/analytics/EmptyState';
import { Pagination } from '../../../components/ui/Pagination';
import { SignalLine, StatusBadge } from '../../../components/portfolio/Signals';
import { MetricStrip, SearchField, StateLabel, control, focus } from '../../../components/portfolio/kit';
import { DropdownMenu } from '../../../components/ui/DropdownMenu';

/** The filters earn their place from here on (the same threshold as the sidebar's switcher) — or as soon as one is in use. */
const TOOLS_FROM = 6;
/** On this page the clients that need a person come first, in the same list — not a second list above it. */
const PAGE_DEFAULTS: Filters = { ...DEFAULT_FILTERS, sort: 'attention' };
/** The row's columns: the organisation, what to watch (when anything), the subscription, the risk (when the person may read any), the team, the actions. */
const GRIDS: Record<string, string> = {
  'true:true': 'lg:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.6fr)_minmax(0,1.3fr)_6rem_10.5rem]',
  'true:false': 'lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_minmax(0,1.9fr)_6.5rem_11.5rem]',
  'false:true': 'lg:grid-cols-[minmax(0,2.4fr)_minmax(0,1.8fr)_minmax(0,1.4fr)_6rem_10.5rem]',
  'false:false': 'lg:grid-cols-[minmax(0,2.6fr)_minmax(0,2fr)_6.5rem_11.5rem]',
};
/** The colour of a client's risk score: the words say the level, the colour shows it at a glance. */
const RISK_TEXT: Record<string, string> = { good: 'text-emerald-700 dark:text-emerald-400', warn: 'text-amber-700 dark:text-amber-400', bad: 'text-rose-700 dark:text-rose-400', neutral: 'text-slate-950 dark:text-slate-100' };
const gridOf = (withSignals: boolean, withRisk: boolean) => GRIDS[`${withSignals}:${withRisk}`];
const mini = 'mr-1.5 text-xs text-slate-600 dark:text-slate-400 lg:hidden';

/** The headings of the columns: only where the row is laid out in columns (a narrow screen labels each value itself). */
function ColumnHeads({ withSignals, withRisk }: { withSignals: boolean; withRisk: boolean }) {
  const head = 'text-xs font-semibold text-slate-600 dark:text-slate-400';
  return (
    <div aria-hidden className={`hidden gap-x-4 border-b border-slate-100 px-5 py-2.5 dark:border-slate-800 lg:grid ${gridOf(withSignals, withRisk)}`}>
      <span className={head}>Organisation</span>{withSignals && <span className={head}>À surveiller</span>}<span className={head}>Abonnement</span>{withRisk && <span className={head}>Risque</span>}<span className={head}>Équipe</span><span className={`${head} w-40`}>&nbsp;</span>
    </div>
  );
}

function ClientRow({ org, withSignals, withRisk, now, currentId, busyId, failureMessage, onEnter, onTag, selecting = false, selected = false, onToggle, onFavorite }: {
  org: PortfolioItem; withSignals: boolean; withRisk: boolean; now: Date; currentId: string | null | undefined; busyId: string | null; failureMessage: string | null;
  onEnter: (org: PortfolioItem, destination: 'home' | 'settings') => void; onTag: (tag: string) => void;
  selecting?: boolean; selected?: boolean; onToggle?: (id: string) => void; onFavorite?: (org: PortfolioItem) => void;
}) {
  const router = useRouter();
  const current = org.id === currentId;
  const manages = org.role === 'OWNER' || org.role === 'ADMIN';
  const opening = busyId === org.id;
  const signals = situationSignals(org.attention);
  const { shown, hidden } = visibleSignals(signals, 2);
  const sub = subscriptionCell(org.subscription, now);
  const risk = riskCell(org.risk);
  const activity = activityLabel(org.lastActivityAt, now);
  const worst = org.attention.some((a) => a.severity === 'critical') ? 'border-l-rose-500' : org.attention.some((a) => a.severity === 'warning') ? 'border-l-amber-500' : 'border-l-transparent';
  return (
    <li aria-current={current ? 'true' : undefined} className={`border-l-[3px] px-4 py-3.5 transition-colors hover:bg-slate-50/70 focus-within:bg-slate-50/70 sm:px-5 dark:hover:bg-slate-800/40 dark:focus-within:bg-slate-800/40 ${current ? 'border-l-violet-600 bg-violet-50/40 dark:bg-violet-500/5' : worst}`}>
      <div className={`grid gap-x-4 gap-y-2.5 lg:items-center ${gridOf(withSignals, withRisk)}`}>
        <div className="flex min-w-0 items-center gap-3">
          {selecting && <input type="checkbox" checked={selected} onChange={() => onToggle?.(org.id)} aria-label={`Sélectionner ${org.name}`} className="h-5 w-5 shrink-0 rounded border-slate-300 text-violet-600" />}
          {onFavorite && <button type="button" onClick={() => onFavorite(org)} aria-pressed={org.favorite} aria-label={org.favorite ? `Désépingler ${org.name}` : `Épingler ${org.name}`} title={org.favorite ? 'Épinglé en tête de vos accès rapides' : 'Épingler'} className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 ${focus} ${org.favorite ? 'text-amber-500' : 'text-slate-400'}`}><Star size={16} aria-hidden fill={org.favorite ? 'currentColor' : 'none'} /></button>}
          <OrgAvatar id={org.id} name={org.name} size="md" logoUrl={org.logoUrl} />
          <div className="min-w-0">
            <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
              <button type="button" onClick={() => (selecting ? onToggle?.(org.id) : onEnter(org, 'home'))} disabled={!selecting && busyId !== null} title={selecting ? `Sélectionner ${org.name}` : `Ouvrir l’espace de ${org.name}`} className={`truncate rounded text-left text-sm font-semibold text-slate-950 hover:underline disabled:opacity-60 dark:text-slate-100 ${focus}`}>{org.name}</button>
              {current && <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-300"><Check size={12} aria-hidden />Actuelle</span>}
              <StatusBadge status={org.status} />
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              {roleLabelOf(org)}<span className="lg:hidden"> · {org.memberCount} membre{org.memberCount > 1 ? 's' : ''}{org.employeeCount !== null && <>, {org.employeeCount} collab.</>}</span>{activity && <> · {activity}</>}{org.homonym && <> · {createdLabel(org.createdAt)}</>}
              {org.commercialStatus && <> · <span title="Votre statut commercial (privé : le client ne le voit pas)">{COMMERCIAL_LABEL[org.commercialStatus as CommercialStatus] ?? org.commercialStatus}</span></>}
            </p>
            {org.tags.length > 0 && (
              <p className="mt-1 flex flex-wrap items-center gap-1">
                {org.tags.map((t) => <button key={t} type="button" onClick={() => onTag(t)} title={`Afficher les clients étiquetés « ${t} »`} className={`inline-flex min-h-7 items-center gap-1 rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 ${focus}`}><Tag size={10} aria-hidden />{t}</button>)}
              </p>
            )}
          </div>
        </div>

        {(shown.length > 0 || (org.productAccess === false && !org.subscription)) ? (
          <div className="min-w-0 pl-12 lg:pl-0">
            <span className={mini}>À surveiller :</span>
            <span className="inline-flex flex-col items-start gap-0.5">
              {shown.map((sig) => <SignalLine key={sig.code} signal={sig} />)}
              {hidden > 0 && <span className="text-xs font-semibold text-slate-600 dark:text-slate-400" title={signals.slice(2).map((x) => x.label).join(' · ')}>+{hidden} autre{hidden > 1 ? 's' : ''}</span>}
              {org.productAccess === false && !org.subscription && <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">Accès suspendu — contactez un administrateur</span>}
            </span>
          </div>
        ) : withSignals ? <div className="hidden text-sm text-slate-600 dark:text-slate-400 lg:block" aria-label="Rien à signaler">—</div> : null}

        <div className="min-w-0 pl-12 lg:pl-0">
          <span className={mini}>Abonnement :</span>
          {sub ? (
            <span className="inline-flex flex-col items-start"><StateLabel tone={sub.tone}>{sub.label}</StateLabel>{sub.detail && <span className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{sub.detail}</span>}</span>
          ) : <span className="text-sm text-slate-600 dark:text-slate-400" title="Vous n’êtes ni propriétaire ni administrateur de ce client : l’abonnement ne vous est pas communiqué.">—</span>}
        </div>

        {withRisk && (
          <div className="min-w-0 pl-12 lg:pl-0">
            <span className={mini}>Risque :</span>
            {risk ? (
              <span className="inline-flex flex-col items-start">
                <span className="text-sm text-slate-950 dark:text-slate-100"><span className={`font-bold tabular-nums ${RISK_TEXT[risk.tone]}`}>{risk.score}</span><span className="text-slate-600 dark:text-slate-400">/100{risk.level ? ` · ${risk.level}` : ''}</span></span>
                {risk.move && !org.attention.some((a) => a.code === 'RISK_DETERIORATING') && <span className={`text-xs font-semibold ${risk.move.startsWith('en hausse') || risk.move === 'en dégradation' ? 'text-amber-800 dark:text-amber-300' : 'text-slate-600 dark:text-slate-400'}`}>{risk.move}</span>}
              </span>
            ) : <span className="text-sm text-slate-600 dark:text-slate-400" title="Pas de chiffre : droits insuffisants, trop peu de personnes pour l’afficher, ou risque jamais calculé. Ce n’est pas « sans risque ».">—</span>}
          </div>
        )}

        <div className="hidden text-sm tabular-nums text-slate-800 dark:text-slate-200 lg:block">
          <span className="block">{org.memberCount} membre{org.memberCount > 1 ? 's' : ''}</span>
          {org.employeeCount !== null && <span className="block text-xs text-slate-600 dark:text-slate-400">{org.employeeCount} collaborateur{org.employeeCount > 1 ? 's' : ''}</span>}
        </div>

        <div className="flex items-center justify-start gap-1 pl-12 lg:justify-end lg:pl-0">
          {!selecting && (
            <button type="button" onClick={() => onEnter(org, 'home')} disabled={busyId !== null} aria-label={current ? `Ouvrir le tableau de bord de ${org.name}` : `Ouvrir ${org.name}`} className={`inline-flex min-h-10 min-w-[6.5rem] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-600 dark:bg-transparent dark:text-slate-100 dark:hover:bg-slate-800 ${focus}`}>
              {opening ? <><Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />Ouverture…</> : current ? 'Tableau de bord' : 'Ouvrir'}
            </button>
          )}
          <DropdownMenu
            ariaLabel={`Autres actions pour ${org.name}`}
            trigger={<MoreHorizontal size={18} aria-hidden />}
            items={[
              { label: 'Voir la fiche du client', onClick: () => router.push(`/organizations/${org.id}`) },
              ...(manages && !selecting ? [{ label: 'Ouvrir ses paramètres', onClick: () => onEnter(org, 'settings'), hint: 'Entre dans cette organisation' }] : []),
            ]}
          />
        </div>
      </div>
      {failureMessage && <p role="alert" className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">{failureMessage}</p>}
    </li>
  );
}

/**
 * "Mes organisations" — the portfolio of an account that belongs to several (a consultancy, a reseller) and, for everyone else, the one organisation they are in.
 * Searched, filtered, sorted and paged BY THE SERVER (GET /portfolio): the browser never holds, nor decides about, clients it is not showing. What needs attention comes
 * from the API, only for the clients the person manages. Entering a client is an explicit click; nothing is shown as open before the API re-issued the session
 * (lib/use-enter-organization.ts).
 *
 * One list, not two: the clients that need a person come first (the "priority" sort) under their own heading, then the others — the same client is never shown twice.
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
  // The old Subscriptions address leads here with its view as `?abonnement=` (or `?a=1` for "to handle"): applied once, then the filters are the page's own.
  const searchParams = useSearchParams();
  const [filters, setFilters] = useState<Filters>(() => {
    const state = (searchParams.get('abonnement') ?? '').toUpperCase();
    const known = SUBSCRIPTION_OPTIONS.some((o) => o.value && o.value === state);
    return { ...PAGE_DEFAULTS, subscription: known ? (state as Filters['subscription']) : '', attention: searchParams.get('a') === '1' };
  });
  const [searchInput, setSearchInput] = useState('');
  const [moreFilters, setMoreFilters] = useState(false);
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const resetAll = () => { setSearchInput(''); setScope({ tag: null, ids: [] }); setFilters({ ...PAGE_DEFAULTS, sort: filters.sort, pageSize: filters.pageSize }); };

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
  const secondaryActive = [filters.subscription !== PAGE_DEFAULTS.subscription, filters.commercial !== PAGE_DEFAULTS.commercial, filters.status !== PAGE_DEFAULTS.status].filter(Boolean).length;
  const showCounters = Boolean(counters) && (total >= 2 || Boolean(user?.canCreateOrganizations));
  const groupByPriority = filters.sort === 'attention' && !filters.attention;
  // The clients that need a person come first under their own heading — only when the list is sorted by priority and there is something in each group.
  const groups = useMemo(() => {
    const items = data?.items ?? [];
    const urgent = items.filter(needsAttention);
    if (!groupByPriority || urgent.length === 0) return [{ title: null as string | null, items }];
    const rest = items.filter((i) => !needsAttention(i));
    return [{ title: 'À traiter' as string | null, items: urgent }, ...(rest.length > 0 ? [{ title: 'Les autres clients' as string | null, items: rest }] : [])];
  }, [data, groupByPriority]);
  // The risk column appears when at least one client on the page has a figure the person may read: a column of dashes says nothing.
  const withRisk = (data?.items ?? []).some((i) => i.risk !== null);
  const withSignals = (data?.items ?? []).some((i) => situationSignals(i.attention).length > 0 || (i.productAccess === false && !i.subscription));

  const people = counters && counters.total > 0
    ? <>{counters.members > 0 && `${counters.members.toLocaleString('fr-FR')} membre${counters.members > 1 ? 's' : ''}`}
        {counters.employeeClients > 0 && `${counters.members > 0 ? ' · ' : ''}${counters.employees.toLocaleString('fr-FR')} collaborateur${counters.employees > 1 ? 's' : ''}${counters.employeeClients < counters.total ? ` (${counters.employeeClients} client${counters.employeeClients > 1 ? 's' : ''} sur ${counters.total} dont vous gérez les collaborateurs)` : ''}`}</>
    : undefined;

  return (
    <PortfolioShell
      title="Mes organisations" description={people} tools={showCounters} shown={data ? data.total : null}
      actions={<>
        {showCounters && (
          <button type="button" onClick={() => (selecting ? stopSelecting() : setSelecting(true))} aria-pressed={selecting} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-4 text-sm font-semibold ${focus} ${selecting ? 'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-500/40 dark:bg-violet-500/10 dark:text-violet-200' : 'border-slate-300 text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'}`}>{selecting ? <><X size={14} aria-hidden />Terminer la sélection</> : 'Sélectionner'}</button>
        )}
        {user?.canCreateOrganizations && (
          <button type="button" onClick={() => setCreateOpen(true)} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500 ${focus}`}><Plus size={15} aria-hidden />Créer une organisation</button>
        )}
      </>}
    >
      {showCounters && counters && (
        <MetricStrip
          label="Le portefeuille en chiffres"
          items={[
            { key: 'clients', label: 'Clients', value: counters.total, detail: counters.suspended > 0 ? `${counters.active} actif${counters.active > 1 ? 's' : ''} · ${counters.suspended} suspendu${counters.suspended > 1 ? 's' : ''}` : 'tous actifs', onClick: resetAll, pressed: !narrowed && !filters.attention },
            { key: 'attention', label: 'À traiter', value: counters.attention, tone: counters.attention > 0 ? 'warn' : 'muted', detail: counters.attention > 0 ? 'avec un point à examiner' : 'rien à signaler', onClick: () => set({ attention: !filters.attention }), pressed: filters.attention },
            { key: 'trial', label: 'En essai', value: counters.trial, detail: 'abonnement à convertir', onClick: () => set({ subscription: filters.subscription === 'TRIAL' ? '' : 'TRIAL' }), pressed: filters.subscription === 'TRIAL' },
            { key: 'late', label: 'Paiements en retard', value: counters.paymentLate, tone: counters.paymentLate > 0 ? 'bad' : 'muted', detail: counters.paymentLate > 0 ? 'à relancer' : 'aucun', onClick: () => set({ subscription: filters.subscription === 'PAYMENT_LATE' ? '' : 'PAYMENT_LATE' }), pressed: filters.subscription === 'PAYMENT_LATE' },
          ]}
        />
      )}

      {showTools && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <SearchField id="clients-search" label="Rechercher une organisation" value={searchInput} onChange={setSearchInput} placeholder="Rechercher une organisation" />
            <button type="button" onClick={() => set({ favorite: !filters.favorite })} aria-pressed={filters.favorite} className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium ${focus} ${filters.favorite ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200' : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}><Star size={14} aria-hidden fill={filters.favorite ? 'currentColor' : 'none'} />Épinglés</button>
            <select value={filters.sort} onChange={(e) => set({ sort: e.target.value as Filters['sort'] })} aria-label="Trier les organisations" className={control}>
              {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {secondaryActive === 0 && (
              <button type="button" onClick={() => setMoreFilters((v) => !v)} aria-expanded={moreFilters} aria-controls="clients-more-filters" className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium ${focus} ${moreFilters ? 'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-500/40 dark:bg-violet-500/10 dark:text-violet-200' : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}><SlidersHorizontal size={14} aria-hidden />Filtres</button>
            )}
            {narrowed && <button type="button" onClick={resetAll} className={`inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300 ${focus}`}><X size={13} aria-hidden />Réinitialiser</button>}
            <span className="text-sm text-slate-600 dark:text-slate-400" aria-live="polite">{data ? `${data.total} résultat${data.total > 1 ? 's' : ''}` : ''}{isFetching && !isLoading ? ' …' : ''}</span>
          </div>
          {(moreFilters || secondaryActive > 0) && (
            <div id="clients-more-filters" className="flex flex-wrap items-center gap-2">
              <select value={filters.subscription} onChange={(e) => set({ subscription: e.target.value as Filters['subscription'] })} aria-label="Filtrer par abonnement" className={control}>
                {SUBSCRIPTION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <select value={filters.commercial} onChange={(e) => set({ commercial: e.target.value })} aria-label="Filtrer par statut commercial privé" className={control}>
                <option value="">Statut commercial : tous</option>
                {COMMERCIAL_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                <option value="NONE">Sans statut</option>
              </select>
              <select value={filters.status} onChange={(e) => set({ status: e.target.value as StatusFilter })} aria-label="Filtrer par état de l’organisation" className={control}>
                <option value="OPEN">Actives et suspendues</option>
                <option value="ACTIVE">Actives</option>
                <option value="SUSPENDED">Suspendues{counters && counters.suspended > 0 ? ` (${counters.suspended})` : ''}</option>
                <option value="ARCHIVED">Archivées{counters && counters.archived > 0 ? ` (${counters.archived})` : ''}</option>
                <option value="ALL">Toutes, archivées comprises</option>
              </select>
            </div>
          )}
        </div>
      )}

      {notice && (
        <p role="alert" className="flex items-start justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <span>{notice}</span>
          <button type="button" onClick={clearNotice} className={`shrink-0 rounded text-xs font-semibold underline underline-offset-2 ${focus}`}>Fermer</button>
        </p>
      )}

      {/* Said aloud while the session is being re-issued for the organisation. */}
      <p role="status" aria-live="polite" className="sr-only">{busyId ? `Ouverture de ${(data?.items ?? []).find((o) => o.id === busyId)?.name ?? 'l’organisation'}…` : ''}</p>

      {isLoading ? (
        <ul aria-hidden className={`divide-y divide-slate-100 overflow-hidden dark:divide-slate-800 ${panel}`}>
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
        <EmptyState icon={Search} title="Aucune organisation ne correspond" description="Modifiez la recherche ou les filtres." action={<button type="button" onClick={resetAll} className="inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Réinitialiser</button>} />
      ) : data && (
        <div className={`overflow-hidden transition-opacity motion-reduce:transition-none ${panel} ${isFetching ? 'opacity-70' : ''}`}>
          {selecting && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-sm dark:border-slate-800 dark:bg-slate-800/40 sm:px-5">
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                <input ref={pageBox} type="checkbox" checked={pageState === 'all'} onChange={() => setSelected(pageState === 'all' ? removeIds(selected, pageIds) : addIds(selected, pageIds))} className="h-4 w-4 rounded border-slate-300 text-violet-600" />
                Sélectionner cette page ({pageIds.length})
              </label>
              {data.total > pageIds.length && <button type="button" onClick={() => void selectAllResults()} disabled={loadingAll} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 font-semibold text-violet-700 hover:bg-violet-50 disabled:opacity-60 dark:text-violet-300 dark:hover:bg-violet-500/10 ${focus}`}>{loadingAll && <Loader2 size={12} className="animate-spin motion-reduce:animate-none" aria-hidden />}Sélectionner les {data.total} résultats</button>}
            </div>
          )}
          <ColumnHeads withSignals={withSignals} withRisk={withRisk} />
          {groups.map((group) => (
            <section key={group.title ?? 'all'} aria-label={group.title ?? 'Organisations'}>
              {group.title && <h2 className="border-y border-slate-100 bg-slate-50 px-5 py-2 text-xs font-semibold text-slate-700 first:border-t-0 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">{group.title}</h2>}
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {group.items.map((org) => <ClientRow key={org.id} org={org} withSignals={withSignals} withRisk={withRisk} now={now} currentId={user?.tenantId} busyId={busyId} failureMessage={failure?.id === org.id ? failure.message : null} onEnter={(o, d) => void enter(o, d)} onTag={(tag) => setScope({ tag, ids: [] })} selecting={selecting} selected={selected.has(org.id)} onToggle={(id) => setSelected((cur) => toggleId(cur, id))} onFavorite={(o) => favoriteMutation.mutate(o)} />)}
              </ul>
            </section>
          ))}
          {data.pages > 1 || data.total > 25 ? (
            <div className="border-t border-slate-100 dark:border-slate-800">
              <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} onPageSizeChange={(pageSize) => setFilters((f) => ({ ...f, pageSize, page: 1 }))} />
            </div>
          ) : null}
        </div>
      )}

      {selecting && (
        <div ref={actionBar} role="region" aria-label="Actions sur la sélection" className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
          <span className={`text-sm font-semibold ${overLimit(selected.size) ? 'text-rose-700 dark:text-rose-300' : 'text-slate-800 dark:text-slate-200'}`} aria-live="polite">{selectionLabel(selected.size)}{overLimit(selected.size) ? ` — au plus ${MAX_SELECTION}` : ''}</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {([['invite', 'Inviter'], ['status', 'Changer l’état'], ['settings', 'Réglages']] as const).map(([k, label]) => (
              <button key={k} type="button" disabled={selected.size === 0 || overLimit(selected.size)} onClick={() => setPanel(k)} className={`inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 ${focus}`}>{label}</button>
            ))}
            {(['csv', 'pdf'] as const).map((f) => (
              <button key={f} type="button" disabled={selected.size === 0 || exporting !== null} onClick={() => void exportSelection(f)} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 ${focus}`}>
                {exporting === f ? <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Download size={13} aria-hidden />}Exporter {f.toUpperCase()}
              </button>
            ))}
            <button type="button" onClick={stopSelecting} className={`inline-flex min-h-10 items-center rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 ${focus}`}>Annuler</button>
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
