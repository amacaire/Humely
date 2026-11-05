'use client';

import Link from 'next/link';
import { Activity, ChevronDown, Target, GraduationCap, Radar } from 'lucide-react';
import { useNavDropdown } from './use-nav-dropdown';

export const PRODUCTS = [
  { href: '/produits/simulation', name: 'Simulation', tagline: 'Simulations de phishing', icon: Target, accent: 'text-rose-600' },
  { href: '/produits/sensibilisation', name: 'Sensibilisation', tagline: 'Formation ciblée', icon: GraduationCap, accent: 'text-sky-600' },
  { href: '/produits/risques-humains', name: 'Risques Humains', tagline: 'Pilotage du risque humain', icon: Activity, accent: 'text-amber-600' },
  { href: '/produits/sentinel', name: 'Sentinel', tagline: 'Sécurité des comptes, en lecture seule', icon: Radar, accent: 'text-cyan-600' },
] as const;

/** The "Produits" entry in every public-site header: a small dropdown linking to the three product
 * pages. Shared rather than copy-pasted into each header (homepage, /tarification, and the three product
 * pages themselves all need it) so the three names and URLs stay in sync in one place. Keyboard/focus
 * behavior comes from useNavDropdown, shared with FeaturesNavMenu so both menus behave identically. */
export function ProductsNavMenu() {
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
        Produits <ChevronDown size={14} aria-hidden className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div ref={panelRef} role="menu" aria-label="Produits" onKeyDown={onPanelKeyDown} className="absolute left-1/2 top-full z-50 mt-3 w-80 -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/10">
          {PRODUCTS.map((p) => (
            <Link key={p.href} href={p.href} role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className="flex items-start gap-3 rounded-xl p-3 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 ${p.accent}`}><p.icon size={17} aria-hidden /></span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900">Humely {p.name}</span>
                <span className="block text-xs text-slate-500">{p.tagline}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
