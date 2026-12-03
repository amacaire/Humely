"use client";

import { Building2, CornerDownLeft, FileText, Loader2, RotateCcw, SearchX, Star, TriangleAlert, type LucideIcon } from 'lucide-react';
import { OrgAvatar } from '../../OrgAvatar';
import { useT } from '../../../lib/i18n';
import type { PageSection, PaletteEntry } from '../../../lib/portfolio-tools';
import { Highlight } from './Highlight';

type GroupKey = 'clients' | PageSection;
type Group = { key: GroupKey; items: Array<{ entry: PaletteEntry; index: number }> };

/** The entries come in the order they are drawn: consecutive ones of the same family make a group, and keep the index the arrow keys use. */
export function groupEntries(entries: PaletteEntry[]): Group[] {
  const groups: Group[] = [];
  entries.forEach((entry, index) => {
    const key: GroupKey = entry.kind === 'client' ? 'clients' : entry.section;
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push({ entry, index });
    else groups.push({ key, items: [{ entry, index }] });
  });
  return groups;
}

type Props = {
  listId: string;
  entries: PaletteEntry[];
  active: number;
  onActive: (index: number) => void;
  onChoose: (entry: PaletteEntry) => void;
  query: string;
  icons: Map<string, LucideIcon>;
  busyId: string | null;
  /** A search is on its way (nothing to show yet, or the list will change). */
  loading: boolean;
  /** The clients could not be loaded (the pages are local and still there). */
  error: boolean;
  onRetry: () => void;
  /** How many answers were left out for lack of room. */
  hidden: number;
  /** The full-screen sheet of a phone: bigger rows, no frame, fills its parent. */
  sheet: boolean;
};

/** What the search panel shows under the field: the answers in families, or — instead — why there are none. */
export function SearchResults({ listId, entries, active, onActive, onChoose, query, icons, busyId, loading, error, onRetry, hidden, sheet }: Props) {
  const t = useT();
  const groups = groupEntries(entries);
  // A heading tells families apart: with a single family there is nothing to tell apart.
  const headings = groups.length > 1;
  const label: Record<GroupKey, string> = { clients: t('Clients'), pages: t('Pages'), configuration: t('Configuration'), account: t('Mon compte') };
  const typed = query.trim().length > 0;
  const row = sheet ? 'min-h-12' : 'min-h-10';

  return (
    <div className={sheet ? 'flex min-h-0 flex-1 flex-col' : ''}>
      {/* mouse-down must not take the focus off the field: the click then lands on the option */}
      <ul id={listId} role="listbox" aria-label={t('Résultats')} onMouseDown={(e) => e.preventDefault()} className={`overflow-y-auto overscroll-contain p-1.5 ${sheet ? 'min-h-0 flex-1 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]' : 'max-h-[min(70dvh,440px)]'} ${entries.length === 0 ? 'hidden' : ''}`}>
        {groups.map((group) => (
          <li key={group.key} role="presentation">
            {headings && <p aria-hidden className="px-2.5 pb-1 pt-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 first:pt-1.5 dark:text-slate-400">{label[group.key]}</p>}
            <ul role="group" aria-label={label[group.key]}>
              {group.items.map(({ entry: e, index: i }) => {
                const isActive = i === active;
                const Icon = e.kind === 'page' ? icons.get(e.href) ?? FileText : FileText;
                // Where the page sits, said quietly on the right — and, when the family has no heading to say it, the family itself.
                const meta = e.kind === 'client' ? t(e.hint) : [!headings && e.section !== 'pages' ? label[e.section] : '', e.area ?? ''].filter(Boolean).join(' · ');
                return (
                  <li
                    key={e.key} id={`${listId}-${i}`} role="option" aria-selected={isActive} data-active={isActive || undefined}
                    onMouseMove={() => { if (!isActive) onActive(i); }} onClick={() => onChoose(e)}
                    className={`flex scroll-my-8 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-1.5 text-sm transition-colors duration-100 motion-reduce:transition-none ${row} ${isActive ? 'bg-violet-50 text-slate-950 dark:bg-violet-500/15 dark:text-white' : 'text-slate-700 dark:text-slate-300'}`}
                  >
                    {e.kind === 'client'
                      ? <OrgAvatar id={e.client.id} name={e.client.name} size="sm" logoUrl={e.client.logoUrl} />
                      : <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors duration-100 motion-reduce:transition-none ${isActive ? 'bg-white text-violet-700 dark:bg-slate-900 dark:text-violet-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}><Icon size={15} strokeWidth={1.75} /></span>}
                    <span className={`min-w-0 flex-1 truncate ${isActive ? 'font-medium' : ''}`}><Highlight text={e.label} query={e.kind === 'client' ? '' : query} />{busyId === (e.kind === 'client' ? e.client.id : '') && ' …'}</span>
                    {meta && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                        {e.kind === 'client' && e.client.favorite ? <Star size={11} aria-hidden className="fill-amber-400 text-amber-500" /> : e.kind === 'client' ? <Building2 size={11} strokeWidth={1.75} aria-hidden /> : null}
                        <span>{e.kind === 'page' ? <Highlight text={meta} query={query} /> : meta}</span>
                      </span>
                    )}
                    {isActive && !sheet && <CornerDownLeft size={13} strokeWidth={1.75} aria-hidden className="shrink-0 text-violet-600 dark:text-violet-300" />}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>

      {entries.length === 0 && (
        loading ? (
          <p role="status" className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-slate-600 dark:text-slate-400"><Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />{t('Recherche…')}</p>
        ) : error ? (
          <div role="alert" className="px-6 py-8 text-center">
            <span aria-hidden className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300"><TriangleAlert size={18} strokeWidth={1.75} /></span>
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{t('La recherche n’a pas pu aboutir')}</p>
            <p className="mx-auto mt-1 max-w-[300px] text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Vérifiez votre connexion puis réessayez.')}</p>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onRetry} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3.5 text-[13px] font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><RotateCcw size={14} strokeWidth={1.75} aria-hidden />{t('Réessayer')}</button>
          </div>
        ) : (
          <div className="px-6 py-8 text-center">
            <span aria-hidden className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"><SearchX size={18} strokeWidth={1.75} /></span>
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{typed ? t('Aucun résultat pour « {query} »', { query: query.trim() }) : t('Aucun résultat')}</p>
            <p className="mx-auto mt-1 max-w-[300px] text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Essayez un autre terme ou vérifiez l’orthographe.')}</p>
          </div>
        )
      )}

      {entries.length > 0 && (hidden > 0 || error) && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-slate-100 px-4 py-2 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
          {error && <span role="status">{t('Les clients n’ont pas pu être chargés : seules les pages sont proposées.')}</span>}
          {error && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onRetry} className="inline-flex min-h-8 items-center gap-1.5 rounded-md font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300"><RotateCcw size={12} aria-hidden />{t('Réessayer')}</button>}
          {hidden > 0 && <span>{typed
            ? t('{count, plural, one {Encore # résultat : précisez votre recherche.} other {Encore # résultats : précisez votre recherche.}}', { count: hidden })
            : t('{count, plural, one {# autre page : saisissez un mot pour la trouver.} other {# autres pages : saisissez un mot pour les trouver.}}', { count: hidden })}</span>}
        </div>
      )}
    </div>
  );
}
