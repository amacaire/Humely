'use client';

import Link from 'next/link';
import { ChevronDown, Target, GraduationCap, Activity, Users, ArrowRight } from 'lucide-react';
import { useNavDropdown } from './use-nav-dropdown';

// Four capability pillars, not a catalog of every screen: each links to its own section on
// /fonctionnalites. Icon/accent for Simulation, Sensibilisation and Risques Humains intentionally
// match ProductsNavMenu's — same capability, same visual identity across both menus. Administration
// has no dedicated product page today, hence the plain violet accent (unused elsewhere as a product color).
export const FEATURE_PILLARS = [
  { href: '/fonctionnalites#simulation', name: 'Simulations de phishing', tagline: 'Scénarios réalistes, lancés et mesurés automatiquement', icon: Target, accent: 'text-rose-600' },
  { href: '/fonctionnalites#formation', name: 'Formation & sensibilisation', tagline: 'Cours interactifs, assignés et relancés sans y penser', icon: GraduationCap, accent: 'text-sky-600' },
  { href: '/fonctionnalites#pilotage', name: 'Pilotage & mesure d’impact', tagline: 'Le risque humain suivi dans le temps, pas un rapport isolé', icon: Activity, accent: 'text-amber-600' },
  { href: '/fonctionnalites#administration', name: 'Administration', tagline: 'Collaborateurs, groupes, rôles et accès, par organisation', icon: Users, accent: 'text-violet-600' },
] as const;

/** The "Fonctionnalités" entry, sibling to "Produits": a wider mega-menu (2×2) covering the four
 * cross-cutting capability pillars, each anchored to its section on /fonctionnalites. Shares its
 * open/close and keyboard behavior with ProductsNavMenu via useNavDropdown. */
export function FeaturesNavMenu() {
  const { open, setOpen, rootRef, triggerRef, panelRef, onTriggerKeyDown, onPanelKeyDown } = useNavDropdown();

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        ref={triggerRef}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onTriggerKeyDown}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-indigo-600"
      >
        Fonctionnalités <ChevronDown size={14} aria-hidden className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          ref={panelRef}
          role="menu"
          aria-label="Fonctionnalités"
          onKeyDown={onPanelKeyDown}
          className="absolute left-1/2 top-full z-50 mt-3 w-[32rem] -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl shadow-slate-900/10"
        >
          <div className="grid gap-1.5 sm:grid-cols-2">
            {FEATURE_PILLARS.map((p) => (
              <Link key={p.href} href={p.href} role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className="flex items-start gap-3 rounded-xl p-3 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 ${p.accent}`}><p.icon size={17} aria-hidden /></span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900">{p.name}</span>
                  <span className="block text-xs leading-5 text-slate-500">{p.tagline}</span>
                </span>
              </Link>
            ))}
          </div>
          <Link
            href="/fonctionnalites"
            role="menuitem"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="mt-2 flex items-center justify-between rounded-xl border-t border-slate-100 px-3 pt-3 text-sm font-semibold text-indigo-600 hover:text-indigo-500 focus:bg-slate-50 focus:outline-none"
          >
            Toutes les fonctionnalités, sur une page <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
      )}
    </div>
  );
}
