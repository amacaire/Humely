"use client";

import { useQuery } from '@tanstack/react-query';
import { Info } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ActiveFilters, ListSkeleton } from '../../../../components/sentinel/findings-list';
import { RecommendationRow } from '../../../../components/sentinel/recommendation-parts';
import { buttonClass, cardClass, ConnectFirst, FilterSelect, LoadError, Loading, PageHeader, SearchBox } from '../../../../components/sentinel/ui';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import type { Recommendation, RecommendationStatus } from '../../../../lib/sentinel';
import { activeRecFilters, DEFAULT_REC_FILTERS, EFFORT_HELP, emptyState, ORDERING_TEXT, parseRecFilters, PRIORITIES, PRIORITY_META, ranks, recFiltersQuery, SOURCE_NAME, sourcesOf, viewCounts, viewOf, VIEWS, visible, type RecFilterKey, type RecFilters, type View } from '../../../../lib/sentinel-recommendations';

const ONE_RETRY = 1;
const subscribeHash = (onChange: () => void) => { window.addEventListener('hashchange', onChange); return () => window.removeEventListener('hashchange', onChange); };
const readHash = () => { try { return decodeURIComponent(window.location.hash.slice(1)); } catch { return ''; } };
const PRIORITY_OPTIONS = [{ value: '', label: 'Toutes les priorités' }, ...PRIORITIES.map((p) => ({ value: p, label: `Priorité ${p}` }))];

export default function SentinelRecommendationsPage() {
  return (
    <div className="space-y-5">
      <PageHeader title="Recommandations" description="Quoi faire, et dans quel ordre, d’après les constats ouverts. Chaque recommandation repose sur des constats réels ; Humely propose, vos administrateurs agissent dans leurs propres outils." />
      <Suspense fallback={<Loading />}><Recommendations /></Suspense>
    </div>
  );
}

function Recommendations() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('sentinel.recommendations.manage');
  const params = useSearchParams();
  const filters = useMemo(() => parseRecFilters(new URLSearchParams(params.toString())), [params]);
  const [input, setInput] = useState(filters.search);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(new Set());
  // Changed here, so kept in view under their new status until the tab or a filter changes.
  const [pinned, setPinned] = useState<ReadonlySet<string>>(new Set());
  // An anchor (#KEY, the overview's links) opens that recommendation, brings it into view once and keeps it shown like a just-changed one.
  // Read as an external store: React re-reads it after the commit, so a client navigation that sets the address late still lands here.
  const urlHash = useSyncExternalStore(subscribeHash, readHash, () => '');
  const [dismissed, setDismissed] = useState<string | null>(null);
  const hashKey = urlHash && urlHash !== dismissed ? urlHash : null;

  const query = useQuery<{ items: Recommendation[]; ordering: string }>({ queryKey: ['sentinel', 'recommendations'], queryFn: () => apiFetch('/sentinel/recommendations'), retry: ONE_RETRY });
  const connections = useQuery<{ connections: unknown[] }>({ queryKey: ['sentinel', 'connections'], queryFn: () => apiFetch('/sentinel/connections'), retry: ONE_RETRY });
  // The rule catalogue, for the source filter only: without it the list stands, the filter is hidden.
  const rules = useQuery<{ rules: Array<{ id: string; environment: string }> }>({ queryKey: ['sentinel', 'rules'], queryFn: () => apiFetch('/sentinel/rules'), retry: ONE_RETRY, staleTime: 3_600_000 });
  const environments = useMemo(() => (rules.data ? new Map(rules.data.rules.map((r) => [r.id, r.environment])) : null), [rules.data]);

  // The address holds the view; every change starts from it, not from the last render, and leaves any anchor behind.
  const go = (next: RecFilters) => { setPinned(new Set()); window.history.replaceState(null, '', `${window.location.pathname}${recFiltersQuery(next)}`); };
  const current = () => parseRecFilters(new URLSearchParams(window.location.search));
  const change = (key: RecFilterKey) => (value: string) => go({ ...current(), [key]: value });
  const setView = (view: View) => go({ ...current(), view });
  const onSearch = (value: string) => {
    setInput(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => go({ ...current(), search: value.trim().slice(0, 120) }), 250);
  };
  const remove = (key: RecFilterKey) => { if (key === 'search') setInput(''); go({ ...current(), [key]: '' }); };
  const clear = () => { setInput(''); go({ ...DEFAULT_REC_FILTERS, view: current().view }); };

  const items = useMemo(() => query.data?.items ?? [], [query.data]);
  const counts = viewCounts(items);
  const rankOf = useMemo(() => ranks(items), [items]);
  const shown = visible(items, filters, environments, hashKey ? new Set([...pinned, hashKey]) : pinned);
  const present = new Set(items.flatMap((i) => (environments ? sourcesOf(i, environments) : [])));
  const sourceOptions = [{ value: '', label: 'Toutes les sources' }, ...Object.entries(SOURCE_NAME).filter(([value]) => present.has(value) || filters.source === value).map(([value, label]) => ({ value, label }))];
  const showSource = environments !== null && (sourceOptions.length > 2 || Boolean(filters.source));

  const scrolled = useRef<string | null>(null);
  const hasData = Boolean(query.data);
  useEffect(() => {
    if (!hashKey || !hasData || scrolled.current === hashKey) return;
    scrolled.current = hashKey;
    document.getElementById(hashKey)?.scrollIntoView({ block: 'start' });
  }, [hashKey, hasData]);
  const isOpen = (key: string) => openKeys.has(key) || key === hashKey;

  const toggle = (key: string) => {
    const opening = !isOpen(key);
    setOpenKeys((keys) => { const next = new Set(keys); if (opening) next.add(key); else next.delete(key); return next; });
    const { pathname, search, hash } = window.location;
    if (opening) {
      // Opened by hand: it is already in view, the anchor only records it for a reload or a shared link.
      scrolled.current = key;
      setDismissed(null);
      window.history.replaceState(null, '', `${pathname}${search}#${encodeURIComponent(key)}`);
    } else {
      if (key === hashKey) setDismissed(key);
      if (hash === `#${encodeURIComponent(key)}`) window.history.replaceState(null, '', `${pathname}${search}`);
    }
  };
  const onSaved = (key: string, status: RecommendationStatus) => { if (viewOf(status) !== filters.view && filters.view !== 'ALL') setPinned((keys) => new Set([...keys, key])); };

  if (query.isLoading) return <section className={cardClass}><ListSkeleton label="Chargement des recommandations" /></section>;
  if (query.isError) return <LoadError error={query.error} onRetry={() => void query.refetch()} />;
  if (connections.data && connections.data.connections.length === 0) return <ConnectFirst canManage={hasPermission('sentinel.connections.manage')} />;
  if (!query.data) return null;
  if (items.length === 0) return <NoRecommendation />;

  const active = activeRecFilters(filters);
  const empty = emptyState(filters, counts);
  const todo = items.filter((i) => i.status === 'OPEN' || i.status === 'IN_PROGRESS');
  const p1 = todo.filter((i) => i.priority === 'P1').length;
  const inProgress = todo.filter((i) => i.status === 'IN_PROGRESS').length;

  return (
    <div className="space-y-3">
      <section className={`${cardClass} overflow-hidden`} aria-label="Liste des recommandations">
        <div className="space-y-3 border-b border-slate-100 px-4 py-3 sm:px-5 dark:border-slate-800">
          <div role="group" aria-label="Statut déclaré" className="grid grid-cols-2 gap-1 sm:flex">
            {VIEWS.map((v) => (
              <button key={v.value} type="button" aria-pressed={filters.view === v.value} onClick={() => setView(v.value)}
                className="inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-lg px-3 sm:justify-start text-sm font-semibold text-slate-600 hover:bg-slate-100 aria-pressed:bg-slate-900 aria-pressed:text-white dark:text-slate-300 dark:hover:bg-slate-800 dark:aria-pressed:bg-slate-100 dark:aria-pressed:text-slate-900">
                {v.label}<span className="tabular-nums text-xs font-medium opacity-75">{counts[v.value]}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-center [&_select]:w-full sm:[&_select]:w-auto min-[480px]:[&>label:first-child]:col-span-2">
            <SearchBox value={input} onChange={onSearch} label="Rechercher une recommandation ou un contrôle" placeholder="Rechercher…" />
            <FilterSelect label="Priorité" value={filters.priority} onChange={change('priority')} options={PRIORITY_OPTIONS} />
            {showSource && <FilterSelect label="Source" value={filters.source} onChange={change('source')} options={sourceOptions} />}
          </div>
          <ActiveFilters items={active} onRemove={remove} onClear={clear} />
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 pb-1 pt-3 text-xs text-slate-500 sm:px-5 dark:text-slate-400">
          <p aria-live="polite">
            <span className="font-semibold text-slate-700 dark:text-slate-300">{shown.length} recommandation{shown.length > 1 ? 's' : ''}</span>
            {filters.view === 'TODO' && !active.length && (p1 > 0 || inProgress > 0) ? ` · ${[p1 > 0 ? `${p1} en priorité P1` : '', inProgress > 0 ? `${inProgress} en cours` : ''].filter(Boolean).join(', ')}` : ''}
            {filters.view !== 'TODO' && filters.view !== 'ALL' ? ' · hors de l’ordre de traitement, constats toujours ouverts' : ''}
          </p>
          <OrderingHelp />
        </div>

        {shown.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{empty.title}</p>
            {empty.text && <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">{empty.text}</p>}
            <div className="mt-4 flex justify-center gap-2">
              {empty.reset && <button type="button" onClick={clear} className={buttonClass}>Effacer les filtres</button>}
              {!empty.reset && filters.view !== 'ALL' && <button type="button" onClick={() => setView('ALL')} className={buttonClass}>Voir toutes les recommandations</button>}
            </div>
          </div>
        ) : (
          <ol className="divide-y divide-slate-100 dark:divide-slate-800">
            {shown.map((item) => (
              <RecommendationRow key={item.key} item={item} rank={rankOf.get(item.key)} open={isOpen(item.key)} onToggle={() => toggle(item.key)} canManage={canManage} sources={sourcesOf(item, environments)} onSaved={onSaved} />
            ))}
          </ol>
        )}
      </section>
      {!canManage && <p className="px-1 text-xs text-slate-500 dark:text-slate-400">Vous consultez ces recommandations en lecture seule : déclarer un statut demande la permission « Changer le statut des recommandations Sentinel ».</p>}
    </div>
  );
}

/** How the order and the labels read: said once, next to the list, rather than on every row. */
function OrderingHelp() {
  return (
    <details className="group text-xs [&[open]]:basis-full">
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 rounded-sm font-semibold text-slate-600 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:text-white [&::-webkit-details-marker]:hidden">
        <Info size={13} aria-hidden />Comment cet ordre est établi
      </summary>
      <div className="mb-2 mt-1 max-w-3xl space-y-2 rounded-xl bg-slate-50 p-3 leading-5 text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
        <p>{ORDERING_TEXT}</p>
        <ul className="grid gap-x-6 gap-y-0.5 sm:grid-cols-2">
          {PRIORITIES.map((p) => <li key={p}><span className="font-semibold text-slate-900 dark:text-slate-100">{p}</span> · {PRIORITY_META[p].meaning}</li>)}
        </ul>
        <p>La priorité classe les recommandations entre elles ; la sévérité, elle, qualifie chaque constat. Le compteur compte des constats ouverts : un constat peut porter sur un compte, un groupe, un domaine ou un tenant. Les constats sous exception ne comptent pas.</p>
        <p>Effort : {EFFORT_HELP.charAt(0).toLowerCase()}{EFFORT_HELP.slice(1)}</p>
      </div>
    </details>
  );
}

/** Nothing to recommend is not a clean bill of health: a control may not have concluded, or a finding may sit under an exception. */
function NoRecommendation() {
  return (
    <div className={`${cardClass} px-6 py-12 text-center`}>
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Aucune recommandation pour l’instant</p>
      <p className="mx-auto mt-1.5 max-w-lg text-sm leading-6 text-slate-500 dark:text-slate-400">Aucun constat ouvert n’en appelle une. Cela ne prouve pas que vos annuaires sont sûrs : un contrôle sans conclusion faute de données, ou un constat sous exception, ne produit aucune recommandation.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Link href="/sentinel" className={buttonClass}>Vérifier les contrôles sur la vue d’ensemble</Link>
        <Link href="/sentinel/findings" className={buttonClass}>Constats</Link>
      </div>
    </div>
  );
}
