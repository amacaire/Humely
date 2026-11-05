import type { Metadata } from 'next';
import Link from 'next/link';
import { MarketingFooter } from '../../../components/marketing/MarketingFooter';
import { MarketingMotion } from '../../../components/marketing/MarketingMotion';
import { ProductsNavMenu } from '../../../components/marketing/ProductsNavMenu';
import { FeaturesNavMenu } from '../../../components/marketing/FeaturesNavMenu';
import {
  Activity, ArrowRight, Award, Check, CreditCard, FileSpreadsheet, GraduationCap,
  KeySquare, Layers, Link2, LineChart, Mail, MousePointerClick, Radar, Repeat, ShieldAlert, Share2,
  Target, Timer, Users, Users2,
} from 'lucide-react';
import { HumelyLogo } from '../../../components/brand/HumelyLogo';

export const metadata: Metadata = {
  title: 'Fonctionnalités Humely · Simulation, formation et pilotage du risque humain',
  description: 'Tout ce que Humely permet de faire, et comment les modules s’articulent : simulations de phishing personnalisables, formation assignée automatiquement, mesure avant/après et administration par organisation.',
  alternates: { canonical: '/fonctionnalites' },
  openGraph: {
    title: 'Fonctionnalités Humely · Une plateforme, trois modules qui se répondent',
    description: 'Simuler une attaque, former au bon endroit, et vérifier que le comportement change vraiment : voici comment Humely relie les trois.',
    url: '/fonctionnalites',
    type: 'website',
    locale: 'fr_FR',
  },
};

const ARTICULATION = [
  { n: '1', title: 'Simuler', icon: Target, text: 'Une attaque réaliste, envoyée à qui vous voulez.' },
  { n: '2', title: 'Former', icon: GraduationCap, text: 'Le module adapté est proposé à qui en a besoin.' },
  { n: '3', title: 'Mesurer', icon: Activity, text: 'La campagne suivante dit si le réflexe a changé.' },
  { n: '4', title: 'Recommencer', icon: Repeat, text: 'Le programme repart, sans relance manuelle.' },
];

const SIMULATION_FEATURES = [
  { icon: Layers, text: '10 scénarios prêts à l’emploi (Cloud, Finance, RH, IT, Livraison, Visio…), personnalisables bloc par bloc ou générés par IA à partir d’une simple description.' },
  { icon: Users, text: 'Ciblage par collaborateur ou par groupe, envoi immédiat ou programmé à l’avance.' },
  { icon: MousePointerClick, text: 'Suivi complet du parcours : ouverture, clic, page visitée, identifiants saisis (jamais la valeur réelle), signalement.' },
  { icon: Repeat, text: 'Programmes automatiques qui relancent une campagne à intervalle régulier, sans action manuelle.' },
  { icon: LineChart, text: 'Comparaison de plusieurs campagnes et duplication en un clic pour relancer une variante.' },
  { icon: Share2, text: 'Rapport consultable par lien, sans création de compte, pour un comité de direction ou un client.' },
];

const FORMATION_FEATURES = [
  { icon: Layers, text: 'Studio de création : diapositives, quiz scorés, zones cliquables sur un e-mail à examiner, exercice de tri d’une boîte de réception piégée.' },
  { icon: Users, text: 'Assignation individuelle, en masse, ou automatique dès l’arrivée d’un collaborateur dans l’organisation.' },
  { icon: Timer, text: 'Relances automatiques par e-mail pour les formations non terminées, et nouvel essai si le score minimal n’est pas atteint.' },
  { icon: Award, text: 'Certificat PDF téléchargeable à la fin, pour le collaborateur comme pour l’administrateur.' },
  { icon: Target, text: 'Après un clic sur une simulation, une formation en lien avec le scénario concerné est proposée — pas une liste de modules à choisir au hasard.' },
];

const PILOTAGE_FEATURES = [
  { icon: Activity, text: 'Compétences par thème, tendance dans le temps, et un centre d’actions qui indique la priorité suivante avec la donnée qui l’a déclenchée.' },
  { icon: LineChart, text: 'Comparaison de plusieurs campagnes, pour voir si un scénario ou une population progresse vraiment.' },
  { icon: Users2, text: 'Profil de risque par collaborateur et par groupe ou équipe.' },
  { icon: FileSpreadsheet, text: 'Exports CSV et PDF, et rapport consultable par lien sans création de compte.' },
  { icon: Radar, text: 'Sentinel : la sécurité des comptes Microsoft 365 et Active Directory (double authentification, droits élevés, comptes inactifs), en lecture seule.' },
];

const ADMIN_FEATURES = [
  { icon: Users, title: 'Collaborateurs et groupes', text: 'Import en un seul fichier CSV, organisation en groupes ou équipes, actions en masse (statut, réaffectation, suppression).' },
  { icon: KeySquare, title: 'Rôles et permissions', text: 'Propriétaire, Administrateur, Analyste — avec des permissions fines, fonctionnalité par fonctionnalité, au-delà du rôle de base.' },
  { icon: ShieldAlert, title: 'Isolation par organisation', text: 'Chaque organisation ne voit que ses propres collaborateurs, campagnes et formations. Aucune donnée partagée entre clients.' },
];

export default function FonctionnalitesPage() {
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
        {/* Hero */}
        <section data-reveal aria-labelledby="hero-titre" className="relative overflow-hidden bg-gradient-to-b from-indigo-50 via-white to-white">
          <div aria-hidden className="marketing-blob pointer-events-none absolute -left-24 top-10 h-96 w-96 rounded-full bg-indigo-300/40 blur-3xl" />
          <div aria-hidden className="marketing-blob pointer-events-none absolute -right-20 top-40 h-96 w-96 rounded-full bg-amber-200/60 blur-3xl" />
          <div className="relative mx-auto max-w-3xl px-6 pb-20 pt-16 text-center lg:pt-24">
            <p className="inline-flex rounded-full bg-indigo-600 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-white">La plateforme Humely, vue d’ensemble</p>
            <h1 id="hero-titre" className="mt-6 text-4xl font-bold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl">
              Simulez les attaques. Formez vos équipes.{' '}
              <span className="marketing-shimmer bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-500 bg-clip-text text-transparent">Mesurez ce qui change vraiment.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-lg leading-8 text-slate-600">
              Humely réunit la simulation de phishing, la formation ciblée et le pilotage du risque humain dans un seul outil — trois modules conçus pour se répondre, pas trois services à faire communiquer vous-même.
            </p>
            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/signup" className="inline-flex items-center justify-center gap-2 rounded-full bg-indigo-600 px-7 py-3.5 font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500">
                Lancer mon pilote <ArrowRight size={16} aria-hidden />
              </Link>
              <a href="#articulation" className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-7 py-3.5 font-semibold text-slate-800 hover:border-indigo-300 hover:text-indigo-700">Voir comment les modules s’articulent</a>
            </div>
            <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-slate-600">
              <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Accès salariés sans compte</li>
              <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Données isolées par organisation</li>
              <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Journal des actions</li>
            </ul>
          </div>
        </section>

        {/* Comment ça s'articule */}
        <section data-reveal id="articulation" aria-labelledby="articulation-titre" className="scroll-mt-24 bg-indigo-50/60">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Comment les modules s’articulent</p>
            <h2 id="articulation-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Quatre fonctions qui se nourrissent, pas des rapports qu’il faut croiser à la main.</h2>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">
              Une simulation révèle un besoin réel. La formation adaptée est alors proposée — assignée automatiquement dans l’offre Pro, ou en un clic dans l’offre Essentiel. Le pilotage recoupe ensuite les deux pour vérifier si le comportement a vraiment changé d’une campagne à l’autre, et indique quoi faire en priorité.
            </p>
            <ol className="mt-14 grid gap-5 md:grid-cols-4">
              {ARTICULATION.map((s, i) => (
                <li key={s.n} className="marketing-card relative rounded-2xl bg-white p-6 shadow-sm ring-1 ring-indigo-100">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white"><s.icon size={17} aria-hidden /></span>
                    <h3 className="text-base font-semibold text-slate-900">{s.title}</h3>
                  </div>
                  <p className="mt-4 text-sm leading-6 text-slate-600">{s.text}</p>
                  {i < ARTICULATION.length - 1 && (
                    <ArrowRight aria-hidden size={16} className="absolute -right-3 top-1/2 hidden -translate-y-1/2 text-indigo-300 md:block" />
                  )}
                </li>
              ))}
            </ol>
            <Link href="/#boucle" className="mt-10 inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-500">Voir le détail de la boucle Humely en 6 étapes <ArrowRight size={14} aria-hidden /></Link>
          </div>
        </section>

        {/* Pilier 1 : Simulation */}
        <section data-reveal id="simulation" aria-labelledby="simulation-titre" className="scroll-mt-24 mx-auto max-w-6xl px-6 py-24">
          <div className="grid gap-14 lg:grid-cols-2 lg:items-start">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-rose-600"><Target size={14} aria-hidden />Simulations de phishing</p>
              <h2 id="simulation-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Découvrez vos vrais réflexes, pas ceux qu’on espère.</h2>
              <p className="mt-5 text-lg leading-8 text-slate-600">Une charte de sécurité ne dit pas comment un comptable réagirait devant une fausse facture urgente. Humely Simulation envoie de vraies fausses attaques, aussi crédibles qu’une vraie, et explique chaque clic au lieu de le sanctionner.</p>
              <ul className="mt-8 space-y-4">
                {SIMULATION_FEATURES.map((f) => (
                  <li key={f.text} className="flex gap-3 text-sm leading-6 text-slate-700">
                    <f.icon size={18} aria-hidden className="mt-0.5 shrink-0 text-rose-600" />{f.text}
                  </li>
                ))}
              </ul>
              <Link href="/produits/simulation" className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-rose-600 hover:text-rose-500">Découvrir Humely Simulation en détail <ArrowRight size={14} aria-hidden /></Link>
            </div>
            <div className="marketing-card rounded-3xl border border-rose-100 bg-white p-3 shadow-xl shadow-rose-900/10">
              <div className="flex items-center gap-1.5 rounded-t-xl bg-slate-50 px-3 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-300" /><span className="h-2.5 w-2.5 rounded-full bg-amber-300" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
                <span className="ml-3 truncate text-[11px] text-slate-400">Entonnoir — aperçu</span>
              </div>
              <div className="flex flex-wrap gap-2 rounded-b-xl border-t border-slate-100 p-5">
                {['Envoyés', 'Ouverts', 'Cliqués', 'Identifiants saisis', 'Signalés'].map((label, i) => (
                  <span key={label} className="flex items-center gap-2 rounded-full bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-100 text-[10px] font-bold text-rose-700">{i + 1}</span>{label}
                  </span>
                ))}
              </div>
              <p className="px-5 pb-4 text-[11px] text-slate-400">Exemple illustratif du rapport de campagne — une personne qui clique deux fois reste une personne.</p>
            </div>
          </div>
        </section>

        {/* Pilier 2 : Formation */}
        <section data-reveal id="formation" aria-labelledby="formation-titre" className="scroll-mt-24 bg-sky-50/50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <div className="grid gap-14 lg:grid-cols-2 lg:items-start">
              <div>
                <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-sky-600"><GraduationCap size={14} aria-hidden />Formation & sensibilisation</p>
                <h2 id="formation-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Une formation qui s’adapte, pas un module générique envoyé à tous.</h2>
                <p className="mt-5 text-lg leading-8 text-slate-600">Celui qui repère déjà les faux liens n’a pas besoin du même module que celui qui vient de cliquer. Humely Sensibilisation cible, relance et certifie, sans que vous ayez à tenir la liste à jour.</p>
                <ul className="mt-8 space-y-4">
                  {FORMATION_FEATURES.map((f) => (
                    <li key={f.text} className="flex gap-3 text-sm leading-6 text-slate-700">
                      <f.icon size={18} aria-hidden className="mt-0.5 shrink-0 text-sky-600" />{f.text}
                    </li>
                  ))}
                </ul>
                <Link href="/produits/sensibilisation" className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-sky-600 hover:text-sky-500">Découvrir Humely Sensibilisation en détail <ArrowRight size={14} aria-hidden /></Link>
              </div>
              <div className="marketing-card rounded-3xl border border-sky-100 bg-white p-7 shadow-xl shadow-sky-900/10">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Studio de création — types de contenu</p>
                <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
                  {['Diapositive guidée', 'Quiz scoré', 'E-mail à examiner', 'Boîte de réception piégée'].map((label) => (
                    <div key={label} className="flex items-center gap-2 rounded-xl border border-sky-100 bg-sky-50/60 px-3 py-2.5 font-medium text-sky-800">
                      <Mail size={14} aria-hidden className="shrink-0" />{label}
                    </div>
                  ))}
                </div>
                <div className="mt-5 flex items-center gap-2 rounded-xl border border-dashed border-sky-200 bg-white px-4 py-3 text-xs text-slate-500">
                  <Award size={15} aria-hidden className="shrink-0 text-sky-500" />Un certificat PDF est généré automatiquement dès la formation terminée.
                </div>
                <p className="mt-4 text-xs text-slate-500">Aperçu illustratif des blocs disponibles dans le Studio.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Pilier 3 : Pilotage & mesure d'impact — le vrai différenciateur */}
        <section data-reveal id="pilotage" aria-labelledby="pilotage-titre" className="scroll-mt-24 mx-auto max-w-6xl px-6 py-24">
          <div className="grid gap-14 lg:grid-cols-2 lg:items-start">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-amber-700"><Activity size={14} aria-hidden />Pilotage & mesure d’impact</p>
              <h2 id="pilotage-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">La vraie question n’est pas qui a cliqué. C’est : la formation a-t-elle changé le comportement ?</h2>
              <p className="mt-5 text-lg leading-8 text-slate-600">
                Un taux de clic décrit ce qui s’est passé un jour donné. Humely recoupe les campagnes, les formations suivies et les résultats de la campagne suivante pour répondre à la question qui compte réellement : une personne déjà piégée une fois, formée entre-temps, réagit-elle mieux la fois suivante ?
              </p>
              <ul className="mt-8 space-y-4">
                {PILOTAGE_FEATURES.map((f) => (
                  <li key={f.text} className="flex gap-3 text-sm leading-6 text-slate-700">
                    <f.icon size={18} aria-hidden className="mt-0.5 shrink-0 text-amber-600" />{f.text}
                  </li>
                ))}
              </ul>
              <Link href="/produits/sentinel" className="mt-7 mr-6 inline-flex items-center gap-2 text-sm font-semibold text-cyan-700 hover:text-cyan-600">Découvrir Humely Sentinel <ArrowRight size={14} aria-hidden /></Link>
              <Link href="/produits/risques-humains" className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-amber-700 hover:text-amber-600">Découvrir Humely Risques Humains en détail <ArrowRight size={14} aria-hidden /></Link>
            </div>
            <div className="marketing-card rounded-3xl border border-amber-100 bg-white p-7 shadow-xl shadow-amber-900/10">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Vue avant / après — aperçu</p>
              <p className="mt-1 text-[11px] text-slate-400">Parmi les personnes ayant déjà cliqué une fois, comparées sur la campagne suivante.</p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <p className="text-xs font-semibold text-emerald-700">Formées avant le test suivant</p>
                  <p className="mt-1.5 text-2xl font-bold text-slate-950">82 %</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">n’ont pas recliqué</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <p className="text-xs font-semibold text-slate-600">Pas formées avant le test suivant</p>
                  <p className="mt-1.5 text-2xl font-bold text-slate-950">41 %</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">n’ont pas recliqué</p>
                </div>
              </div>
              <p className="mt-4 text-xs text-slate-500">Exemple illustratif, à partir de données fictives.</p>
            </div>
          </div>
        </section>

        {/* Pilier 4 : Administration */}
        <section data-reveal id="administration" aria-labelledby="admin-titre" className="scroll-mt-24 bg-slate-50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-violet-700"><Users size={14} aria-hidden />Administration</p>
            <h2 id="admin-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Une administration pensée pour une petite équipe, pas pour un service IT dédié.</h2>
            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {ADMIN_FEATURES.map((f) => (
                <div key={f.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <f.icon size={18} aria-hidden className="text-violet-600" />
                  <h3 className="mt-3 font-semibold text-slate-900">{f.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{f.text}</p>
                </div>
              ))}
            </div>
            <p className="mt-8 max-w-2xl text-sm leading-6 text-slate-600">
              Un cabinet ou un consultant qui accompagne plusieurs clients ? Découvrez comment gérer plusieurs organisations depuis un seul compte sur <Link href="/partenaire" className="font-semibold text-violet-700 hover:text-violet-600">la page Cabinets &amp; consultants</Link>.
            </p>
          </div>
        </section>

        {/* Renvoi vers les tarifs et la FAQ — pas de duplication du contenu détaillé */}
        <section data-reveal aria-labelledby="suite-titre" className="mx-auto max-w-4xl px-6 py-20 text-center">
          <h2 id="suite-titre" className="text-2xl font-bold tracking-tight text-slate-900">Pour savoir ce qui est inclus dans votre offre, ou si une question reste sans réponse :</h2>
          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/tarification" className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-6 py-3 font-semibold text-slate-800 hover:border-indigo-300 hover:text-indigo-700">
              <CreditCard size={16} aria-hidden />Voir le détail par offre
            </Link>
            <Link href="/faq" className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-6 py-3 font-semibold text-slate-800 hover:border-indigo-300 hover:text-indigo-700">
              <Link2 size={16} aria-hidden />Consulter la FAQ
            </Link>
          </div>
        </section>

        {/* CTA final */}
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
