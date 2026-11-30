'use client';

import { useRef, type KeyboardEvent } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { TYPE_PLURAL_LABEL, type ListFilter, type NotificationList, type NotificationType } from '../../lib/notifications';

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-violet-400';

const TABS: Array<{ id: ListFilter; label: string }> = [
  { id: 'open', label: 'Toutes' },
  { id: 'unread', label: 'Non lues' },
  { id: 'archived', label: 'Traitées' },
];

type Props = {
  status: ListFilter;
  type: NotificationType | '';
  search: string;
  counts: NotificationList['counts'] | undefined;
  types: NotificationList['types'] | undefined;
  onStatus: (status: ListFilter) => void;
  onType: (type: NotificationType | '') => void;
  onSearch: (text: string) => void;
  /** Id of the element the selected tab controls (the list). */
  panelId: string;
};

/**
 * Where to look (the three statuses, with how many each holds), then what for (a text, a type). The statuses are tabs: one list, three
 * views of it. The type filter only offers the types that exist in what is being looked at, each with its count, and is not shown at all when
 * there is nothing to choose between.
 */
export function NotificationsFilters({ status, type, search, counts, types, onStatus, onType, onSearch, panelId }: Props) {
  const t = useT();
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const move = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : event.key === 'Home' ? -index : event.key === 'End' ? TABS.length - 1 - index : 0;
    if (!move && event.key !== 'Home') return;
    event.preventDefault();
    const next = TABS[(index + move + TABS.length) % TABS.length];
    onStatus(next.id);
    tabRefs.current[next.id]?.focus();
  }

  // The selected type stays offered even when this status has none of it, so that the filter is never a lie about what is applied.
  const options = [...(types ?? [])];
  if (type && !options.some((o) => o.type === type)) options.push({ type, count: 0 });
  const showType = options.length > 1 || Boolean(type);
  const everyType = (types ?? []).reduce((sum, o) => sum + o.count, 0);

  return (
    <div>
      <div role="tablist" aria-label={t('Statut des notifications')} className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {TABS.map((tab, index) => {
          const selected = status === tab.id;
          const count = counts?.[tab.id];
          return (
            <button
              key={tab.id}
              ref={(el) => { tabRefs.current[tab.id] = el; }}
              type="button"
              role="tab"
              id={`${panelId}-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              onClick={() => onStatus(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={`-mb-px inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3.5 text-sm font-semibold max-sm:flex-1 max-sm:justify-center max-sm:gap-1.5 max-sm:px-1.5 ${focusRing} ${selected ? 'border-violet-600 text-violet-700 dark:border-violet-400 dark:text-violet-300' : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}`}
            >
              {t(tab.label)}
              {count !== undefined && (
                <span className={`min-w-5 rounded-full px-1.5 text-center text-xs font-bold tabular-nums ${tab.id === 'unread' && count > 0 ? 'bg-violet-600 text-white dark:bg-violet-500' : selected ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{count}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">{t('Rechercher dans les notifications')}</span>
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            maxLength={100}
            placeholder={t('Rechercher une campagne, un rapport…')}
            className={`h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400 [&::-webkit-search-cancel-button]:hidden ${focusRing}`}
          />
          {search && (
            <button type="button" onClick={() => onSearch('')} aria-label={t('Effacer la recherche')} className={`absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100 ${focusRing}`}><X size={15} aria-hidden /></button>
          )}
        </label>

        {showType && (
          <label className="relative sm:w-60">
            <span className="sr-only">{t('Type de notification')}</span>
            <select
              value={type}
              onChange={(event) => onType(event.target.value as NotificationType | '')}
              className={`h-11 w-full appearance-none rounded-xl border bg-white pl-3.5 pr-10 text-sm dark:bg-slate-900 ${type ? 'border-violet-300 font-semibold text-violet-800 dark:border-violet-500/50 dark:text-violet-200' : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'} ${focusRing}`}
            >
              <option value="">{t('Tous les types')}{types ? ` (${everyType})` : ''}</option>
              {options.map((o) => <option key={o.type} value={o.type}>{t(TYPE_PLURAL_LABEL[o.type])} ({o.count})</option>)}
            </select>
            <ChevronDown size={16} aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          </label>
        )}
      </div>
    </div>
  );
}
