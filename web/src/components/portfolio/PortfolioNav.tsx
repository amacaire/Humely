"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import type { OfferInfo } from '../../lib/portfolio-advanced';
import { useAuth } from '../../lib/auth-context';
import { withScope } from '../../lib/portfolio-scope';
import { useScope } from '../../lib/use-scope';
import { NAV_SECTIONS, isHere, sectionOf, visibleEntries, type NavSection } from '../../lib/portfolio-nav';

const tab = (current: boolean) => `-mb-px inline-flex min-h-11 items-center border-b-2 px-3.5 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${current ? 'border-violet-600 text-violet-800 dark:border-violet-400 dark:text-violet-200' : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-100'}`;
const segment = (current: boolean) => `inline-flex min-h-9 items-center rounded-lg px-3.5 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${current ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'}`;

/**
 * The console's navigation, always in view: the two sections (the portfolio, the cabinet) as a switch, and the pages of the one you are in as tabs. Where you are is said twice — the section
 * and the page — and the label of a control never changes with the page (the old "Cabinet" menu took the name of the page it was on, and hid eight tools).
 */
/** `useSearchParams` (through the scope) needs a Suspense boundary in Next: the nav carries its own, so any page can drop it in. */
export function PortfolioNav() {
  return <Suspense fallback={<div className="h-24 border-b border-slate-200 dark:border-slate-800" aria-hidden />}><PortfolioNavBar /></Suspense>;
}

function PortfolioNavBar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const { scope } = useScope();
  const isReseller = Boolean(user?.canCreateOrganizations);
  const section = sectionOf(pathname);
  // The offer page exists once the platform has published an offer (same query as the page itself: one request, shared).
  const offer = useQuery<OfferInfo>({ queryKey: ['portfolio-offer'], queryFn: () => apiFetch('/portfolio/offer'), staleTime: 60_000 });
  const offerPublished = Boolean(offer.data?.offer);
  const entries = visibleEntries(section, pathname, isReseller, offerPublished);
  const firstOf = (s: NavSection) => visibleEntries(s, '', isReseller, offerPublished)[0] ?? s.entries[0];

  return (
    <nav aria-label="Console du cabinet" className="space-y-3">
      <ul className="inline-flex max-w-full flex-wrap gap-0.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/70">
        {NAV_SECTIONS.map((s) => {
          const target = firstOf(s);
          const current = s.id === section.id;
          return <li key={s.id}><Link href={target.scoped ? withScope(target.href, scope) : target.href} aria-current={current ? 'location' : undefined} className={segment(current)}>{s.label}</Link></li>;
        })}
      </ul>
      <ul aria-label={section.label} className="flex flex-wrap items-center gap-x-1 gap-y-1 border-b border-slate-200 dark:border-slate-800">
        {entries.map((e) => {
          const current = isHere(pathname, e.href);
          return <li key={e.href}><Link href={e.scoped ? withScope(e.href, scope) : e.href} aria-current={current ? 'page' : undefined} className={tab(current)}>{e.label}</Link></li>;
        })}
      </ul>
    </nav>
  );
}
