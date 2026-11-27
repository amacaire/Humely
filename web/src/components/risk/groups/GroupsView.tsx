"use client";

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Gauge, LockKeyhole, Users } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import type { Overview } from '../../../lib/risk';
import { DEFAULT_GROUPS_QUERY, FILTER_MIN_GROUPS, GROUP_SORTS, behaviorFocus, filterChoices, filterGroups, groupsQueryToSearch, hasActiveFilters, initialRows, moreRows, parseGroupsQuery, sortComparable, splitGroups, summarize, type GroupsQuery } from '../../../lib/risk-groups';
import { EmptyState } from '../../analytics/EmptyState';
import { PrivacyNote } from '../PrivacyNote';
import { FOCUS, PANEL, SectionHeader } from '../risk-ui';
import { BehaviorFocus } from './BehaviorFocus';
import { Glossary } from './Glossary';
import { GroupComparison } from './GroupComparison';
import { GroupsFilters } from './GroupsFilters';
import { GroupsHistory } from './GroupsHistory';
import { GroupsOverview } from './GroupsOverview';
import { GroupsSkeleton } from './GroupsSkeleton';
import { WithheldGroups } from './WithheldGroups';

const LINK_BUTTON = `inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500 ${FOCUS}`;

/**
 * « Groupes » — where cyber maturity is lowest, team by team, and which behaviour to work on. Everything displayed is read from `/risk/overview` (the same figures, the same
 * confidentiality verdicts as the rest of the module); the page computes no score and shows no group the server withheld. The view (search, filters, order) lives in the
 * address — written with the browser's own history API, so a change of filter is not a navigation — and can be shared.
 */
export function GroupsView() {
  const params = useSearchParams();
  const pathname = usePathname();
  const [query, setQuery] = useState<GroupsQuery>(() => parseGroupsQuery(params));
  const [shown, setShown] = useState(0);
  const { data, isLoading, isError, refetch, isFetching } = useQuery<Overview>({ queryKey: ['risk', 'overview', '90d', null], queryFn: () => apiFetch('/risk/overview?period=90d') });

  useEffect(() => {
    const onPop = () => setQuery(parseGroupsQuery(new URLSearchParams(window.location.search)));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const change = useCallback((patch: Partial<GroupsQuery>) => {
    const next = { ...query, ...patch };
    setQuery(next);
    setShown(0);
    const search = groupsQueryToSearch(next);
    window.history.replaceState(null, '', search ? `${pathname}?${search}` : pathname);
  }, [query, pathname]);

  const groups = data?.groups;
  const { comparable, withheld } = useMemo(() => splitGroups(groups ?? []), [groups]);
  const summary = useMemo(() => summarize(groups ?? []), [groups]);
  const focus = useMemo(() => behaviorFocus(comparable, data?.behaviors), [comparable, data?.behaviors]);
  const choices = useMemo(() => filterChoices(comparable), [comparable]);

  const minGroupSize = data?.minGroupSize ?? 5;
  const header = (
    <header className="min-w-0">
      <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Groupes</h2>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Où la maturité cyber humaine est la plus fragile, équipe par équipe, et sur quels comportements concentrer la sensibilisation. Des résultats collectifs, pour organiser l’accompagnement : jamais un jugement sur les personnes.</p>
    </header>
  );

  if (isLoading) return <div className="space-y-6">{header}<GroupsSkeleton /></div>;

  if (isError || !data) {
    return (
      <div className="space-y-6">
        {header}
        <p role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          Impossible de charger les groupes. Vos données n’ont pas été modifiées.
          <button type="button" onClick={() => void refetch()} disabled={isFetching} className={`inline-flex min-h-9 items-center rounded-lg border border-rose-300 bg-white px-3 text-xs font-semibold text-rose-800 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-500/40 dark:bg-transparent dark:text-rose-200 ${FOCUS}`}>{isFetching ? 'Nouvelle tentative…' : 'Réessayer'}</button>
        </p>
      </div>
    );
  }

  // An organisation whose offer holds the global score only receives no group at all: say so rather than « no group ».
  if (data.lite) {
    return (
      <div className="space-y-6">
        {header}
        <EmptyState icon={LockKeyhole} title="La comparaison des groupes est incluse dans l’offre Pro" description="Votre offre donne la maturité globale et son évolution. Pro y ajoute les groupes, les comportements à renforcer et l’accompagnement individuel." action={<Link href="/settings/organization/subscription#offres" className={LINK_BUTTON}>Comparer les offres</Link>} />
      </div>
    );
  }

  if ((groups ?? []).length === 0) {
    return (
      <div className="space-y-6">
        {header}
        {data.state === 'NO_DATA'
          ? <EmptyState icon={Gauge} title="Pas encore de mesure" description="Lancez une première simulation de phishing : les groupes seront comparés dès que des personnes auront été mesurées." action={<Link href="/campaigns?create=1" className={LINK_BUTTON}>Lancer une simulation</Link>} />
          : <EmptyState icon={Users} title="Aucun groupe à comparer" description="Créez des groupes de collaborateurs (services, sites…) pour suivre leur maturité équipe par équipe." action={<Link href="/employees/groups" className={LINK_BUTTON}>Gérer les groupes</Link>} />}
        <PrivacyNote minGroupSize={data.minGroupSize} />
      </div>
    );
  }

  const filtersOn = comparable.length >= FILTER_MIN_GROUPS;
  // The filters only apply where they are offered: a link carrying one on a short list would hide groups with no way to see why.
  const effective = filtersOn ? query : { ...DEFAULT_GROUPS_QUERY, sort: query.sort };
  const matching = sortComparable(filterGroups(comparable, effective), effective.sort);
  const visibleCount = Math.min(matching.length, shown || initialRows(matching.length));
  const rows = matching.slice(0, visibleCount);
  const organization = !data.suppressed && data.maturity ? data.maturity.value : null;
  const sortLabel = GROUP_SORTS.find((s) => s.key === effective.sort)?.label ?? '';

  return (
    <div className="space-y-9">
      {header}

      {comparable.length === 0 ? (
        <section aria-label="Vue d’ensemble des groupes" className={`${PANEL} p-5 sm:p-6`}>
          <p className="text-lg font-semibold leading-7 tracking-tight text-slate-950 dark:text-slate-100">Aucun groupe n’a encore assez de personnes mesurées pour être comparé.</p>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
            {data.suppressed ? 'L’organisation elle-même n’a pas encore assez de personnes mesurées pour afficher des résultats collectifs : aucun groupe ne peut l’être. ' : ''}
            Les groupes apparaîtront ici dès qu’au moins {minGroupSize} personnes y auront été mesurées, par exemple après une première campagne.
          </p>
        </section>
      ) : (
        <GroupsOverview summary={summary} focus={focus} />
      )}

      {comparable.length > 0 && (
        <section aria-labelledby="groups-compare" className="space-y-0">
          <SectionHeader
            id="groups-compare"
            title="Comparaison des groupes"
            lead={filtersOn ? 'Du niveau de maturité le plus bas au plus haut, sur la même échelle de 0 à 100. La synthèse ci-dessus porte sur tous les groupes comparés.' : 'Du niveau de maturité le plus bas au plus haut, sur la même échelle de 0 à 100.'}
            aside={(
              <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                Trier par
                <select value={effective.sort} onChange={(e) => change({ sort: e.target.value as GroupsQuery['sort'] })} className={`min-h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${FOCUS}`}>
                  {GROUP_SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </label>
            )}
          />
          <p className="sr-only" role="status" aria-live="polite">Groupes triés par {sortLabel.toLowerCase()}.</p>
          {filtersOn && <GroupsFilters query={effective} choices={choices} shown={matching.length} total={comparable.length} onChange={change} />}
          {matching.length === 0 ? (
            <div className={`${PANEL} px-6 py-10 text-center`}>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Aucun groupe ne correspond à ces critères.</p>
              <button type="button" onClick={() => change({ q: '', band: '', evolution: '', behavior: '' })} className={`mt-3 inline-flex min-h-10 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-violet-700 hover:bg-violet-50 dark:border-slate-700 dark:text-violet-300 dark:hover:bg-violet-500/10 ${FOCUS}`}>Réinitialiser les filtres</button>
            </div>
          ) : (
            <GroupComparison groups={rows} summary={summary} organization={organization} />
          )}
          {visibleCount < matching.length && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p role="status" className="text-xs text-slate-600 dark:text-slate-400">{visibleCount} groupe{visibleCount > 1 ? 's' : ''} affiché{visibleCount > 1 ? 's' : ''} sur {matching.length}{hasActiveFilters(effective) ? '' : effective.sort === 'maturity' ? ', les moins matures en premier' : ''}.</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setShown(moreRows(visibleCount, matching.length))} className={`inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 ${FOCUS}`}>Afficher {Math.min(10, matching.length - visibleCount)} de plus</button>
                <button type="button" onClick={() => setShown(matching.length)} className={`inline-flex min-h-10 items-center rounded-lg px-3 text-xs font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10 ${FOCUS}`}>Tout afficher ({matching.length})</button>
              </div>
            </div>
          )}
        </section>
      )}

      {comparable.length > 0 && <GroupsHistory groups={comparable} minGroupSize={minGroupSize} />}

      {focus.length > 0 && (
        <section aria-labelledby="groups-focus">
          <SectionHeader id="groups-focus" title="Les comportements à renforcer" lead="Ce que les groupes ont le plus à travailler, et ce qui peut être mis en place." />
          <BehaviorFocus entries={focus} />
        </section>
      )}

      {withheld.length > 0 && (
        <section id="donnees-insuffisantes" aria-labelledby="groups-withheld" className="scroll-mt-24">
          <SectionHeader id="groups-withheld" title="Groupes avec données insuffisantes" lead="Pas de statistique, pas d’interprétation : seulement la raison." />
          <WithheldGroups groups={withheld} minGroupSize={minGroupSize} />
        </section>
      )}

      <div className="space-y-3">
        <Glossary />
        <PrivacyNote minGroupSize={data.minGroupSize} />
      </div>
    </div>
  );
}
