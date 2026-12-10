'use client';

import Link from 'next/link';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { COMPLIANCE_PAGES } from './compliance/pages';
import { useNavDropdown } from './use-nav-dropdown';

/** The "Conformité" entry of the public header: same behaviour as ProductsNavMenu (shared hook), a hub link at the bottom. */
export function ComplianceNavMenu({ current = false }: { current?: boolean }) {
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
        Conformité <ChevronDown size={14} aria-hidden className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div ref={panelRef} role="menu" aria-label="Conformité" onKeyDown={onPanelKeyDown} className="hd-panel absolute left-1/2 top-full z-50 mt-4 w-80 -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-2 text-slate-900 shadow-[0_30px_60px_-20px_rgba(16,14,43,0.35)]">
          {COMPLIANCE_PAGES.map((p) => (
            <Link key={p.href} href={p.href} role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className="flex items-start gap-3 rounded-xl p-3 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 ${p.accent}`}><p.icon size={17} aria-hidden /></span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900">{p.name}</span>
                <span className="block text-xs leading-5 text-slate-500">{p.tagline}</span>
              </span>
            </Link>
          ))}
          <Link href="/conformite" role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className="mt-1 flex items-center justify-between rounded-xl border-t border-slate-100 px-3 pb-2 pt-3 text-sm font-semibold text-indigo-600 hover:text-indigo-500 focus:bg-slate-50 focus:outline-none">
            Vue d’ensemble de la conformité <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
      )}
    </div>
  );
}
