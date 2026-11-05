import type { Metadata } from 'next';
import Link from 'next/link';
import { MarketingFooter } from '../../../../components/marketing/MarketingFooter';
import { MarketingMotion } from '../../../../components/marketing/MarketingMotion';
import { ProductsNavMenu } from '../../../../components/marketing/ProductsNavMenu';
import { FeaturesNavMenu } from '../../../../components/marketing/FeaturesNavMenu';
import {
  Activity, ArrowRight, BookOpenCheck, Check, Cloud, EyeOff, HelpCircle, KeyRound, Link2, Lock, Radar,
  Server, ShieldOff, Target,
} from 'lucide-react';
import { HumelyLogo } from '../../../../components/brand/HumelyLogo';

export const metadata: Metadata = {
  title: 'Humely Sentinel · Voyez les comptes que le phishing exploiterait, en lecture seule',
  description: 'Sentinel observe la sécurité des comptes de votre Microsoft 365 et de votre Active Directory : double authentification, comptes inactifs, droits élevés. En lecture seule, avec des constats expliqués et jamais un faux « tout va bien ».',
  alternates: { canonical: '/produits/sentinel' },
  openGraph: {
    title: 'Humely Sentinel · Sécurité des comptes, en lecture seule',
    description: 'Un e-mail de phishing ne devient grave que si le compte visé est faible. Sentinel vous montre lesquels, sans rien modifier chez vous.',
    url: '/produits/sentinel',
    type: 'website',
    locale: 'fr_FR',
  },
};

const PROBLEMS = [
  { title: 'Un clic n’est grave que si le compte est faible', text: 'Le même message ne produit pas le même dégât sur un compte protégé par la double authentification et sur un compte administrateur sans protection.', tone: 'bg-rose-500' },
  { title: 'Les failles dorment dans l’annuaire', text: 'Comptes d’anciens collaborateurs encore actifs, droits d’administration jamais retirés, double authentification absente : personne ne les relit chaque mois.', tone: 'bg-amber-500' },
  { title: 'Un tableau de bord qui rassure à tort est pire que rien', text: 'Quand une donnée n’a pas pu être lue, beaucoup d’outils affichent « OK ». Vous croyez la situation saine alors qu’elle n’a simplement pas été vérifiée.', tone: 'bg-violet-500' },
];

const SOURCES = [
  { icon: Cloud, tint: 'bg-sky-100 text-sky-700', border: 'border-sky-100', title: 'Microsoft 365 et Entra ID', text: 'Un administrateur de votre tenant accorde un accès en lecture seule en quelques clics. Humely lit l’inventaire des comptes, leurs méthodes de double authentification, les rôles d’administration et les politiques d’accès conditionnel.' },
  { icon: Server, tint: 'bg-emerald-100 text-emerald-700', border: 'border-emerald-100', title: 'Active Directory local', text: 'Un petit agent installé chez vous lit l’annuaire et envoie les résultats en HTTPS sortant. Aucun port à ouvrir, aucun droit Domain Admin, et Humely ne peut lui envoyer aucune commande.' },
];

const CONTROLS = [
  { title: 'Double authentification', text: 'Pour chaque compte, quatre états distincts : enregistrée, possible, exigée par une politique, ou inconnue. Un compte « inconnu » n’est jamais compté comme protégé.' },
  { title: 'Droits d’administration', text: 'Qui détient quels rôles, en permanent ou en éligible, et combien de comptes privilégiés ont une protection faible.' },
  { title: 'Comptes inactifs', text: 'Des comptes actifs que plus personne n’utilise depuis longtemps, avec la précision de la donnée : l’Active Directory ne la garantit qu’à quelques jours près, et Sentinel le dit.' },
  { title: 'Accès conditionnel', text: 'Les politiques qui exigent réellement la double authentification, et les comptes qui y échappent par exclusion.' },
];

const BENEFITS = [
  { title: 'Savoir où le phishing ferait le plus de dégâts', situation: 'Vos simulations montrent qui clique. Vous voulez aussi savoir ce qu’un attaquant obtiendrait avec ce compte.', value: 'Sentinel relie la fragilité d’un compte (pas de double authentification, droits élevés) au risque que vous mesurez déjà, pour traiter d’abord ce qui compte.' },
  { title: 'Des constats que vous pouvez justifier', situation: 'Vous devez expliquer à une direction ou à un auditeur pourquoi une alerte existe.', value: 'Chaque constat indique la règle qui l’a produit, les données lues et la date de lecture. Pas de score global opaque : des indicateurs avec leur formule et la population concernée.' },
  { title: 'Un suivi, pas une photo', situation: 'Vous corrigez un point, puis personne ne vérifie qu’il le reste.', value: 'Un constat se résout seulement quand une lecture complète et récente confirme la correction, et il se rouvre si le problème revient. L’historique est conservé.' },
  { title: 'Cloud et annuaire local au même endroit', situation: 'Une partie de vos comptes est dans Microsoft 365, une autre dans un Active Directory local synchronisé.', value: 'Humely rapproche les deux sources par leurs identifiants techniques, jamais par le nom. Quand le lien n’est pas certain, il est marqué probable ou ambigu, et vous tranchez.' },
];

const GUARANTEES = [
  { icon: ShieldOff, title: 'Lecture seule, sans exception', text: 'Aucune permission d’écriture n’est demandée, et un accès qui en comporterait est refusé. Sentinel ne désactive aucun compte, ne change aucun droit, ne corrige rien à votre place.' },
  { icon: EyeOff, title: 'Aucun mot de passe, aucun contenu', text: 'Ni mots de passe, ni messagerie, ni fichiers. Humely lit l’état des comptes, pas ce qu’ils contiennent.' },
  { icon: Lock, title: 'Un accès que vous contrôlez', text: 'Vous pouvez couper la connexion ou révoquer l’agent à tout moment. Les données sont strictement cloisonnées par organisation.' },
];

const FINDINGS = [
  { label: '3 comptes administrateurs sans double authentification enregistrée', severity: 'Élevée', tone: 'bg-rose-100 text-rose-700' },
  { label: '12 comptes actifs sans connexion depuis plus de 90 jours', severity: 'Moyenne', tone: 'bg-amber-100 text-amber-700' },
  { label: 'Politique d’accès conditionnel : lecture impossible sans licence P1', severity: 'Non vérifiable', tone: 'bg-slate-100 text-slate-600' },
];

export default function SentinelPage() {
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
        <section data-reveal aria-labelledby="hero-titre" className="relative overflow-hidden bg-gradient-to-b from-cyan-50 via-white to-white">
          <div aria-hidden className="marketing-blob pointer-events-none absolute -left-24 top-10 h-96 w-96 rounded-full bg-cyan-200/50 blur-3xl" />
          <div aria-hidden className="marketing-blob pointer-events-none absolute -right-20 top-40 h-96 w-96 rounded-full bg-indigo-200/50 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl gap-14 px-6 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-24">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-cyan-700 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-white"><Radar size={13} aria-hidden />Humely Sentinel · Nouveau · Pour RSSI et DSI</p>
              <h1 id="hero-titre" className="mt-6 text-4xl font-bold leading-[1.15] tracking-tight text-slate-900 sm:text-5xl">
                Voyez les comptes que le phishing exploiterait — <span className="marketing-shimmer bg-gradient-to-r from-cyan-700 via-sky-600 to-indigo-600 bg-clip-text text-transparent">sans rien modifier chez vous.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
                Humely Sentinel observe la sécurité des comptes de votre Microsoft 365 et de votre Active Directory : double authentification, comptes inactifs, droits d’administration. En lecture seule, avec des constats expliqués, et jamais un faux « tout va bien ».
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link href="/signup" className="inline-flex items-center justify-center gap-2 rounded-full bg-cyan-700 px-7 py-3.5 font-semibold text-white shadow-lg shadow-cyan-700/25 hover:bg-cyan-600">
                  Essayer Sentinel <ArrowRight size={16} aria-hidden />
                </Link>
                <a href="#demo" className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-7 py-3.5 font-semibold text-slate-800 hover:border-cyan-300 hover:text-cyan-700">Voir un exemple de constats</a>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Lecture seule</li>
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Aucun port entrant</li>
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Aucun score opaque</li>
              </ul>
            </div>

            {/* Hero mockup: a few findings. */}
            <div id="demo" className="scroll-mt-24 rounded-3xl border border-cyan-100 bg-white p-7 shadow-2xl shadow-cyan-900/10">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-700">Constats à traiter</span>
                <span>Exemple illustratif</span>
              </div>
              <ul className="mt-6 space-y-3">
                {FINDINGS.map((f) => (
                  <li key={f.label} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm">
                    <span className="text-slate-700">{f.label}</span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${f.tone}`}>{f.severity}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-center text-[11px] text-slate-400">Aperçu illustratif de l’espace Sentinel, données fictives.</p>
            </div>
          </div>
        </section>

        {/* Problem */}
        <section data-reveal aria-labelledby="probleme-titre" className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-rose-600">Le problème</p>
          <h2 id="probleme-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Former vos équipes ne suffit pas si les comptes qu’elles utilisent restent fragiles.</h2>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Humely mesure déjà qui se laisse prendre. Sentinel regarde l’autre moitié de la question : ce qu’un attaquant obtiendrait une fois le compte compromis.</p>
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

        {/* Sources */}
        <section data-reveal aria-labelledby="sources-titre" className="bg-cyan-50/50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-700">Comment ça fonctionne</p>
            <h2 id="sources-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Deux sources, une seule vue.</h2>
            <div className="mt-12 grid gap-6 md:grid-cols-2">
              {SOURCES.map((s) => (
                <div key={s.title} className={`rounded-2xl border ${s.border} bg-white p-7 shadow-sm`}>
                  <span className={`flex h-10 w-10 items-center justify-center rounded-full ${s.tint}`}><s.icon size={18} aria-hidden /></span>
                  <h3 className="mt-4 font-semibold text-slate-900">{s.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{s.text}</p>
                </div>
              ))}
            </div>
            <p className="mx-auto mt-10 max-w-2xl text-center text-sm leading-6 text-slate-600">Chaque collecte indique ce qui a vraiment été lu : complet, partiel, refusé, ou impossible sans une licence que vous n’avez pas. Un contrôle ne conclut que sur ce qu’il a pu lire.</p>
          </div>
        </section>

        {/* What it looks at */}
        <section data-reveal aria-labelledby="controles-titre" className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-700">Ce que Sentinel regarde</p>
          <h2 id="controles-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Quatre points qui font la différence quand un compte est visé.</h2>
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            {CONTROLS.map((c) => (
              <div key={c.title} className="flex items-start gap-4 rounded-2xl border border-cyan-100 bg-white p-6 shadow-sm">
                <KeyRound size={20} aria-hidden className="mt-0.5 shrink-0 text-cyan-600" />
                <div>
                  <h3 className="font-semibold text-slate-900">{c.title}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-slate-600">{c.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Honesty */}
        <section data-reveal aria-labelledby="verite-titre" className="bg-gradient-to-br from-slate-50 via-white to-cyan-50">
          <div className="mx-auto grid max-w-6xl gap-14 px-6 py-24 lg:grid-cols-2 lg:items-center">
            <div>
              <div className="flex items-center gap-3 text-cyan-700"><HelpCircle size={20} aria-hidden /><span className="text-xs font-bold uppercase tracking-[0.18em]">Honnêteté des résultats</span></div>
              <h2 id="verite-titre" className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">« Non vérifiable » est une réponse. « Tout va bien » ne l’est pas toujours.</h2>
              <p className="mt-5 text-lg leading-8 text-slate-600">Quand Sentinel ne peut pas lire une donnée, il le dit et en donne la raison : licence manquante, permission refusée, collecte trop ancienne. Il n’affiche jamais un contrôle comme satisfait sans l’avoir réellement vérifié.</p>
              <ul className="mt-8 space-y-4 text-slate-700">
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-cyan-600" />Des indicateurs avec leur formule et leur population, pas une note globale invérifiable.</li>
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-cyan-600" />Un constat n’est résolu que par une lecture complète et récente, et il se rouvre si le problème revient.</li>
                <li className="flex gap-3"><Check size={18} aria-hidden className="mt-1 shrink-0 text-cyan-600" />Chaque recommandation a une priorité et un état que vous déclarez : à faire, en cours, traitée, écartée.</li>
              </ul>
            </div>
            <div className="rounded-3xl border border-cyan-100 bg-white p-7 shadow-xl shadow-cyan-900/5">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">État des données — exemple</p>
              <div className="mt-5 space-y-3 text-sm">
                {[
                  ['Comptes et méthodes de double authentification', 'Complet', 'bg-emerald-100 text-emerald-700'],
                  ['Rôles d’administration', 'Complet', 'bg-emerald-100 text-emerald-700'],
                  ['Dernières connexions', 'Licence requise', 'bg-amber-100 text-amber-700'],
                  ['Accès conditionnel', 'Permission refusée', 'bg-rose-100 text-rose-700'],
                ].map(([label, status, tone]) => (
                  <div key={label} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                    <span className="text-slate-700">{label}</span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{status}</span>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-xs text-slate-500">Aperçu illustratif. Les contrôles dépendant d’une donnée non lue s’affichent « non vérifiables ».</p>
            </div>
          </div>
        </section>

        {/* Benefits */}
        <section data-reveal aria-labelledby="benefices-titre" className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-700">Ce que ça change pour vous</p>
          <h2 id="benefices-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Quatre situations où Humely Sentinel fait la différence.</h2>
          <div className="mt-14 space-y-5">
            {BENEFITS.map((b, i) => (
              <div key={b.title} className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:flex-row sm:items-start">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cyan-100 text-sm font-bold text-cyan-700">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">{b.title}</h3>
                  <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{b.situation}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{b.value}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Hybrid */}
        <section data-reveal aria-labelledby="hybride-titre" className="bg-cyan-50/50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <div className="flex items-center gap-3 text-cyan-700"><Link2 size={20} aria-hidden /><span className="text-xs font-bold uppercase tracking-[0.18em]">Cloud et local</span></div>
            <h2 id="hybride-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Un même collaborateur, deux comptes : Sentinel ne les confond jamais sur un nom.</h2>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Le rapprochement s’appuie sur les identifiants techniques que Microsoft conserve pour la synchronisation, pas sur le prénom ou l’adresse. Chaque lien a un niveau de certitude, et vous pouvez en corriger un.</p>
            <div className="mt-10 grid gap-4 sm:grid-cols-4">
              {[['Confirmé', 'bg-emerald-100 text-emerald-700'], ['Probable', 'bg-sky-100 text-sky-700'], ['Ambigu', 'bg-amber-100 text-amber-700'], ['Non rapproché', 'bg-slate-100 text-slate-600']].map(([label, tone]) => (
                <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm"><span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${tone}`}>{label}</span></div>
              ))}
            </div>
          </div>
        </section>

        {/* Guarantees */}
        <section data-reveal aria-labelledby="confiance-titre" className="bg-gradient-to-br from-emerald-50 via-white to-sky-50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <div className="flex items-center gap-3 text-emerald-700"><Lock size={20} aria-hidden /><span className="text-xs font-bold uppercase tracking-[0.18em]">Confiance</span></div>
            <h2 id="confiance-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Observer, jamais agir à votre place.</h2>
            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {GUARANTEES.map((g) => (
                <div key={g.title} className="rounded-2xl bg-white p-6 shadow-sm">
                  <g.icon size={18} aria-hidden className="text-emerald-600" />
                  <h3 className="mt-3 font-semibold text-slate-900">{g.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{g.text}</p>
                </div>
              ))}
            </div>
            <p className="mt-8 max-w-2xl text-sm leading-6 text-slate-600">Sentinel signale des points à examiner ; il ne certifie pas la sécurité de votre environnement ni votre conformité à un référentiel.</p>
          </div>
        </section>

        {/* Ecosystem */}
        <section data-reveal aria-labelledby="ecosysteme-titre" className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Dans l’écosystème Humely</p>
          <h2 id="ecosysteme-titre" className="mt-4 max-w-2xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Sentinel regarde les comptes. Les autres modules agissent sur les comportements.</h2>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            <Link href="/produits/simulation" className="group marketing-card rounded-2xl border border-rose-200 bg-white p-7 shadow-sm">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-rose-700"><Target size={18} aria-hidden /></span>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">Humely Simulation</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">Mesure qui se laisse prendre par un faux e-mail.</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-rose-700 group-hover:gap-2.5">Découvrir Simulation <ArrowRight size={14} aria-hidden /></span>
            </Link>
            <Link href="/produits/sensibilisation" className="group marketing-card rounded-2xl border border-sky-200 bg-white p-7 shadow-sm">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-100 text-sky-700"><BookOpenCheck size={18} aria-hidden /></span>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">Humely Sensibilisation</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">Forme les personnes qui en ont besoin, au bon moment.</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 group-hover:gap-2.5">Découvrir Sensibilisation <ArrowRight size={14} aria-hidden /></span>
            </Link>
            <Link href="/produits/risques-humains" className="group marketing-card rounded-2xl border border-amber-200 bg-white p-7 shadow-sm">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700"><Activity size={18} aria-hidden /></span>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">Humely Risques Humains</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">Dit qui progresse et quoi renforcer en priorité.</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 group-hover:gap-2.5">Découvrir Risques Humains <ArrowRight size={14} aria-hidden /></span>
            </Link>
          </div>
        </section>

        {/* Final CTA */}
        <section data-reveal aria-labelledby="cta-titre" className="relative overflow-hidden bg-gradient-to-br from-cyan-700 via-sky-600 to-indigo-600">
          <div className="relative mx-auto max-w-4xl px-6 py-24 text-center">
            <h2 id="cta-titre" className="text-3xl font-bold tracking-tight text-white sm:text-5xl">Voyez ce qu’un attaquant verrait.</h2>
            <p className="mx-auto mt-6 max-w-xl text-lg text-cyan-50">Un accès en lecture seule, des constats expliqués, et rien de modifié chez vous.</p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/signup" className="inline-flex items-center gap-2 rounded-full bg-white px-8 py-3.5 font-semibold text-cyan-800 shadow-lg hover:bg-cyan-50">Lancer mon pilote <ArrowRight size={16} aria-hidden /></Link>
              <Link href="/contact" className="inline-flex items-center rounded-full border border-white/40 px-8 py-3.5 font-semibold text-white hover:bg-white/10">Poser une question</Link>
            </div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
