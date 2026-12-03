"use client";

import { useRouter } from 'next/navigation';
import { Building2, Loader2, Search, SlidersHorizontal, UserRound, X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useEnterOrganization } from '../../lib/use-enter-organization';
import { isPaletteShortcut, moveActive, paletteEntries, type PaletteEntry, type PaletteSource, type QuickResponse } from '../../lib/portfolio-tools';
import { ACCOUNT_NAV, visibleConfigurationGroups } from '../settings/settings-nav';
import { visibleGroups } from './nav-groups';
import { tx, useT } from '../../lib/i18n';
import { POPOVER, TOOL_BUTTON, TOOL_ICON } from './topbar-styles';
import { SearchResults } from './search/SearchResults';
import { useVisualViewport } from './search/use-visual-viewport';

const HOME_PAGES = [
  { label: tx('Mes organisations'), href: '/organizations', keywords: tx('clients portefeuille abonnements essai paiement') },
  { label: tx('Équipe du cabinet'), href: '/organizations/team', keywords: tx('collaborateurs accès départ') },
  { label: tx('Bibliothèque du cabinet'), href: '/organizations/library', keywords: tx('pousser contenu scénarios modèles') },
  { label: tx('Rapport consolidé'), href: '/organizations/report', keywords: tx('export csv pdf portefeuille risque') },
  { label: tx('Alertes et résumé quotidien'), href: '/organizations/alerts', keywords: tx('seuil notification') },
  { label: tx('Marque du cabinet'), href: '/organizations/brand', keywords: tx('logo expéditeur marque blanche') },
  { label: tx('Intégrations (API et webhooks)'), href: '/organizations/integrations', keywords: tx('clé api webhook psa crm') },
];

// "⌘K" on a Mac, "Ctrl K" elsewhere — read on the client only (the server renders the plain form, then the browser corrects it, without a mismatch).
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const useShortcutLabel = () => useSyncExternalStore(() => () => {}, () => (isMac() ? '⌘K' : 'Ctrl K'), () => 'Ctrl K');

const isDesktop = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches;

const WIDE = '(min-width: 1280px)';
/** The full sentence of the placeholder needs room; below that a shorter one, so it is never cut off mid-word. */
const useWide = () => useSyncExternalStore((notify) => { const m = window.matchMedia(WIDE); m.addEventListener('change', notify); return () => m.removeEventListener('change', notify); }, () => window.matchMedia(WIDE).matches, () => true);

const LIMIT = 14;
/** With nothing typed the pages are a glimpse (the way the menus start), not the whole index: typing is how the rest is found. */
const PREVIEW_PAGES = 6;

/**
 * The search of the top bar: type to find a page, a setting or a client — right where you are. With nothing typed it offers the clients the person pinned,
 * then the ones they entered most recently, then the pages; typing searches the clients by name (on the server) and the pages the person may open (the
 * product's, the configuration's, their account's) on every word typed, the best answers first. Entering a client is the usual explicit switch (the session
 * is re-issued by the API); a page is a plain navigation. Built as a combobox: the input keeps the focus, the arrows move the highlighted option (which
 * scrolls into view), Enter takes it, Escape clears then closes. Ctrl+K (⌘K) jumps into the field, announced inside it. Under 768 px the field is a button
 * that opens a full-screen sheet sized to what the on-screen keyboard leaves visible.
 */
export function TopbarSearch() {
  const t = useT();
  const router = useRouter();
  const { user, hasPermission } = useAuth();
  const { enter, busyId } = useEnterOrganization();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [activeState, setActiveState] = useState({ key: '', index: 0 });
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasCompact = useRef(false);
  const keyboardNav = useRef(false);
  const listId = useId();
  const shortcut = useShortcutLabel();
  const wide = useWide();
  const viewport = useVisualViewport();

  useEffect(() => { const id = setTimeout(() => setDebounced(query), 150); return () => clearTimeout(id); }, [query]);

  // The shortcut: into the field (selecting what was there, so typing replaces it) or, on a narrow screen, open the sheet. Not inside a rich-text editor,
  // where Ctrl+K is the editor's own "insert a link".
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isPaletteShortcut(e)) return;
      if ((e.target as HTMLElement | null)?.closest?.('[contenteditable="true"]')) return;
      e.preventDefault();
      if (isDesktop()) { inputRef.current?.focus(); inputRef.current?.select(); setOpen(true); } else setCompact(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { if (compact) inputRef.current?.focus(); }, [compact]);
  // The sheet holds the page still while it is open, and gives the focus back to the button that opened it.
  useEffect(() => {
    if (compact) {
      wasCompact.current = true;
      const overflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = overflow; };
    }
    if (wasCompact.current) { wasCompact.current = false; triggerRef.current?.focus(); }
  }, [compact]);
  // A click anywhere else closes the results.
  useEffect(() => {
    if (!open && !compact) return;
    const onDown = (e: PointerEvent) => {
      const inside = (n: Node) => rootRef.current?.contains(n) || sheetRef.current?.contains(n);
      if (!inside(e.target as Node)) { setOpen(false); setCompact(false); }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open, compact]);

  const quickQuery = useQuery<QuickResponse>({
    queryKey: ['portfolio-quick', debounced],
    enabled: open || compact,
    placeholderData: keepPreviousData,
    // A failure is said within a second or two, not after the default series of retries: the pages are there meanwhile.
    retry: 1,
    retryDelay: 400,
    queryFn: () => apiFetch(`/portfolio/quick${debounced.trim() ? `?search=${encodeURIComponent(debounced.trim())}` : ''}`),
  });
  // A single-organisation account has no client to jump to: only the pages.
  const quick = (quickQuery.data?.total ?? 0) >= 2 ? quickQuery.data : undefined;

  const pages = useMemo<PaletteSource[]>(() => {
    // A page is found by its words in either language: the displayed label is the interface language's, the keywords carry both.
    const both = (fr: string) => `${fr} ${t(fr)}`;
    const areaOf = (area: string, label: string) => (t(area) === t(label) ? undefined : t(area));
    // The console is for a cabinet or for someone in two organisations or more (lib/portfolio-nav.ts): nobody else is offered its pages.
    const home = (quick || user?.canCreateOrganizations ? HOME_PAGES : []).map((p): PaletteSource => ({ label: t(p.label), href: p.href, keywords: both(p.keywords), section: 'pages' }));
    const product = visibleGroups(hasPermission).flatMap((v) => v.leaves.filter((l) => !l.locked).map((l): PaletteSource => ({ label: t(l.label), area: areaOf(v.group.label, l.label), href: l.href, keywords: both(v.group.label), section: 'pages' })));
    const configuration = visibleConfigurationGroups(hasPermission).flatMap((g) => g.items.map((i): PaletteSource => ({ label: t(i.label), area: areaOf(g.label, i.label), href: i.href, keywords: `${both(tx('Configuration'))} ${both(g.label)} ${both(tx('paramètres réglages'))}`, section: 'configuration' })));
    const account = ACCOUNT_NAV.map((i): PaletteSource => ({ label: t(i.label), href: i.href, keywords: `${both(tx('Mon compte'))} ${both(tx('profil paramètres'))}`, section: 'account' }));
    return [...home, ...product, ...configuration, ...account];
  }, [hasPermission, quick, user?.canCreateOrganizations, t]);

  // The icon of a page is the one of the area it belongs to in the sidebar, so a result looks like the place it leads to.
  const icons = useMemo(() => {
    const map = new Map<string, LucideIcon>();
    for (const v of visibleGroups(hasPermission)) for (const l of v.leaves) map.set(l.href, v.group.icon);
    for (const h of HOME_PAGES) map.set(h.href, Building2);
    for (const g of visibleConfigurationGroups(hasPermission)) for (const i of g.items) map.set(i.href, SlidersHorizontal);
    for (const i of ACCOUNT_NAV) map.set(i.href, UserRound);
    return map;
  }, [hasPermission]);

  const typed = query.trim().length > 0;
  // While the answer for the words just typed is on its way, the clients shown are those of the PREVIOUS words: not offered as if they matched.
  const staleClients = quickQuery.isPlaceholderData && typed;
  const everything = useMemo(() => paletteEntries(query, quick && staleClients ? { ...quick, results: [] } : quick, pages), [query, quick, staleClients, pages]);
  const entries = useMemo(() => {
    if (typed) return everything.slice(0, LIMIT);
    let pagesSeen = 0;
    return everything.filter((e) => e.kind === 'client' || (pagesSeen += 1) <= PREVIEW_PAGES);
  }, [everything, typed]);
  const hidden = everything.length - entries.length;
  // The highlighted entry goes back to the first whenever the list changes (derived from what the list is, not reset by an effect).
  const listKey = entries.map((e) => e.key).join('|');
  const active = activeState.key === listKey ? Math.min(activeState.index, Math.max(0, entries.length - 1)) : 0;
  const setActive = (update: (index: number) => number) => setActiveState({ key: listKey, index: update(active) });
  const loading = quickQuery.isFetching;
  const failed = quickQuery.isError;
  const showPanel = (open || compact) && (entries.length > 0 || typed || failed);
  const activeId = showPanel && entries[active] ? `${listId}-${active}` : undefined;

  // Walking with the arrows keeps the highlighted row in view (the mouse does not scroll the list under itself); a new list starts at its top.
  useEffect(() => {
    if (!keyboardNav.current || !activeId) return;
    keyboardNav.current = false;
    document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);
  useEffect(() => { document.getElementById(listId)?.scrollTo({ top: 0 }); }, [listKey, listId]);

  function close() { setOpen(false); setCompact(false); }
  function choose(entry: PaletteEntry | undefined) {
    if (!entry) return;
    close();
    setQuery('');
    inputRef.current?.blur();
    if (entry.kind === 'page') router.push(entry.href);
    else void enter(entry.client, 'home');
  }

  const fetching = loading && typed;
  const field = (
    <div className="group/search relative min-w-0 flex-1">
      <Search size={17} strokeWidth={1.75} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 transition-colors group-focus-within/search:text-violet-600 motion-reduce:transition-none dark:text-slate-500 dark:group-focus-within/search:text-violet-400" />
      <input
        ref={inputRef} type="text" value={query} enterKeyHint="search"
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        role="combobox" aria-expanded={showPanel} aria-controls={showPanel ? listId : undefined} aria-activedescendant={activeId} aria-autocomplete="list" aria-haspopup="listbox"
        aria-label={t('Rechercher une page, une fonctionnalité ou un client')} aria-keyshortcuts="Control+K Meta+K"
        placeholder={wide && !compact ? t('Rechercher une page, une fonctionnalité, un client…') : t('Rechercher une page, un client…')} autoComplete="off" spellCheck={false}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); keyboardNav.current = true; setOpen(true); setActive((i) => moveActive(i, 1, entries.length)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); keyboardNav.current = true; setActive((i) => moveActive(i, -1, entries.length)); }
          else if (e.key === 'Enter') { if (showPanel && entries.length > 0) { e.preventDefault(); choose(entries[active]); } }
          else if (e.key === 'Escape') { e.preventDefault(); if (query) setQuery(''); else { close(); inputRef.current?.blur(); } }
        }}
        className="h-10 w-full rounded-lg border-0 bg-slate-50 pl-10 pr-10 text-base text-slate-900 outline-none ring-1 ring-inset ring-slate-200/80 transition-[background-color,box-shadow] duration-150 placeholder:text-slate-500 hover:bg-slate-100/70 hover:ring-slate-300 focus:bg-white focus:ring-2 focus:ring-violet-400 motion-reduce:transition-none sm:text-sm md:pr-16 dark:bg-slate-800/60 dark:text-slate-100 dark:ring-slate-700 dark:placeholder:text-slate-400 dark:hover:bg-slate-800 dark:hover:ring-slate-600 dark:focus:bg-slate-900 dark:focus:ring-violet-400"
      />
      {/* On the right of the field: what is loading, what clears, or — when it is empty — the shortcut that jumps into it. */}
      {fetching ? <Loader2 size={15} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 motion-safe:animate-spin" />
        : query ? <button type="button" aria-label={t('Effacer la recherche')} onMouseDown={(e) => e.preventDefault()} onClick={() => { setQuery(''); inputRef.current?.focus(); }} className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 outline-none hover:bg-slate-200/70 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:bg-slate-700"><X size={15} strokeWidth={1.75} aria-hidden /></button>
          : <kbd aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-slate-200 bg-white px-1.5 font-sans text-[11px] font-medium leading-5 text-slate-500 md:block [@media(hover:none)]:hidden dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400">{shortcut}</kbd>}
    </div>
  );

  const results = (sheet: boolean) => (
    <SearchResults listId={listId} entries={entries} active={active} onActive={(i) => setActive(() => i)} onChoose={choose} query={query} icons={icons} busyId={busyId} loading={loading} error={failed} onRetry={() => void quickQuery.refetch()} hidden={hidden} sheet={sheet} />
  );

  return (
    <>
      {!compact && (
        <button ref={triggerRef} type="button" onClick={() => setCompact(true)} aria-label={t('Rechercher')} aria-haspopup="dialog" className={`${TOOL_BUTTON} md:hidden`}><Search {...TOOL_ICON} aria-hidden /></button>
      )}
      {/* Said to screen readers whenever the list changes: how many answers there are. */}
      <p role="status" aria-live="polite" className="sr-only">{showPanel && !loading ? (entries.length > 0 ? t('{count, plural, one {# résultat} other {# résultats}}', { count: entries.length }) : t('Aucun résultat')) : ''}</p>

      {!compact && (
        <div
          ref={rootRef} role="search" aria-label={t('Recherche globale')}
          onBlur={(e) => { if (!rootRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false); }}
          className="hidden min-w-0 max-w-[560px] flex-1 md:block"
        >
          {field}
          {showPanel && (
            <div className="relative">
              <div className={`${POPOVER} absolute left-0 right-0 top-2 z-50 origin-top-left overflow-hidden motion-safe:animate-[lx-panel-in_140ms_ease-out_both]`}>
                {results(false)}
                {entries.length > 0 && <p aria-hidden className="hidden items-center gap-4 border-t border-slate-100 px-4 py-2 text-[11px] text-slate-500 md:flex [@media(hover:none)]:hidden dark:border-slate-800 dark:text-slate-400"><span><kbd className="font-sans">↑ ↓</kbd> {t('pour naviguer')}</span><span><kbd className="font-sans">↵</kbd> {t('pour ouvrir')}</span><span><kbd className="font-sans">Échap</kbd> {t('pour fermer')}</span></p>}
              </div>
            </div>
          )}
        </div>
      )}

      {compact && createPortal(
        <div
          ref={sheetRef} role="dialog" aria-modal="true" aria-label={t('Recherche globale')}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } }}
          style={viewport ? { top: viewport.top, height: viewport.height } : undefined}
          className={`fixed inset-x-0 z-[70] flex flex-col bg-white dark:bg-slate-900 ${viewport ? '' : 'inset-y-0'}`}
        >
          <div className="flex h-16 shrink-0 items-center gap-2 border-b border-slate-200/70 px-4 dark:border-slate-800">
            {field}
            <button type="button" onClick={close} className="shrink-0 rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800">{t('Fermer')}</button>
          </div>
          {results(true)}
        </div>,
        document.body,
      )}
    </>
  );
}
