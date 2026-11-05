"use client";

import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAllClients, type PickerClient } from '../../lib/use-all-clients';
import { addIds, MAX_SELECTION, overLimit, removeIds, selectionLabel, selectionState, toggleId } from '../../lib/portfolio-tools';
import { STATUS_LABEL } from '../../lib/portfolio-view';

const norm = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const field = 'h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900';

/**
 * Chooses the clients an action reaches: searched, filtered by private tag, with "select all those shown". The selection is the CALLER's wish —
 * what each client allows is decided per client when the action is previewed, so a client where the caller has no right is not hidden here
 * (hiding it would hide the reason why it did not go through).
 */
export function ClientPicker({ selected, onChange, label = 'Clients concernés', exclude = [] }: { selected: Set<string>; onChange: (next: Set<string>) => void; label?: string; exclude?: string[] }) {
  const { data, isLoading, isError, refetch } = useAllClients();
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState('');
  const master = useRef<HTMLInputElement>(null);

  const clients = useMemo(() => (data ?? []).filter((c) => !exclude.includes(c.id)), [data, exclude]);
  const tags = useMemo(() => [...new Set(clients.flatMap((c) => c.tags))].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' })), [clients]);
  const shown = useMemo(() => clients.filter((c) => (!search.trim() || norm(c.name).includes(norm(search))) && (!tag || c.tags.some((t) => norm(t) === norm(tag)))), [clients, search, tag]);
  const shownIds = shown.map((c) => c.id);
  const state = selectionState(selected, shownIds);
  useEffect(() => { if (master.current) master.current.indeterminate = state === 'some'; }, [state]);

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-xs font-bold text-slate-900 dark:text-slate-100">{label}</legend>
      {isLoading ? <p className="text-xs text-slate-600 dark:text-slate-400">Chargement des clients…</p>
        : isError ? <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">Les clients n’ont pas pu être chargés. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></p>
        : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[160px] flex-1">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
                <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un client" aria-label="Rechercher un client à sélectionner" className={`${field} w-full pl-8`} />
              </div>
              {tags.length > 0 && (
                <select value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Filtrer par étiquette" className={field}>
                  <option value="">Toutes les étiquettes</option>
                  {tags.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="inline-flex min-h-8 items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                <input ref={master} type="checkbox" checked={state === 'all'} onChange={() => onChange(state === 'all' ? removeIds(selected, shownIds) : addIds(selected, shownIds))} disabled={shown.length === 0} className="h-4 w-4 rounded border-slate-300 text-violet-600" />
                {search.trim() || tag ? `Tout sélectionner (${shown.length} affichés)` : `Tout sélectionner (${shown.length})`}
              </label>
              <span className={overLimit(selected.size) ? 'font-semibold text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-slate-400'} aria-live="polite">{selectionLabel(selected.size)}{overLimit(selected.size) ? ` — au plus ${MAX_SELECTION} à la fois` : ''}</span>
            </div>
            {shown.length === 0 ? <p className="rounded-lg bg-slate-50 px-3 py-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-400">Aucun client ne correspond.</p> : (
              <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {shown.map((c: PickerClient) => (
                  <li key={c.id}>
                    <label className="flex min-h-10 cursor-pointer items-center gap-2.5 px-3 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <input type="checkbox" checked={selected.has(c.id)} onChange={() => onChange(toggleId(selected, c.id))} className="h-4 w-4 shrink-0 rounded border-slate-300 text-violet-600" />
                      <span className="min-w-0 flex-1 truncate font-medium text-slate-900 dark:text-slate-100" title={c.name}>{c.name}</span>
                      {c.status !== 'ACTIVE' && <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">{STATUS_LABEL[c.status]}</span>}
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
    </fieldset>
  );
}
