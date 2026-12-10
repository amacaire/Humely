"use client";

import { useEntitlements } from '../../lib/entitlements';
import { FEATURE_KEYS } from '../../lib/commercial/catalog';
import Link from 'next/link';
import { ChevronDown, Lock } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { activeHref, ADMIN_NAV_ITEMS, FOOTER_ITEMS, HOME_ITEM, visibleItems, type NavItem } from './nav-config';
import { IS_ADMIN_SURFACE } from '../../lib/app-surface';
import { useNavHint } from './nav-hint';
import { useT } from '../../lib/i18n';
import { FOOTER_TARGET, FOOTER_TOUR_ID, groupTarget, leafTarget } from '../../lib/product-tour';
import { useProductTour } from '../tour/ProductTour';
import { activeLeaf, leafByHref, visibleGroups, type NavGroup, type NavLeaf, type ProductModule, type VisibleLeaf } from './nav-groups';

type Props = {
  pathname: string | null;
  can: (permission: string) => boolean;
  isPlatformAdmin: boolean;
  /** Called when a link is followed (closes the mobile drawer). */
  onNavigate?: () => void;
};

const STORAGE_KEY = 'humely:nav-groups';


function readChoices(): Record<string, boolean> {
  try {
    const raw = typeof window === 'undefined' ? null : window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch { return {}; }
}

/**
 * The sidebar's visual language, in one place. Rows are 40 px (44 on a phone: a finger), pages under an area 34 px; icons 18 px with a 1.75
 * stroke, a 12 px gap to the label; at rest a cool grey on no background, on hover a barely tinted background and a firmer text, the current
 * page a tinted background, a heavier label, a violet icon and a marker (never colour alone). Violet appears on the current page and nowhere else.
 */
const ROW = 'group relative flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none max-lg:min-h-11';
const ICON = 'shrink-0 transition-colors duration-150 motion-reduce:transition-none';
const REST_ICON = 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300';
const REST_TEXT = 'font-medium text-slate-700 hover:bg-slate-100/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-slate-50';
const ACTIVE_ROW = 'bg-violet-50 font-semibold text-violet-700 dark:bg-violet-500/15 dark:text-violet-200';
const ACTIVE_ICON = 'text-violet-600 dark:text-violet-300';

/** Beta, said quietly: a thin outlined tag right after the name, never a coloured block. */
function BetaPill() {
  const t = useT();
  return <span title={t('Bêta : en cours de validation')} className="shrink-0 rounded-md px-1.5 text-[10px] font-semibold uppercase leading-4 tracking-wide text-cyan-700 ring-1 ring-inset ring-cyan-600/30 dark:text-cyan-300 dark:ring-cyan-400/30">{t('Bêta')}</span>;
}

function NavLink({ item, active, onNavigate, tourId, beta = false, quiet = false }: { item: NavItem; active: boolean; onNavigate?: () => void; tourId?: string; beta?: boolean; /** Pinned entries (Configuration, Aide) and the admin console: one notch softer than the areas. */ quiet?: boolean }) {
  const t = useT();
  const Icon = item.icon;
  const admin = item.tone === 'admin';
  const activeClass = admin ? 'bg-amber-50 font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-300' : ACTIVE_ROW;
  const barClass = admin ? 'bg-amber-500' : 'bg-violet-600 dark:bg-violet-400';
  const rest = quiet ? REST_TEXT.replace('text-slate-700', 'text-slate-600') : REST_TEXT;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      data-tour={tourId}
      aria-current={active ? 'page' : undefined}
      className={`${ROW} ${active ? activeClass : rest}`}
    >
      {/* A thin tab on the sidebar's own edge: the page you are on, readable without colour. */}
      {active && <span aria-hidden className={`absolute -left-3 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full ${barClass}`} />}
      <Icon size={18} strokeWidth={1.75} aria-hidden className={`${ICON} ${active ? (admin ? 'text-amber-600 dark:text-amber-400' : ACTIVE_ICON) : REST_ICON}`} />
      <span className="truncate">{t(item.label)}</span>
      {beta && <BetaPill />}
    </Link>
  );
}

/** Page rows under an area: text only (the icon belongs to the area), on the area's guide line. */
const LEAF = 'relative flex min-h-[34px] items-center gap-2 rounded-lg px-3 py-1 text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none max-lg:min-h-10';

/** A product the OFFER does not include: still a link (its page explains what it is for and which offer has it), marked so nobody is surprised. */
function PlanLockedLeaf({ leaf, active, onNavigate }: { leaf: NavLeaf; active: boolean; onNavigate?: () => void }) {
  const t = useT();
  return (
    <Link
      href={leaf.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      title={t('Non inclus dans votre offre : découvrez ce qu’il apporte.')}
      className={`${LEAF} font-normal text-slate-600 hover:bg-violet-50 hover:text-violet-700 dark:text-slate-400 dark:hover:bg-slate-800`}
    >
      {active && <span aria-hidden className="absolute -left-[10px] bottom-1.5 top-1.5 w-[3px] rounded-full bg-violet-600 dark:bg-violet-400" />}
      <Lock size={12} aria-hidden className="shrink-0" />
      <span className="truncate">{t(leaf.label)}</span>
      <span className="ml-auto rounded-md px-1.5 text-[10px] font-semibold uppercase leading-4 tracking-wide text-violet-700 ring-1 ring-inset ring-violet-600/25 dark:text-violet-300 dark:ring-violet-400/30">Pro</span>
    </Link>
  );
}

/** A product the organization has not bought: visible with a lock, never a link. */
function LockedLeaf({ leaf }: { leaf: NavLeaf }) {
  const t = useT();
  return (
    <span
      aria-disabled="true"
      title={t('Module non activé pour votre organisation — contactez l\'équipe Humely.')}
      className={`${LEAF} cursor-not-allowed font-normal text-slate-500 dark:text-slate-500`}
    >
      <Lock size={12} aria-hidden className="shrink-0" />
      <span className="truncate">{t(leaf.label)}</span>
    </span>
  );
}

function LeafLink({ leaf, active, onNavigate }: { leaf: NavLeaf; active: boolean; onNavigate?: () => void }) {
  const t = useT();
  return (
    <Link
      href={leaf.href}
      onClick={onNavigate}
      data-tour={leafTarget(leaf.href)}
      aria-current={active ? 'page' : undefined}
      className={`${LEAF} ${active ? 'bg-violet-50 font-semibold text-violet-700 dark:bg-violet-500/15 dark:text-violet-200' : 'font-normal text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'}`}
    >
      {/* Sits on the area's guide line, so the current page reads as a highlighted stretch of that line. */}
      {active && <span aria-hidden className="absolute -left-[10px] bottom-1.5 top-1.5 w-[3px] rounded-full bg-violet-600 dark:bg-violet-400" />}
      <span className="truncate">{t(leaf.label)}</span>
    </Link>
  );
}

/**
 * One product area: a header that folds its pages away. The area holding the current page shows it whatever was chosen before, a folded
 * area that contains the current page says so (violet icon + dot) so you never lose where you are, and the choices are remembered.
 */
function Group({ group, leaves, open, currentHref, onToggle, onNavigate, beta = false }: { group: NavGroup; leaves: VisibleLeaf[]; open: boolean; currentHref: string | null; onToggle: () => void; onNavigate?: () => void; beta?: boolean }) {
  const t = useT();
  const Icon = group.icon;
  const holdsCurrent = leaves.some((l) => l.href === currentHref);
  const panelId = `nav-group-${group.id}`;
  return (
    <div data-tour={groupTarget(group.id)}>
      <button
        type="button"
        onClick={onToggle}
        data-tour={`nav-${group.id}`}
        aria-expanded={open}
        aria-controls={panelId}
        className={`${ROW} w-full text-left ${!open && holdsCurrent ? 'bg-violet-50/70 font-semibold text-violet-700 dark:bg-violet-500/10 dark:text-violet-200' : REST_TEXT}`}
      >
        <Icon size={18} strokeWidth={1.75} aria-hidden className={`${ICON} ${holdsCurrent ? ACTIVE_ICON : REST_ICON}`} />
        <span className="truncate">{t(group.label)}</span>
        {beta && <BetaPill />}
        {!open && holdsCurrent && <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-600 dark:bg-violet-400" />}
        <ChevronDown size={14} strokeWidth={2} aria-hidden className={`ml-auto shrink-0 text-slate-400 transition-transform duration-200 motion-reduce:transition-none dark:text-slate-500 ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={panelId} role="group" aria-label={t(group.label)} className={`grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`} {...(open ? {} : { inert: true })}>
        {/* -mx-1/px-1: room for the focus ring of the rows, which the folding animation's overflow clip would otherwise cut. */}
        <div className="-mx-1 overflow-hidden px-1">
          {/* The guide line runs through the centre of the area's icon (12 px padding + 9 px = 21 px), the labels line up with the area's label. */}
          <ul className="ml-[21px] mt-0.5 space-y-px border-l border-slate-200 pb-1.5 pl-2 dark:border-slate-700/80">
            {leaves.map((leaf) => <li key={leaf.href}>{leaf.locked ? <LockedLeaf leaf={leaf} /> : leaf.planLocked ? <PlanLockedLeaf leaf={leaf} active={leaf.href === currentHref} onNavigate={onNavigate} /> : <LeafLink leaf={leaf} active={leaf.href === currentHref} onNavigate={onNavigate} />}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** A captioned stretch of the navigation: the caption names what is below it, and the space above separates it from what is above. */
function Zone({ id, caption, children }: { id: string; caption: string; children: ReactNode }) {
  return (
    <div role="group" aria-labelledby={id} className="mt-7 first:mt-0">
      <p id={id} className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">{caption}</p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

/**
 * The scrolling part of the sidebar: it scrolls on its own (the logo above and the organisation below stay put), and fades out at an edge that has more
 * behind it, so a cut-off row reads as "there is more" rather than as a mistake. The fades follow the real scroll position and the content's size
 * (an area folding or unfolding changes it); no fade when everything fits.
 */
function ScrollNav({ label, activeKey, children }: { label: string; /** Changes with the page: the current row is brought into view each time. */ activeKey: string | null; children: ReactNode }) {
  const nav = useRef<HTMLElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ top: false, bottom: false });
  const measure = useCallback(() => {
    const el = nav.current;
    if (!el) return;
    const top = el.scrollTop > 2;
    const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
    setEdges((previous) => (previous.top === top && previous.bottom === bottom ? previous : { top, bottom }));
  }, []);
  useEffect(() => {
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    if (nav.current) observer.observe(nav.current);
    if (inner.current) observer.observe(inner.current);
    return () => observer.disconnect();
  }, [measure]);
  // The page you are on is never left under a fade or below the fold: after each navigation (and once the area holding it has opened), the list scrolls just enough to show it.
  useEffect(() => {
    const reveal = () => {
      const el = nav.current;
      const row = el?.querySelector<HTMLElement>('[aria-current="page"]');
      if (!el || !row) return;
      const box = el.getBoundingClientRect();
      const r = row.getBoundingClientRect();
      const margin = 44; // clear of the fade
      if (r.bottom > box.bottom - margin) el.scrollTop += r.bottom - (box.bottom - margin);
      else if (r.top < box.top + margin) el.scrollTop -= box.top + margin - r.top;
    };
    const frame = requestAnimationFrame(reveal);
    const later = window.setTimeout(reveal, 260); // an area unfolding moves what is below it
    return () => { cancelAnimationFrame(frame); window.clearTimeout(later); };
  }, [activeKey]);
  const mask = edges.top || edges.bottom ? `linear-gradient(to bottom, ${edges.top ? 'transparent, black 28px' : 'black, black 0'}, ${edges.bottom ? 'black calc(100% - 36px), transparent' : 'black 100%, black'})` : undefined;
  return (
    <nav ref={nav} aria-label={label} onScroll={measure} style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-5 pt-4 [scrollbar-color:var(--color-slate-200)_transparent] [scrollbar-width:thin] dark:[scrollbar-color:var(--color-slate-700)_transparent]">
      <div ref={inner}>{children}</div>
    </nav>
  );
}

/**
 * The navigation itself, shared by the desktop sidebar and the mobile drawer: the dashboard, then the product areas (Simulateur,
 * Académie, Employés, Rapports — see nav-groups.ts) that fold open to their pages, and a small pinned footer.
 */
export function SidebarNav(props: Props) {
  return IS_ADMIN_SURFACE ? <AdminSidebarNav pathname={props.pathname} onNavigate={props.onNavigate} /> : <SaasSidebarNav {...props} />;
}

/** The admin console's sidebar: its sections only (no organisation product areas — they belong to the SaaS build). */
function AdminSidebarNav({ pathname, onNavigate }: Pick<Props, 'pathname' | 'onNavigate'>) {
  const t = useT();
  const current = activeHref(pathname, ADMIN_NAV_ITEMS.map((i) => i.href));
  return (
    <ScrollNav label={t('Navigation de l’administration')} activeKey={pathname}>
      <div className="space-y-0.5">{ADMIN_NAV_ITEMS.map((item, index) => <NavLink key={item.href} item={item} active={current === item.href} onNavigate={onNavigate} quiet={index > 0} />)}</div>
    </ScrollNav>
  );
}

function SaasSidebarNav({ pathname, can, isPlatformAdmin, onNavigate }: Props) {
  const t = useT();
  const { data: modules } = useQuery<{ locked: ProductModule[] }>({ queryKey: ['org-modules'], queryFn: () => apiFetch('/modules') });
  const { data: entitlements } = useEntitlements();
  // Modules the offer does not include, as the SERVER resolved them (plan, trial, exceptions). Unknown while loading → nothing marked.
  const planLocked = new Set<ProductModule>(entitlements && entitlements.hasAccess ? (['SIMULATOR', 'TRAINING', 'RISK', 'SENTINEL'] as ProductModule[]).filter((m) => !entitlements.modules.includes(m)) : []);
  // Features of a module the offer DOES include but only in part (Essentiel: the global risk score, not its detail): the leaves that need them are marked.
  const lockedFeatures = new Set<string>(entitlements && entitlements.hasAccess ? FEATURE_KEYS.filter((f) => !entitlements.features.includes(f)) : []);
  const groups = visibleGroups(can, new Set(modules?.locked ?? []), planLocked, lockedFeatures);
  const footer = visibleItems(FOOTER_ITEMS, can, isPlatformAdmin);
  const currentFooter = activeHref(pathname, footer.map((i) => i.href));
  const hint = useNavHint();
  const owner = (hint ? leafByHref(hint) : null) ?? activeLeaf(pathname);
  const onDashboard = pathname === HOME_ITEM.href || Boolean(pathname?.startsWith(`${HOME_ITEM.href}/`));
  const currentLeafHref = owner && groups.some((g) => g.leaves.some((l) => l.href === owner.leaf.href)) ? owner.leaf.href : null;

  // What the person chose (true = open, false = folded); nothing chosen = the default rule. Read once from storage, written on change.
  const [choices, setChoices] = useState<Record<string, boolean>>(readChoices);
  const [seenPath, setSeenPath] = useState(pathname);
  if (pathname !== seenPath) {
    // Arriving on a page of a group the person had folded unfolds it again: the current page must be visible.
    setSeenPath(pathname);
    if (owner && choices[owner.group.id] === false) setChoices({ ...choices, [owner.group.id]: true });
  }
  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(choices)); } catch { /* private mode: the choice simply is not remembered */ }
  }, [choices]);

  // The guided tour holds open the group it is explaining, without touching what the person chose (it folds back afterwards).
  const { focusedGroup } = useProductTour();
  // Nothing chosen: the area holding the current page is open — and on a page that belongs to none (the dashboard), the first product, so a first visit shows what an area looks like opened.
  const isOpen = (id: NavGroup['id']) => focusedGroup === id || (choices[id] ?? (owner ? owner.group.id === id : id === 'simulator'));

  const renderGroup = ({ group, leaves }: { group: NavGroup; leaves: VisibleLeaf[] }) => {
    const beta = group.id === 'sentinel' && Boolean(entitlements?.betaModules.includes('SENTINEL'));
    if (leaves.length !== 1) return <Group key={group.id} group={group} leaves={leaves} open={isOpen(group.id)} currentHref={currentLeafHref} onToggle={() => setChoices({ ...choices, [group.id]: !isOpen(group.id) })} onNavigate={onNavigate} beta={beta} />;
    // An area with a single page is that page, written like the areas around it.
    if (leaves[0].locked) return <div key={group.id} className="px-3 py-1"><LockedLeaf leaf={leaves[0]} /></div>;
    if (leaves[0].planLocked) return <div key={group.id} className="px-3 py-1"><PlanLockedLeaf leaf={leaves[0]} active={currentLeafHref === leaves[0].href} onNavigate={onNavigate} /></div>;
    return <NavLink key={group.id} item={{ label: group.label, href: leaves[0].href, icon: group.icon }} active={currentLeafHref === leaves[0].href} onNavigate={onNavigate} tourId={`nav-${group.id}`} beta={beta} />;
  };
  const productGroups = groups.filter((g) => g.group.zone === 'modules');
  const workspaceGroups = groups.filter((g) => g.group.zone === 'workspace');

  return (
    <>
      <ScrollNav label={t('Navigation principale')} activeKey={pathname}>
        {/* Hidden without its permission (analytics.view): such a member lands on their first page instead (lib/home-path.ts). */}
        {(!HOME_ITEM.permission || can(HOME_ITEM.permission)) && <div className="mb-7"><NavLink item={HOME_ITEM} active={onDashboard} onNavigate={onNavigate} tourId="nav-dashboard" /></div>}
        {productGroups.length > 0 && <Zone id="nav-zone-modules" caption={t('Modules')}>{productGroups.map(renderGroup)}</Zone>}
        {workspaceGroups.length > 0 && <Zone id="nav-zone-workspace" caption={t('Équipes et suivi')}>{workspaceGroups.map(renderGroup)}</Zone>}
      </ScrollNav>
      <nav aria-label={t('Configuration et aide')} data-tour={FOOTER_TARGET} className="shrink-0 space-y-0.5 border-t border-slate-100 px-3 py-3 dark:border-slate-800">
        {footer.map((item) => <NavLink key={item.href} item={item} quiet active={currentFooter === item.href} onNavigate={onNavigate} tourId={FOOTER_TOUR_ID[item.href]} />)}
      </nav>
    </>
  );
}
