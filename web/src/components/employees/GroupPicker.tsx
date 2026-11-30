'use client';

import { useId, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { GROUP_SEARCH_FROM, searchByName } from '../../lib/employee-add';

export type GroupChoice = { id: string; name: string; memberCount?: number };

/**
 * The hand-managed groups, several at a time. A plain checklist: every group is a row with a real checkbox (Space ticks it, a screen reader says « coché »),
 * its size beside it. From seven groups on, a search box and a height limit keep the list short, and what is ticked is repeated above it as removable
 * names, so a selection scrolled out of sight can still be undone. Nothing is invented: the rows are the organisation's groups.
 */
export function GroupPicker({ groups, selected, onToggle, onClear }: { groups: GroupChoice[]; selected: string[]; onToggle: (id: string) => void; onClear: () => void }) {
  const t = useT();
  const id = useId();
  const [query, setQuery] = useState('');
  const long = groups.length >= GROUP_SEARCH_FROM;
  const shown = useMemo(() => (long ? searchByName(groups, query) : groups), [groups, long, query]);
  const chosen = groups.filter((group) => selected.includes(group.id));

  return (
    <fieldset>
      <legend className="mb-1.5 flex w-full items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Groupes')}</span>
        <span aria-live="polite" className={`text-xs ${chosen.length > 0 ? 'font-medium text-violet-700 dark:text-violet-300' : 'text-slate-500 dark:text-slate-400'}`}>{chosen.length > 0 ? t('{count, plural, one {# sélectionné} other {# sélectionnés}}', { count: chosen.length }) : t('Facultatif')}</span>
      </legend>

      {long && chosen.length > 0 && (
        <ul aria-label={t('Groupes sélectionnés')} className="mb-2 flex flex-wrap items-center gap-1.5">
          {chosen.map((group) => (
            <li key={group.id} className="pt-fade inline-flex min-h-8 items-center gap-1 rounded-lg bg-violet-50 pl-2.5 text-[13px] font-medium text-violet-800 dark:bg-violet-500/15 dark:text-violet-200">
              {group.name}
              <button type="button" onClick={() => onToggle(group.id)} aria-label={t('Retirer le groupe {name}', { name: group.name })} className="flex h-8 w-7 items-center justify-center rounded-r-lg outline-none hover:bg-violet-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:hover:bg-violet-500/25"><X size={13} aria-hidden /></button>
            </li>
          ))}
          <li><button type="button" onClick={onClear} className="min-h-8 rounded-lg px-2 text-xs font-semibold text-slate-600 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300">{t('Tout retirer')}</button></li>
        </ul>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
        {long && (
          <div className="relative border-b border-slate-200 dark:border-slate-700">
            <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} aria-label={t('Rechercher un groupe')} aria-controls={`${id}-list`} placeholder={t('Rechercher parmi {count} groupes', { count: groups.length })} className="h-10 w-full bg-transparent pl-9 pr-3 text-base text-slate-900 outline-none placeholder:text-slate-500 focus:bg-violet-50/40 sm:text-sm dark:text-slate-100 dark:focus:bg-violet-500/5" />
          </div>
        )}
        <ul id={`${id}-list`} className={long ? 'max-h-40 overflow-y-auto' : ''}>
          {shown.map((group) => {
            const on = selected.includes(group.id);
            return (
              <li key={group.id}>
                <label className={`flex min-h-10 cursor-pointer items-center gap-3 px-3 text-sm transition-colors duration-150 motion-reduce:transition-none ${on ? 'bg-violet-50/70 dark:bg-violet-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'} has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-violet-400`}>
                  <input type="checkbox" checked={on} onChange={() => onToggle(group.id)} className="h-4 w-4 shrink-0 rounded border-slate-300 text-violet-600 outline-none focus:ring-0 dark:border-slate-600" />
                  <span className={`min-w-0 flex-1 truncate ${on ? 'font-semibold text-violet-900 dark:text-violet-100' : 'text-slate-800 dark:text-slate-200'}`}>{group.name}</span>
                  {typeof group.memberCount === 'number' && group.memberCount > 0 && <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{t('{count, plural, one {# personne} other {# personnes}}', { count: group.memberCount })}</span>}
                </label>
              </li>
            );
          })}
          {shown.length === 0 && <li className="px-3 py-4 text-center text-sm text-slate-600 dark:text-slate-400">{t('Aucun groupe ne correspond à « {query} ».', { query: query.trim() })}</li>}
        </ul>
      </div>
      {!long && <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{t('Vous pouvez en choisir plusieurs.')}</p>}
    </fieldset>
  );
}
