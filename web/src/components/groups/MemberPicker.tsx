"use client";

import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useT } from '../../lib/i18n';

type Person = { id: string; firstName: string; lastName: string; email: string; status: 'ACTIVE' | 'INACTIVE'; groups: { id: string; name: string }[] };
type Page = { items: Person[]; total: number };

const initials = (p: Person) => `${p.firstName[0] ?? ''}${p.lastName[0] ?? ''}`.toUpperCase();

/**
 * Searchable multi-select of people, used to fill a group. People already in `groupId` are shown but not selectable; "Sans groupe"
 * narrows to people nobody has placed yet; "select all results" works across pages (ids come from the server).
 */
export function MemberPicker({ selected, onChange, groupId, preselectedCount = 0 }: { selected: Set<string>; onChange: (next: Set<string>) => void; groupId?: string; preselectedCount?: number }) {
  const t = useT();
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [unassigned, setUnassigned] = useState(false);
  const [limit, setLimit] = useState(30);
  useEffect(() => { const timer = setTimeout(() => { setDebounced(term.trim()); setLimit(30); }, 250); return () => clearTimeout(timer); }, [term]);

  const qs = new URLSearchParams({ page: '1', limit: String(limit), sort: 'name' });
  if (debounced) qs.set('search', debounced);
  if (unassigned) qs.set('groupId', 'none');
  const { data, isLoading, isError } = useQuery<Page>({ queryKey: ['picker', qs.toString()], queryFn: () => apiFetch(`/employees?${qs.toString()}`), placeholderData: (p) => p });
  const { data: members } = useQuery<{ ids: string[] }>({ queryKey: ['group-member-ids', groupId], queryFn: () => apiFetch(`/employees/ids?groupId=${groupId}`), enabled: Boolean(groupId) });
  const already = new Set(members?.ids ?? []);
  const rows = data?.items ?? [];
  const selectable = rows.filter((r) => !already.has(r.id));
  const allShown = selectable.length > 0 && selectable.every((r) => selected.has(r.id));

  const toggle = (id: string) => { const next = new Set(selected); if (next.has(id)) next.delete(id); else next.add(id); onChange(next); };
  async function selectAllResults() {
    const ids = await apiFetch<{ ids: string[] }>(`/employees/ids?${new URLSearchParams({ ...(debounced ? { search: debounced } : {}), ...(unassigned ? { groupId: 'none' } : {}) }).toString()}`);
    const next = new Set(selected);
    for (const id of ids.ids) if (!already.has(id)) next.add(id);
    onChange(next);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search size={14} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <label htmlFor="member-search" className="sr-only">{t('Rechercher une personne')}</label>
          <input id="member-search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder={t('Rechercher un nom, un e-mail…')} className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800 pl-9 pr-3 text-sm outline-none focus:border-violet-300 focus:bg-white dark:focus:bg-slate-900" />
        </div>
        <div role="group" aria-label={t('Filtrer')} className="flex rounded-xl border border-slate-200 dark:border-slate-800 p-0.5">
          {[{ v: false, l: t('Tout le monde') }, { v: true, l: t('Sans groupe') }].map((o) => <button key={String(o.v)} type="button" aria-pressed={unassigned === o.v} onClick={() => { setUnassigned(o.v); setLimit(30); }} className={`min-h-9 rounded-lg px-3 text-xs font-semibold ${unassigned === o.v ? 'bg-slate-900 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>{o.l}</button>)}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700 dark:text-slate-300" aria-live="polite">{t('{count, plural, one {# personne sélectionnée} other {# personnes sélectionnées}}', { count: selected.size })}{preselectedCount > 0 && selected.size >= preselectedCount ? ` ${t('(dont votre sélection de départ)')}` : ''}</span>
        <span className="flex gap-3">
          {data && data.total > 0 && !allShown && <button type="button" onClick={() => void selectAllResults()} className="font-semibold text-violet-700 hover:underline">{t('{count, plural, one {Sélectionner les # résultat} other {Sélectionner les # résultats}}', { count: data.total })}</button>}
          {selected.size > 0 && <button type="button" onClick={() => onChange(new Set())} className="font-semibold text-slate-500 dark:text-slate-400 hover:underline">{t('Tout désélectionner')}</button>}
        </span>
      </div>

      <ul className="mt-2 max-h-72 divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800" aria-label={t('Personnes')}>
        {isLoading && <li className="px-4 py-6 text-center text-sm text-slate-400 dark:text-slate-500">{t('Chargement…')}</li>}
        {isError && <li role="alert" className="px-4 py-6 text-center text-sm text-rose-600">{t('Impossible de charger les personnes.')}</li>}
        {!isLoading && !isError && rows.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">{unassigned ? t('Tout le monde a déjà un groupe.') : t('Aucune personne ne correspond.')}</li>}
        {rows.map((p) => {
          const member = already.has(p.id);
          const on = selected.has(p.id);
          return (
            <li key={p.id}>
              <label className={`flex min-h-12 items-center gap-3 px-3 py-2 ${member ? 'opacity-50' : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                <input type="checkbox" checked={member || on} disabled={member} onChange={() => toggle(p.id)} className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-violet-600 focus:ring-violet-400" />
                <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-[11px] font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-200">{initials(p)}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-200">{p.firstName} {p.lastName}{p.status === 'INACTIVE' && <span className="ml-2 text-[10px] font-semibold text-slate-400 dark:text-slate-500">{t('inactif')}</span>}</span><span className="block truncate text-xs text-slate-400 dark:text-slate-500">{p.email}</span></span>
                {member ? <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">{t('Déjà membre')}</span> : p.groups.length > 0 && <span className="hidden max-w-[140px] truncate text-[10px] text-slate-400 dark:text-slate-500 sm:block">{p.groups.map((g) => g.name).join(', ')}</span>}
              </label>
            </li>
          );
        })}
        {data && data.total > rows.length && <li className="p-2 text-center"><button type="button" onClick={() => setLimit((l) => l + 30)} className="min-h-9 rounded-lg px-3 text-xs font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10">{t('Afficher plus ({shown} sur {total})', { shown: rows.length, total: data.total })}</button></li>}
      </ul>
    </div>
  );
}
