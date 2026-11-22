import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { MarketingFooter } from '../../../components/marketing/MarketingFooter';
import { MarketingHeader } from '../../../components/marketing/MarketingHeader';
import { RESOURCES } from '../../../components/marketing/resources-data';
import { OG_IMAGES } from '../../../lib/marketing-og';

export const metadata: Metadata = {
  title: 'Ressources cybersécurité gratuites · Humely',
  description: 'Des outils gratuits, utilisables sans inscription, pour comprendre et réduire les risques du quotidien : testeur de mot de passe, et bientôt d’autres.',
  alternates: { canonical: '/ressources' },
  openGraph: {
    images: OG_IMAGES,
    title: 'Ressources cybersécurité gratuites · Humely',
    description: 'Des outils gratuits, sans inscription, pour comprendre et réduire les risques du quotidien.',
    url: '/ressources',
    type: 'website',
    locale: 'fr_FR',
  },
};

export default function ResourcesPage() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader current="ressources" />

      <div id="contenu">
        <section aria-labelledby="ressources-titre" className="bg-gradient-to-b from-indigo-50 via-white to-white">
          <div className="mx-auto max-w-3xl px-6 pb-14 pt-20 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Ressources</p>
            <h1 id="ressources-titre" className="mt-3 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">Des outils gratuits, sans inscription</h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-7 text-slate-600">Pour comprendre un risque et agir tout de suite. Rien à créer, rien à envoyer : les outils fonctionnent dans votre navigateur.</p>
          </div>
        </section>

        <section aria-label="Les ressources" className="pb-24">
          <ul className="mx-auto grid max-w-3xl gap-4 px-6">
            {RESOURCES.map((r) => (
              <li key={r.href}>
                <Link href={r.href} className="group flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-indigo-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 motion-reduce:transition-none sm:p-6">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-50 ${r.accent}`}><r.icon size={22} aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold text-slate-950">{r.name}</span>
                    <span className="mt-1 block text-sm leading-6 text-slate-600">{r.tagline}</span>
                  </span>
                  <ArrowRight size={18} aria-hidden className="mt-1 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600 motion-reduce:transition-none" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
