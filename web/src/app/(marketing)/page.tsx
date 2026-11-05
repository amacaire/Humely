import type { Metadata } from 'next';
import Link from 'next/link';
import { MarketingFooter } from '../../components/marketing/MarketingFooter';
import { MarketingMotion } from '../../components/marketing/MarketingMotion';
import { ProductsNavMenu } from '../../components/marketing/ProductsNavMenu';
import { FeaturesNavMenu } from '../../components/marketing/FeaturesNavMenu';
import { ArrowRight, Check, Fingerprint, Lock, Radar, ShieldCheck, Sparkles, Trophy, UserRound } from 'lucide-react';
import { HumelyLogo } from '../../components/brand/HumelyLogo';

export const metadata: Metadata = {
  title: 'Humely · Réduire le risque humain cyber des PME',
  description: 'Testez les réflexes de vos équipes, formez automatiquement ceux qui en ont besoin et mesurez leurs progrès. Une sensibilisation cybersécurité qui tourne toute seule.',
  alternates: { canonical: '/' },
  openGraph: {
    title: 'Humely · Réduire le risque humain cyber des PME',
    description: 'Une sensibilisation cybersécurité qui tourne toute seule : tester, former, retester, mesurer.',
    url: '/',
    type: 'website',
    locale: 'fr_FR',
  },
};

/* Trois angles du produit, dans l'ordre de la boucle. Chaque élément correspond à une capacité réelle. */
const LOOP = [
  { n: '1', title: 'Tester', text: 'Une simulation réaliste, lancée en quelques clics.', tone: 'bg-indigo-600' },
  { n: '2', title: 'Comprendre', text: 'Humely voit quel réflexe manque, collaborateur par collaborateur.', tone: 'bg-violet-600' },
  { n: '3', title: 'Former', text: 'La formation adaptée est assignée, sans que vous ayez à choisir.', tone: 'bg-fuchsia-600' },
  { n: '4', title: 'Retester', text: 'Un nouvel exercice vérifie que le réflexe est acquis.', tone: 'bg-amber-500' },
  { n: '5', title: 'Mesurer', text: 'Des compétences lisibles : solide, à pratiquer, à renforcer.', tone: 'bg-emerald-600' },
  { n: '6', title: 'Recommencer', text: 'Le programme repart, à intervalle régulier, sans relance manuelle.', tone: 'bg-sky-600' },
];

const PROBLEMS = [
  { title: 'Une formation annuelle s’oublie vite', text: 'Le module est fait une fois, puis le réflexe s’efface. Personne ne le revoit avant l’attaque suivante.', tone: 'bg-rose-500' },
  { title: 'Tout le monde reçoit la même chose', text: 'Celui qui repère déjà les faux liens perd son temps. Celui qui ouvre chaque pièce jointe n’est pas aidé.', tone: 'bg-amber-500' },
  { title: 'On mesure des clics, pas des progrès', text: 'Un taux de clic dit ce qui s’est passé un jour. Il ne dit pas qui progresse, ni sur quoi.', tone: 'bg-violet-500' },
];

const SKILLS = [
  { label: 'Reconnaître un message suspect', band: 'Solide', width: 'w-full', bar: 'bg-emerald-500', text: 'text-emerald-700' },
  { label: 'Protéger ses identifiants', band: 'À pratiquer', width: 'w-3/5', bar: 'bg-amber-400', text: 'text-amber-700' },
  { label: 'Vérifier un lien avant de cliquer', band: 'À renforcer', width: 'w-1/3', bar: 'bg-rose-500', text: 'text-rose-700' },
  { label: 'Signaler un message douteux', band: 'Solide', width: 'w-5/6', bar: 'bg-emerald-500', text: 'text-emerald-700' },
];

const WHO = [
  { title: 'TPE et PME', text: 'Une sensibilisation sérieuse, sans équipe dédiée ni temps à consacrer chaque semaine.', primary: true, href: undefined },
  { title: 'RSSI et DSI', text: 'Une vue claire des compétences de l’organisation, et des actions à mener en priorité.', primary: false, href: undefined },
  { title: 'Cabinets et consultants', text: 'Un compte, tous vos clients : basculez d’une organisation à l’autre sans ressaisir d’identifiants.', primary: false, href: '/partenaire' },
];

const PLAN = ['Simulation : demande urgente de virement', 'Clic détecté : formation « Vérifier une demande de paiement » assignée', 'Rappel automatique à J+3 si non terminée', 'Nouvel exercice à 30 jours', 'Compétence mise à jour'];

export default function MarketingPage() {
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
            <Link href="/contact" className="hover:text-indigo-600">Contact</Link>
          </nav>
          <div className="flex items-center gap-3">
            <Link href="/login" className="hidden rounded-full px-4 py-2 text-sm font-medium text-slate-700 hover:text-indigo-600 sm:inline-flex">Connexion</Link>
            <Link href="/signup" className="rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500">Démarrer</Link>
          </div>
        </div>
      </header>

      <div id="contenu">
        {/* 01 · Hero : ce que c'est, pour qui, quel résultat, une seule action. */}
        <section data-reveal aria-labelledby="hero-titre" className="relative overflow-hidden bg-gradient-to-b from-indigo-50 via-white to-white">
          <div aria-hidden className="marketing-blob pointer-events-none absolute -left-24 top-10 h-96 w-96 rounded-full bg-indigo-300/40 blur-3xl" />
          <div aria-hidden className="marketing-blob pointer-events-none absolute -right-20 top-40 h-96 w-96 rounded-full bg-amber-200/60 blur-3xl" />
          <div className="relative mx-auto max-w-6xl px-6 pb-20 pt-16 lg:pt-24">
            <div>
              <p className="inline-flex rounded-full bg-indigo-600 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-white">Sensibilisation cybersécurité pour les PME</p>
              <h1 id="hero-titre" className="mt-6 text-4xl font-bold leading-[1.1] tracking-tight text-slate-900 sm:text-6xl">
                Réduisez le risque humain{' '}
                <span className="marketing-shimmer bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-500 bg-clip-text text-transparent">avant qu’il ne devienne une attaque.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
                Humely teste les réflexes de vos équipes, forme automatiquement ceux qui en ont besoin et mesure leurs progrès. Sans équipe dédiée, sans relance manuelle.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link href="/signup" className="inline-flex items-center justify-center gap-2 rounded-full bg-indigo-600 px-7 py-3.5 font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500">
                  Lancer mon pilote <ArrowRight size={16} aria-hidden />
                </Link>
                <a href="#boucle" className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-7 py-3.5 font-semibold text-slate-800 hover:border-indigo-300 hover:text-indigo-700">Voir la boucle Humely</a>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Accès salariés sans compte</li>
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Données isolées par organisation</li>
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Journal des actions</li>
              </ul>
            </div>

          </div>
        </section>

        {/* 02 · Problème */}
        <section data-reveal aria-labelledby="probleme-titre" className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-rose-600">Le problème</p>
          <h2 id="probleme-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Une sensibilisation ponctuelle ne change pas un comportement.</h2>
          <div className="mt-14 grid gap-5 md:grid-cols-3">
            {PROBLEMS.map((p) => (
              <article key={p.title} className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
                <span aria-hidden className={`mb-5 block h-1.5 w-12 rounded-full ${p.tone}`} />
                <h3 className="text-lg font-semibold text-slate-900">{p.title}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-600">{p.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* 03 · La boucle : la signature du site. */}
        <section data-reveal id="boucle" aria-labelledby="boucle-titre" className="scroll-mt-24 bg-indigo-50/60">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">La boucle Humely</p>
            <h2 id="boucle-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Humely ne s’arrête pas à une campagne. Il fait progresser.</h2>
            <ol className="mt-14 grid gap-5 md:grid-cols-3">
              {LOOP.map((s) => (
                <li key={s.n} className="marketing-card rounded-2xl bg-white p-7 shadow-sm ring-1 ring-indigo-100">
                  <div className="flex items-center gap-3">
                    <span className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white ${s.tone}`}>{s.n}</span>
                    <h3 className="text-lg font-semibold text-slate-900">{s.title}</h3>
                  </div>
                  <p className="mt-4 text-sm leading-6 text-slate-600">{s.text}</p>
                </li>
              ))}
            </ol>
            <Link href="/produits/simulation" className="mt-10 inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-500">Découvrir Humely Simulation, les simulations de phishing <ArrowRight size={14} aria-hidden /></Link>
          </div>
        </section>

        {/* 04 · Automatisation */}
        <section data-reveal id="automatisation" aria-labelledby="auto-titre" className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24">
          <div className="grid gap-14 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-600">Automatisation</p>
              <h2 id="auto-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Moins d’administration. Plus de réduction du risque.</h2>
              <p className="mt-5 text-lg leading-8 text-slate-600">Vous définissez le rythme une fois. Humely s’occupe de la suite.</p>
              <ul className="mt-8 space-y-4 text-slate-700">
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-violet-600" />Une formation assignée à chaque collaborateur selon ses résultats, et non la même pour tous.</li>
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-violet-600" />Des échéances et des rappels par e-mail, uniquement pour ceux qui n’ont pas terminé.</li>
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-violet-600" />Un nouvel essai après la formation, pour vérifier que le réflexe est acquis.</li>
              </ul>
            </div>
            <div className="rounded-3xl border border-violet-100 bg-gradient-to-b from-violet-50 to-white p-7 shadow-xl shadow-violet-900/5">
              <p className="text-xs font-bold uppercase tracking-wide text-violet-700">Exemple de programme</p>
              <ol className="mt-5 space-y-3 text-sm">
                {PLAN.map((step, i) => (
                  <li key={step} className="flex items-start gap-3 rounded-xl bg-white px-4 py-3 shadow-sm">
                    <span className="mt-0.5 text-xs font-bold text-violet-600">{String(i + 1).padStart(2, '0')}</span>
                    <span className="text-slate-700">{step}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-xs text-slate-500">Exemple illustratif.</p>
              <Link href="/produits/sensibilisation" className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-violet-700 hover:text-violet-600">Découvrir Humely Sensibilisation <ArrowRight size={12} aria-hidden /></Link>
            </div>
          </div>
        </section>

        {/* 05 · Human Risk : progrès, pas seulement clics. */}
        <section data-reveal aria-labelledby="risk-titre" className="bg-amber-50/70">
          <div className="mx-auto grid max-w-6xl gap-14 px-6 py-24 lg:grid-cols-2 lg:items-center">
            <div className="order-2 rounded-3xl border border-amber-100 bg-white p-7 shadow-xl shadow-amber-900/5 lg:order-1">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-700">Compétences par thème</span>
                <span>Exemple illustratif</span>
              </div>
              <ul className="mt-6 space-y-5">
                {SKILLS.map((s) => (
                  <li key={s.label}>
                    <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                      <span className="font-medium text-slate-800">{s.label}</span>
                      <span className={`text-xs font-bold ${s.text}`}>{s.band}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${s.bar} ${s.width}`} /></div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="order-1 lg:order-2">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Human Risk</p>
              <h2 id="risk-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Mesurez les progrès, pas seulement les clics.</h2>
              <p className="mt-5 text-lg leading-8 text-slate-600">Humely regroupe les comportements observés par thème. Vous voyez où l’organisation est solide, et ce qu’il faut renforcer en priorité.</p>
              <p className="mt-5 text-sm leading-6 text-slate-500">Les résultats restent pédagogiques : pas de note individuelle affichée, et pas de classement imposé.</p>
              <Link href="/produits/risques-humains" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-amber-700 hover:text-amber-600">Découvrir Humely Risques Humains <ArrowRight size={14} aria-hidden /></Link>
            </div>
          </div>
        </section>

        {/* 05 bis · Sentinel : la sécurité des comptes, en lecture seule. */}
        <section data-reveal id="sentinel" aria-labelledby="sentinel-titre" className="scroll-mt-24 bg-gradient-to-b from-cyan-50 via-white to-white">
          <div className="mx-auto grid max-w-6xl gap-14 px-6 py-24 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-cyan-700"><Radar size={16} aria-hidden />Sentinel · Nouveau</p>
              <h2 id="sentinel-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Un clic ne fait pas les mêmes dégâts sur tous les comptes.</h2>
              <p className="mt-5 text-lg leading-8 text-slate-600">Sentinel observe la sécurité des comptes de votre Microsoft 365 et de votre Active Directory, et vous montre ceux qu’un attaquant exploiterait en premier.</p>
              <ul className="mt-8 space-y-4 text-slate-700">
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-cyan-600" /><span><strong className="text-slate-900">Lecture seule.</strong> Aucune modification chez vous, aucun mot de passe lu.</span></li>
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-cyan-600" /><span><strong className="text-slate-900">Double authentification, droits élevés, comptes inactifs.</strong> Des constats expliqués, avec la donnée qui les justifie.</span></li>
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-cyan-600" /><span><strong className="text-slate-900">Jamais un faux « tout va bien ».</strong> Ce qui n’a pas pu être lu s’affiche « non vérifiable ».</span></li>
              </ul>
              <Link href="/produits/sentinel" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-cyan-700 hover:text-cyan-600">Découvrir Humely Sentinel <ArrowRight size={14} aria-hidden /></Link>
            </div>
            <div className="rounded-3xl border border-cyan-100 bg-white p-7 shadow-xl shadow-cyan-900/5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-700">Constats à traiter</span>
                <span>Exemple illustratif</span>
              </div>
              <ul className="mt-6 space-y-3 text-sm">
                <li className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3"><span className="text-slate-700">3 comptes administrateurs sans double authentification</span><span className="shrink-0 rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700">Élevée</span></li>
                <li className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3"><span className="text-slate-700">12 comptes sans connexion depuis plus de 90 jours</span><span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-700">Moyenne</span></li>
                <li className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3"><span className="text-slate-700">Accès conditionnel : licence requise pour le lire</span><span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">Non vérifiable</span></li>
              </ul>
            </div>
          </div>
        </section>

        {/* 06 · Expérience salarié */}
        <section data-reveal id="employes" aria-labelledby="employes-titre" className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24">
          <div className="grid gap-14 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-600">Expérience salarié</p>
              <h2 id="employes-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Vos équipes sont accompagnées, pas simplement testées.</h2>
              <ul className="mt-8 space-y-5">
                <li className="flex gap-4"><UserRound size={20} aria-hidden className="mt-0.5 shrink-0 text-sky-600" /><span className="text-slate-700"><strong className="text-slate-900">Aucun compte à créer.</strong> Chaque salarié reçoit un lien personnel vers son espace.</span></li>
                <li className="flex gap-4"><Sparkles size={20} aria-hidden className="mt-0.5 shrink-0 text-sky-600" /><span className="text-slate-700"><strong className="text-slate-900">Une seule prochaine étape.</strong> Pas de liste à trier : la formation utile, avec sa durée.</span></li>
                <li className="flex gap-4"><ShieldCheck size={20} aria-hidden className="mt-0.5 shrink-0 text-sky-600" /><span className="text-slate-700"><strong className="text-slate-900">Une progression lisible.</strong> Des compétences, pas une note brute.</span></li>
              </ul>
            </div>
            <div className="rounded-3xl border border-sky-100 bg-white p-7 shadow-xl shadow-sky-900/5">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Aperçu de l’espace salarié</p>
              <div className="mt-5 rounded-2xl bg-gradient-to-br from-sky-500 via-indigo-500 to-violet-600 p-6 text-white">
                <p className="text-xs font-bold uppercase tracking-wide text-sky-100">À faire maintenant</p>
                <p className="mt-2 text-xl font-bold">Identifier les faux liens</p>
                <p className="mt-2 text-sm text-sky-50">Quelques minutes, à votre rythme.</p>
                <span className="mt-5 inline-flex rounded-full bg-white px-4 py-2 text-sm font-semibold text-indigo-700">Commencer</span>
              </div>
              <p className="mt-4 text-xs text-slate-500">Aperçu illustratif.</p>
            </div>
          </div>
        </section>

        {/* 06 bis · Cyber League : l'émulation, en option et sans contrainte. */}
        <section data-reveal id="cyberleague" aria-labelledby="league-titre" className="scroll-mt-24 bg-gradient-to-b from-amber-50 via-white to-white">
          <div className="mx-auto grid max-w-6xl gap-14 px-6 py-24 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-amber-600"><Trophy size={16} aria-hidden />Cyber League · Offre Pro</p>
              <h2 id="league-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Un peu d’émulation, sur la base du volontariat.</h2>
              <p className="mt-5 text-lg leading-8 text-slate-600">Chaque bon réflexe rapporte des points. Les collaborateurs qui le souhaitent se retrouvent dans un classement mensuel, des défis et des badges à débloquer.</p>
              <ul className="mt-8 space-y-4 text-slate-700">
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-amber-500" /><span><strong className="text-slate-900">Participation volontaire.</strong> Personne n’apparaît sans l’avoir choisi, et on peut se retirer à tout moment.</span></li>
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-amber-500" /><span><strong className="text-slate-900">Pseudonyme ou nom.</strong> L’organisation choisit le niveau d’affichage, et chacun peut garder son identité pour lui.</span></li>
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-amber-500" /><span><strong className="text-slate-900">Des défis et des badges.</strong> De quoi donner envie de revenir, sans transformer la sensibilisation en jeu de compétition.</span></li>
              </ul>
            </div>
            <div className="rounded-3xl border border-amber-100 bg-white p-7 shadow-xl shadow-amber-900/5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-700">Podium du mois</span>
                <span>Exemple illustratif, noms fictifs</span>
              </div>
              <ol className="mt-8 grid grid-cols-3 items-end gap-3 text-center">
                <li>
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-200 text-sm font-bold text-slate-700">2</span>
                  <p className="mt-2 text-sm font-semibold text-slate-800">Sofia</p>
                  <div className="mt-3 h-20 rounded-t-2xl bg-gradient-to-t from-slate-300 to-slate-200" />
                </li>
                <li>
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-orange-400 text-base font-bold text-white shadow-md">1</span>
                  <p className="mt-2 text-sm font-semibold text-slate-900">Léa</p>
                  <div className="mt-3 h-28 rounded-t-2xl bg-gradient-to-t from-amber-400 to-amber-300" />
                </li>
                <li>
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-orange-200 text-sm font-bold text-orange-800">3</span>
                  <p className="mt-2 text-sm font-semibold text-slate-800">Marc</p>
                  <div className="mt-3 h-14 rounded-t-2xl bg-gradient-to-t from-orange-300 to-orange-200" />
                </li>
              </ol>
              <ul className="mt-6 divide-y divide-slate-100 rounded-2xl border border-slate-100 text-sm">
                <li className="flex items-center justify-between px-4 py-3"><span className="text-slate-700">4. Thomas</span><span className="font-semibold text-indigo-600">+40 XP</span></li>
                <li className="flex items-center justify-between px-4 py-3"><span className="text-slate-700">5. Vous</span><span className="font-semibold text-indigo-600">+25 XP</span></li>
              </ul>
              <p className="mt-4 text-xs text-slate-500">Exemple illustratif. Aucun classement réel n’est affiché.</p>
            </div>
          </div>
        </section>

        {/* 07 · Personnalisation */}
        <section data-reveal aria-labelledby="perso-titre" className="bg-gradient-to-r from-fuchsia-50 via-indigo-50 to-sky-50">
          <div className="mx-auto max-w-6xl px-6 py-24 text-center">
            <Fingerprint size={28} aria-hidden className="mx-auto text-fuchsia-600" />
            <h2 id="perso-titre" className="mx-auto mt-5 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Chaque collaborateur ne présente pas les mêmes faiblesses.</h2>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-slate-600">Pourquoi lui donner la même formation qu’à son collègue ?</p>
          </div>
        </section>

        {/* 08 · Pour qui */}
        <section data-reveal aria-labelledby="pour-qui-titre" className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Pour qui</p>
          <h2 id="pour-qui-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Conçu d’abord pour les petites organisations.</h2>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {WHO.map((w) => (
              <article key={w.title} className={`rounded-2xl border p-7 shadow-sm ${w.primary ? 'border-indigo-300 bg-gradient-to-b from-indigo-50 to-white ring-2 ring-indigo-500/20' : 'border-slate-200 bg-white'}`}>
                {w.primary && <span className="mb-4 inline-flex rounded-full bg-indigo-600 px-3 py-1 text-xs font-semibold text-white">Cible principale</span>}
                <h3 className="text-lg font-semibold text-slate-900">{w.title}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-600">{w.text}</p>
                {w.href && <Link href={w.href} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:text-indigo-700">En savoir plus →</Link>}
              </article>
            ))}
          </div>
        </section>

        {/* 09 · Sécurité : uniquement ce qui est vrai aujourd'hui. */}
        <section data-reveal aria-labelledby="secu-titre" className="bg-slate-50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <div className="flex items-center gap-3 text-emerald-700"><Lock size={18} aria-hidden /><span className="text-xs font-bold uppercase tracking-[0.18em]">Sécurité et vie privée</span></div>
            <h2 id="secu-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Des données isolées, des accès maîtrisés.</h2>
            <div className="mt-12 grid gap-6 md:grid-cols-3">
              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <h3 className="font-semibold text-slate-900">Isolation par organisation</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Chaque organisation ne voit que ses données. Chaque accès est contrôlé côté serveur.</p>
              </div>
              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <h3 className="font-semibold text-slate-900">Liens personnels</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Les salariés n’ont pas de mot de passe à gérer. Les liens sont conservés sous forme hachée.</p>
              </div>
              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <h3 className="font-semibold text-slate-900">Journal des actions</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Les actions importantes sont journalisées pour la traçabilité.</p>
              </div>
            </div>
          </div>
        </section>

        {/* 10 · CTA final : sur fond clair, une seule action. */}
        <section data-reveal aria-labelledby="cta-titre" className="bg-white">
          <div className="mx-auto max-w-4xl px-6 py-24 text-center">
            <h2 id="cta-titre" className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">Commencez à réduire le risque humain de votre organisation.</h2>
            <p className="mx-auto mt-6 max-w-xl text-lg text-slate-600">Une campagne, un programme automatique, un premier rapport. En 14 jours, vous saurez si la boucle fonctionne pour vous.</p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/signup" className="inline-flex items-center gap-2 rounded-full bg-indigo-600 px-8 py-3.5 font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500">Lancer mon pilote <ArrowRight size={16} aria-hidden /></Link>
              <Link href="/tarification" className="inline-flex items-center rounded-full border border-slate-300 px-8 py-3.5 font-semibold text-slate-800 hover:border-indigo-300 hover:text-indigo-700">Voir les tarifs</Link>
            </div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
