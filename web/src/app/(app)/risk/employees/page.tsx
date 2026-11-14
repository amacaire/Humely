"use client";

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ChevronRight, Search, X } from 'lucide-react';
import { Suspense, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { BAND_META, EVOLUTION_META, LEVEL_META, RISK_LEVELS, SUPPORT_META, SUPPORT_ORDER, relativeDays, type BehaviorKey, type EmployeeRow, type GroupRow, type SupportNeed } from '../../../../lib/risk';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { Pagination } from '../../../../components/ui/Pagination';
import { ConfidenceMeter } from '../../../../components/risk/ConfidenceMeter';
import { PrivacyNote } from '../../../../components/risk/PrivacyNote';
import { RiskLevelBadge } from '../../../../components/risk/RiskLevelBadge';

type Summary = Record<SupportNeed, number> & { total: number };
type ListResponse = { items: EmployeeRow[]; total: number; page: number; limit: number; calculatedOn: string | null; summary: Summary };

const BEHAVIORS: Array<[BehaviorKey, string]> = [
  ['recognize', 'Reconnaître les leurres'],
  ['credentials', 'Protéger ses identifiants'],
  ['report', 'Signaler les menaces'],
  ['learn', 'Se former et progresser'],
];

function SupportChip({ need }: { need: SupportNeed }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${SUPPORT_META[need].chip}`}>{SUPPORT_META[need].label}</span>;
}

function WorkOn({ person }: { person: EmployeeRow }) {
  if (!person.workOn) return <span className="text-slate-400 dark:text-slate-500">{person.support.need === 'NOT_MEASURED' ? '—' : 'Rien de prioritaire'}</span>;
  const band = BAND_META[person.workOn.band];
  return <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5"><span className="font-medium text-slate-700 dark:text-slate-200">{person.workOn.label}</span><span className={`text-[11px] font-semibold ${band.text}`}>{band.label}</span></span>;
}

function EmployeesRisk() {
  const params = useSearchParams();
  const { hasPermission } = useAuth();
  const [level, setLevel] = useState(params.get('level') ?? '');
  const [trend, setTrend] = useState('');
  const [groupId, setGroupId] = useState(params.get('groupId') ?? '');
  // Coming from an Action Center item: the list is restricted, server-side, to the people behind that finding.
  const [rule, setRule] = useState(params.get('rule') ?? '');
  const [behavior, setBehavior] = useState('');
  const [support, setSupport] = useState(params.get('support') ?? '');
  const [sort, setSort] = useState('priority');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const query = new URLSearchParams({ page: String(page), limit: String(pageSize), sort });
  if (level) query.set('level', level);
  if (trend) query.set('trend', trend);
  if (groupId) query.set('groupId', groupId);
  if (behavior) query.set('behavior', behavior);
  if (support) query.set('support', support);
  if (rule) query.set('rule', rule);
  if (search) query.set('search', search);

  const allowed = hasPermission('risk.individual.view');
  const { data, isLoading, isError } = useQuery<ListResponse>({ queryKey: ['risk', 'employees', query.toString()], queryFn: () => apiFetch(`/risk/employees?${query}`), enabled: allowed, placeholderData: (previous) => previous });
  const { data: groups = [] } = useQuery<GroupRow[]>({ queryKey: ['risk', 'groups'], queryFn: () => apiFetch('/risk/groups'), enabled: allowed });

  const onSearch = (value: string) => {
    setSearchInput(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { setSearch(value); setPage(1); }, 300);
  };
  const change = (setter: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => { setter(e.target.value); setPage(1); };
  const select = 'h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300';
  const filtering = Boolean(level || trend || groupId || behavior || support || search || rule);
  const reset = () => { setLevel(''); setTrend(''); setGroupId(''); setBehavior(''); setSupport(''); setRule(''); setSearch(''); setSearchInput(''); setPage(1); };

  if (!allowed) return <EmptyState icon={Search} title="Accès restreint" description="Vous n’avez pas la permission de consulter les évaluations individuelles." />;

  return (
    <div className="space-y-5">
      <header className="min-w-0">
        <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Accompagnement individuel</h2>
        <p className="mt-1.5 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">Comprendre les comportements observés, repérer qui a besoin d’un accompagnement et mesurer les progrès de chacun. Une évaluation décrit des comportements en simulation : elle aide à accompagner, elle ne juge pas la personne.</p>
      </header>

      {/* The shape of the whole population by need of support: also the quickest filter. */}
      {data?.summary && (
        <div role="group" aria-label="Filtrer par besoin d’accompagnement" className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setSupport(''); setPage(1); }} aria-pressed={support === ''} className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${support === '' ? 'border-slate-900 bg-slate-900 text-white dark:border-violet-600 dark:bg-violet-600' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}>Toutes<span className="tabular-nums opacity-80">{data.summary.total}</span></button>
          {SUPPORT_ORDER.map((need) => (
            <button key={need} type="button" onClick={() => { setSupport(support === need ? '' : need); setPage(1); }} aria-pressed={support === need} className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${support === need ? 'border-slate-900 bg-slate-900 text-white dark:border-violet-600 dark:bg-violet-600' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}>{SUPPORT_META[need].label}<span className="tabular-nums opacity-80">{data.summary[need]}</span></button>
          ))}
        </div>
      )}

      <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
        {rule && (
          <p className="inline-flex flex-wrap items-center gap-2 rounded-full bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800 ring-1 ring-inset ring-violet-200 dark:bg-violet-500/15 dark:text-violet-200 dark:ring-violet-500/30">
            Personnes concernées par une action prioritaire
            <button type="button" onClick={() => { setRule(''); setPage(1); }} className="inline-flex items-center gap-1 rounded-full px-1.5 text-violet-700 hover:bg-violet-100 dark:text-violet-300 dark:hover:bg-violet-500/20" aria-label="Retirer ce filtre"><X size={12} aria-hidden />Retirer</button>
          </p>
        )}
        <div className="relative">
          <Search size={15} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input type="search" value={searchInput} onChange={(e) => onSearch(e.target.value)} placeholder="Nom ou adresse e-mail…" aria-label="Rechercher une personne" className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-800 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200" />
        </div>
        {/* Two per row on a phone, one line from lg up. */}
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
          <select value={level} onChange={change(setLevel)} className={select} aria-label="Niveau de l’indice de risque">
            <option value="">Tous les niveaux de risque</option>
            {RISK_LEVELS.map((l) => <option key={l} value={l}>Risque {LEVEL_META[l].label.toLowerCase()}</option>)}
            <option value="UNMEASURED">Non mesurés</option>
          </select>
          <select value={trend} onChange={change(setTrend)} className={select} aria-label="Évolution">
            <option value="">Toutes les évolutions</option>
            <option value="IMPROVING">En progression</option>
            <option value="STABLE">Stable</option>
            <option value="DETERIORATING">En recul</option>
          </select>
          <select value={groupId} onChange={change(setGroupId)} className={select} aria-label="Groupe">
            <option value="">Tous les groupes</option>
            {groups.map((g) => <option key={g.groupId} value={g.groupId}>{g.name}</option>)}
          </select>
          <select value={behavior} onChange={change(setBehavior)} className={select} aria-label="Comportement à travailler">
            <option value="">Tous les comportements</option>
            {BEHAVIORS.map(([k, label]) => <option key={k} value={k}>À renforcer : {label}</option>)}
          </select>
          <select value={sort} onChange={change(setSort)} className={`${select} col-span-2 lg:col-span-1`} aria-label="Trier par">
            <option value="priority">Par besoin d’accompagnement</option>
            <option value="score">Par indice de risque</option>
            <option value="name">Par nom</option>
            <option value="lastAssessment">Par dernière évaluation</option>
          </select>
        </div>
      </div>

      {isLoading && <div role="status" aria-label="Chargement des personnes" className="h-64 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />}
      {isError && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">Impossible de charger la liste. Rechargez la page ; si le problème persiste, contactez le support.</div>}
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <p aria-live="polite">{data.total} personne{data.total > 1 ? 's' : ''}{filtering ? ' correspondant à ces filtres' : ''}</p>
          {filtering && <button type="button" onClick={reset} className="font-semibold text-violet-700 hover:underline dark:text-violet-300">Réinitialiser les filtres</button>}
        </div>
      )}
      {data && data.items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{filtering ? 'Aucune personne ne correspond à ces filtres.' : 'Aucune personne mesurée pour le moment.'}</p>
          {filtering ? <button type="button" onClick={reset} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Réinitialiser les filtres</button> : <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">Les évaluations apparaissent après les premières simulations ou formations.</p>}
        </div>
      )}

      {data && data.items.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
          {/* Desktop: a table. Phone: the same people as a list, name first. */}
          <table className="hidden w-full table-fixed text-left text-sm lg:table">
            <caption className="sr-only">Personnes et besoin d’accompagnement</caption>
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th scope="col" className="w-[19%] px-4 py-3">Personne</th>
                <th scope="col" className="w-[15%] px-4 py-3">Accompagnement</th>
                <th scope="col" className="w-[13%] px-4 py-3">Indice de risque<span className="block text-[10px] font-normal text-slate-400">plus bas = mieux</span></th>
                <th scope="col" className="w-[11%] px-4 py-3">Évolution</th>
                <th scope="col" className="w-[19%] px-4 py-3">Comportement à travailler</th>
                <th scope="col" className="px-4 py-3">Pourquoi</th>
                <th scope="col" className="w-[9%] px-4 py-3">Évaluée</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.items.map((e) => (
                <tr key={e.employeeId} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <td className="max-w-0 px-4 py-3"><Link href={`/risk/employees/${e.employeeId}`} className="block truncate font-semibold text-slate-900 outline-none hover:text-violet-700 focus-visible:underline dark:text-slate-100 dark:hover:text-violet-300">{e.name}</Link>{e.email && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{e.email}</span>}</td>
                  <td className="px-4 py-3"><SupportChip need={e.support.need} /></td>
                  <td className="px-4 py-3"><span className="inline-flex items-center gap-2"><span className="w-6 font-semibold tabular-nums text-slate-900 dark:text-slate-100">{e.score ?? '—'}</span><RiskLevelBadge level={e.riskLevel} dataState={e.dataState} size="sm" /></span><span className="mt-1 flex items-center gap-1.5"><ConfidenceMeter confidence={e.confidence} showLabel={false} /><span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">fiabilité {e.confidence} %</span></span></td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-600 dark:text-slate-300"><span className={EVOLUTION_META[e.evolution].tone === 'good' ? 'text-emerald-700 dark:text-emerald-300' : EVOLUTION_META[e.evolution].tone === 'bad' ? 'text-orange-700 dark:text-orange-300' : ''}><span aria-hidden>{EVOLUTION_META[e.evolution].symbol}</span> {EVOLUTION_META[e.evolution].label}</span></td>
                  <td className="px-4 py-3 text-xs"><WorkOn person={e} /></td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">{e.topFactor?.label ?? <span className="text-slate-400 dark:text-slate-500">—</span>}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">{relativeDays(e.lastAssessmentAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="divide-y divide-slate-100 lg:hidden dark:divide-slate-800">
            {data.items.map((e) => (
              <li key={e.employeeId}>
                <Link href={`/risk/employees/${e.employeeId}`} className="flex items-center gap-3 px-4 py-3 outline-none focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{e.name}</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-2"><SupportChip need={e.support.need} /><span className="text-xs tabular-nums text-slate-600 dark:text-slate-300">Indice {e.score ?? '—'}</span></span>
                    {e.workOn && <span className="mt-1 block truncate text-xs text-slate-500 dark:text-slate-400">À travailler : {e.workOn.label}</span>}
                  </span>
                  <ChevronRight size={16} aria-hidden className="shrink-0 text-slate-300 dark:text-slate-600" />
                </Link>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={pageSize} total={data.total} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
        </div>
      )}
      <PrivacyNote individual />
    </div>
  );
}

export default function EmployeesRiskPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />}>
      <EmployeesRisk />
    </Suspense>
  );
}
