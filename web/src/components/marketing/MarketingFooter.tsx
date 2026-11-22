import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Mail } from 'lucide-react';

/**
 * Shared footer of the public site, in the brand ink (#1E1B4B). Structure, top to bottom:
 * a one-pixel brand signature (the indigo to fuchsia of the hero title), the brand block (white logo, what Humely is,
 * how to reach the team), three link groups (products, offers, getting started) and a legal bar.
 * No link points anywhere that does not exist: there is no social network or newsletter, so none is shown.
 */
const groupTitle = 'text-xs font-bold uppercase tracking-[0.18em] text-violet-300';
const link = 'inline-flex min-h-9 items-center whitespace-nowrap text-sm text-indigo-100 transition-colors hover:text-white focus-visible:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300';

const PRODUCTS = [
  { href: '/produits/simulation', label: 'Humely Simulation' },
  { href: '/produits/sensibilisation', label: 'Humely Sensibilisation' },
  { href: '/produits/risques-humains', label: 'Humely Risques Humains' },
  { href: '/produits/sentinel', label: 'Humely Sentinel' },
  { href: '/fonctionnalites', label: 'Toutes les fonctionnalités' },
];

const COMPLIANCE = [
  { href: '/conformite', label: 'Vue d’ensemble' },
  { href: '/conformite/nis2', label: 'NIS2' },
  { href: '/conformite/rgpd', label: 'RGPD' },
  { href: '/conformite/iso-27001', label: 'ISO 27001' },
];

const OFFERS = [
  { href: '/tarification', label: 'Tarifs' },
  { href: '/tarification#comparatif', label: 'Comparer les offres' },
  { href: '/partenaire', label: 'Revendeurs et cabinets' },
  { href: '/faq', label: 'Questions fréquentes' },
];

const LEGAL = [
  { href: '/mentions-legales', label: 'Mentions légales' },
  { href: '/cgu', label: 'CGU / CGV' },
  { href: '/rgpd', label: 'Politique RGPD' },
];

export function MarketingFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="relative overflow-hidden bg-[#1E1B4B] text-indigo-100">
      <div aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />
      <div aria-hidden className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-indigo-500/20 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-48 right-0 h-96 w-96 rounded-full bg-violet-500/25 blur-3xl" />

      <div className="relative mx-auto max-w-[76rem] px-6 pb-8 pt-16">
        <div className="grid gap-14 lg:grid-cols-[1.1fr_2.2fr] lg:gap-14">
          {/* Marque */}
          <div>
            <Link href="/" aria-label="Humely, accueil" className="inline-block rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-300">
              <Image src="/brand/humely-logo-shield-white.png" alt="Humely" width={101} height={40} className="h-10 w-auto" />
            </Link>
            <p className="mt-6 max-w-sm text-base leading-7 text-indigo-100">
              Sensibilisation au phishing et gestion du risque humain pour les PME, les DSI et leurs prestataires.
            </p>
            <Link
              href="/contact"
              className="group mt-8 flex max-w-md items-center gap-4 rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/10 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300"
            >
              <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-500/25 text-violet-200"><Mail size={19} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-white">Une question ? Écrivez à l’équipe</span>
                <span className="mt-0.5 block text-xs leading-5 text-indigo-200">Réponse généralement en moins d’un jour ouvré.</span>
              </span>
              <ArrowUpRight size={18} aria-hidden className="shrink-0 text-indigo-200 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </Link>
          </div>

          {/* Liens */}
          <div className="grid grid-cols-2 gap-x-8 gap-y-12 sm:grid-cols-[1.35fr_1fr_1fr] lg:grid-cols-[1.35fr_0.9fr_1fr_1fr]">
            <nav aria-label="Produits" className="col-span-2 sm:col-span-1">
              <h2 className={groupTitle}>Produits</h2>
              <ul className="mt-4">
                {PRODUCTS.map((l) => <li key={l.href}><Link href={l.href} className={link}>{l.label}</Link></li>)}
              </ul>
            </nav>

            <nav aria-label="Conformité">
              <h2 className={groupTitle}>Conformité</h2>
              <ul className="mt-4">
                {COMPLIANCE.map((l) => <li key={l.href}><Link href={l.href} className={link}>{l.label}</Link></li>)}
              </ul>
            </nav>

            <nav aria-label="Offres">
              <h2 className={groupTitle}>Offres</h2>
              <ul className="mt-4">
                {OFFERS.map((l) => <li key={l.href}><Link href={l.href} className={link}>{l.label}</Link></li>)}
              </ul>
            </nav>

            <nav aria-label="Démarrer">
              <h2 className={groupTitle}>Démarrer</h2>
              <Link
                href="/signup"
                className="whitespace-nowrap mt-4 inline-flex min-h-10 items-center justify-center rounded-full bg-white px-4 py-2 text-sm font-semibold text-indigo-700 shadow-lg shadow-black/20 transition-colors hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Essayer 14 jours
              </Link>
              <ul className="mt-3">
                <li><Link href="/contact?sujet=devis" className={link}>Demander un devis</Link></li>
                <li><Link href="/ressources/testeur-de-mot-de-passe" className={link}>Testeur de mot de passe</Link></li>
                <li><Link href="/login" className={link}>Connexion</Link></li>
              </ul>
            </nav>
          </div>
        </div>

        {/* Barre légale */}
        <div className="mt-16 flex flex-col gap-4 border-t border-white/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-indigo-200">© {year} Humely. Tous droits réservés.</p>
          <nav aria-label="Informations légales">
            <ul className="flex flex-wrap gap-x-6 gap-y-1">
              {LEGAL.map((l) => <li key={l.href}><Link href={l.href} className="inline-flex min-h-8 items-center text-xs text-indigo-200 transition-colors hover:text-white focus-visible:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300">{l.label}</Link></li>)}
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  );
}
