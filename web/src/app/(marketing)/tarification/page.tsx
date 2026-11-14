import { MarketingHeader } from '../../../components/marketing/MarketingHeader';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { FAQ_CATEGORIES } from '../../../lib/faq';
import { MarketingFooter } from '../../../components/marketing/MarketingFooter';
import { PricingTools } from '../../../components/marketing/PricingTools';
import { PricingComparisonTable } from '../../../components/marketing/PricingComparisonTable';
import { MarketingMotion } from '../../../components/marketing/MarketingMotion';

export const metadata: Metadata = {
  title: "Tarifs Humely · Calculateur et comparatif des offres",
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
const PRICING_FAQ = FAQ_CATEGORIES.find((c) => c.id === 'tarification')?.entries ?? [];

export default function TarificationPage() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <MarketingMotion />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader current="tarifs" />

      <div id="contenu">
        <p className="border-b border-indigo-100 bg-indigo-50/70 px-6 py-3 text-center text-sm text-indigo-900">Essai de 14 jours · aucune carte bancaire demandée à l’inscription · montants hors taxes</p>
        <PricingTools />

        <section aria-labelledby="devis-titre" className="border-t border-slate-200">
          <div className="mx-auto flex max-w-[76rem] flex-col gap-6 px-6 py-12 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <h2 id="devis-titre" className="text-xl font-bold tracking-tight text-slate-900">Un volume important, des besoins particuliers, plusieurs organisations à gérer ?</h2>
              <p className="mt-2 leading-7 text-slate-600">Parlez-nous de votre situation : nous vous répondons généralement en moins d’un jour ouvré.</p>
            </div>
            <Link href="/contact?sujet=devis" className="inline-flex shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white px-7 py-3.5 font-semibold text-slate-800 hover:border-indigo-300 hover:text-indigo-700">Demander un devis</Link>
          </div>
        </section>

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

        {PRICING_FAQ.length > 0 && (
          <section data-reveal aria-labelledby="prix-faq-titre" className="mx-auto max-w-3xl px-6 py-24">
            <h2 id="prix-faq-titre" className="text-3xl font-bold tracking-tight text-slate-900">Questions sur les prix</h2>
            <div className="mt-8 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
              {PRICING_FAQ.map((f) => (
                <details key={f.q} className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-left font-semibold text-slate-900 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400">
                    {f.q}
                    <ChevronDown size={18} aria-hidden className="shrink-0 text-slate-600 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="px-6 pb-6 text-sm leading-6 text-slate-600">{f.a}</p>
                </details>
              ))}
            </div>
            <p className="mt-6 text-sm text-slate-600">Une situation particulière ? <Link href="/contact" className="font-semibold text-indigo-600 hover:text-indigo-500">Parlez-en à l’équipe</Link>.</p>
          </section>
        )}
      </div>

      <MarketingFooter />
    </main>
  );
}
