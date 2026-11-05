import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { MarketingFooter } from '../../../components/marketing/MarketingFooter';
import { MarketingMotion } from '../../../components/marketing/MarketingMotion';
import { ProductsNavMenu } from '../../../components/marketing/ProductsNavMenu';
import { FeaturesNavMenu } from '../../../components/marketing/FeaturesNavMenu';
import { HumelyLogo } from '../../../components/brand/HumelyLogo';
import { FAQ_CATEGORIES } from '../../../lib/faq';

export const metadata: Metadata = {
  title: 'FAQ Humely · Questions fréquentes sur le produit, la tarification et la sécurité',
  description: 'Les réponses aux questions les plus courantes sur Humely : fonctionnement des trois modules, calcul du prix, sécurité et confidentialité, mise en route.',
  alternates: { canonical: '/faq' },
  openGraph: {
    title: 'FAQ Humely · Questions fréquentes',
    description: 'Fonctionnement du produit, tarification, sécurité, mise en route : les réponses aux questions les plus courantes.',
    url: '/faq',
    type: 'website',
    locale: 'fr_FR',
  },
};

/**
 * Deliberately NOT a superset of every object/page comparison a competitor's FAQ might have: every entry
 * here traces back to something real and verifiable (see lib/faq.ts's own header comment). No invented
 * certification, hosting claim or support channel — a question with no honest answer yet is left out
 * rather than padded with vague copy. The FAQPage JSON-LD below is the one piece of structured data this
 * site has (none existed anywhere before), and it's a direct, low-risk fit: this page's own content,
 * verbatim, nothing fabricated for the schema's sake.
 */
export default function FaqPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_CATEGORIES.flatMap((category) =>
      category.entries.map((entry) => ({
        '@type': 'Question',
        name: entry.q,
        acceptedAnswer: { '@type': 'Answer', text: entry.a },
      })),
    ),
  };

  return (
    <main className="min-h-screen bg-white text-slate-900">
      <MarketingMotion />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      {/* Static, server-authored JSON (FAQ_CATEGORIES) — never user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <Link href="/" aria-label="Humely, accueil"><HumelyLogo height={34} priority /></Link>
          <nav aria-label="Principal" className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <ProductsNavMenu />
            <FeaturesNavMenu />
            <Link href="/tarification" className="hover:text-indigo-600">Tarifs</Link>
            <Link href="/faq" aria-current="page" className="text-indigo-600">FAQ</Link>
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
        <section data-reveal aria-labelledby="faq-titre" className="bg-gradient-to-b from-indigo-50 via-white to-white">
          <div className="mx-auto max-w-3xl px-6 pb-16 pt-20 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Questions fréquentes</p>
            <h1 id="faq-titre" className="mt-3 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">Tout ce qu’on nous demande le plus souvent</h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-7 text-slate-600">Le fonctionnement du produit, le calcul du prix, la sécurité de vos données, et comment démarrer. Si votre question n’y est pas, le plus rapide reste de créer votre espace et d’échanger avec l’équipe.</p>
          </div>
        </section>

        <section data-reveal aria-label="Questions par catégorie" className="pb-24">
          <div className="mx-auto max-w-3xl space-y-12 px-6">
            {FAQ_CATEGORIES.map((category) => (
              <div key={category.id} id={category.id} className="scroll-mt-24">
                <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">{category.label}</h2>
                <div className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  {category.entries.map((entry) => (
                    <details key={entry.q} className="group">
                      <summary className="flex cursor-pointer list-none items-start justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-900 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400 sm:text-base">
                        {entry.q}
                        <ChevronDown size={18} aria-hidden className="mt-0.5 shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="border-t border-slate-100 bg-slate-50/40 px-5 py-4 text-sm leading-6 text-slate-600">{entry.a}</div>
                    </details>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section data-reveal aria-labelledby="faq-cta-titre" className="border-t border-slate-100 bg-slate-50">
          <div className="mx-auto max-w-2xl px-6 py-20 text-center">
            <h2 id="faq-cta-titre" className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Toujours une question ?</h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">Créez votre espace, sans carte bancaire — c’est aujourd’hui le moyen le plus rapide de joindre l’équipe Humely.</p>
            <Link href="/signup" className="mt-7 inline-flex items-center gap-2 rounded-full bg-indigo-600 px-7 py-3.5 font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500">Lancer mon pilote<ArrowRight size={16} aria-hidden /></Link>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
