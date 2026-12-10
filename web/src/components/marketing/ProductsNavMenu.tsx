'use client';

import Link from 'next/link';
import { Activity, ArrowRight, ChevronDown, GraduationCap, Radar, Target } from 'lucide-react';
import { useNavDropdown } from './use-nav-dropdown';

/** The four products, in the order of the Humely loop. Shared by the desktop mega-menu and the mobile menu. */
export const PRODUCTS = [
  { href: '/produits/simulation', name: 'Simulation', verb: 'Repérer', tagline: 'Des simulations de phishing réalistes, pour voir comment réagissent vos équipes.', icon: Target, accent: 'text-rose-600' },
  { href: '/produits/sensibilisation', name: 'Sensibilisation', verb: 'Renforcer', tagline: 'Des formations courtes, assignées à ceux qui en ont besoin.', icon: GraduationCap, accent: 'text-sky-600' },
  { href: '/produits/risques-humains', name: 'Risque humain', verb: 'Piloter', tagline: 'Les comportements observés, en indicateurs et en actions prioritaires.', icon: Activity, accent: 'text-amber-600' },
  { href: '/produits/sentinel', name: 'Sentinel', verb: 'Vérifier', tagline: 'La sécurité des comptes Microsoft 365 et Active Directory, en lecture seule. Disponible à la commercialisation.', icon: Radar, accent: 'text-cyan-700' },
] as const;

const EXPLORE = [
  { href: '/fonctionnalites', label: 'Toutes les fonctionnalités' },
  { href: '/#boucle', label: 'Comment les produits se répondent' },
  { href: '/tarification', label: 'Ce que comprend chaque offre' },
];

/**
 * "Produits" in the public header: a two-column mega-menu (the four products with what each one is for, then a few
 * ways to explore further). It replaces the separate "Fonctionnalités" entry, which now lives in the right column.
 * Keyboard and focus behaviour come from useNavDropdown, shared with the other header menus.
 */
export function ProductsNavMenu({ current = false }: { current?: boolean }) {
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
        className={`hd-link flex items-center gap-1 ${current ? 'is-current' : ''}`}
      >
        Produits <ChevronDown size={14} aria-hidden className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div ref={panelRef} role="menu" aria-label="Produits" onKeyDown={onPanelKeyDown} className="hd-panel absolute left-0 top-full z-50 mt-4 grid w-[44rem] grid-cols-[1fr_13rem] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-[0_30px_60px_-20px_rgba(16,14,43,0.35)]">
          <div className="grid grid-cols-2 gap-1 p-3">
            {PRODUCTS.map((p) => (
              <Link key={p.href} href={p.href} role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className="group flex flex-col rounded-xl p-4 outline-none hover:bg-slate-50 focus:bg-slate-50">
                <span className="flex items-center gap-2">
                  <p.icon size={16} aria-hidden className={p.accent} />
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">{p.verb}</span>
                </span>
                <span className="mt-2 text-[15px] font-semibold tracking-tight text-slate-900">Humely {p.name}</span>
                <span className="mt-1 text-[13px] leading-5 text-slate-600">{p.tagline}</span>
              </Link>
            ))}
          </div>
          <div className="flex flex-col border-l border-slate-100 bg-[#faf9ff] p-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Explorer</p>
            <ul className="mt-3 space-y-1">
              {EXPLORE.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className="flex min-h-9 items-center text-sm font-medium text-slate-700 outline-none hover:text-violet-700 focus:text-violet-700 focus:underline">{l.label}</Link>
                </li>
              ))}
            </ul>
            <Link href="/signup" role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className="mt-auto inline-flex items-center gap-1.5 pt-6 text-sm font-semibold text-violet-700 outline-none hover:text-violet-600 focus:underline">
              Essai gratuit de 14 jours <ArrowRight size={14} aria-hidden />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
