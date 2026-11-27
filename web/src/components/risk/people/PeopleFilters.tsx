"use client";

import { Search, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { LEVEL_META, RISK_LEVELS, type GroupRow } from '../../../lib/risk';
import { BEHAVIOR_KEYS, SORTS, SORT_SHORT, TRENDS, TREND_FILTER_LABEL, type ActiveFilter, type PeopleQuery } from '../../../lib/risk-people';
import { BEHAVIOR_LABEL } from '../../../lib/risk';
import { FOCUS } from '../risk-ui';

const SELECT = `h-10 min-w-0 w-full rounded-xl border bg-white pl-3 pr-7 text-[13px] font-medium text-slate-800 dark:bg-slate-900 dark:text-slate-200 ${FOCUS}`;
const idle = 'border-slate-200 dark:border-slate-700';
const on = 'border-violet-300 bg-violet-50/60 dark:border-violet-500/50 dark:bg-violet-500/10';

function SearchBox({ initial, onSearch }: { initial: string; onSearch: (value: string) => void }) {
  const [value, setValue] = useState(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const change = (next: string) => {
    setValue(next);
    if (timer.current) clearTimeout(timer.current);
    // 300 ms: each request for the list is recorded in the audit log — not one per keystroke.
    timer.current = setTimeout(() => onSearch(next.trim()), 300);
  };
  return (
    <div className="relative">
      <Search size={15} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
      <input type="search" value={value} onChange={(e) => change(e.target.value)} placeholder="Nom ou adresse e-mail" aria-label="Rechercher une personne" className={`h-11 w-full rounded-xl border bg-white pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-500 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400 ${value ? on : idle} ${FOCUS}`} />
      {value && <button type="button" onClick={() => { change(''); if (timer.current) clearTimeout(timer.current); onSearch(''); }} aria-label="Effacer la recherche" className={`absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 ${FOCUS}`}><X size={14} aria-hidden /></button>}
    </div>
  );
}

type Props = {
  query: PeopleQuery;
  groups: GroupRow[];
  filters: ActiveFilter[];
  /** People matching the filters, and the whole population they are taken from. */
  total: number | null;
  population: number | null;
  onChange: (patch: Partial<PeopleQuery>) => void;
  onRemove: (key: keyof PeopleQuery | 'all') => void;
  /** Bumped when a criterion is cleared from outside the search box, so the box shows it. */
  searchEpoch: number;
};

/**
 * Finding people, not administering a form: one search field that is always there, five compact choices (each shows its own value, and turns violet when it narrows
 * the list), then — only when something is set — a line of removable criteria and the size of the result. Everything lives in the address bar: a filtered list can be
 * shared, reloaded, and survives opening a person and coming back.
 */
export function PeopleFilters({ query, groups, filters, total, population, onChange, onRemove, searchEpoch }: Props) {
  const pick = (key: keyof PeopleQuery) => (e: React.ChangeEvent<HTMLSelectElement>) => onChange({ [key]: e.target.value, page: 1 } as Partial<PeopleQuery>);
  const narrowing = (value: string) => (value ? on : idle);
  return (
    <div className="space-y-3" role="search" aria-label="Rechercher et filtrer les personnes">
      <SearchBox key={searchEpoch} initial={query.search} onSearch={(search) => onChange({ search, page: 1 })} />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
        <select value={query.groupId} onChange={pick('groupId')} aria-label="Groupe" className={`${SELECT} ${narrowing(query.groupId)}`}>
          <option value="">Tous les groupes</option>
          {groups.map((g) => <option key={g.groupId} value={g.groupId}>Groupe · {g.name}</option>)}
        </select>
        <select value={query.level} onChange={pick('level')} aria-label="Niveau de l’indice de risque" className={`${SELECT} ${narrowing(query.level)}`}>
          <option value="">Tous les niveaux</option>
          {RISK_LEVELS.map((l) => <option key={l} value={l}>Indice · {LEVEL_META[l].label.toLowerCase()}</option>)}
          <option value="UNMEASURED">Pas encore mesurés</option>
        </select>
        <select value={query.trend} onChange={pick('trend')} aria-label="Évolution" className={`${SELECT} ${narrowing(query.trend)}`}>
          <option value="">Toutes les évolutions</option>
          {TRENDS.map((t) => <option key={t} value={t}>Évolution · {TREND_FILTER_LABEL[t].toLowerCase()}</option>)}
        </select>
        <select value={query.behavior} onChange={pick('behavior')} aria-label="Comportement à renforcer" className={`${SELECT} ${narrowing(query.behavior)}`}>
          <option value="">Comportements</option>
          {BEHAVIOR_KEYS.map((k) => <option key={k} value={k}>À renforcer · {BEHAVIOR_LABEL[k]}</option>)}
        </select>
        <select value={query.sort} onChange={(e) => onChange({ sort: e.target.value as PeopleQuery['sort'], page: 1 })} aria-label="Trier par" className={`${SELECT} ${idle} col-span-2 md:col-span-1`}>
          {SORTS.map((s) => <option key={s} value={s}>Tri · {SORT_SHORT[s]}</option>)}
        </select>
      </div>

      <div className="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-2">
        <p aria-live="polite" className="mr-1 text-[13px] text-slate-700 dark:text-slate-300">
          {total === null ? 'Chargement…' : <><span className="font-semibold tabular-nums text-slate-950 dark:text-white">{total}</span> personne{total > 1 ? 's' : ''}{filters.length > 0 && population !== null ? <> sur {population}</> : null}</>}
        </p>
        {filters.map((f) => (
          <span key={f.key} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-slate-100 pl-3 pr-1 text-xs font-medium text-slate-800 dark:bg-slate-800 dark:text-slate-200">
            {f.label}
            <button type="button" onClick={() => onRemove(f.key)} aria-label={`Retirer le filtre : ${f.label}`} className={`flex h-6 w-6 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-white ${FOCUS}`}><X size={12} aria-hidden /></button>
          </span>
        ))}
        {filters.length > 0 && <button type="button" onClick={() => onRemove('all')} className={`min-h-8 rounded-md px-1.5 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300 ${FOCUS}`}>Tout réinitialiser</button>}
      </div>
    </div>
  );
}
