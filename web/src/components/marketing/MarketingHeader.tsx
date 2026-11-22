'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { ProductsNavMenu, PRODUCTS } from './ProductsNavMenu';
import { FeaturesNavMenu } from './FeaturesNavMenu';
import { ComplianceNavMenu } from './ComplianceNavMenu';
import { ResourcesNavMenu } from './ResourcesNavMenu';
import { RESOURCES } from './resources-data';
import { COMPLIANCE_PAGES } from './compliance/pages';
import { buttonClass } from './ui';

/** Which entry is highlighted. `none` for pages that are not part of the main navigation. */
type Current = 'tarifs' | 'partenaire' | 'faq' | 'contact' | 'produits' | 'conformite' | 'ressources' | 'none';

const LINKS = [
  { id: 'tarifs', href: '/tarification', label: 'Tarifs' },
  { id: 'faq', href: '/faq', label: 'FAQ' },
  { id: 'partenaire', href: '/partenaire', label: 'Revendeurs' },
  { id: 'contact', href: '/contact', label: 'Contact' },
] as const;

/** The top bar keeps six entries so it never wraps: the FAQ stays in the footer and in the mobile menu. */
const DESKTOP_LINKS = LINKS.filter((l) => l.id !== 'faq');

const QUOTE_HREF = '/contact?sujet=devis';

/**
 * The header shared by every public page. Desktop: logo, the "Produits", "Fonctionnalités" and "Conformité" menus, three links, then the two conversion
 * actions (quote request, start the trial). Below 1024 px the links collapse into a disclosure menu: the page used to
 * lose its whole navigation on a phone. The trial button stays visible at every width.
 * The logo goes through the image optimizer (the source PNG is 115 KB for an 86 px display).
 */
export function MarketingHeader({ current = 'none' }: { current?: Current }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); buttonRef.current?.focus(); }
    };
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick); };
  }, [open]);

  const linkClass = (id: string) => `hover:text-indigo-600 ${current === id ? 'text-indigo-600' : ''}`;

  return (
    <header ref={rootRef} className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-[76rem] items-center justify-between gap-4 px-6 py-4">
        <Link href="/" aria-label="Humely, accueil" className="shrink-0">
          <Image src="/brand/humely-logo-shield.png" alt="Humely" width={86} height={34} priority className="h-[34px] w-auto" />
        </Link>

        <nav aria-label="Principal" className="hidden items-center gap-5 text-sm font-medium text-slate-600 lg:flex xl:gap-6">
          <ProductsNavMenu />
          <FeaturesNavMenu />
          <ComplianceNavMenu current={current === 'conformite'} />
          <ResourcesNavMenu current={current === 'ressources'} />
          {DESKTOP_LINKS.map((l) => (
            <Link key={l.id} href={l.href} aria-current={current === l.id ? 'page' : undefined} className={linkClass(l.id)}>{l.label}</Link>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link href="/login" className="hidden rounded-full px-4 py-2 text-sm font-medium text-slate-700 hover:text-indigo-600 lg:inline-flex">Connexion</Link>
          <Link href="/signup" className={buttonClass('primary', 'md', 'whitespace-nowrap shadow-sm')}>Essayer 14 jours</Link>
          <button
            ref={buttonRef}
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="menu-mobile"
            aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 lg:hidden"
          >
            {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
          </button>
        </div>
      </div>

      {open && (
        <nav id="menu-mobile" aria-label="Menu" className="border-t border-slate-200 bg-white lg:hidden">
          <div className="mx-auto max-w-[76rem] px-6 pb-6 pt-3">
            <p className="pb-1 text-xs font-semibold text-slate-500">Produits</p>
            <ul>
              {PRODUCTS.map((p) => (
                <li key={p.href}><Link href={p.href} onClick={() => setOpen(false)} className="flex min-h-11 items-center text-base font-medium text-slate-900">Humely {p.name}</Link></li>
              ))}
              <li><Link href="/fonctionnalites" onClick={() => setOpen(false)} className="flex min-h-11 items-center text-base font-medium text-indigo-600">Toutes les fonctionnalités</Link></li>
            </ul>
            <p className="mt-3 border-t border-slate-200 pb-1 pt-3 text-xs font-semibold text-slate-500">Conformité</p>
            <ul>
              {COMPLIANCE_PAGES.map((p) => (
                <li key={p.href}><Link href={p.href} onClick={() => setOpen(false)} className="flex min-h-11 items-center text-base font-medium text-slate-900">{p.name}</Link></li>
              ))}
              <li><Link href="/conformite" onClick={() => setOpen(false)} className="flex min-h-11 items-center text-base font-medium text-indigo-600">Vue d’ensemble de la conformité</Link></li>
            </ul>
            <p className="mt-3 border-t border-slate-200 pb-1 pt-3 text-xs font-semibold text-slate-500">Ressources</p>
            <ul>
              {RESOURCES.map((r) => (
                <li key={r.href}><Link href={r.href} onClick={() => setOpen(false)} className="flex min-h-11 items-center text-base font-medium text-slate-900">{r.name}</Link></li>
              ))}
            </ul>
            <ul className="mt-3 border-t border-slate-200 pt-2">
              {LINKS.map((l) => (
                <li key={l.id}><Link href={l.href} onClick={() => setOpen(false)} aria-current={current === l.id ? 'page' : undefined} className="flex min-h-11 items-center text-base font-medium text-slate-900">{l.label}</Link></li>
              ))}
              <li><Link href="/login" onClick={() => setOpen(false)} className="flex min-h-11 items-center text-base font-medium text-slate-900">Connexion</Link></li>
            </ul>
            <Link href={QUOTE_HREF} onClick={() => setOpen(false)} className={buttonClass('secondary', 'lg', 'mt-3 w-full')}>Demander un devis</Link>
          </div>
        </nav>
      )}
    </header>
  );
}
