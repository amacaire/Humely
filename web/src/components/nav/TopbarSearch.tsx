"use client";

import { useRouter } from 'next/navigation';
import { Building2, CornerDownLeft, FileText, Search, Star, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useEnterOrganization } from '../../lib/use-enter-organization';
import { isPaletteShortcut, moveActive, paletteEntries, type PaletteEntry, type QuickResponse } from '../../lib/portfolio-tools';
import { OrgAvatar } from '../OrgAvatar';
import { ACCOUNT_NAV, visibleConfigurationGroups } from '../settings/settings-nav';
import { visibleGroups } from './nav-groups';

const HOME_PAGES = [
  { label: 'Mes organisations', href: '/organizations', keywords: 'clients portefeuille' },
  { label: 'Équipe du cabinet', href: '/organizations/team', keywords: 'collaborateurs matrice accès' },
  { label: 'Abonnements et renouvellements', href: '/organizations/subscriptions', keywords: 'facturation essai paiement' },
  { label: 'Rapport consolidé', href: '/organizations/report', keywords: 'export csv pdf portefeuille' },
  { label: 'Bibliothèque du cabinet', href: '/organizations/library', keywords: 'pousser contenu scénarios modèles' },
  { label: 'Marque du cabinet', href: '/organizations/brand', keywords: 'logo expéditeur marque blanche' },
  { label: 'Intégrations (API et webhooks)', href: '/organizations/integrations', keywords: 'clé api webhook psa crm' },
  { label: 'Offre partenaire et facture consolidée', href: '/organizations/offer', keywords: 'tarif remise volume revendeur' },
  { label: 'Facturation de gros (revendeur)', href: '/organizations/billing', keywords: 'wholesale prix de gros marge clôture relevé revendeur' },
  { label: 'Alertes et résumé quotidien', href: '/organizations/alerts', keywords: 'seuil notification' },
  { label: 'Mon activité sur les clients', href: '/organizations/activity', keywords: 'journal historique actions' },
  { label: 'Analyse et comparaison du portefeuille', href: '/organizations/insights', keywords: 'assistant benchmark dégradent' },
  { label: 'Distribution', href: '/organizations/distribution', keywords: 'distributeur revendeur lien' },
];

const isDesktop = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches;

/**
 * The search field of the top bar: type to find a page, a feature or a client — right where you are, no dialog. With nothing typed it offers the clients the
 * person pinned, then the ones they entered most recently, then the pages; typing searches the clients by name (on the server) and filters the pages (the
 * product's, the configuration's the person may open, their account's). Entering a client is the usual explicit switch (the session is re-issued by the API);
 * a page is a plain navigation. Built as a combobox: the input keeps the focus, the arrows move the highlighted option, Enter takes it, Escape closes.
 * Ctrl+K (⌘K) still jumps into the field, without being advertised. On a narrow screen the field is a button that unfolds over the whole bar.
 */
export function TopbarSearch() {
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
  const listId = useId();

  useEffect(() => { const id = setTimeout(() => setDebounced(query), 150); return () => clearTimeout(id); }, [query]);

  // The shortcut: into the field (or, on a narrow screen, unfold it).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isPaletteShortcut(e)) return;
      e.preventDefault();
      if (isDesktop()) { inputRef.current?.focus(); setOpen(true); } else setCompact(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { if (compact) { inputRef.current?.focus(); } }, [compact]);
  // A click anywhere else closes the results.
  useEffect(() => {
    if (!open && !compact) return;
    const onDown = (e: PointerEvent) => { if (!rootRef.current?.contains(e.target as Node)) { setOpen(false); setCompact(false); } };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open, compact]);

  const quickQuery = useQuery<QuickResponse>({
    queryKey: ['portfolio-quick', debounced],
    enabled: open,
    placeholderData: keepPreviousData,
    queryFn: () => apiFetch(`/portfolio/quick${debounced.trim() ? `?search=${encodeURIComponent(debounced.trim())}` : ''}`),
  });
  // A single-organisation account has no client to jump to: only the pages.
  const quick = (quickQuery.data?.total ?? 0) >= 2 ? quickQuery.data : undefined;

  const pages = useMemo(() => {
    const product = visibleGroups(hasPermission).flatMap((v) => v.leaves.filter((l) => !l.locked).map((l) => ({ label: `${v.group.label} · ${l.label}`, href: l.href, keywords: v.group.label })));
    const configuration = visibleConfigurationGroups(hasPermission).flatMap((g) => g.items.map((i) => ({ label: `Configuration · ${i.label}`, href: i.href, keywords: `${g.label} paramètres réglages` })));
    const account = ACCOUNT_NAV.map((i) => ({ label: `Mon compte · ${i.label}`, href: i.href, keywords: 'profil paramètres' }));
    return [...(quick || user?.canCreateOrganizations ? HOME_PAGES : HOME_PAGES.slice(0, 1)), ...product, ...configuration, ...account];
  }, [hasPermission, quick, user?.canCreateOrganizations]);

  const entries = useMemo(() => paletteEntries(query, quick, pages).slice(0, 14), [query, quick, pages]);
  // The highlighted entry goes back to the first whenever the list changes (derived from what the list is, not reset by an effect).
  const listKey = entries.map((e) => e.key).join('|');
  const active = activeState.key === listKey ? Math.min(activeState.index, Math.max(0, entries.length - 1)) : 0;
  const setActive = (update: (index: number) => number) => setActiveState({ key: listKey, index: update(active) });
  const showPanel = open && (entries.length > 0 || query.trim().length > 0);

  function close() { setOpen(false); setCompact(false); }
  function choose(entry: PaletteEntry | undefined) {
    if (!entry) return;
    close();
    setQuery('');
    inputRef.current?.blur();
    if (entry.kind === 'page') router.push(entry.href);
    else void enter(entry.client, 'home');
  }

  const activeId = showPanel && entries[active] ? `${listId}-${active}` : undefined;
  return (
    <>
      {!compact && (
        <button type="button" onClick={() => setCompact(true)} aria-label="Rechercher" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 md:hidden dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"><Search size={16} aria-hidden /></button>
      )}
      <div
        ref={rootRef}
        onBlur={(e) => { if (!rootRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false); }}
        className={compact ? 'absolute inset-0 z-40 flex items-center gap-2 bg-white px-4 dark:bg-slate-900' : 'hidden w-full max-w-2xl min-w-0 md:block'}
      >
        <div className="relative min-w-0 flex-1">
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            ref={inputRef} type="text" value={query}
            onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            role="combobox" aria-expanded={showPanel} aria-controls={listId} aria-activedescendant={activeId} aria-autocomplete="list" aria-haspopup="listbox"
            aria-label="Rechercher une page, une fonctionnalité ou un client" aria-keyshortcuts="Control+K Meta+K"
            placeholder="Rechercher une page, une fonctionnalité, un client…" autoComplete="off" spellCheck={false}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => moveActive(i, 1, entries.length)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => moveActive(i, -1, entries.length)); }
              else if (e.key === 'Enter') { if (showPanel) { e.preventDefault(); choose(entries[active]); } }
              else if (e.key === 'Escape') { e.preventDefault(); if (open && query) setQuery(''); else { close(); inputRef.current?.blur(); } }
            }}
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-9 text-sm text-slate-900 outline-none placeholder:text-slate-500 hover:bg-white focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:hover:bg-slate-800 dark:focus:border-violet-500 dark:focus:bg-slate-800"
          />
          {query && (
            <button type="button" aria-label="Effacer la recherche" onMouseDown={(e) => e.preventDefault()} onClick={() => { setQuery(''); inputRef.current?.focus(); }} className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-slate-200/70 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:bg-slate-700"><X size={14} aria-hidden /></button>
          )}
          {showPanel && (
            <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
              {/* mouse-down must not take the focus off the field: the click then lands on the option */}
              <ul id={listId} role="listbox" aria-label="Résultats" onMouseDown={(e) => e.preventDefault()} className="max-h-[60vh] overflow-y-auto p-1.5">
                {entries.length === 0 && <li role="presentation" className="px-3 py-6 text-center text-sm text-slate-600 dark:text-slate-400">{quickQuery.isFetching ? 'Recherche…' : 'Aucun résultat.'}</li>}
                {entries.map((e, i) => (
                  <li key={e.key} id={`${listId}-${i}`} role="option" aria-selected={i === active} onMouseMove={() => setActive(() => i)} onClick={() => choose(e)} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm ${i === active ? 'bg-violet-50 text-violet-900 dark:bg-violet-500/15 dark:text-violet-100' : 'text-slate-800 dark:text-slate-200'}`}>
                    {e.kind === 'client'
                      ? <OrgAvatar id={e.client.id} name={e.client.name} size="sm" logoUrl={e.client.logoUrl} />
                      : <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"><FileText size={14} /></span>}
                    <span className="min-w-0 flex-1 truncate font-medium">{e.label}{busyId === (e.kind === 'client' ? e.client.id : '') && ' …'}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      {e.kind === 'client' && e.client.favorite ? <Star size={11} aria-hidden className="fill-amber-400 text-amber-500" /> : e.kind === 'client' ? <Building2 size={11} aria-hidden /> : null}{e.hint}
                    </span>
                    {i === active && <CornerDownLeft size={12} aria-hidden className="shrink-0 text-violet-500" />}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {compact && <button type="button" onClick={close} className="shrink-0 rounded-lg px-2 py-2 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800">Fermer</button>}
      </div>
    </>
  );
}
