import { MarketingHeader } from '../../../components/marketing/MarketingHeader';
import { OG_IMAGES } from '../../../lib/marketing-og';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Mail } from 'lucide-react';
import { MarketingFooter } from '../../../components/marketing/MarketingFooter';
import { MarketingMotion } from '../../../components/marketing/MarketingMotion';
import { ContactForm } from '../../../components/marketing/ContactForm';

export const metadata: Metadata = {
  title: 'Contact Humely · Parlez à l’équipe',
  description: "Une question, une demande de devis ou un projet de partenariat : écrivez à l’équipe Humely. Réponse généralement en moins d’un jour ouvré.",
  alternates: { canonical: '/contact' },
  openGraph: {
    images: OG_IMAGES,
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
      <MarketingHeader current="contact" />

      <div id="contenu">
        <section data-reveal aria-labelledby="contact-titre" className="bg-gradient-to-b from-indigo-50 via-white to-white">
          <div className="mx-auto max-w-2xl px-6 pb-14 pt-20 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Contact</p>
            <h1 id="contact-titre" className="mt-3 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">Parlez à l’équipe</h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-7 text-slate-600">Une question, une demande de devis ou un projet de partenariat : écrivez-nous. Nous répondons généralement en moins d’un jour ouvré.</p>
          </div>
        </section>

        <section data-reveal aria-label="Formulaire de contact" className="pb-24">
          <div className="mx-auto max-w-2xl px-6">
            <Suspense fallback={<div className="h-96 rounded-2xl border border-slate-200 bg-slate-50" aria-hidden />}><ContactForm /></Suspense>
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
