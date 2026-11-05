import type { Metadata } from 'next';
import Link from 'next/link';
import { MarketingFooter } from '../../../components/marketing/MarketingFooter';
import { PricingTools } from '../../../components/marketing/PricingTools';
import { PricingComparisonTable } from '../../../components/marketing/PricingComparisonTable';
import { MarketingMotion } from '../../../components/marketing/MarketingMotion';
import { ProductsNavMenu } from '../../../components/marketing/ProductsNavMenu';
import { FeaturesNavMenu } from '../../../components/marketing/FeaturesNavMenu';
import { HumelyLogo } from '../../../components/brand/HumelyLogo';

export const metadata: Metadata = {
  title: 'Tarification Humely · Calculateur de prix et comparatif des offres',
  description: 'Configurez votre effectif dans le calculateur pour voir le coût exact, mensuel ou annuel, et comparez en détail ce qui est inclus dans chaque offre Humely.',
  alternates: { canonical: '/tarification' },
};

/**
 * Deliberately minimal: the calculator and the detailed comparison (the "benchmark") — no hero, no
 * FAQ, no closing pitch. The narrative case for Humely already lives on the homepage and the three
 * product pages; this page's only job is letting someone who already wants pricing get straight to it.
 * The "which offer fits me" questionnaire (PricingTools → PricingAdvisor) stays collapsed behind a
 * discreet button under the plan cards — most visitors configuring a headcount already know which
 * plan they want; the advisor is for the minority who don't, not a mandatory step in the middle.
 */
export default function TarificationPage() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <MarketingMotion />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <Link href="/" aria-label="Humely, accueil"><HumelyLogo height={34} priority /></Link>
          <nav aria-label="Principal" className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <ProductsNavMenu />
            <FeaturesNavMenu />
            <Link href="/tarification" aria-current="page" className="text-indigo-600">Tarifs</Link>
            <Link href="/faq" className="hover:text-indigo-600">FAQ</Link>
            <Link href="/partenaire" className="hover:text-indigo-600">Cabinets</Link>
            <Link href="/contact" className="hover:text-indigo-600">Contact</Link>
          </nav>
          <div className="flex items-center gap-3">
            <Link href="/login" className="hidden rounded-full px-4 py-2 text-sm font-medium text-slate-700 hover:text-indigo-600 sm:inline-flex">Connexion</Link>
            <Link href="/signup" className="rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500">Démarrer</Link>
          </div>
        </div>
      </header>

      <div id="contenu">
        <PricingTools />

        <section data-reveal id="comparatif" aria-labelledby="comparatif-titre" className="scroll-mt-24 bg-slate-50">
          <div className="mx-auto max-w-4xl px-6 py-24">
            <p className="text-center text-xs font-bold uppercase tracking-[0.18em] text-violet-600">Comparatif détaillé</p>
            <h2 id="comparatif-titre" className="mt-3 text-center text-3xl font-bold tracking-tight text-slate-900">Ce qui est inclus dans chaque offre</h2>
            <p className="mx-auto mt-4 max-w-2xl text-center text-sm text-slate-600">Organisé par module Humely, pour retrouver directement ce que vous avez déjà exploré sur les pages produits.</p>
            <div className="mt-10">
              <PricingComparisonTable />
            </div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
