import type { Metadata } from 'next';
import Link from 'next/link';
import { Mail } from 'lucide-react';
import { MarketingFooter } from '../../../components/marketing/MarketingFooter';
import { MarketingMotion } from '../../../components/marketing/MarketingMotion';
import { ProductsNavMenu } from '../../../components/marketing/ProductsNavMenu';
import { FeaturesNavMenu } from '../../../components/marketing/FeaturesNavMenu';
import { ContactForm } from '../../../components/marketing/ContactForm';
import { HumelyLogo } from '../../../components/brand/HumelyLogo';

export const metadata: Metadata = {
  title: 'Contact Humely · Parlez à l’équipe',
  description: 'Une question sur le produit, la tarification, ou vous êtes un cabinet de conseil : écrivez-nous, nous répondons en moins d’un jour ouvré.',
  alternates: { canonical: '/contact' },
  openGraph: {
    title: 'Contact Humely',
    description: 'Une question sur le produit, la tarification, ou un partenariat : écrivez à l’équipe Humely.',
    url: '/contact',
    type: 'website',
    locale: 'fr_FR',
  },
};

export default function ContactPage() {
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
            <Link href="/tarification" className="hover:text-indigo-600">Tarifs</Link>
            <Link href="/faq" className="hover:text-indigo-600">FAQ</Link>
            <Link href="/partenaire" className="hover:text-indigo-600">Cabinets</Link>
            <Link href="/contact" aria-current="page" className="text-indigo-600">Contact</Link>
          </nav>
          <div className="flex items-center gap-3">
            <Link href="/login" className="hidden rounded-full px-4 py-2 text-sm font-medium text-slate-700 hover:text-indigo-600 sm:inline-flex">Connexion</Link>
            <Link href="/signup" className="rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500">Démarrer</Link>
          </div>
        </div>
      </header>

      <div id="contenu">
        <section data-reveal aria-labelledby="contact-titre" className="bg-gradient-to-b from-indigo-50 via-white to-white">
          <div className="mx-auto max-w-2xl px-6 pb-14 pt-20 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Contact</p>
            <h1 id="contact-titre" className="mt-3 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">Parlez à l’équipe</h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-7 text-slate-600">Une question sur le produit, la tarification, ou vous êtes un cabinet de conseil : écrivez-nous ci-dessous, nous répondons en moins d’un jour ouvré.</p>
          </div>
        </section>

        <section data-reveal aria-label="Formulaire de contact" className="pb-24">
          <div className="mx-auto max-w-2xl px-6">
            <ContactForm />
            <p className="mt-6 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Mail size={16} aria-hidden />
              Vous préférez un échange direct ? Mentionnez-le dans votre message, nous proposerons un créneau.
            </p>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
