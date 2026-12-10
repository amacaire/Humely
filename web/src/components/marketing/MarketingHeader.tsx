'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { ProductsNavMenu, PRODUCTS } from './ProductsNavMenu';
import { ComplianceNavMenu } from './ComplianceNavMenu';
import { ResourcesNavMenu } from './ResourcesNavMenu';
import { RESOURCES } from './resources-data';
import { COMPLIANCE_PAGES } from './compliance/pages';
import './marketing-header.css';

/** Which entry is highlighted. `none` for pages that are not part of the main navigation. */
type Current = 'tarifs' | 'partenaire' | 'faq' | 'contact' | 'produits' | 'conformite' | 'ressources' | 'none';

const LINKS = [
  { id: 'tarifs', href: '/tarification', label: 'Tarifs' },
  { id: 'partenaire', href: '/partenaire', label: 'Revendeurs' },
  { id: 'contact', href: '/contact', label: 'Contact' },
] as const;

const QUOTE_HREF = '/contact?sujet=devis';

/**
 * The header shared by every public page. Sticky; it tightens and gains a frosted background once the page scrolls.
 * `overlay` (homepage only) lays it transparently over the dark hero with white text until the visitor scrolls.
 *
 * Desktop (≥ 1024 px): logo, Produits (mega-menu, which also leads to every feature), Conformité, Ressources,
 * Tarifs, Revendeurs, Contact, then Connexion and the trial. Below that, a full-height sheet organised by intent,
 * with the two conversion actions pinned at its bottom; the trial button stays in the bar at every width.
 */
export function MarketingHeader({ current = 'none', overlay = false }: { current?: Current; overlay?: boolean }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    const update = () => { raf = 0; setScrolled(window.scrollY > 16); };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);

  // Mobile sheet: lock the page behind it, focus its first link, Escape closes, Tab stays inside.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const sheet = sheetRef.current;
    sheet?.querySelector<HTMLElement>('a, button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); buttonRef.current?.focus(); return; }
      if (e.key !== 'Tab' || !sheet) return;
      const items = Array.from(sheet.querySelectorAll<HTMLElement>('a, button'));
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const onResize = () => { if (window.innerWidth >= 1024) setOpen(false); };
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); };
  }, [open]);

  const tone = overlay && !scrolled ? 'overlay' : 'solid';
  const close = () => setOpen(false);

  return (
    <header data-site-header data-tone={tone} data-scrolled={scrolled} className={`hd top-0 z-40 ${overlay ? 'fixed inset-x-0' : 'sticky'}`}>
      <div className="hd-bar">
        <div className="hd-inner mx-auto flex max-w-[78rem] items-center justify-between gap-6 px-5 sm:px-8">
          <Link href="/" aria-label="Humely, accueil" data-header-in className="relative shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-4 focus-visible:ring-offset-transparent">
            <Image src="/brand/humely-logo-shield.png" alt="Humely" width={86} height={34} priority className={`h-[30px] w-auto transition-opacity duration-300 ${tone === 'overlay' ? 'opacity-0' : 'opacity-100'}`} />
            <Image src="/brand/humely-logo-shield-white.png" alt="" aria-hidden width={86} height={34} priority className={`absolute left-0 top-0 h-[30px] w-auto transition-opacity duration-300 ${tone === 'overlay' ? 'opacity-100' : 'opacity-0'}`} />
          </Link>

          <nav aria-label="Principal" data-header-in className="hidden flex-1 items-center gap-7 pl-4 lg:flex">
            <ProductsNavMenu current={current === 'produits'} />
            <ComplianceNavMenu current={current === 'conformite'} />
            <ResourcesNavMenu current={current === 'ressources'} />
            {LINKS.map((l) => (
              <Link key={l.id} href={l.href} aria-current={current === l.id ? 'page' : undefined} className="hd-link">{l.label}</Link>
            ))}
          </nav>

          <div data-header-in className="flex items-center gap-2 sm:gap-4">
            <Link href="/login" className="hd-link hidden lg:inline-flex">Connexion</Link>
            <Link href="/signup" className="hd-cta">Essai gratuit</Link>
            <button
              ref={buttonRef}
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              aria-controls="menu-mobile"
              aria-label="Ouvrir le menu"
              className="hd-icon-btn lg:hidden"
            >
              <Menu size={20} aria-hidden />
            </button>
          </div>
        </div>
      </div>

      {open && (
        <div ref={sheetRef} id="menu-mobile" role="dialog" aria-modal="true" aria-label="Menu" className="hd-sheet fixed inset-0 z-50 flex flex-col bg-white text-slate-900 lg:hidden">
          <div className="flex h-[4.5rem] shrink-0 items-center justify-between border-b border-slate-100 px-5 sm:px-8">
            <Link href="/" onClick={close} aria-label="Humely, accueil">
              <Image src="/brand/humely-logo-shield.png" alt="Humely" width={86} height={34} className="h-[30px] w-auto" />
            </Link>
            <button type="button" onClick={() => { close(); buttonRef.current?.focus(); }} aria-label="Fermer le menu" className="inline-flex h-11 w-11 items-center justify-center rounded-full ring-1 ring-slate-200 outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
              <X size={20} aria-hidden />
            </button>
          </div>

          <nav aria-label="Menu" className="flex-1 overflow-y-auto overscroll-contain px-5 pb-8 pt-6 sm:px-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Produits</p>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              {PRODUCTS.map((p) => (
                <li key={p.href}>
                  <Link href={p.href} onClick={close} className="flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 outline-none hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400">
                    <p.icon size={18} aria-hidden className={p.accent} />
                    <span className="min-w-0">
                      <span className="block text-base font-semibold tracking-tight">Humely {p.name}</span>
                      <span className="block font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500">{p.verb}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/fonctionnalites" onClick={close} className="mt-1 flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold text-violet-700">Toutes les fonctionnalités <ArrowRight size={14} aria-hidden /></Link>

            <div className="mt-6 grid gap-6 border-t border-slate-100 pt-6 sm:grid-cols-2">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Conformité</p>
                <ul className="mt-2">
                  {COMPLIANCE_PAGES.map((p) => <li key={p.href}><Link href={p.href} onClick={close} className="flex min-h-11 items-center px-2 text-base font-medium">{p.name}</Link></li>)}
                  <li><Link href="/conformite" onClick={close} className="flex min-h-11 items-center px-2 text-base font-medium text-slate-600">Vue d’ensemble</Link></li>
                </ul>
              </div>
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Ressources et aide</p>
                <ul className="mt-2">
                  {RESOURCES.map((r) => <li key={r.href}><Link href={r.href} onClick={close} className="flex min-h-11 items-center px-2 text-base font-medium">{r.name}</Link></li>)}
                  <li><Link href="/faq" onClick={close} aria-current={current === 'faq' ? 'page' : undefined} className="flex min-h-11 items-center px-2 text-base font-medium">Questions fréquentes</Link></li>
                </ul>
              </div>
            </div>

            <ul className="mt-6 border-t border-slate-100 pt-4">
              {LINKS.map((l) => (
                <li key={l.id}><Link href={l.href} onClick={close} aria-current={current === l.id ? 'page' : undefined} className="flex min-h-12 items-center px-2 text-lg font-semibold tracking-tight">{l.label}</Link></li>
              ))}
              <li><Link href="/login" onClick={close} className="flex min-h-12 items-center px-2 text-lg font-semibold tracking-tight">Connexion</Link></li>
            </ul>
          </nav>

          <div className="grid shrink-0 grid-cols-2 gap-3 border-t border-slate-100 bg-white px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8">
            <Link href={QUOTE_HREF} onClick={close} className="inline-flex min-h-12 items-center justify-center rounded-full px-4 text-sm font-semibold ring-1 ring-slate-300 outline-none focus-visible:ring-2 focus-visible:ring-violet-500">Demander un devis</Link>
            <Link href="/signup" onClick={close} className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full bg-violet-600 px-4 text-sm font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2">Essai gratuit <ArrowRight size={15} aria-hidden /></Link>
          </div>
        </div>
      )}
    </header>
  );
}
