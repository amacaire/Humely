"use client";

import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Check, Loader2, Search, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { addToSelection, fullNameOf, initialsOf, isScoped, removeFromSelection, scopeSentence, sortPeople, toggleInSelection, type PickerPerson } from '../../lib/group-create';

type Page = { items: PickerPerson[]; total: number };
type DepartmentCount = { department: string; count: number };

const PAGE = 30;
const REVIEW_MAX = 300;

function Avatar({ person, selected, size = 36 }: { person: PickerPerson; selected?: boolean; size?: number }) {
  return (
    <span aria-hidden style={{ width: size, height: size }} className={`flex shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-colors duration-150 motion-reduce:transition-none ${selected ? 'bg-violet-600 text-white dark:bg-violet-500' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
      {selected ? <Check size={size / 2.4} strokeWidth={3} /> : initialsOf(person)}
    </span>
  );
}

/**
 * Chooses people, for a new group or to add to one. Three things make it fit for a thousand people: a search by first name, last name or address; two real
 * filters (nobody's group yet, a department); and an action for « all these results » that says exactly which results it means. What is chosen is a set of
 * ids that no search or filter ever touches, and it is shown, as a list of names, beside the results (as a second tab on a narrow screen), so the person
 * always knows who is in. People already in `groupId` are shown but cannot be chosen. `initialIds` is a selection started elsewhere: its names are fetched.
 * Options are a real listbox: arrows move, Space chooses, so a long list is not a hundred tab stops.
 */
export function MemberPicker({ selected, onChange, groupId, initialIds = [], preselectedCount = initialIds.length }: { selected: Set<string>; onChange: (next: Set<string>) => void; groupId?: string; initialIds?: string[]; preselectedCount?: number }) {
  const t = useT();
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [unassigned, setUnassigned] = useState(false);
  const [department, setDepartment] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [view, setView] = useState<'results' | 'selection'>('results');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [active, setActive] = useState('');
  // The people of a scope already fetched for a bulk action (by the query that produced it): lets « add » turn into « remove » once they are all in.
  const [scopeIds, setScopeIds] = useState<Record<string, string[]>>({});
  // Everybody the screen has ever shown: the names behind the ids of the selection.
  const [known, setKnown] = useState<Map<string, PickerPerson>>(() => new Map());
  const listRef = useRef<HTMLUListElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const remember = useCallback((people: PickerPerson[]) => setKnown((current) => { const next = new Map(current); for (const person of people) next.set(person.id, person); return next; }), []);

  useEffect(() => { const timer = setTimeout(() => { setDebounced(term.trim()); setLimit(PAGE); }, 250); return () => clearTimeout(timer); }, [term]);

  const filters = useMemo(() => {
    const params = new URLSearchParams({ sort: 'name' });
    if (debounced) params.set('search', debounced);
    if (unassigned) params.set('groupId', 'none');
    if (department) params.set('department', department);
    return params;
  }, [debounced, unassigned, department]);
  const scope = { search: debounced, unassigned, department };

  const { data, isLoading, isError, isFetching, refetch } = useQuery<Page>({
    queryKey: ['picker', `${filters.toString()}&limit=${limit}`],
    queryFn: async () => { const page = await apiFetch<Page>(`/employees?${filters.toString()}&page=1&limit=${limit}`); remember(page.items); return page; },
    placeholderData: (previous) => previous,
  });
  const { data: everyone } = useQuery<Page>({ queryKey: ['picker', 'everyone'], queryFn: () => apiFetch<Page>('/employees?page=1&limit=1'), staleTime: 30_000 });
  const { data: departments = [] } = useQuery<DepartmentCount[]>({ queryKey: ['employees', 'departments'], queryFn: () => apiFetch('/employees/departments'), staleTime: 60_000 });
  const { data: members } = useQuery<{ ids: string[] }>({ queryKey: ['group-member-ids', groupId], queryFn: () => apiFetch(`/employees/ids?groupId=${groupId}`), enabled: Boolean(groupId) });
  // A selection started on another screen is only ids: ask for the names, 100 at a time.
  const initialKey = initialIds.join(',');
  useQuery<number>({
    queryKey: ['picker', 'initial', initialKey],
    enabled: initialIds.length > 0,
    queryFn: async () => {
      for (let i = 0; i < initialIds.length; i += 100) {
        const page = await apiFetch<Page>(`/employees?page=1&limit=100&ids=${initialIds.slice(i, i + 100).join(',')}`);
        remember(page.items);
      }
      return initialIds.length;
    },
  });

  const already = useMemo(() => new Set(members?.ids ?? []), [members]);
  const rows = useMemo(() => data?.items ?? [], [data]);
  const total = data?.total ?? 0;
  const scoped = isScoped(scope);
  const selectable = rows.filter((row) => !already.has(row.id));
  const scopeKey = filters.toString();
  const cached = scopeIds[scopeKey]?.filter((id) => !already.has(id));
  const allShownSelected = cached && cached.length > 0 ? cached.every((id) => selected.has(id)) : selectable.length > 0 && selectable.every((row) => selected.has(row.id)) && total <= rows.length;
  const selectedPeople = useMemo(() => sortPeople([...selected].map((id) => known.get(id)).filter((p): p is PickerPerson => Boolean(p))), [selected, known]);
  const unnamed = selected.size - selectedPeople.length;
  const tabId = rows.some((row) => row.id === active) ? active : rows.find((row) => !already.has(row.id))?.id ?? '';

  /** Every person of the current results, across pages, by the same query the list uses: what « all these results » means. */
  async function fetchAllResults(): Promise<PickerPerson[]> {
    const all: PickerPerson[] = [];
    for (let page = 1; ; page += 1) {
      const result = await apiFetch<Page>(`/employees?${filters.toString()}&page=${page}&limit=200`);
      all.push(...result.items);
      if (result.items.length === 0 || all.length >= result.total) break;
    }
    remember(all);
    return all;
  }

  async function bulk(kind: 'add' | 'remove') {
    setBusy(true); setNotice('');
    try {
      const people = await fetchAllResults();
      setScopeIds((current) => ({ ...current, [scopeKey]: people.map((p) => p.id) }));
      if (kind === 'add') {
        const { next, added } = addToSelection(selected, people.map((p) => p.id), already);
        onChange(next);
        setNotice(added > 0 ? t('{count, plural, one {# personne ajoutée à la sélection} other {# personnes ajoutées à la sélection}}', { count: added }) : t('Ces personnes étaient déjà toutes sélectionnées.'));
      } else {
        const { next, removed } = removeFromSelection(selected, people.map((p) => p.id));
        onChange(next);
        setNotice(t('{count, plural, one {# personne retirée de la sélection} other {# personnes retirées de la sélection}}', { count: removed }));
      }
    } catch {
      setNotice(t('La sélection a échoué. Réessayez.'));
    } finally { setBusy(false); }
  }

  const toggle = (id: string) => { if (already.has(id) || busy) return; onChange(toggleInSelection(selected, id)); setNotice(''); };
  const focusOption = (id: string | undefined) => { if (!id) return; setActive(id); (listRef.current?.querySelector(`[data-id="${id}"]`) as HTMLElement | null)?.focus(); };

  function onListKeyDown(event: React.KeyboardEvent<HTMLUListElement>) {
    const ids = selectable.map((row) => row.id);
    const at = ids.indexOf((event.target as HTMLElement).dataset.id ?? '');
    if (event.key === 'ArrowDown') { event.preventDefault(); focusOption(ids[Math.min(ids.length - 1, at + 1)]); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); if (at <= 0) searchRef.current?.focus(); else focusOption(ids[at - 1]); }
    else if (event.key === 'Home') { event.preventDefault(); focusOption(ids[0]); }
    else if (event.key === 'End') { event.preventDefault(); focusOption(ids[ids.length - 1]); }
    else if ((event.key === ' ' || event.key === 'Enter') && at >= 0) { event.preventDefault(); toggle(ids[at]); }
  }

  const departmentOptions = departments.filter((d) => d.department);
  const totalEveryone = everyone?.total;

  const filterButton = (value: boolean, label: string) => (
    <button key={String(value)} type="button" aria-pressed={unassigned === value} onClick={() => { setUnassigned(value); setLimit(PAGE); }} className={`min-h-9 rounded-lg px-3 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none ${unassigned === value ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{label}</button>
  );

  return (
    <div className="@container">
      <div role="status" aria-live="polite" className="sr-only">{notice || t('{count, plural, one {# personne sélectionnée} other {# personnes sélectionnées}}', { count: selected.size })}</div>

      {/* Below a certain width the two columns become two tabs: results, or the selection. */}
      <div role="group" aria-label={t('Affichage')} className="mb-3 flex rounded-xl bg-slate-100 p-1 @2xl:hidden dark:bg-slate-800">
        {(['results', 'selection'] as const).map((id) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)} className={`min-h-9 flex-1 rounded-lg text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${view === id ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}`}>
            {id === 'results' ? t('Personnes') : t('Sélection ({count})', { count: selected.size })}
          </button>
        ))}
      </div>

      <div className="@2xl:grid @2xl:grid-cols-[minmax(0,1fr)_17rem] @2xl:gap-5">
        <div className={`min-w-0 ${view === 'results' ? '' : 'hidden'} @2xl:block`}>
          <div className="relative">
            <Search size={15} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <label htmlFor="member-search" className="sr-only">{t('Rechercher une personne')}</label>
            <input ref={searchRef} id="member-search" type="search" value={term} onChange={(e) => setTerm(e.target.value)} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); focusOption(tabId); } if (e.key === 'Enter') e.preventDefault(); }} autoComplete="off" placeholder={t('Rechercher un prénom, un nom, un e-mail…')} className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-10 text-base text-slate-900 outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-slate-500 focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 motion-reduce:transition-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
            {isFetching && !isLoading ? <Loader2 size={15} aria-hidden className="absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin text-slate-400 motion-reduce:animate-none" />
              : term ? <button type="button" onClick={() => { setTerm(''); searchRef.current?.focus(); }} aria-label={t('Effacer la recherche')} className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:bg-slate-800"><X size={15} aria-hidden /></button> : null}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <div role="group" aria-label={t('Filtrer')} className="flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">{filterButton(false, t('Tout le monde'))}{filterButton(true, t('Sans groupe'))}</div>
            {departmentOptions.length > 1 && (
              <>
                <label htmlFor="member-department" className="sr-only">{t('Département')}</label>
                <select id="member-department" value={department} onChange={(e) => { setDepartment(e.target.value); setLimit(PAGE); }} className={`h-10 max-w-[12rem] rounded-xl border bg-white px-3 text-base outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 sm:text-sm dark:bg-slate-900 ${department ? 'border-slate-900 font-semibold text-slate-950 dark:border-slate-100 dark:text-slate-100' : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'}`}>
                  <option value="">{t('Tous les départements')}</option>
                  {departmentOptions.map((d) => <option key={d.department} value={d.department}>{d.department} ({d.count})</option>)}
                </select>
              </>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <p className="min-w-0 text-[13px] text-slate-600 dark:text-slate-400">
              {data ? scopeSentence(total, scope, t) : t('Chargement…')}
              {scoped && totalEveryone !== undefined && <span className="text-slate-500 dark:text-slate-500">{' '}{t('sur {total}', { total: totalEveryone })}</span>}
            </p>
            {data && total > 0 && (
              <button type="button" disabled={busy} onClick={() => void bulk(allShownSelected ? 'remove' : 'add')} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60 dark:text-violet-300 dark:hover:bg-violet-500/10">
                {busy && <Loader2 size={13} aria-hidden className="animate-spin motion-reduce:animate-none" />}
                {busy ? t('Sélection en cours…') : allShownSelected ? t('{count, plural, one {Retirer ce résultat de la sélection} other {Retirer les # résultats de la sélection}}', { count: total }) : scoped ? t('{count, plural, one {Ajouter ce résultat à la sélection} other {Ajouter les # résultats à la sélection}}', { count: total }) : t('{count, plural, one {Ajouter la personne à la sélection} other {Ajouter les # personnes à la sélection}}', { count: total })}
              </button>
            )}
          </div>

          <ul ref={listRef} role="listbox" aria-multiselectable aria-label={t('Personnes')} aria-busy={isFetching} onKeyDown={onListKeyDown} className={`mt-2 max-h-[22rem] overflow-y-auto rounded-xl border border-slate-200 transition-opacity duration-150 motion-reduce:transition-none dark:border-slate-700 ${isFetching && !isLoading ? 'opacity-70' : ''}`}>
            {isLoading && Array.from({ length: 5 }, (_, i) => <li key={i} aria-hidden className="flex h-[60px] animate-pulse items-center gap-3 border-b border-slate-100 px-3.5 last:border-0 motion-reduce:animate-none dark:border-slate-800"><span className="h-9 w-9 rounded-full bg-slate-100 dark:bg-slate-800" /><span className="space-y-2"><span className="block h-3 w-32 rounded bg-slate-100 dark:bg-slate-800" /><span className="block h-2.5 w-44 rounded bg-slate-100 dark:bg-slate-800" /></span></li>)}
            {rows.map((row) => {
              const member = already.has(row.id);
              const on = selected.has(row.id);
              return (
                <li key={row.id} data-id={row.id} role="option" aria-selected={member || on} aria-disabled={member || undefined} tabIndex={member ? undefined : tabId === row.id ? 0 : -1} onClick={() => { toggle(row.id); setActive(row.id); }} onFocus={() => { if (!member) setActive(row.id); }} className={`flex min-h-[60px] items-center gap-3 border-b border-slate-100 px-3.5 py-2 outline-none transition-colors duration-150 last:border-0 focus-visible:bg-violet-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500 motion-reduce:transition-none dark:border-slate-800 dark:focus-visible:bg-violet-500/10 ${member ? 'cursor-default opacity-55' : on ? 'cursor-pointer bg-violet-50/70 dark:bg-violet-500/10' : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}>
                  <Avatar person={row} selected={member || on} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm ${on ? 'font-semibold text-violet-950 dark:text-violet-100' : 'font-medium text-slate-900 dark:text-slate-100'}`}>{fullNameOf(row)}{row.status === 'INACTIVE' && <span title={t('Ne reçoit pas les campagnes')} className="ml-2 text-xs font-normal italic text-slate-500 dark:text-slate-400">{t('inactif')}</span>}</span>
                    <span className="block truncate text-[13px] text-slate-500 dark:text-slate-400">{row.email}</span>
                  </span>
                  <span className="hidden max-w-[9rem] shrink-0 truncate text-xs text-slate-500 @lg:block dark:text-slate-400">{member ? t('Déjà membre') : row.groups.length > 0 ? t('Dans {groups}', { groups: row.groups.map((g) => g.name).join(', ') }) : ''}</span>
                </li>
              );
            })}
            {isError && <li role="alert" className="flex flex-wrap items-center justify-center gap-3 px-4 py-8 text-sm text-rose-700 dark:text-rose-300"><AlertCircle size={16} aria-hidden />{t('Impossible de charger les personnes.')}<button type="button" onClick={() => void refetch()} className="min-h-9 rounded-lg border border-rose-300 px-3 font-semibold hover:bg-rose-50 dark:border-rose-500/40 dark:hover:bg-rose-500/10">{t('Réessayer')}</button></li>}
            {!isLoading && !isError && rows.length === 0 && (
              <li className="px-4 py-9 text-center">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{totalEveryone === 0 ? t('Aucun collaborateur pour l’instant') : debounced ? t('Aucune personne ne correspond à « {term} »', { term: debounced }) : unassigned ? t('Tout le monde a déjà un groupe') : t('Aucune personne dans ce département')}</p>
                <p className="mx-auto mt-1 max-w-xs text-[13px] leading-5 text-slate-600 dark:text-slate-400">{totalEveryone === 0 ? t('Ajoutez ou importez des collaborateurs, puis revenez créer le groupe.') : t('Essayez un autre nom, une autre adresse, ou retirez un filtre.')}</p>
                {scoped && totalEveryone !== 0 && <button type="button" onClick={() => { setTerm(''); setDebounced(''); setUnassigned(false); setDepartment(''); }} className="mt-3 min-h-9 rounded-lg border border-slate-300 px-3 text-[13px] font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">{t('Tout afficher')}</button>}
              </li>
            )}
            {data && total > rows.length && <li role="presentation" className="p-2 text-center"><button type="button" onClick={() => setLimit((l) => l + PAGE)} className="min-h-9 rounded-lg px-3 text-[13px] font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10">{t('Afficher plus ({shown} sur {total})', { shown: rows.length, total })}</button></li>}
          </ul>
        </div>

        <aside aria-label={t('Sélection')} className={`min-w-0 ${view === 'selection' ? '' : 'hidden'} @2xl:block`}>
          <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/50">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-2xl font-semibold tabular-nums leading-none tracking-tight text-slate-950 dark:text-slate-100">{selected.size}</p>
                <p className="mt-1 text-[13px] text-slate-600 dark:text-slate-400">{preselectedCount > 0 && selected.size === preselectedCount ? t('{count, plural, one {personne, votre sélection de départ} other {personnes, votre sélection de départ}}', { count: selected.size }) : t('{count, plural, one {personne sélectionnée} other {personnes sélectionnées}}', { count: selected.size })}</p>
              </div>
              {selectedPeople.length > 0 && (
                <div aria-hidden className="flex -space-x-1.5">
                  {selectedPeople.slice(0, 4).map((p) => <span key={p.id} className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-slate-50 bg-violet-600 text-[10px] font-bold text-white dark:border-slate-800 dark:bg-violet-500">{initialsOf(p)}</span>)}
                  {selected.size > 4 && <span className="flex h-8 min-w-8 items-center justify-center rounded-full border-2 border-slate-50 bg-slate-200 px-1.5 text-[10px] font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-700 dark:text-slate-200">+{selected.size - 4}</span>}
                </div>
              )}
            </div>
            {selected.size > 0 && <button type="button" disabled={busy} onClick={() => { onChange(new Set()); setNotice(t('Sélection vidée.')); }} className="mt-2 min-h-9 rounded-lg text-[13px] font-semibold text-slate-700 underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-300">{t('Tout désélectionner')}</button>}
          </div>

          {selected.size === 0 ? (
            <p className="mt-3 px-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Personne pour l’instant. Cochez des personnes dans la liste : elles apparaissent ici, et vous pouvez les retirer d’un clic.')}</p>
          ) : (
            <ul aria-label={t('Personnes sélectionnées')} className="mt-2 max-h-[18rem] overflow-y-auto">
              {selectedPeople.slice(0, REVIEW_MAX).map((p) => (
                <li key={p.id} className="pt-fade group flex min-h-11 items-center gap-2.5 rounded-lg px-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/60">
                  <Avatar person={p} size={28} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium text-slate-900 dark:text-slate-100">{fullNameOf(p)}</span></span>
                  <button type="button" disabled={busy} onClick={() => toggle(p.id)} aria-label={t('Retirer {name} de la sélection', { name: fullNameOf(p) })} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:bg-slate-700 dark:hover:text-slate-100"><X size={14} aria-hidden /></button>
                </li>
              ))}
              {(selectedPeople.length > REVIEW_MAX || unnamed > 0) && <li className="px-1.5 py-2 text-[13px] text-slate-600 dark:text-slate-400">{t('{count, plural, one {… et # autre personne.} other {… et # autres personnes.}}', { count: Math.max(0, selectedPeople.length - REVIEW_MAX) + unnamed })}</li>}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
