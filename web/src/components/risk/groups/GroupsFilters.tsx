"use client";

import { Search, X } from 'lucide-react';
import { BAND_META } from '../../../lib/risk';
import { evolutionLabel, hasActiveFilters, type GroupBand, type GroupsQuery, type filterChoices } from '../../../lib/risk-groups';
import { FOCUS } from '../risk-ui';

const SELECT = `min-h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${FOCUS}`;

function Field({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  return <label className={`block min-w-0 ${className}`}><span className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">{label}</span>{children}</label>;
}

/**
 * Search and filters, offered only when there are enough groups to need them. A choice exists only if some group has it (no option leads to an empty list), and the
 * count says how much of the list the view shows. They filter the rows of the comparison: the overview and the behaviours above and below keep counting every group.
 */
export function GroupsFilters({ query, choices, shown, total, onChange }: { query: GroupsQuery; choices: ReturnType<typeof filterChoices>; shown: number; total: number; onChange: (patch: Partial<GroupsQuery>) => void }) {
  const active = hasActiveFilters(query);
  return (
    <div role="search" aria-label="Rechercher et filtrer les groupes" className="mb-3 rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
        <Field label="Nom du groupe" className="col-span-2 lg:col-span-1">
          <span className="relative block">
            <Search size={14} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="search" value={query.q} onChange={(e) => onChange({ q: e.target.value })} placeholder="Rechercher un groupe" autoComplete="off" className={`min-h-10 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-sm text-slate-900 placeholder:text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${FOCUS}`} />
          </span>
        </Field>
        <Field label="Niveau de maturité">
          <select value={query.band} onChange={(e) => onChange({ band: e.target.value as GroupBand | '' })} className={SELECT}>
            <option value="">Tous</option>
            {choices.bands.map((b) => <option key={b} value={b}>{BAND_META[b].label}</option>)}
          </select>
        </Field>
        <Field label="Évolution">
          <select value={query.evolution} onChange={(e) => onChange({ evolution: e.target.value as GroupsQuery['evolution'] })} className={SELECT}>
            <option value="">Toutes</option>
            {choices.evolutions.map((v) => <option key={v} value={v}>{evolutionLabel(v)}</option>)}
          </select>
        </Field>
        <Field label="Comportement à travailler" className="col-span-2 lg:col-span-1">
          <select value={query.behavior} onChange={(e) => onChange({ behavior: e.target.value as GroupsQuery['behavior'] })} className={SELECT}>
            <option value="">Tous</option>
            {choices.behaviors.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
          </select>
        </Field>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p role="status" aria-live="polite" className="text-xs text-slate-600 dark:text-slate-400"><span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{shown}</span> groupe{shown > 1 ? 's' : ''} sur {total}{active ? ' correspondent à votre recherche' : ''}</p>
        {active && <button type="button" onClick={() => onChange({ q: '', band: '', evolution: '', behavior: '' })} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10 ${FOCUS}`}><X size={13} aria-hidden />Réinitialiser</button>}
      </div>
    </div>
  );
}
