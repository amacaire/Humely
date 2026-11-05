import type { Metadata } from 'next';
import Link from 'next/link';
import { MarketingFooter } from '../../../../components/marketing/MarketingFooter';
import { MarketingMotion } from '../../../../components/marketing/MarketingMotion';
import { ProductsNavMenu } from '../../../../components/marketing/ProductsNavMenu';
import { FeaturesNavMenu } from '../../../../components/marketing/FeaturesNavMenu';
import {
  ArrowRight, Check, Clock, GraduationCap, ImagePlus, KeyRound,
  LayoutTemplate, Lock, Mail, MousePointerClick, Activity, ShieldAlert, Sparkles, Target, Wand2,
} from 'lucide-react';
import { HumelyLogo } from '../../../../components/brand/HumelyLogo';

export const metadata: Metadata = {
  title: 'Humely Simulation · Testez vos équipes avec de vraies fausses attaques de phishing',
  description: 'Humely Simulation envoie à vos collaborateurs des e-mails et pages de phishing réalistes, puis révèle et explique immédiatement chaque clic. Scénarios prêts à l’emploi, éditeur visuel, génération par IA.',
  alternates: { canonical: '/produits/simulation' },
  openGraph: {
    title: 'Humely Simulation · Simulations de phishing réalistes',
    description: 'La seule façon fiable de savoir si votre équipe repérerait une vraie attaque : lui en envoyer une, sans risque.',
    url: '/produits/simulation',
    type: 'website',
    locale: 'fr_FR',
  },
};

const PROBLEMS = [
  { title: 'Personne ne sait ce qui se passerait vraiment', text: 'Une charte de sécurité ou une présentation annuelle ne dit pas comment un comptable réagirait devant une fausse facture urgente, le jour où elle arrive dans sa boîte.', tone: 'bg-rose-500' },
  { title: 'Les tests trop grossiers faussent le résultat', text: 'Un faux e-mail mal écrit se repère immédiatement — il teste la méfiance envers Humely, pas les réflexes face à une vraie attaque.', tone: 'bg-amber-500' },
  { title: 'Construire un scénario crédible prend du temps', text: 'Rédiger un e-mail piégeant, créer une page de destination, cibler les bonnes personnes : une tâche technique de plus, vite reportée.', tone: 'bg-violet-500' },
];

const CATEGORIES = [
  { label: 'Identité & Cloud', example: '« Session professionnelle à valider »' },
  { label: 'Finance & Comptabilité', example: '« Nouvelle facture FA-2026-0417 disponible »' },
  { label: 'Ressources humaines', example: '« Votre document RH est disponible »' },
  { label: 'IT & Sécurité', example: '« Votre accès professionnel nécessite une vérification »' },
  { label: 'Livraison', example: '« Votre colis n’a pas pu être livré »' },
  { label: 'Visioconférence & Outils', example: '« Invitation à rejoindre une réunion »' },
];

const BLOCKS = [
  { icon: Mail, label: 'En-tête & texte', text: 'Titres, paragraphes, boutons d’action — avec vos variables : {{first_name}}, {{company_name}}, {{link}}.' },
  { icon: KeyRound, label: 'Identifiants', text: 'Un vrai champ identifiant / mot de passe, pour tester la vigilance sur une fausse page de connexion.' },
  { icon: ShieldAlert, label: 'Code de vérification', text: 'Simule même une demande de code MFA — l’un des scénarios les plus crédibles aujourd’hui.' },
  { icon: Lock, label: 'Connexion SSO', text: 'Faux boutons Google, Apple ou Microsoft, pour les scénarios d’usurpation de fournisseur d’identité.' },
];

const BENEFITS = [
  { title: 'Un test qui ressemble à une vraie attaque', situation: 'Vous voulez mesurer un réflexe réel, pas une réaction de méfiance envers un exercice.', value: 'Dix scénarios prêts à l’emploi, classés par contexte métier (IT, Finance, RH, Livraison, Cloud…), avec un objectif pédagogique précis : identifier un lien suspect, vérifier un expéditeur, résister à l’urgence.' },
  { title: 'Votre propre piège, sans développeur', situation: 'Les modèles existants ne couvrent pas votre cas précis — un prestataire que vous utilisez vraiment, un format interne spécifique.', value: 'Un éditeur visuel par glisser-déposer pour construire l’e-mail ou la page exacte dont vous avez besoin, ou une description en langage courant (voire une image de référence) pour laisser l’IA générer un premier brouillon.' },
  { title: 'Un clic qui enseigne au lieu de punir', situation: 'Vous redoutez qu’un test de phishing crée de la défiance envers l’équipe sécurité.', value: 'La personne qui clique est immédiatement redirigée vers une page qui explique ce qu’il fallait repérer — jamais un message culpabilisant, jamais un classement visible par ses collègues.' },
  { title: 'La suite se déclenche toute seule', situation: 'Vous n’avez pas le temps d’assigner une formation à chaque personne qui a cliqué.', value: 'Le clic déclenche automatiquement l’assignation du module Humely Sensibilisation le plus adapté, sans intervention de votre part.' },
  { title: 'Le rapport repère ce qui mérite votre attention', situation: 'Vous n’avez pas le temps d’éplucher un tableau de chiffres après chaque campagne.', value: 'Taux de clic élevé, identifiants soumis, faible taux de signalement : les points critiques sont mis en évidence automatiquement dans le rapport.' },
];

const FUNNEL = [
  { label: 'Envoyés', hint: 'Personnes ciblées par la campagne' },
  { label: 'Ouverts', hint: 'Ont ouvert le message' },
  { label: 'Cliqués', hint: 'Ont suivi le lien piégé' },
  { label: 'Identifiants saisis', hint: 'Sont allées jusqu’au bout du piège' },
  { label: 'Signalés', hint: 'Ont repéré et signalé le message' },
];

const USE_CASES = [
  { title: 'Mesurer un point de départ', text: 'Lancez une première campagne sur un échantillon de l’organisation, pour savoir où vous en êtes réellement avant de construire un programme.' },
  { title: 'Réagir à une alerte sectorielle', text: 'Une vague de phishing cible votre secteur ? Adaptez un scénario existant en quelques minutes et vérifiez la vigilance réelle de vos équipes.' },
  { title: 'Cibler une population sensible', text: 'La comptabilité manipule des virements, la RH des documents confidentiels : testez-les avec un scénario taillé pour leur quotidien exact.' },
  { title: 'Programmer sans y repenser', text: 'Planifiez une campagne à l’avance : elle se lance au moment prévu, sans action manuelle le jour J.' },
];

export default function SimulationPage() {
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
        {/* Hero — ce que fait le produit, pour qui, et pourquoi, en une vue. */}
        <section data-reveal aria-labelledby="hero-titre" className="relative overflow-hidden bg-gradient-to-b from-rose-50 via-white to-white">
          <div aria-hidden className="marketing-blob pointer-events-none absolute -left-24 top-10 h-96 w-96 rounded-full bg-rose-200/50 blur-3xl" />
          <div aria-hidden className="marketing-blob pointer-events-none absolute -right-20 top-40 h-96 w-96 rounded-full bg-indigo-200/50 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl gap-14 px-6 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-24">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-white"><Target size={13} aria-hidden />Humely Simulation · Pour RSSI, DSI et dirigeants de PME</p>
              <h1 id="hero-titre" className="mt-6 text-4xl font-bold leading-[1.15] tracking-tight text-slate-900 sm:text-5xl">
                Envoyez de fausses attaques de phishing à vos équipes, <span className="marketing-shimmer bg-gradient-to-r from-rose-600 via-indigo-600 to-violet-600 bg-clip-text text-transparent">avant qu’une vraie ne le fasse.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
                Humely Simulation crée et envoie de faux e-mails et de fausses pages de connexion aussi crédibles qu’une vraie attaque. Chaque clic déclenche une explication immédiate — jamais une sanction — et prépare automatiquement la formation adaptée.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link href="/signup" className="inline-flex items-center justify-center gap-2 rounded-full bg-rose-600 px-7 py-3.5 font-semibold text-white shadow-lg shadow-rose-600/25 hover:bg-rose-500">
                  Lancer ma première simulation <ArrowRight size={16} aria-hidden />
                </Link>
                <a href="#demo" className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-7 py-3.5 font-semibold text-slate-800 hover:border-rose-300 hover:text-rose-700">Voir un scénario</a>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />10 scénarios prêts à l’emploi</li>
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Éditeur visuel, sans code</li>
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Génération par IA</li>
              </ul>
            </div>

            {/* Hero mockup: a simulated phishing e-mail inside a browser-style chrome. */}
            <div className="marketing-card rounded-3xl border border-rose-100 bg-white p-3 shadow-2xl shadow-rose-900/10">
              <div className="flex items-center gap-1.5 rounded-t-xl bg-slate-50 px-3 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-300" /><span className="h-2.5 w-2.5 rounded-full bg-amber-300" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
                <span className="ml-3 truncate text-[11px] text-slate-400">Aperçu — Identité &amp; Cloud</span>
              </div>
              <div className="rounded-b-xl border-t border-slate-100 p-5">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">CS</span>
                  <div className="min-w-0 text-xs">
                    <p className="truncate font-semibold text-slate-800">Cloud Office &lt;no-reply@cloud-office-secure.com&gt;</p>
                    <p className="truncate text-slate-400">à vous</p>
                  </div>
                  <span className="ml-auto shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">Urgent</span>
                </div>
                <p className="mt-4 text-sm font-semibold text-slate-900">Session professionnelle à valider</p>
                <p className="mt-2 text-xs leading-5 text-slate-500">Bonjour, votre session a expiré pour des raisons de sécurité. Merci de vous reconnecter pour continuer à accéder à vos documents.</p>
                <span className="mt-4 inline-flex rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">Se reconnecter</span>
                <div className="mt-5 rounded-xl border border-dashed border-rose-200 bg-rose-50/60 px-3 py-2.5 text-[11px] text-rose-700">
                  <span className="font-bold">Si ceci était réel :</span> expéditeur inconnu, urgence artificielle, lien qui ne pointe pas vers votre vrai portail.
                </div>
              </div>
              <p className="px-2 pb-1 pt-3 text-center text-[11px] text-slate-400">Exemple illustratif construit avec l’éditeur Simulation.</p>
            </div>
          </div>
        </section>

        {/* Problem */}
        <section data-reveal aria-labelledby="probleme-titre" className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-rose-600">Le problème</p>
          <h2 id="probleme-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">On ne connaît les réflexes de son équipe que le jour où il est trop tard.</h2>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Pour un dirigeant ou un RSSI de PME sans équipe dédiée, c’est le risque le plus difficile à évaluer : il reste invisible jusqu’au jour de l’incident.</p>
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

        {/* Scenario library demo */}
        <section data-reveal id="demo" aria-labelledby="demo-titre" className="scroll-mt-24 bg-rose-50/50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-rose-600">Bibliothèque de scénarios</p>
            <h2 id="demo-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Des scénarios que vos équipes croiseraient vraiment.</h2>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Chaque modèle vise un réflexe précis : repérer un lien suspect, vérifier un expéditeur, résister à l’urgence, confirmer une demande de virement.</p>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {CATEGORIES.map((c) => (
                <div key={c.label} className="marketing-card rounded-2xl border border-rose-100 bg-white p-5 shadow-sm">
                  <p className="text-xs font-bold uppercase tracking-wide text-rose-600">{c.label}</p>
                  <p className="mt-2 text-sm text-slate-700">{c.example}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Editor + AI */}
        <section data-reveal aria-labelledby="editeur-titre" className="mx-auto max-w-6xl px-6 py-24">
          <div className="grid gap-14 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Éditeur visuel</p>
              <h2 id="editeur-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Construisez votre propre piège, bloc par bloc.</h2>
              <p className="mt-5 text-lg leading-8 text-slate-600">Quand un modèle existant ne colle pas à votre contexte, glissez-déposez des blocs de contenu pour composer un faux e-mail ou une fausse page de destination, sans toucher une ligne de code.</p>
              <ul className="mt-8 grid gap-4 sm:grid-cols-2">
                {BLOCKS.map((b) => (
                  <li key={b.label} className="flex gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4">
                    <b.icon size={18} aria-hidden className="mt-0.5 shrink-0 text-indigo-600" />
                    <span><strong className="block text-sm text-slate-900">{b.label}</strong><span className="mt-1 block text-xs leading-5 text-slate-600">{b.text}</span></span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-3xl border border-indigo-100 bg-gradient-to-b from-indigo-50 to-white p-7 shadow-xl shadow-indigo-900/5">
              <div className="flex items-center gap-2.5 text-indigo-700"><Wand2 size={18} aria-hidden /><span className="text-xs font-bold uppercase tracking-wide">Générer avec l’IA</span></div>
              <p className="mt-4 text-sm leading-6 text-slate-700">Décrivez le scénario souhaité — « un e-mail urgent de la DSI qui demande de changer un mot de passe » — et un brouillon de template prêt à ajuster est généré en quelques secondes.</p>
              <div className="mt-5 flex items-center gap-2 rounded-xl border border-dashed border-indigo-200 bg-white px-4 py-3 text-xs text-slate-500">
                <ImagePlus size={15} aria-hidden className="shrink-0 text-indigo-500" />Ou joignez une capture d’écran de référence : l’IA en reproduit la mise en page.
              </div>
              <div className="mt-5 flex items-center gap-2 rounded-xl border border-dashed border-indigo-200 bg-white px-4 py-3 text-xs text-slate-500">
                <Sparkles size={15} aria-hidden className="shrink-0 text-indigo-500" />« Optimiser le prompt » transforme une idée sommaire en brief détaillé avant génération.
              </div>
              <p className="mt-4 text-xs text-slate-500">Rien n’est publié automatiquement : le brouillon reste à valider dans l’éditeur.</p>
            </div>
          </div>
        </section>

        {/* Teachable moment */}
        <section data-reveal aria-labelledby="declic-titre" className="bg-gradient-to-r from-indigo-50 via-white to-rose-50">
          <div className="mx-auto grid max-w-6xl gap-14 px-6 py-24 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Au moment du clic</p>
              <h2 id="declic-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Un clic n’est jamais un piège qui se referme pour de bon.</h2>
              <p className="mt-5 text-lg leading-8 text-slate-600">La personne qui clique est redirigée instantanément vers une page qui révèle la simulation et explique, concrètement, ce qu’il fallait repérer.</p>
              <ul className="mt-8 space-y-4 text-slate-700">
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-indigo-600" />Aucun message culpabilisant, aucun classement rendu public.</li>
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-indigo-600" />La formation adaptée (Humely Sensibilisation) est assignée automatiquement à partir de ce moment.</li>
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-indigo-600" />Un lien d’accès à usage unique, sans compte à créer pour la personne.</li>
              </ul>
            </div>
            <div className="rounded-3xl border border-indigo-100 bg-white p-7 shadow-xl shadow-indigo-900/5">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Page de révélation — aperçu</p>
              <div className="mt-5 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-rose-500 p-6 text-white">
                <p className="text-xs font-bold uppercase tracking-wide text-indigo-100">Ceci était une simulation</p>
                <p className="mt-2 text-lg font-bold">Trois indices que vous pouviez repérer</p>
                <ul className="mt-3 space-y-1.5 text-sm text-indigo-50">
                  <li>· Un expéditeur qui n’est pas votre vrai fournisseur</li>
                  <li>· Une urgence créée artificiellement</li>
                  <li>· Un lien qui ne mène pas vers votre portail habituel</li>
                </ul>
                <span className="mt-5 inline-flex rounded-full bg-white px-4 py-2 text-sm font-semibold text-indigo-700">Continuer vers ma formation</span>
              </div>
              <p className="mt-4 text-xs text-slate-500">Aperçu illustratif.</p>
            </div>
          </div>
        </section>

        {/* Benefits — situation → valeur, pas une liste technique */}
        <section data-reveal aria-labelledby="benefices-titre" className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-rose-600">Ce que ça change pour vous</p>
          <h2 id="benefices-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Cinq situations où Humely Simulation fait la différence.</h2>
          <div className="mt-14 space-y-5">
            {BENEFITS.map((b, i) => (
              <div key={b.title} className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:flex-row sm:items-start">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-sm font-bold text-rose-700">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">{b.title}</h3>
                  <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{b.situation}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{b.value}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Reporting funnel */}
        <section data-reveal aria-labelledby="rapport-titre" className="bg-slate-50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Rapport de campagne</p>
            <h2 id="rapport-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Un entonnoir clair, personne comptée une seule fois.</h2>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Une personne qui clique deux fois reste une personne. Les groupes de moins de deux destinataires ne sont jamais affichés — pas assez de monde pour que le chiffre veuille dire quelque chose.</p>
            <div className="mt-12 overflow-x-auto">
              <div className="flex min-w-[640px] items-stretch gap-3">
                {FUNNEL.map((f, i) => (
                  <div key={f.label} className="flex-1 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700">{i + 1}</span>
                    <p className="mt-3 text-sm font-semibold text-slate-900">{f.label}</p>
                    <p className="mt-1 text-xs leading-5 text-slate-500">{f.hint}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-rose-100 px-3.5 py-1.5 text-xs font-semibold text-rose-700"><ShieldAlert size={13} aria-hidden />Taux de clic &gt; 25 % signalé automatiquement</span>
              <span className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3.5 py-1.5 text-xs font-semibold text-amber-700"><KeyRound size={13} aria-hidden />Identifiants soumis &gt; 10 % mis en avant</span>
              <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3.5 py-1.5 text-xs font-semibold text-emerald-700"><Activity size={13} aria-hidden />Taux de signalement &lt; 10 % repéré</span>
            </div>
            <p className="mt-4 text-xs text-slate-500">Seuils illustratifs du mécanisme de mise en évidence automatique des points d’attention.</p>
          </div>
        </section>

        {/* Use cases */}
        <section data-reveal aria-labelledby="usages-titre" className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-rose-600">Dans votre quotidien</p>
          <h2 id="usages-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Quatre façons de s’en servir, dès la première semaine.</h2>
          <div className="mt-14 grid gap-5 md:grid-cols-2">
            {USE_CASES.map((u) => (
              <article key={u.title} className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
                <h3 className="text-lg font-semibold text-slate-900">{u.title}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-600">{u.text}</p>
              </article>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap gap-5 text-sm text-slate-600">
            <span className="flex items-center gap-2"><Clock size={16} aria-hidden className="text-indigo-600" />Campagnes programmées à l’avance, lancées automatiquement à la date prévue</span>
            <span className="flex items-center gap-2"><Lock size={16} aria-hidden className="text-indigo-600" />Historique figé : le contenu envoyé ne change jamais, même si le modèle évolue ensuite</span>
          </div>
        </section>

        {/* Cross-module — différenciation explicite */}
        <section data-reveal aria-labelledby="ecosysteme-titre" className="bg-gradient-to-br from-rose-50 via-white to-amber-50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Dans l’écosystème Humely</p>
            <h2 id="ecosysteme-titre" className="mt-4 max-w-2xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Simulation révèle le besoin. Elle ne forme pas, et ne pilote pas — deux modules complémentaires s’en chargent.</h2>
            <div className="mt-12 grid gap-5 md:grid-cols-2">
              <Link href="/produits/sensibilisation" className="group marketing-card rounded-2xl border border-sky-200 bg-white p-7 shadow-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-100 text-sky-700"><GraduationCap size={18} aria-hidden /></span>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">Humely Sensibilisation</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Chaque clic déclenche automatiquement la formation adaptée — sans que vous ayez à l’assigner.</p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 group-hover:gap-2.5">Découvrir Sensibilisation <ArrowRight size={14} aria-hidden /></span>
              </Link>
              <Link href="/produits/risques-humains" className="group marketing-card rounded-2xl border border-amber-200 bg-white p-7 shadow-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700"><Activity size={18} aria-hidden /></span>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">Humely Risques Humains</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Les résultats de chaque campagne nourrissent une vue d’ensemble claire, avec les actions à prioriser.</p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 group-hover:gap-2.5">Découvrir Risques Humains <ArrowRight size={14} aria-hidden /></span>
              </Link>
            </div>
          </div>
        </section>

        {/* Reassurance */}
        <section data-reveal aria-labelledby="confiance-titre" className="mx-auto max-w-6xl px-6 py-24">
          <div className="flex items-center gap-3 text-emerald-700"><Lock size={18} aria-hidden /><span className="text-xs font-bold uppercase tracking-[0.18em]">Confiance</span></div>
          <h2 id="confiance-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Pensé pour tester sans braquer.</h2>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            <div className="rounded-2xl bg-slate-50 p-6">
              <MousePointerClick size={18} aria-hidden className="text-emerald-600" />
              <h3 className="mt-3 font-semibold text-slate-900">Jamais de sanction affichée</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">Le clic déclenche une page pédagogique, pas un signalement public ni une note individuelle.</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-6">
              <ShieldAlert size={18} aria-hidden className="text-emerald-600" />
              <h3 className="mt-3 font-semibold text-slate-900">Historique figé pour l’audit</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">Le contenu exact envoyé lors d’une campagne reste conservé tel quel, même si le modèle d’origine est modifié ensuite.</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-6">
              <LayoutTemplate size={18} aria-hidden className="text-emerald-600" />
              <h3 className="mt-3 font-semibold text-slate-900">Formulaires neutralisés</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">Les pages de destination ne collectent jamais la donnée réellement saisie par un collaborateur.</p>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section data-reveal aria-labelledby="cta-titre" className="relative overflow-hidden bg-gradient-to-br from-rose-600 via-indigo-600 to-violet-600">
          <div className="relative mx-auto max-w-4xl px-6 py-24 text-center">
            <h2 id="cta-titre" className="text-3xl font-bold tracking-tight text-white sm:text-5xl">Envoyez votre première simulation cette semaine.</h2>
            <p className="mx-auto mt-6 max-w-xl text-lg text-indigo-100">Un scénario prêt à l’emploi, un envoi en quelques clics, un premier résultat concret.</p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/signup" className="inline-flex items-center gap-2 rounded-full bg-white px-8 py-3.5 font-semibold text-rose-700 shadow-lg hover:bg-rose-50">Lancer mon pilote <ArrowRight size={16} aria-hidden /></Link>
              <Link href="/tarification" className="inline-flex items-center rounded-full border border-white/40 px-8 py-3.5 font-semibold text-white hover:bg-white/10">Voir les tarifs</Link>
            </div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
