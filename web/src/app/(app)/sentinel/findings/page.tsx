"use client";

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useRef, useState } from 'react';
import { FindingDrawer } from '../../../../components/sentinel/FindingDrawer';
import { ActiveFilters, EmptyList, FindingCards, FindingsTable, ListSkeleton } from '../../../../components/sentinel/findings-list';
import { buttonClass, cardClass, FilterSelect, LoadError, Loading, PageHeader, SearchBox } from '../../../../components/sentinel/ui';
import { Pagination } from '../../../../components/ui/Pagination';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { downloadCsv } from '../../../../lib/course-learning';
import { SEVERITIES, SEVERITY_META, type Finding, type IdentityDetail, type Overview, type Paged } from '../../../../lib/sentinel';
import { activeFilters, CATEGORY_LABEL, clearFilters, emptyState, EXPORT_LIMIT, exportQuery, filtersQuery, listQuery, parseFilters, plural, STATE_TAB, STATES, withFilter, type FilterKey, type Filters } from '../../../../lib/sentinel-findings';
import { accountName as nameOfAccount } from '../../../../lib/sentinel-identities';
import { useToast } from '../../../../lib/toast-context';

/** One retry, not three: when the API waits out its database (10 s), an error after ~20 s beats a skeleton for ~50 s; « Réessayer » stays. */
const ONE_RETRY = 1;
const CATEGORY_OPTIONS = [{ value: '', label: 'Toutes les catégories' }, ...Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ value, label }))];
const SEVERITY_OPTIONS = [{ value: '', label: 'Toutes les sévérités' }, ...SEVERITIES.map((s) => ({ value: s, label: SEVERITY_META[s].label }))];
const SCOPE_OPTIONS = [{ value: '', label: 'Cloud, local et hybride' }, { value: 'CLOUD', label: 'Cloud' }, { value: 'LOCAL', label: 'Local' }, { value: 'HYBRID', label: 'Hybride' }];

/**
 * The findings, one by one, with their proof. The address holds every filter and the open finding, so a view can be shared, reloaded or reached
 * from the overview as it is. The list, its order and its filters are the API's (GET /sentinel/findings); the export reads the same filters.
 */
function FindingsContent() {
  const params = useSearchParams();
  const filters = useMemo(() => parseFilters(new URLSearchParams(params.toString())), [params]);
  const selected = params.get('finding');
  const { hasPermission } = useAuth();
  const toast = useToast();
  const [input, setInput] = useState(filters.search);
  const [exporting, setExporting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Next keeps useSearchParams in step with the History API: no server round trip for a filter.
  const go = (next: Filters, finding: string | null = selected) => window.history.replaceState(null, '', `${window.location.pathname}${filtersQuery(next, finding)}`);
  const current = () => parseFilters(new URLSearchParams(window.location.search));
  const change = (key: FilterKey | 'state') => (value: string) => go(withFilter(current(), key, value));
  const onSearch = (value: string) => {
    setInput(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => go(withFilter(current(), 'search', value.trim().slice(0, 120)), new URLSearchParams(window.location.search).get('finding')), 300);
  };
  const remove = (key: FilterKey) => { if (key === 'search') setInput(''); go(withFilter(current(), key, '')); };
  const clear = () => { setInput(''); go(clearFilters(current())); };

  const query = useQuery<Paged<Finding>>({ queryKey: ['sentinel', 'findings', listQuery(filters)], queryFn: () => apiFetch(`/sentinel/findings?${listQuery(filters)}`), placeholderData: keepPreviousData, retry: ONE_RETRY });
  // The control's name for its filter, from the catalogue rather than from a row that may not be there.
  const rules = useQuery<{ rules: Array<{ id: string; name: string }> }>({ queryKey: ['sentinel', 'rules'], queryFn: () => apiFetch('/sentinel/rules'), enabled: Boolean(filters.ruleId), staleTime: Infinity });
  const ruleName = rules.data?.rules.find((r) => r.id === filters.ruleId)?.name ?? null;
  const rows = query.data?.data ?? [];
  // One account's findings (from the inventory): named as the inventory names it, even when this tab lists none of its findings.
  // Same query key as the account page, so coming from there costs nothing. Until it answers, a listed finding's subject stands in.
  const account = useQuery<IdentityDetail>({ queryKey: ['sentinel', 'identity', filters.identityId], queryFn: () => apiFetch(`/sentinel/identities/${filters.identityId}`), enabled: Boolean(filters.identityId), retry: ONE_RETRY, staleTime: 60_000 });
  const accountName = !filters.identityId ? null : account.data ? nameOfAccount(account.data) : rows.find((r) => r.identityId === filters.identityId)?.subjectLabel ?? null;
  const active = activeFilters(filters, ruleName, accountName);
  const total = query.data?.total ?? null;
  // An empty list with no filter: was there ever an analysis? Asked only then, and left unsaid if the answer does not come.
  const listEmpty = query.isSuccess && !query.isPlaceholderData && rows.length === 0;
  const overview = useQuery<Overview>({ queryKey: ['sentinel', 'overview'], queryFn: () => apiFetch('/sentinel/overview'), enabled: listEmpty && active.length === 0 });
  const analysed = overview.data ? Boolean(overview.data.computedAt) : null;

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadCsv(`/sentinel/findings/export.csv?${exportQuery(filters)}`, 'sentinel-constats.csv');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'L’export n’a pas abouti.');
    } finally {
      setExporting(false);
    }
  };
  const exportHelp = `Exporte ${total === null ? 'les constats de cette vue' : total > EXPORT_LIMIT ? `les ${EXPORT_LIMIT.toLocaleString('fr-FR')} premiers constats de cette vue` : plural(total, 'constat')}, avec ces filtres, toutes pages confondues.`;

  return (
    <div className="space-y-5">
      <PageHeader title="Constats" description="Chaque cas observé par un contrôle, avec la preuve lue dans l’annuaire et son historique.">
        {hasPermission('sentinel.export') && (
          <button type="button" onClick={() => void exportCsv()} disabled={exporting} title={exportHelp} aria-describedby="export-help" className={buttonClass}>
            <Download size={15} aria-hidden />{exporting ? 'Export…' : 'Exporter en CSV'}<span id="export-help" className="sr-only">{exportHelp}</span>
          </button>
        )}
      </PageHeader>

      <section className={`${cardClass} overflow-hidden`} aria-label="Liste des constats">
        <div className="space-y-3 border-b border-slate-100 px-4 pb-4 pt-3 sm:px-5 dark:border-slate-800">
          <nav aria-label="État des constats" className="-mx-1 flex gap-1 overflow-x-auto border-b border-slate-100 dark:border-slate-800">
            {STATES.map((s) => (
              <button key={s} type="button" onClick={() => change('state')(s)} aria-current={filters.state === s ? 'page' : undefined} className={`relative shrink-0 px-3 pb-2.5 pt-1.5 text-sm font-semibold transition-colors ${filters.state === s ? 'text-violet-800 after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-violet-600 dark:text-violet-200' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}>
                {STATE_TAB[s].label}
              </button>
            ))}
          </nav>
          <p className="max-w-3xl text-xs leading-5 text-slate-500 dark:text-slate-400">{STATE_TAB[filters.state].help}</p>
          <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-3 sm:flex sm:flex-wrap sm:items-center [&_select]:w-full sm:[&_select]:w-auto min-[480px]:[&>label:first-child]:col-span-3">
            <SearchBox value={input} onChange={onSearch} label="Rechercher un compte ou un contrôle" placeholder="Compte ou contrôle…" />
            <FilterSelect label="Sévérité" value={filters.severity} onChange={change('severity')} options={SEVERITY_OPTIONS} />
            <FilterSelect label="Catégorie" value={filters.category} onChange={change('category')} options={CATEGORY_OPTIONS} />
            <FilterSelect label="Périmètre" value={filters.scope} onChange={change('scope')} options={SCOPE_OPTIONS} />
          </div>
          <ActiveFilters items={active} onRemove={remove} onClear={clear} />
        </div>

        {query.isLoading ? <ListSkeleton /> : query.isError ? (
          <div className="p-4"><LoadError error={query.error} onRetry={() => void query.refetch()} /></div>
        ) : listEmpty && (total ?? 0) > 0 ? (
          <EmptyList empty={{ title: 'Cette page est vide', text: `Ces filtres donnent ${plural(total ?? 0, 'constat')}, sur moins de pages.`, reset: false, overview: false }} onClear={clear} action={{ label: 'Revenir à la première page', onClick: () => go({ ...filters, page: 1 }) }} />
        ) : listEmpty ? (
          <EmptyList empty={emptyState(filters, active.length > 0 ? true : analysed)} onClear={clear} />
        ) : query.data && (
          <div aria-busy={query.isFetching} className={query.isPlaceholderData ? 'opacity-60 transition-opacity' : ''}>
            <p className="px-4 pb-1 pt-3 text-xs text-slate-500 sm:px-5 dark:text-slate-400" aria-live="polite">
              <span className="font-semibold text-slate-700 dark:text-slate-300">{plural(query.data.total, `constat ${STATE_TAB[filters.state].label.toLowerCase().replace(/s$/, '')}`, `constats ${STATE_TAB[filters.state].label.toLowerCase()}`)}</span>
              {' '}· triés par sévérité, puis par dernière observation
            </p>
            <FindingsTable rows={rows} selected={selected} onOpen={(id) => go(filters, id)} />
            <FindingCards rows={rows} selected={selected} onOpen={(id) => go(filters, id)} />
            <div className="border-t border-slate-100 dark:border-slate-800">
              <Pagination page={query.data.page} pageSize={query.data.limit} total={query.data.total} onPageChange={(page) => go({ ...filters, page })} onPageSizeChange={(limit) => go({ ...filters, limit, page: 1 })} />
            </div>
          </div>
        )}
      </section>
      <FindingDrawer findingId={selected} onClose={() => go(filters, null)} />
    </div>
  );
}

export default function SentinelFindingsPage() {
  return <Suspense fallback={<Loading />}><FindingsContent /></Suspense>;
}
