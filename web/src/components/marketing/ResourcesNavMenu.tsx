'use client';

import Link from 'next/link';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { RESOURCES } from './resources-data';
import { useNavDropdown } from './use-nav-dropdown';

/** The "Ressources" entry of the public header: same behaviour as the other menus (shared hook), a hub link at the bottom. */
export function ResourcesNavMenu({ current = false }: { current?: boolean }) {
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
        Ressources <ChevronDown size={14} aria-hidden className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div ref={panelRef} role="menu" aria-label="Ressources" onKeyDown={onPanelKeyDown} className="hd-panel absolute left-1/2 top-full z-50 mt-4 w-80 -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-2 text-slate-900 shadow-[0_30px_60px_-20px_rgba(16,14,43,0.35)]">
          {RESOURCES.map((r) => (
            <Link key={r.href} href={r.href} role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className="flex items-start gap-3 rounded-xl p-3 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 ${r.accent}`}><r.icon size={17} aria-hidden /></span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900">{r.name}</span>
                <span className="block text-xs leading-5 text-slate-500">{r.tagline}</span>
              </span>
            </Link>
          ))}
          <Link href="/ressources" role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className="mt-1 flex items-center justify-between rounded-xl border-t border-slate-100 px-3 pb-2 pt-3 text-sm font-semibold text-indigo-600 hover:text-indigo-500 focus:bg-slate-50 focus:outline-none">
            Toutes les ressources <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
      )}
    </div>
  );
}
