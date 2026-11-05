import type { Metadata } from 'next';
import Link from 'next/link';
import { MarketingFooter } from '../../../../components/marketing/MarketingFooter';
import { MarketingMotion } from '../../../../components/marketing/MarketingMotion';
import { ProductsNavMenu } from '../../../../components/marketing/ProductsNavMenu';
import { FeaturesNavMenu } from '../../../../components/marketing/FeaturesNavMenu';
import {
  Activity, ArrowRight, Award, BookOpenCheck, Check, Clock3, Hourglass, Link2,
  ListChecks, Mail, MousePointer2, Sparkles, Target, Timer,
} from 'lucide-react';
import { HumelyLogo } from '../../../../components/brand/HumelyLogo';

export const metadata: Metadata = {
  title: 'Humely Sensibilisation · La formation cybersécurité que chaque collaborateur reçoit vraiment',
  description: 'Modules courts et interactifs, assignés automatiquement selon les résultats réels de vos simulations de phishing. Sans compte à créer, avec un certificat à la clé.',
  alternates: { canonical: '/produits/sensibilisation' },
  openGraph: {
    title: 'Humely Sensibilisation · Formation ciblée, pas générique',
    description: 'Après un clic, la bonne réaction n’est pas de sanctionner. C’est de former — automatiquement, et sur le bon sujet.',
    url: '/produits/sensibilisation',
    type: 'website',
    locale: 'fr_FR',
  },
};

const PROBLEMS = [
  { title: 'La même formation pour tout le monde', text: 'Celui qui repère déjà les faux liens s’ennuie. Celui qui a cliqué la semaine dernière reçoit exactement le même module que les autres.', tone: 'bg-rose-500' },
  { title: 'Un module fait une fois, puis oublié', text: 'Sans relance ni vérification, personne ne sait si le réflexe est réellement acquis six mois plus tard.', tone: 'bg-amber-500' },
  { title: 'Assigner et relancer, à la main', text: 'Qui a terminé, qui doit recevoir un rappel, qui vient d’être embauché : une liste de plus à tenir à jour soi-même, chaque mois.', tone: 'bg-violet-500' },
];

const ITEM_TYPES = [
  { label: 'Diapositive', text: 'Contenu pédagogique, avec un temps de lecture minimum pour éviter le clic réflexe sur « Suivant ».' },
  { label: 'Quiz', text: 'QCM, choix multiple ou vrai/faux — chaque réponse, juste ou fausse, est accompagnée d’une explication.' },
  { label: 'E-mail interactif', text: 'Un vrai faux e-mail à explorer : on clique sur l’expéditeur, l’objet, les liens pour identifier ce qui cloche — à son rythme, ou guidé pas à pas.' },
];

const BENEFITS = [
  { title: 'La bonne personne reçoit le bon module', situation: 'Une formation envoyée à toute l’organisation est ignorée par ceux qui n’en ont pas besoin, et insuffisante pour ceux qui cliquent encore.', value: 'Un clic sur une simulation Humely Simulation déclenche l’assignation automatique du module le plus pertinent pour cette personne précise — sans action manuelle de votre part.' },
  { title: 'Un vrai studio de formation, pas un lecteur de PDF', situation: 'Vous voulez un contenu qui s’entraîne sur un cas réel, pas une leçon théorique qu’on lit en diagonale.', value: 'Diapositives, quiz et un format unique — l’e-mail interactif à explorer — avec un aperçu exact de ce que verra l’apprenant avant toute publication.' },
  { title: 'Impossible de passer en accéléré', situation: 'Un module trop rapide à traverser ne garantit pas que le contenu a été lu.', value: 'Chaque diapositive impose un temps de lecture minimum, réinitialisé à chaque visite : personne ne peut cliquer sur « Suivant » sans avoir vraiment regardé.' },
  { title: 'Recommencer n’est jamais un risque', situation: 'Un collaborateur hésite à repasser un module de peur d’obtenir un moins bon score.', value: 'La meilleure tentative est toujours celle qui compte, même après un nouvel essai moins réussi — recommencer ne peut qu’améliorer le résultat enregistré.' },
  { title: 'Une preuve que la personne garde', situation: 'Vous devez documenter que la formation a bien eu lieu, pour un audit, une certification ou simplement pour vous-même.', value: 'Un lien personnel suffit, sans compte à créer. Une fois le module terminé, un certificat PDF est généré et reste à la personne.' },
];

const AUTOMATION = [
  { icon: Target, title: 'Déclenchée par un clic', text: 'Le module le plus pertinent est assigné dès qu’une simulation révèle un besoin réel — pas une case à cocher annuelle.' },
  { icon: Timer, title: 'Relances automatiques', text: 'Un rappel par e-mail, avec un nouveau lien, uniquement pour les personnes qui n’ont pas terminé — jamais pour les autres.' },
  { icon: Link2, title: 'Dès l’arrivée', text: 'Les formations marquées obligatoires sont assignées instantanément à chaque nouvel employé, dès sa création dans l’organisation.' },
  { icon: Mail, title: 'E-mails à votre image', text: 'Expéditeur, objet et contenu des e-mails d’invitation et de rappel peuvent être personnalisés à la marque de votre organisation.' },
];

const USE_CASES = [
  { title: 'Former uniquement ceux qui en ont besoin', text: 'Après une campagne Simulation, seules les personnes ayant cliqué reçoivent le module correspondant — pas toute l’organisation.' },
  { title: 'Onboarding sécurité automatique', text: 'Chaque nouvelle recrue reçoit sa formation obligatoire dès son premier jour, sans action de votre part.' },
  { title: 'Vérifier qu’un réflexe est acquis', text: 'Un module terminé peut être suivi d’un nouvel exercice de simulation, pour confirmer que la leçon a vraiment été retenue.' },
  { title: 'Documenter la conformité', text: 'Rapports de complétion par personne ou par groupe, et certificat individuel téléchargeable pour chaque module terminé.' },
];

export default function SensibilisationPage() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <MarketingMotion />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <Link href="/" aria-label="Humely, accueil"><HumelyLogo height={34} priority /></Link>
          <nav aria-label="Principal" className="hidden items-center gap-6 md:flex">
            <ProductsNavMenu />
            <FeaturesNavMenu />
            <Link href="/tarification" className="text-sm font-medium text-slate-600 hover:text-indigo-600">Tarifs</Link>
            <Link href="/faq" className="text-sm font-medium text-slate-600 hover:text-indigo-600">FAQ</Link>
            <Link href="/partenaire" className="text-sm font-medium text-slate-600 hover:text-indigo-600">Cabinets</Link>
            <Link href="/contact" className="text-sm font-medium text-slate-600 hover:text-indigo-600">Contact</Link>
          </nav>
          <div className="flex items-center gap-3">
            <Link href="/login" className="hidden rounded-full px-4 py-2 text-sm font-medium text-slate-700 hover:text-indigo-600 sm:inline-flex">Connexion</Link>
            <Link href="/signup" className="rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500">Démarrer</Link>
          </div>
        </div>
      </header>

      <div id="contenu">
        {/* Hero */}
        <section data-reveal aria-labelledby="hero-titre" className="relative overflow-hidden bg-gradient-to-b from-sky-50 via-white to-white">
          <div aria-hidden className="marketing-blob pointer-events-none absolute -left-24 top-10 h-96 w-96 rounded-full bg-sky-200/50 blur-3xl" />
          <div aria-hidden className="marketing-blob pointer-events-none absolute -right-20 top-40 h-96 w-96 rounded-full bg-violet-200/50 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl gap-14 px-6 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-24">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-sky-600 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-white"><BookOpenCheck size={13} aria-hidden />Humely Sensibilisation · Pour RH, DSI et managers</p>
              <h1 id="hero-titre" className="mt-6 text-4xl font-bold leading-[1.15] tracking-tight text-slate-900 sm:text-5xl">
                Formez chaque collaborateur sur le réflexe précis qui lui manque, <span className="marketing-shimmer bg-gradient-to-r from-sky-600 via-indigo-600 to-violet-600 bg-clip-text text-transparent">pas sur un module générique.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
                Humely Sensibilisation construit des modules courts — diapositives, quiz, e-mails à explorer — assignés automatiquement selon les résultats réels de vos simulations de phishing. Sans compte à créer, avec un certificat à la clé.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link href="/signup" className="inline-flex items-center justify-center gap-2 rounded-full bg-sky-600 px-7 py-3.5 font-semibold text-white shadow-lg shadow-sky-600/25 hover:bg-sky-500">
                  Créer mon premier module <ArrowRight size={16} aria-hidden />
                </Link>
                <a href="#demo" className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-7 py-3.5 font-semibold text-slate-800 hover:border-sky-300 hover:text-sky-700">Voir le studio</a>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Sans compte pour l’apprenant</li>
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Assignation automatique</li>
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Certificat à la fin</li>
              </ul>
            </div>

            {/* Hero mockup: a course-player card. */}
            <div className="marketing-card rounded-3xl border border-sky-100 bg-white p-7 shadow-2xl shadow-sky-900/10">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">Reconnaître un lien suspect</span>
                <span className="text-slate-400">2 / 5</span>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full w-2/5 rounded-full bg-sky-500" /></div>
              <div className="mt-6 rounded-2xl border border-sky-100 bg-sky-50/60 p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-sky-700">Question</p>
                <p className="mt-2 text-sm font-semibold text-slate-900">Ce lien pointe vers « cloud-office-secure.com ». Que faites-vous ?</p>
                <div className="mt-4 space-y-2">
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700"><Check size={13} aria-hidden />Je vérifie le domaine avant de cliquer</div>
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500">Je clique, l’e-mail semble officiel</div>
                </div>
                <p className="mt-3 text-xs leading-5 text-slate-600"><strong className="text-emerald-700">Bonne réponse.</strong> Le vrai domaine de votre fournisseur ne contient jamais « -secure » ajouté après coup.</p>
              </div>
              <div className="mt-5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs text-slate-400"><Hourglass size={13} aria-hidden />Lecture validée</span>
                <span className="rounded-full bg-sky-600 px-4 py-2 text-xs font-semibold text-white">Continuer</span>
              </div>
              <p className="mt-4 text-center text-[11px] text-slate-400">Exemple illustratif d’un module du studio Sensibilisation.</p>
            </div>
          </div>
        </section>

        {/* Problem */}
        <section data-reveal aria-labelledby="probleme-titre" className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-rose-600">Le problème</p>
          <h2 id="probleme-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">La formation annuelle générique ne change pas un comportement.</h2>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Pour une PME sans équipe formation dédiée, administrer qui doit refaire quoi — et vérifier que ça a vraiment servi — devient vite une charge qu’on repousse.</p>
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

        {/* Studio demo */}
        <section data-reveal id="demo" aria-labelledby="demo-titre" className="scroll-mt-24 bg-sky-50/50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-600">Le studio</p>
            <h2 id="demo-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Trois formats de contenu, pas une leçon à lire en diagonale.</h2>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {ITEM_TYPES.map((t) => (
                <div key={t.label} className="marketing-card rounded-2xl border border-sky-100 bg-white p-7 shadow-sm">
                  <h3 className="text-lg font-semibold text-slate-900">{t.label}</h3>
                  <p className="mt-3 text-sm leading-6 text-slate-600">{t.text}</p>
                </div>
              ))}
            </div>
            <div className="mt-8 rounded-2xl border border-dashed border-sky-300 bg-white p-6">
              <div className="flex items-start gap-3">
                <MousePointer2 size={20} aria-hidden className="mt-0.5 shrink-0 text-sky-600" />
                <p className="text-sm leading-6 text-slate-700"><strong className="text-slate-900">L’e-mail interactif, en pratique :</strong> l’apprenant explore un faux e-mail affiché à l’écran — expéditeur, objet, pièce jointe, liens — et identifie lui-même les zones suspectes, en mode libre ou guidé pas à pas. Un entraînement sur un cas, pas sur une définition.</p>
              </div>
            </div>
          </div>
        </section>

        {/* AI */}
        <section data-reveal aria-labelledby="ia-titre" className="mx-auto max-w-6xl px-6 py-24">
          <div className="grid gap-14 lg:grid-cols-2 lg:items-center">
            <div className="rounded-3xl border border-violet-100 bg-gradient-to-b from-violet-50 to-white p-7 shadow-xl shadow-violet-900/5 lg:order-2">
              <div className="flex items-center gap-2.5 text-violet-700"><Sparkles size={18} aria-hidden /><span className="text-xs font-bold uppercase tracking-wide">Assistant Humely</span></div>
              <p className="mt-4 text-sm leading-6 text-slate-700">Décrivez le sujet à couvrir dans le chat de l’assistant — l’IA rédige un brouillon complet : diapositives, points clés, conseils de sécurité, quiz et résumé, directement dans le studio.</p>
              <p className="mt-4 text-xs text-slate-500">Le brouillon n’est jamais publié automatiquement : il reste à relire et ajuster comme n’importe quel module créé à la main.</p>
            </div>
            <div className="lg:order-1">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-600">Création assistée</p>
              <h2 id="ia-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Un premier brouillon de module en quelques secondes.</h2>
              <p className="mt-5 text-lg leading-8 text-slate-600">Partez d’une structure déjà posée plutôt que d’une page blanche — l’essentiel de votre temps reste consacré à l’ajustement, pas à la rédaction de zéro.</p>
            </div>
          </div>
        </section>

        {/* Benefits — situation → valeur */}
        <section data-reveal aria-labelledby="benefices-titre" className="bg-slate-50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-600">Ce que ça change pour vous</p>
            <h2 id="benefices-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Cinq situations où Humely Sensibilisation fait la différence.</h2>
            <div className="mt-14 space-y-5">
              {BENEFITS.map((b, i) => (
                <div key={b.title} className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:flex-row sm:items-start">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sm font-bold text-sky-700">{String(i + 1).padStart(2, '0')}</span>
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">{b.title}</h3>
                    <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{b.situation}</p>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{b.value}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Automation grid */}
        <section data-reveal aria-labelledby="auto-titre" className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-600">Automatisation</p>
          <h2 id="auto-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Vous ne gérez pas des listes. Vous décidez une fois, Sensibilisation exécute.</h2>
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {AUTOMATION.map((a) => (
              <div key={a.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-100 text-violet-700"><a.icon size={18} aria-hidden /></span>
                <h3 className="mt-4 text-sm font-semibold text-slate-900">{a.title}</h3>
                <p className="mt-2 text-xs leading-5 text-slate-600">{a.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Use cases */}
        <section data-reveal aria-labelledby="usages-titre" className="bg-sky-50/50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-600">Dans votre quotidien</p>
            <h2 id="usages-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Quatre façons de s’en servir au quotidien.</h2>
            <div className="mt-14 grid gap-5 md:grid-cols-2">
              {USE_CASES.map((u) => (
                <article key={u.title} className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
                  <h3 className="text-lg font-semibold text-slate-900">{u.title}</h3>
                  <p className="mt-3 text-sm leading-6 text-slate-600">{u.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Cross-module — différenciation explicite */}
        <section data-reveal aria-labelledby="ecosysteme-titre" className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Dans l’écosystème Humely</p>
          <h2 id="ecosysteme-titre" className="mt-4 max-w-2xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Sensibilisation fait progresser. Elle ne teste pas, et ne pilote pas — deux modules complémentaires s’en chargent.</h2>
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            <Link href="/produits/simulation" className="group marketing-card rounded-2xl border border-rose-200 bg-white p-7 shadow-sm">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-rose-700"><Target size={18} aria-hidden /></span>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">Humely Simulation</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">La source du signal : chaque simulation révèle qui a besoin de quel module.</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-rose-700 group-hover:gap-2.5">Découvrir Simulation <ArrowRight size={14} aria-hidden /></span>
            </Link>
            <Link href="/produits/risques-humains" className="group marketing-card rounded-2xl border border-amber-200 bg-white p-7 shadow-sm">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700"><Activity size={18} aria-hidden /></span>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">Humely Risques Humains</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">Les formations terminées font partie des signaux qui construisent la vue d’ensemble.</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 group-hover:gap-2.5">Découvrir Risques Humains <ArrowRight size={14} aria-hidden /></span>
            </Link>
          </div>
        </section>

        {/* Reassurance */}
        <section data-reveal aria-labelledby="confiance-titre" className="bg-slate-50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <div className="flex items-center gap-3 text-emerald-700"><Award size={18} aria-hidden /><span className="text-xs font-bold uppercase tracking-[0.18em]">Pensé pour l’apprenant</span></div>
            <h2 id="confiance-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Une expérience qui accompagne, pas qui surveille.</h2>
            <div className="mt-12 grid gap-6 md:grid-cols-3">
              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <Clock3 size={18} aria-hidden className="text-sky-600" />
                <h3 className="mt-3 font-semibold text-slate-900">À son rythme</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Aucun compte à créer, un lien personnel suffit, accessible depuis n’importe quel appareil.</p>
              </div>
              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <ListChecks size={18} aria-hidden className="text-sky-600" />
                <h3 className="mt-3 font-semibold text-slate-900">Jamais de retour en arrière</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">La meilleure tentative est toujours celle qui compte, même après un nouvel essai moins réussi.</p>
              </div>
              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <Award size={18} aria-hidden className="text-sky-600" />
                <h3 className="mt-3 font-semibold text-slate-900">Une preuve à garder</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Un certificat PDF généré à la fin de chaque module terminé, téléchargeable par l’apprenant.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section data-reveal aria-labelledby="cta-titre" className="relative overflow-hidden bg-gradient-to-br from-sky-600 via-indigo-600 to-violet-600">
          <div className="relative mx-auto max-w-4xl px-6 py-24 text-center">
            <h2 id="cta-titre" className="text-3xl font-bold tracking-tight text-white sm:text-5xl">Créez votre premier module aujourd’hui.</h2>
            <p className="mx-auto mt-6 max-w-xl text-lg text-sky-100">Un sujet, un brouillon généré par l’IA ou construit à la main, et une assignation qui se fera ensuite toute seule.</p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/signup" className="inline-flex items-center gap-2 rounded-full bg-white px-8 py-3.5 font-semibold text-sky-700 shadow-lg hover:bg-sky-50">Lancer mon pilote <ArrowRight size={16} aria-hidden /></Link>
              <Link href="/tarification" className="inline-flex items-center rounded-full border border-white/40 px-8 py-3.5 font-semibold text-white hover:bg-white/10">Voir les tarifs</Link>
            </div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
