import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight, Briefcase, Building2, Check, HandCoins, Handshake, KeyRound,
  Lock, Network, ShieldCheck, UserCheck, UserCog, Users,
} from 'lucide-react';
import { MarketingFooter } from '../../../components/marketing/MarketingFooter';
import { MarketingMotion } from '../../../components/marketing/MarketingMotion';
import { ProductsNavMenu } from '../../../components/marketing/ProductsNavMenu';
import { FeaturesNavMenu } from '../../../components/marketing/FeaturesNavMenu';
import { HumelyLogo } from '../../../components/brand/HumelyLogo';

export const metadata: Metadata = {
  title: 'Humely pour cabinets et consultants · Un compte, tous vos clients',
  description: 'Pilotez la sensibilisation cybersécurité de chacune de vos organisations clientes depuis un seul compte, sans jongler entre des identifiants séparés.',
  alternates: { canonical: '/partenaire' },
  openGraph: {
    title: 'Humely pour cabinets et consultants',
    description: 'Un compte, tous vos clients : basculez d’une organisation à l’autre sans ressaisir d’identifiants, chaque espace client restant complet et isolé.',
    url: '/partenaire',
    type: 'website',
    locale: 'fr_FR',
  },
};

const PROBLEMS = [
  { title: '10, 20, 50 clients à suivre', text: 'Chaque organisation a sa propre maturité cybersécurité, ses propres campagnes, ses propres résultats — difficile de garder une vue cohérente sans un outil pensé pour ça.', tone: 'bg-indigo-500' },
  { title: 'Un identifiant par client, ça ne tient pas', text: 'Un mot de passe différent pour chaque organisation gérée devient vite ingérable, et risqué, à mesure que votre portefeuille grandit.', tone: 'bg-violet-500' },
  { title: 'Le reporting prend du temps', text: 'Produire un point de situation pour chaque client, régulièrement, pèse lourd quand ça doit se faire à la main.', tone: 'bg-sky-500' },
];

const ORG_LIST_PREVIEW = [
  { name: 'Cabinet Dumont & Associés', role: 'Admin', members: 4 },
  { name: 'Client — Atelier Lefort', role: 'Owner', members: 18 },
  { name: 'Client — Groupe Vasseur', role: 'Owner', members: 42 },
];

const AUDIENCES = [
  { icon: Briefcase, label: 'Cabinets de conseil cybersécurité', text: 'Un portefeuille de clients à sensibiliser, chacun avec son propre niveau de maturité et son propre calendrier de campagnes.' },
  { icon: UserCheck, label: 'Consultants indépendants & RSSI à temps partagé', text: 'Plusieurs mandats en parallèle, sans équipe dédiée côté client pour piloter l’outil au quotidien.' },
  { icon: Network, label: 'Revendeurs & intégrateurs', text: 'Humely intégré à une offre plus large, déployé et suivi pour le compte de chaque client final.' },
];

const BENEFITS = [
  { title: 'Un portefeuille, pas un seul client', situation: 'Vous suivez plusieurs organisations à la fois, chacune avec ses propres enjeux.', value: 'Chaque organisation cliente dispose de l’intégralité des modules Humely — Simulation, Sensibilisation, Risques Humains — gérée indépendamment des autres, depuis le même compte.' },
  { title: 'Un point de situation sans ressaisie', situation: 'Produire un rapport pour chaque client, régulièrement, pèse lourd quand ça se fait à la main.', value: 'Le rapport de campagne et le tableau de risque humain existent déjà par organisation : vous les consultez client par client, sans reconstruire quoi que ce soit vous-même.' },
  { title: 'Rien d’imposé à vos clients', situation: 'Vous ne voulez pas forcer un outil de plus à gérer côté client.', value: 'Chaque organisation garde son propre accès — vous pouvez administrer entièrement pour son compte, ou laisser ses équipes gérer leurs propres utilisateurs, selon ce que vous décidez ensemble.' },
];

export default function PartenairePage() {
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
            <Link href="/partenaire" aria-current="page" className="text-indigo-600">Cabinets</Link>
            <Link href="/contact" className="hover:text-indigo-600">Contact</Link>
          </nav>
          <div className="flex items-center gap-3">
            <Link href="/login" className="hidden rounded-full px-4 py-2 text-sm font-medium text-slate-700 hover:text-indigo-600 sm:inline-flex">Connexion</Link>
            <Link href="/signup" className="rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500">Démarrer</Link>
          </div>
        </div>
      </header>

      <div id="contenu">
        {/* Hero — le bénéfice central (un compte, tous vos clients) illustré directement, comme sur les pages produit. */}
        <section data-reveal aria-labelledby="hero-titre" className="relative overflow-hidden bg-gradient-to-b from-indigo-50 via-white to-white">
          <div aria-hidden className="marketing-blob pointer-events-none absolute -left-24 top-10 h-96 w-96 rounded-full bg-indigo-200/50 blur-3xl" />
          <div aria-hidden className="marketing-blob pointer-events-none absolute -right-20 top-40 h-96 w-96 rounded-full bg-violet-200/50 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl gap-14 px-6 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-24">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-indigo-600 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-white"><Handshake size={13} aria-hidden />Pour les cabinets et consultants</p>
              <h1 id="hero-titre" className="mt-6 text-4xl font-bold leading-[1.15] tracking-tight text-slate-900 sm:text-5xl">
                Un compte. <span className="marketing-shimmer bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-600 bg-clip-text text-transparent">Tous vos clients.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
                Pilotez la sensibilisation cybersécurité de chacune de vos organisations clientes depuis un seul identifiant — sans jongler entre des dizaines de mots de passe, et sans mélanger les données d’un client avec celles d’un autre.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link href="/signup" className="inline-flex items-center justify-center gap-2 rounded-full bg-indigo-600 px-7 py-3.5 font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500">
                  Démarrer la conversation <ArrowRight size={16} aria-hidden />
                </Link>
                <a href="#fonctionnement" className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-7 py-3.5 font-semibold text-slate-800 hover:border-indigo-300 hover:text-indigo-700">Voir comment ça marche</a>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Un compte, plusieurs organisations</li>
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Rôles indépendants par client</li>
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Données cloisonnées par organisation</li>
              </ul>
              <p className="mt-6 text-xs text-slate-400">L’accès multi-organisations est activé par l’équipe Humely pour chaque cabinet — créer un compte ouvre la conversation, pas un abonnement automatique.</p>
            </div>

            {/* Hero mockup: the real organization switcher — the one screen that makes "un compte, tous vos clients" concrete. */}
            <div className="marketing-card rounded-3xl border border-indigo-100 bg-white p-3 shadow-2xl shadow-indigo-900/10">
              <div className="flex items-center gap-1.5 rounded-t-xl bg-slate-50 px-3 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-300" /><span className="h-2.5 w-2.5 rounded-full bg-amber-300" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
                <span className="ml-3 truncate text-[11px] text-slate-400">Aperçu — Mes organisations</span>
              </div>
              <div className="rounded-b-xl border-t border-slate-100 p-5">
                {ORG_LIST_PREVIEW.map((org) => (
                  <div key={org.name} className="flex items-center gap-3 border-b border-slate-50 py-3 last:border-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">{org.name.charAt(0)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-slate-800">{org.name}</span>
                      <span className="flex items-center gap-1.5 text-[11px] text-slate-400"><Users size={10} />{org.members} membres · {org.role}</span>
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-indigo-600">Ouvrir →</span>
                  </div>
                ))}
              </div>
              <p className="px-2 pb-1 pt-3 text-center text-[11px] text-slate-400">Aperçu illustratif de l’écran de sélection d’organisation.</p>
            </div>
          </div>
        </section>

        {/* Problem */}
        <section data-reveal aria-labelledby="probleme-titre" className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Le problème</p>
          <h2 id="probleme-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Gérer un portefeuille de clients, pas une seule organisation.</h2>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Les outils pensés pour une seule entreprise montrent vite leurs limites dès qu’il faut en couvrir plusieurs, chacune avec ses propres accès et ses propres résultats.</p>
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

        {/* Who this is for */}
        <section data-reveal aria-labelledby="audience-titre" className="bg-indigo-50/50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Pour qui</p>
            <h2 id="audience-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Pensé pour qui gère plusieurs clients, pas pour un seul employeur.</h2>
            <div className="mt-12 grid gap-5 sm:grid-cols-3">
              {AUDIENCES.map((a) => (
                <div key={a.label} className="marketing-card rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-indigo-700"><a.icon size={18} aria-hidden /></span>
                  <h3 className="mt-4 text-sm font-bold text-slate-900">{a.label}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{a.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section data-reveal id="fonctionnement" aria-labelledby="fonctionnement-titre" className="scroll-mt-24 bg-slate-50">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Comment ça marche</p>
            <h2 id="fonctionnement-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Basculez d’un client à l’autre, sans vous reconnecter.</h2>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Votre compte peut appartenir à plusieurs organisations à la fois. Chacune reste un espace Humely complet et totalement isolé des autres — vous entrez simplement dans celle que vous voulez gérer, aussi souvent que nécessaire.</p>

            <div className="mt-14 grid gap-14 lg:grid-cols-2 lg:items-center">
              <div className="space-y-5">
                <div className="flex gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><KeyRound size={16} aria-hidden /></span>
                  <p className="text-sm leading-6 text-slate-700"><b className="text-slate-900">Un seul identifiant.</b> Votre compte Humely donne accès à toutes les organisations que vous gérez, sans mot de passe séparé par client.</p>
                </div>
                <div className="flex gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Building2 size={16} aria-hidden /></span>
                  <p className="text-sm leading-6 text-slate-700"><b className="text-slate-900">Chaque client, un espace complet.</b> Simulations, formations, mesure du risque humain : chaque organisation cliente dispose de toutes les fonctionnalités Humely, indépendamment des autres.</p>
                </div>
                <div className="flex gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Lock size={16} aria-hidden /></span>
                  <p className="text-sm leading-6 text-slate-700"><b className="text-slate-900">Des données cloisonnées.</b> Les données d’un client ne sont jamais visibles depuis un autre — chaque accès est vérifié côté serveur.</p>
                </div>
                <div className="flex gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><ShieldCheck size={16} aria-hidden /></span>
                  <p className="text-sm leading-6 text-slate-700"><b className="text-slate-900">Vos propres accès par client.</b> Votre rôle (propriétaire, administrateur…) est défini indépendamment pour chaque organisation.</p>
                </div>
              </div>

              {/* Visualizes the fourth bullet directly: same login, independent role per client. */}
              <div className="rounded-3xl border border-indigo-100 bg-gradient-to-b from-indigo-50 to-white p-7 shadow-xl shadow-indigo-900/5">
                <div className="flex items-center gap-2.5 text-indigo-700"><UserCog size={18} aria-hidden /><span className="text-xs font-bold uppercase tracking-wide">Même identifiant, rôle propre à chaque client</span></div>
                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-white px-4 py-3">
                    <span className="text-sm font-semibold text-slate-800">Cabinet Dumont &amp; Associés</span>
                    <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-[11px] font-bold text-indigo-700">Admin</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-white px-4 py-3">
                    <span className="text-sm font-semibold text-slate-800">Client — Groupe Vasseur</span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700">Owner</span>
                  </div>
                </div>
                <p className="mt-5 text-xs leading-5 text-slate-500">Votre rôle est défini indépendamment pour chaque organisation — changer de client ne modifie jamais vos accès ailleurs.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Benefits — situation → valeur, comme sur les pages produit */}
        <section data-reveal aria-labelledby="benefices-titre" className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Ce que ça change pour vous</p>
          <h2 id="benefices-titre" className="mt-4 max-w-3xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Trois situations où gérer plusieurs clients devient simple.</h2>
          <div className="mt-14 space-y-5">
            {BENEFITS.map((b, i) => (
              <div key={b.title} className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:flex-row sm:items-start">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">{b.title}</h3>
                  <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{b.situation}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{b.value}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Modèle économique — honnêteté maintenue, mise en valeur visuelle seulement */}
        <section data-reveal aria-labelledby="modele-titre" className="bg-gradient-to-br from-indigo-50 via-white to-sky-50">
          <div className="mx-auto max-w-4xl px-6 py-24">
            <div className="rounded-3xl border border-indigo-100 bg-white p-8 shadow-xl shadow-indigo-900/5 sm:p-10">
              <div className="flex items-center gap-2.5 text-indigo-700"><HandCoins size={18} aria-hidden /><span className="text-xs font-bold uppercase tracking-[0.18em]">Modèle économique</span></div>
              <h2 id="modele-titre" className="mt-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Pensé pour un portefeuille, pas encore un tarif public.</h2>
              <p className="mt-5 max-w-2xl text-sm leading-7 text-slate-600">Chaque organisation cliente suit aujourd’hui le même principe tarifaire que sur notre page tarification : un prix par collaborateur, avec un minimum mensuel. Nous n’avons pas encore de grille publique pensée spécifiquement pour un volume de clients — c’est un sujet que nous construisons avec chaque cabinet, selon le nombre d’organisations à couvrir.</p>
              <ul className="mt-6 grid gap-2.5 sm:grid-cols-3">
                <li className="flex items-start gap-2 text-sm text-slate-600"><Check size={16} aria-hidden className="mt-0.5 shrink-0 text-indigo-600" />Même moteur produit que les offres Essentiel et Pro</li>
                <li className="flex items-start gap-2 text-sm text-slate-600"><Check size={16} aria-hidden className="mt-0.5 shrink-0 text-indigo-600" />Conditions discutées selon votre portefeuille</li>
                <li className="flex items-start gap-2 text-sm text-slate-600"><Check size={16} aria-hidden className="mt-0.5 shrink-0 text-indigo-600" />Aucun engagement imposé par la plateforme</li>
              </ul>
              <Link href="/tarification" className="mt-7 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-700">Voir le détail des offres par organisation<ArrowRight size={14} aria-hidden /></Link>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section data-reveal aria-labelledby="partenaire-cta-titre" className="relative overflow-hidden bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-600">
          <div className="relative mx-auto max-w-4xl px-6 py-24 text-center">
            <h2 id="partenaire-cta-titre" className="text-3xl font-bold tracking-tight text-white sm:text-5xl">Gérez plusieurs clients ? Parlons-en.</h2>
            <p className="mx-auto mt-6 max-w-xl text-lg text-indigo-100">Créez votre espace pour démarrer la conversation — l’équipe Humely active l’accès multi-organisations pour chaque cabinet individuellement.</p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/signup" className="inline-flex items-center gap-2 rounded-full bg-white px-8 py-3.5 font-semibold text-indigo-700 shadow-lg hover:bg-indigo-50">Démarrer la conversation <ArrowRight size={16} aria-hidden /></Link>
              <Link href="/contact" className="inline-flex items-center rounded-full border border-white/40 px-8 py-3.5 font-semibold text-white hover:bg-white/10">Nous écrire directement</Link>
            </div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
