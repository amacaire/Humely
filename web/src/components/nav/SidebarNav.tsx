"use client";

import { useEntitlements } from '../../lib/entitlements';
import { FEATURE_KEYS } from '../../lib/commercial/catalog';
import Link from 'next/link';
import { ChevronDown, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { activeHref, ADMIN_NAV_ITEMS, FOOTER_ITEMS, HOME_ITEM, visibleItems, type NavItem } from './nav-config';
import { IS_ADMIN_SURFACE } from '../../lib/app-surface';
import { useNavHint } from './nav-hint';
import { useT } from '../../lib/i18n';
import { FOOTER_TOUR_ID, leafTarget } from '../../lib/product-tour';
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
// What a first-time visitor sees: the two product areas open (that is the point of the split), the rest folded away.
const OPEN_BY_DEFAULT: NavGroup['id'][] = ['simulator', 'academy'];

function readChoices(): Record<string, boolean> {
  try {
    const raw = typeof window === 'undefined' ? null : window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch { return {}; }
}

/** `heading`: a product area that has a single page — it is written exactly like the folding area headers around it (Simulateur, Académie…). */
function BetaPill() {
  const t = useT();
  return <span title={t('Bêta : en cours de validation')} className="ml-auto shrink-0 rounded-full bg-cyan-100 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-cyan-800 dark:bg-cyan-500/15 dark:text-cyan-300">{t('Bêta')}</span>;
}

function NavLink({ item, active, onNavigate, heading = false, tourId, beta = false }: { item: NavItem; active: boolean; onNavigate?: () => void; heading?: boolean; tourId?: string; beta?: boolean }) {
  const t = useT();
  const Icon = item.icon;
  const admin = item.tone === 'admin';
  const activeClass = admin ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400' : 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300';
  const barClass = admin ? 'bg-amber-500' : 'bg-violet-600 dark:bg-violet-400';
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      data-tour={tourId}
      aria-current={active ? 'page' : undefined}
      className={`group relative flex items-center gap-3 rounded-xl px-3 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${heading ? 'min-h-9 py-1.5 text-base font-normal' : 'min-h-10 py-2 text-[13px] font-medium'} ${active ? activeClass : heading ? 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'}`}
    >
      {active && <span aria-hidden className={`absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full ${barClass}`} />}
      <Icon size={17} aria-hidden className={active ? '' : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'} />
      <span className="truncate">{t(item.label)}</span>
      {beta && <BetaPill />}
    </Link>
  );
}

/** A product the organization has not bought: visible with a lock, never a link. */
/** A product the OFFER does not include: still a link (its page explains what it is for and which offer has it), marked so nobody is surprised. */
function PlanLockedLeaf({ leaf, active, onNavigate }: { leaf: NavLeaf; active: boolean; onNavigate?: () => void }) {
  const t = useT();
  return (
    <Link
      href={leaf.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      title={t('Non inclus dans votre offre : découvrez ce qu’il apporte.')}
      className="flex min-h-8 items-center gap-2 rounded-lg px-3 py-1 text-[13px] font-medium text-slate-500 outline-none hover:bg-violet-50 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:bg-slate-800"
    >
      <Lock size={12} aria-hidden className="shrink-0" />
      <span className="truncate">{t(leaf.label)}</span>
      <span className="ml-auto rounded-full bg-violet-100 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">Pro</span>
    </Link>
  );
}

function LockedLeaf({ leaf }: { leaf: NavLeaf }) {
  const t = useT();
  return (
    <span
      aria-disabled="true"
      title={t('Module non activé pour votre organisation — contactez l\'équipe Humely.')}
      className="flex min-h-8 cursor-not-allowed items-center gap-2 rounded-lg px-3 py-1 text-[13px] font-medium text-slate-400 dark:text-slate-500"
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
      className={`relative flex min-h-8 items-center rounded-lg px-3 py-1 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${active ? 'bg-violet-50 font-semibold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' : 'font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'}`}
    >
      {/* Sits on the group's guide line, so the current page reads as a highlighted stretch of that line. */}
      {active && <span aria-hidden className="absolute -left-[9px] top-1 bottom-1 w-[3px] rounded-full bg-violet-600 dark:bg-violet-400" />}
      <span className="truncate">{t(leaf.label)}</span>
    </Link>
  );
}

/**
 * One product area: a header that folds its pages away. The group holding the current page shows it whatever was chosen before, a folded
 * group that contains the current page says so (violet icon + dot) so you never lose where you are, and the choices are remembered.
 */
function Group({ group, leaves, open, currentHref, onToggle, onNavigate, beta = false }: { group: NavGroup; leaves: VisibleLeaf[]; open: boolean; currentHref: string | null; onToggle: () => void; onNavigate?: () => void; beta?: boolean }) {
  const t = useT();
  const Icon = group.icon;
  const holdsCurrent = leaves.some((l) => l.href === currentHref);
  const panelId = `nav-group-${group.id}`;
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        data-tour={`nav-${group.id}`}
        aria-expanded={open}
        aria-controls={panelId}
        className={`group flex min-h-9 w-full items-center gap-3 rounded-xl px-3 py-1.5 text-left text-base font-normal outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${!open && holdsCurrent ? 'bg-violet-50/70 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300' : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'}`}
      >
        <Icon size={17} aria-hidden className={holdsCurrent ? 'text-violet-600 dark:text-violet-400' : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'} />
        <span className="flex-1 truncate">{t(group.label)}</span>
        {beta && <BetaPill />}
        {!open && holdsCurrent && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-violet-600 dark:bg-violet-400" />}
        <ChevronDown size={15} aria-hidden className={`shrink-0 text-slate-400 transition-transform duration-200 motion-reduce:transition-none dark:text-slate-500 ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={panelId} role="group" aria-label={t(group.label)} className={`grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`} {...(open ? {} : { inert: true })}>
        <div className="overflow-hidden">
          <ul className="ml-[22px] mt-0.5 space-y-0.5 border-l border-slate-200 pb-1 pl-2.5 dark:border-slate-700">
            {leaves.map((leaf) => <li key={leaf.href}>{leaf.locked ? <LockedLeaf leaf={leaf} /> : leaf.planLocked ? <PlanLockedLeaf leaf={leaf} active={leaf.href === currentHref} onNavigate={onNavigate} /> : <LeafLink leaf={leaf} active={leaf.href === currentHref} onNavigate={onNavigate} />}</li>)}
          </ul>
        </div>
      </div>
    </div>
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
    <nav aria-label={t('Navigation de l’administration')} className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-3 pb-3 pt-4 [scrollbar-width:thin]">
      {ADMIN_NAV_ITEMS.map((item, index) => <NavLink key={item.href} item={item} active={current === item.href} onNavigate={onNavigate} heading={index === 0} />)}
    </nav>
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
  const isOpen = (id: NavGroup['id']) => focusedGroup === id || (choices[id] ?? (OPEN_BY_DEFAULT.includes(id) || owner?.group.id === id));

  return (
    <>
      <nav aria-label={t('Navigation principale')} className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-3 pb-3 pt-4 [scrollbar-width:thin]">
        {/* Hidden without its permission (analytics.view): such a member lands on their first page instead (lib/home-path.ts). */}
        {(!HOME_ITEM.permission || can(HOME_ITEM.permission)) && <NavLink item={HOME_ITEM} active={onDashboard} onNavigate={onNavigate} heading tourId="nav-dashboard" />}
        {groups.map(({ group, leaves }) => { const beta = group.id === 'sentinel' && Boolean(entitlements?.betaModules.includes('SENTINEL')); return leaves.length === 1
          ? (leaves[0].locked
            ? <div key={group.id} className="px-3 py-1"><LockedLeaf leaf={leaves[0]} /></div>
            : leaves[0].planLocked
            ? <div key={group.id} className="px-3 py-1"><PlanLockedLeaf leaf={leaves[0]} active={currentLeafHref === leaves[0].href} onNavigate={onNavigate} /></div>
            : <NavLink key={group.id} heading item={{ label: group.label, href: leaves[0].href, icon: group.icon }} active={currentLeafHref === leaves[0].href} onNavigate={onNavigate} tourId={`nav-${group.id}`} beta={beta} />)
          : <Group key={group.id} group={group} leaves={leaves} open={isOpen(group.id)} currentHref={currentLeafHref} onToggle={() => setChoices({ ...choices, [group.id]: !isOpen(group.id) })} onNavigate={onNavigate} beta={beta} />; })}
      </nav>
      <nav aria-label={t('Configuration et aide')} className="shrink-0 space-y-0.5 border-t border-slate-100 px-3 py-3 dark:border-slate-800">
        {footer.map((item) => <NavLink key={item.href} item={item} active={currentFooter === item.href} onNavigate={onNavigate} tourId={FOOTER_TOUR_ID[item.href]} />)}
      </nav>
    </>
  );
}
