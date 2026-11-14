"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { Suspense, useEffect, useRef, useState } from 'react';
import { withScope } from '../../lib/portfolio-scope';
import { useScope } from '../../lib/use-scope';

/** The five areas of the portfolio: they share the same scope, carried in their links. */
const AREAS: Array<{ href: string; label: string }> = [
  { href: '/organizations', label: 'Clients' },
  { href: '/organizations/team', label: 'Équipe' },
  { href: '/organizations/subscriptions', label: 'Abonnements' },
  { href: '/organizations/report', label: 'Rapport' },
  { href: '/organizations/library', label: 'Bibliothèque' },
];
/** The cabinet's own tools: about the cabinet or one account, not about a scope of clients — so they carry none. */
const CABINET: Array<{ href: string; label: string }> = [
  { href: '/organizations/brand', label: 'Marque' },
  { href: '/organizations/integrations', label: 'Intégrations' },
  { href: '/organizations/offer', label: 'Offre partenaire' },
  { href: '/organizations/billing', label: 'Facturation de gros' },
  { href: '/organizations/alerts', label: 'Alertes' },
  { href: '/organizations/activity', label: 'Mon activité' },
  { href: '/organizations/insights', label: 'Analyse' },
  { href: '/organizations/distribution', label: 'Distribution' },
];

const tab = (current: boolean) => `-mb-px inline-flex min-h-10 items-center border-b-2 px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${current ? 'border-violet-600 text-violet-800 dark:border-violet-400 dark:text-violet-200' : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-100'}`;

/**
 * The portfolio's navigation: its five areas as tabs (carrying the scope), and the cabinet's own tools behind one menu — twelve tabs in a row were a wall, and
 * the cabinet's tools are not "more clients" but another kind of page.
 */
/** `useSearchParams` (through the scope) needs a Suspense boundary in Next: the nav carries its own, so any page can drop it in. */
export function PortfolioNav() {
  return <Suspense fallback={<div className="h-10 border-b border-slate-200 dark:border-slate-800" aria-hidden />}><PortfolioNavTabs /></Suspense>;
}

function PortfolioNavTabs() {
  const pathname = usePathname();
  const { scope } = useScope();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const activeCabinet = CABINET.find((c) => pathname.startsWith(c.href));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (menu.current && !menu.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <nav aria-label="Outils du portefeuille" className="flex flex-wrap items-center gap-x-1 gap-y-1 border-b border-slate-200 dark:border-slate-800">
      {AREAS.map((a) => {
        const current = a.href === '/organizations' ? pathname === '/organizations' : pathname.startsWith(a.href);
        return <Link key={a.href} href={withScope(a.href, scope)} aria-current={current ? 'page' : undefined} className={tab(current)}>{a.label}</Link>;
      })}
      <div ref={menu} className="relative ml-auto">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} className={`${tab(Boolean(activeCabinet))} gap-1`}>
          {activeCabinet ? activeCabinet.label : 'Cabinet'}<ChevronDown size={13} aria-hidden className={open ? 'rotate-180' : ''} />
        </button>
        {open && (
          <ul role="menu" aria-label="Outils du cabinet" className="absolute right-0 top-full z-30 mt-1 w-52 rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
            {CABINET.map((c) => (
              <li key={c.href} role="none">
                <Link role="menuitem" href={c.href} onClick={() => setOpen(false)} aria-current={pathname.startsWith(c.href) ? 'page' : undefined} className={`flex min-h-10 items-center rounded-lg px-3 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${pathname.startsWith(c.href) ? 'bg-violet-50 text-violet-800 dark:bg-violet-500/15 dark:text-violet-200' : 'text-slate-800 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'}`}>{c.label}</Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </nav>
  );
}
