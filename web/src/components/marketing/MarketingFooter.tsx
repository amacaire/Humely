import Image from 'next/image';
import Link from 'next/link';

/** Shared footer of the public site: the mascot, product and legal links, and the copyright line. */
export function MarketingFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="relative overflow-hidden border-t border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-amber-50">
      <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-indigo-200/40 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-amber-200/50 blur-3xl" />
      <div className="relative mx-auto max-w-6xl px-6 pb-8 pt-14">
        <div className="grid gap-12 md:grid-cols-[1.2fr_1fr_1fr] md:items-start">
          {/* self-start keeps the mascot at its own proportions inside the flex column. */}
          <Image
            src="/brand/mascot/mascot-wave-hq.png"
            alt="La mascotte Humely vous salue"
            width={274}
            height={356}
            unoptimized
            className="h-44 w-auto self-start drop-shadow-lg"
          />

          <nav aria-label="Produits">
            <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Produits</h2>
            <ul className="mt-4 space-y-3 text-sm text-slate-700">
              <li><Link href="/produits/simulation" className="hover:text-indigo-600">Humely Simulation</Link></li>
              <li><Link href="/produits/sensibilisation" className="hover:text-indigo-600">Humely Sensibilisation</Link></li>
              <li><Link href="/produits/risques-humains" className="hover:text-indigo-600">Humely Risques Humains</Link></li>
              <li><Link href="/produits/sentinel" className="hover:text-indigo-600">Humely Sentinel</Link></li>
              <li><Link href="/fonctionnalites" className="hover:text-indigo-600">Toutes les fonctionnalités</Link></li>
              <li><Link href="/tarification" className="hover:text-indigo-600">Tarifs</Link></li>
              <li><Link href="/faq" className="hover:text-indigo-600">FAQ</Link></li>
              <li><Link href="/partenaire" className="hover:text-indigo-600">Cabinets & consultants</Link></li>
              <li><Link href="/contact" className="hover:text-indigo-600">Contact</Link></li>
              <li><Link href="/login" className="hover:text-indigo-600">Connexion</Link></li>
            </ul>
          </nav>

          <nav aria-label="Informations légales">
            <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Légal</h2>
            <ul className="mt-4 space-y-3 text-sm text-slate-700">
              <li><Link href="/mentions-legales" className="hover:text-indigo-600">Mentions légales</Link></li>
              <li><Link href="/cgu" className="hover:text-indigo-600">CGU / CGV</Link></li>
              <li><Link href="/rgpd" className="hover:text-indigo-600">Politique RGPD</Link></li>
              <li><Link href="/sitemap.xml" className="hover:text-indigo-600">Plan du site</Link></li>
            </ul>
          </nav>
        </div>

        <div className="mt-14 flex flex-col items-center justify-between gap-3 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>© {year} Humely. Tous droits réservés.</p>
          <p>Sensibilisation cybersécurité pour les PME</p>
        </div>
      </div>
    </footer>
  );
}
