import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, ChevronDown, Lock, ShieldCheck, Sparkles, UserRound } from 'lucide-react';
import { MarketingFooter } from '../../components/marketing/MarketingFooter';
import { MarketingHeader } from '../../components/marketing/MarketingHeader';
import { MarketingMotion } from '../../components/marketing/MarketingMotion';
import { ProductShot } from '../../components/marketing/ProductShot';
import { ProductSection } from '../../components/marketing/ProductSection';
import { PRODUCTS } from '../../components/marketing/products-data';
import { TrackedPlanLink } from '../../components/marketing/TrackedCtaLink';
import { ButtonLink } from '../../components/marketing/ui';
import { getAsset } from '../../lib/marketing-assets';
import { OG_IMAGES } from '../../lib/marketing-og';
import { ANNUAL_MONTHS_OFFERED, PRICING_PLANS } from '../../lib/pricing';
import { IncludeMark } from '../../components/marketing/IncludeMark';

export const metadata: Metadata = {
  title: 'Humely · Risque humain et sensibilisation au phishing',
  description: 'Simulation de phishing, formation, suivi du risque humain et sécurité des comptes : quatre produits, une plateforme. Essai de 14 jours, prix affichés.',
  alternates: { canonical: '/' },
  openGraph: {
    images: OG_IMAGES,
    title: 'Humely · Risque humain et sensibilisation au phishing',
    description: 'Faites du facteur humain une force pour votre cybersécurité : simuler, former, piloter le risque, vérifier les comptes.',
    url: '/',
    type: 'website',
    locale: 'fr_FR',
  },
};

/* Réponses vérifiées : lib/faq.ts, aide intégrée (« une trentaine de minutes »), formulaire d'inscription (aucun champ
 * de paiement), TRIAL_PERIOD_DAYS = 14, texte du formulaire de contact (« en moins d'un jour ouvré »). */
const FAQ = [
  { q: 'Faut-il une carte bancaire pour essayer Humely ?', a: 'Non. L’inscription ne demande aucun moyen de paiement et ouvre un essai de 14 jours.' },
  { q: 'Mes collaborateurs doivent-ils créer un compte ?', a: 'Non. Chaque collaborateur accède à sa formation et à son espace personnel par un lien sécurisé envoyé par e-mail, sans compte ni mot de passe à retenir.' },
  { q: 'Mes équipes vont-elles mal le vivre ?', a: 'Humely est pensé pour l’éviter. La personne qui clique arrive sur une page qui explique ce qu’il fallait repérer, jamais sur un reproche. Les collaborateurs ne voient pas d’historique de leurs clics, aucun classement n’est imposé et la Cyber League repose sur le volontariat.' },
  { q: 'Faut-il utiliser les quatre produits ?', a: 'Non. Chaque produit s’utilise indépendamment : vous pouvez commencer par la simulation et la formation, puis ajouter le suivi du risque humain, et Sentinel dès qu’il est commercialisé. Le comparatif détaillé indique ce que chaque offre inclut.' },
  { q: 'Combien de temps faut-il pour lancer une première simulation ?', a: 'L’aide intégrée annonce une trentaine de minutes, dont l’essentiel pour configurer le serveur d’envoi des e-mails. Les modèles fournissent déjà l’e-mail, la page affichée après le clic, les indices et le quiz.' },
  { q: 'Quelle différence entre l’abonnement mensuel et l’abonnement annuel ?', a: `Le tarif par collaborateur est identique. En facturation annuelle, ${ANNUAL_MONTHS_OFFERED} mois sont offerts : vous réglez 10 fois le tarif mensuel, en une fois, pour 12 mois de service.` },
  { q: 'Dans quels cas demander un devis ?', a: 'Si vous avez des besoins particuliers, un volume important ou plusieurs organisations à gérer (cabinet, revendeur), écrivez-nous. Nous répondons généralement en moins d’un jour ouvré.' },
];

/* Données structurées de la page. Volontairement sans adresse, sans note et sans offre : aucun de ces éléments n'est établi. */
const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', name: 'Humely' },
    { '@type': 'WebSite', name: 'Humely', inLanguage: 'fr-FR' },
    {
      '@type': 'SoftwareApplication',
      name: 'Humely',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      inLanguage: 'fr-FR',
      description: 'Plateforme de gestion du risque humain : simulation de phishing, formation, suivi du risque et vérification de la sécurité des comptes Microsoft 365 et Active Directory.',
    },
    {
      '@type': 'FAQPage',
      mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
  ],
};

const h2 = 'mt-4 text-balance text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl';
const eyebrow = 'text-xs font-bold uppercase tracking-[0.18em]';

const PROBLEMS = [
  { title: 'Le module annuel s’oublie.', text: 'Suivi une fois par an, il n’est plus revu avant la prochaine attaque.', tone: 'bg-rose-500' },
  { title: 'Tout le monde reçoit la même chose.', text: 'Ceux qui repèrent déjà les faux liens s’ennuient ; ceux qui cliquent encore n’en sont pas davantage aidés.', tone: 'bg-amber-500' },
  { title: 'Un taux de clic n’est pas un progrès.', text: 'Il décrit un jour donné. Il ne dit ni qui progresse, ni sur quoi insister.', tone: 'bg-violet-500' },
];

const COMMITMENTS = [
  { icon: UserRound, title: 'Sans compte', text: 'Chaque collaborateur reçoit un lien personnel vers son espace. Pas de mot de passe de plus à retenir.' },
  { icon: Sparkles, title: 'Sans reproche', text: 'Un clic mène à une explication, jamais à une sanction. Les collaborateurs ne voient pas d’historique de leurs clics.' },
  { icon: ShieldCheck, title: 'Sans palmarès imposé', text: 'Le suivi du risque ne classe personne : les résultats sont groupés, avec un seuil minimal avant affichage. La Cyber League, optionnelle, repose sur le volontariat.' },
];

export default function MarketingPage() {
  const [essentiel, pro] = PRICING_PLANS;
  const hasPhone = getAsset('employee-space-mobile') !== null;
  const hasPartner = getAsset('partner-portfolio') !== null;

  return (
    <main className="min-h-screen bg-white text-slate-900">
      <MarketingMotion />
      {/* Static, server-authored JSON, never user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>

      <MarketingHeader />

      <div id="contenu">
        {/* 1 · Héros : ce que c'est, pour qui, le bénéfice, deux actions, et le produit réel. */}
        <section aria-labelledby="hero-titre" className="relative overflow-hidden bg-gradient-to-b from-indigo-50 via-white to-white">
          <div aria-hidden className="marketing-blob pointer-events-none absolute -left-24 top-10 h-96 w-96 rounded-full bg-indigo-300/40 blur-3xl" />
          <div aria-hidden className="marketing-blob pointer-events-none absolute -right-20 top-40 h-96 w-96 rounded-full bg-amber-200/60 blur-3xl" />
          <div className="relative mx-auto grid max-w-[76rem] grid-cols-1 gap-14 px-6 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-24">
            <div className="min-w-0">
              <p className="inline-flex rounded-full bg-indigo-600 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-white">Gestion du risque humain · PME, DSI et prestataires</p>
              <h1 id="hero-titre" className="mt-6 text-balance text-4xl font-bold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl lg:text-[3.1rem]">
                Faites du facteur humain{' '}
                <span className="marketing-shimmer box-decoration-clone bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-500 bg-clip-text text-transparent">une force pour votre cybersécurité.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
                Humely simule des attaques de phishing, forme chacun sur ce qui lui manque, suit l’évolution du risque humain et vérifie l’état de sécurité de vos comptes. Quatre produits, une seule plateforme, et un rythme que vous réglez une fois.
              </p>
              <ul className="mt-6 flex flex-wrap gap-2" aria-label="Les quatre produits">
                {[['#simulation', 'Simulation', 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'], ['#sensibilisation', 'Sensibilisation', 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100'], ['#risque-humain', 'Risque humain', 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'], ['#sentinel', 'Sentinel', 'border-cyan-200 bg-cyan-50 text-cyan-800 hover:bg-cyan-100']].map(([href, label, tone]) => (
                  <li key={href}><a href={href} className={`inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm font-semibold transition-colors ${tone}`}>{label}</a></li>
                ))}
              </ul>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <ButtonLink href="/signup" size="lg">Essayer 14 jours <ArrowRight size={16} aria-hidden /></ButtonLink>
                <ButtonLink href="/contact?sujet=devis" variant="secondary" size="lg">Demander un devis</ButtonLink>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Aucune carte bancaire à l’inscription</li>
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Collaborateurs sans compte</li>
                <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-600" />Données isolées par organisation</li>
              </ul>
              <p className="mt-4 text-sm text-slate-600">Revendeur, cabinet ou prestataire ? <Link href="/partenaire" className="font-semibold text-indigo-600 hover:text-indigo-500">Découvrez l’offre partenaires</Link></p>
            </div>

            <ProductShot asset="dashboard-overview" priority sizes="(min-width: 1024px) 560px, 100vw" />
          </div>
        </section>

        {/* 2 · Le constat */}
        <section data-reveal aria-labelledby="probleme-titre" className="mx-auto max-w-[76rem] px-6 py-24">
          <p className={`${eyebrow} text-rose-600`}>Le constat</p>
          <h2 id="probleme-titre" className={`${h2} max-w-3xl`}>Une formation par an ne crée pas de réflexe.</h2>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Le jour d’une vraie attaque, personne ne se souvient du module de janvier. Humely remplace l’événement annuel par une boucle qui se répète.</p>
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

        {/* 3 · La plateforme : quatre produits qui se répondent. */}
        <section data-reveal id="plateforme" aria-labelledby="plateforme-titre" className="scroll-mt-24 bg-indigo-50/60">
          <div className="mx-auto max-w-[76rem] px-6 py-24">
            <p className={`${eyebrow} text-indigo-600`}>Une plateforme, quatre produits</p>
            <h2 id="plateforme-titre" className={`${h2} max-w-3xl`}>Repérer, renforcer, piloter, vérifier : un seul outil pour tout le cycle.</h2>
            <p className="mt-5 max-w-3xl text-lg leading-8 text-slate-600">Une simulation révèle un besoin, la formation y répond, le suivi du risque mesure ce qui change : les trois premiers produits forment une boucle qui se répète. Sentinel y ajoute un regard sur l’état de sécurité de vos comptes.</p>

            <ol className="mt-14 grid gap-4 md:grid-cols-4">
              {PRODUCTS.map((p, i) => {
                const Icon = p.icon;
                const tone = { rose: 'bg-rose-600 ring-rose-100', sky: 'bg-sky-600 ring-sky-100', amber: 'bg-amber-600 ring-amber-100', cyan: 'bg-cyan-700 ring-cyan-100' }[p.tone];
                return (
                  <li key={p.id} className="relative">
                    <a href={`#${p.id}`} className={`marketing-card flex h-full flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 transition-shadow hover:shadow-lg ${tone.split(' ')[1]}`}>
                      <span className="flex items-center justify-between">
                        <span className={`flex h-11 w-11 items-center justify-center rounded-xl text-white ${tone.split(' ')[0]}`}><Icon size={20} aria-hidden /></span>
                        <span className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">{p.role}</span>
                      </span>
                      <span className="mt-5 text-lg font-semibold text-slate-900">Humely {p.name}</span>
                      <span className="mt-2 flex-1 text-sm leading-6 text-slate-600">{[
                        'Des attaques réalistes pour voir comment réagissent vos équipes.',
                        'Des formations assignées à chacun, selon ses résultats.',
                        'Les comportements observés, en indicateurs et en actions prioritaires.',
                        'L’état de sécurité de vos comptes Microsoft 365 et Active Directory.',
                      ][i]}</span>
                      <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600">Voir le produit <ArrowRight size={14} aria-hidden /></span>
                    </a>
                    {i < 2 && <span aria-hidden className="absolute -right-3.5 top-1/2 z-10 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white text-indigo-600 shadow ring-1 ring-indigo-100 md:flex"><ArrowRight size={14} /></span>}
                    {i === 2 && <span aria-hidden className="absolute -right-3.5 top-1/2 z-10 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white text-base font-bold text-cyan-700 shadow ring-1 ring-cyan-100 md:flex">+</span>}
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* 3 bis · Les quatre produits, présentés un par un. */}
        {PRODUCTS.map((p) => <ProductSection key={p.id} def={p} />)}

        {/* 4 · Les équipes : l'objection n°1, traitée à part. */}
        <section data-reveal id="equipes" aria-labelledby="equipes-titre" className="mx-auto max-w-[76rem] scroll-mt-24 px-6 py-24">
          <div className={hasPhone ? 'grid items-center gap-14 lg:grid-cols-[1.5fr_1fr]' : ''}>
            <div>
              <p className={`${eyebrow} text-sky-600`}>Vos équipes</p>
              <h2 id="equipes-titre" className={`${h2} max-w-3xl`}>Une sensibilisation que vos équipes acceptent.</h2>
              <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Une simulation mal vécue abîme la confiance. Humely est conçu pour l’éviter.</p>
              <div className="mt-12 grid gap-5 md:grid-cols-3">
                {COMMITMENTS.map((c) => (
                  <article key={c.title} className="rounded-2xl border border-sky-100 bg-white p-7 shadow-sm">
                    <c.icon size={22} aria-hidden className="text-sky-600" />
                    <h3 className="mt-4 text-lg font-semibold text-slate-900">{c.title}</h3>
                    <p className="mt-3 text-sm leading-6 text-slate-600">{c.text}</p>
                  </article>
                ))}
              </div>
              <p className="mt-8 flex items-start gap-3 text-sm leading-6 text-slate-600"><Lock size={16} aria-hidden className="mt-1 shrink-0 text-sky-600" />Les actions importantes sont journalisées et les données de chaque organisation restent isolées.</p>
            </div>
            {hasPhone && <ProductShot asset="employee-space-mobile" phone sizes="240px" />}
          </div>
        </section>

        {/* 5 · Conformité : une porte discrète vers l'espace NIS2 / RGPD / ISO 27001, sans promesse. */}
        <section data-reveal aria-labelledby="conformite-titre" className="mx-auto max-w-[76rem] px-6 pb-24">
          <div className="grid items-center gap-8 rounded-3xl border border-violet-100 bg-gradient-to-br from-violet-50 via-white to-indigo-50 p-8 sm:p-12 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <p className={`${eyebrow} text-violet-700`}>Conformité</p>
              <h2 id="conformite-titre" className="mt-4 text-balance text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Une démarche NIS2, RGPD ou ISO 27001 ?</h2>
              <p className="mt-4 max-w-xl leading-7 text-slate-600">Ces textes accordent tous une place aux personnes : les former, et pouvoir démontrer ce que l’on fait. Voyez ce que Humely apporte à chacun, et ce qu’il ne couvre pas.</p>
            </div>
            <ul className="flex flex-wrap gap-3 lg:justify-end">
              {[['NIS2', '/conformite/nis2'], ['RGPD', '/conformite/rgpd'], ['ISO 27001', '/conformite/iso-27001']].map(([label, href]) => (
                <li key={href}><Link href={href} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-violet-200 bg-white px-5 py-2.5 text-sm font-semibold text-violet-800 shadow-sm hover:border-violet-400 hover:text-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600">{label} <ArrowRight size={14} aria-hidden /></Link></li>
              ))}
              <li><Link href="/conformite" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-indigo-700 underline underline-offset-4 hover:text-indigo-600">Vue d’ensemble</Link></li>
            </ul>
          </div>
        </section>

        {/* 6 · Tarifs : les formules, lues dans lib/pricing.ts (source unique des montants). */}
        <section data-reveal id="tarifs" aria-labelledby="tarifs-titre" className="scroll-mt-24 bg-violet-50/50">
          <div className="mx-auto max-w-[76rem] px-6 py-24">
            <p className={`${eyebrow} text-violet-600`}>Tarifs</p>
            <h2 id="tarifs-titre" className={`${h2} max-w-3xl`}>Des prix affichés, un essai pour juger sur pièces.</h2>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Prix par collaborateur et par mois, hors taxes. En facturation annuelle, {ANNUAL_MONTHS_OFFERED} mois sont offerts.</p>

            <div className="mt-14 grid gap-6 lg:grid-cols-3">
              {[essentiel, pro].map((plan) => (
                <article key={plan.id} className={`relative flex flex-col rounded-3xl border p-8 ${plan.highlight ? 'border-violet-400 bg-gradient-to-b from-violet-50 to-white shadow-2xl shadow-violet-900/10 ring-2 ring-violet-500/30' : 'border-slate-200 bg-white shadow-sm'}`}>
                  {plan.highlight && <span className="absolute -top-3 left-8 rounded-full bg-violet-600 px-3 py-1 text-xs font-semibold text-white">Recommandé</span>}
                  <h3 className="text-xl font-bold text-slate-900">{plan.name}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600 lg:min-h-[4.5rem]">{plan.tagline}</p>
                  <p className="mt-6 flex items-baseline gap-1.5 leading-[1.15]">
                    <span className="text-5xl font-bold tracking-tight text-slate-900">{plan.perEmployee} €</span>
                    <span className="text-sm text-slate-600">par collaborateur et par mois</span>
                  </p>
                  <p className="mt-1 text-sm text-slate-600">Minimum {plan.minimum} € par mois, hors taxes</p>
                  <ul className="mt-7 flex-1 space-y-3 text-sm leading-6 text-slate-700">
                    {plan.includes.slice(0, 5).map((item) => (
                      <li key={item} className="flex gap-2.5"><IncludeMark item={item} size={18} />{item}</li>
                    ))}
                  </ul>
                  <TrackedPlanLink href={`/signup?plan=${plan.id}&billing=monthly`} plan={plan.id as 'essentiel' | 'pro'} className={`mt-8 inline-flex min-h-12 w-full items-center justify-center rounded-full px-7 py-3.5 text-base font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${plan.highlight ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/25 hover:bg-violet-500' : 'border border-slate-300 bg-white text-slate-800 hover:border-violet-300 hover:text-violet-700'}`}>Essayer 14 jours</TrackedPlanLink>
                </article>
              ))}

              <article className="flex flex-col rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
                <h3 className="text-xl font-bold text-slate-900">Sur devis</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600 lg:min-h-[4.5rem]">Pour les besoins particuliers, les grands volumes et la gestion de plusieurs organisations.</p>
                <p className="mt-6 text-5xl font-bold leading-[1.15] tracking-tight text-slate-900">Sur mesure</p>
                <p className="mt-1 text-sm text-slate-600">Réponse généralement en moins d’un jour ouvré</p>
                <ul className="mt-7 flex-1 space-y-3 text-sm leading-6 text-slate-700">
                  <li className="flex gap-2.5"><Check size={18} aria-hidden className="mt-0.5 shrink-0 text-violet-600" />Effectif important ou besoins spécifiques</li>
                  <li className="flex gap-2.5"><Check size={18} aria-hidden className="mt-0.5 shrink-0 text-violet-600" />Cabinets, revendeurs et prestataires</li>
                  <li className="flex gap-2.5"><Check size={18} aria-hidden className="mt-0.5 shrink-0 text-violet-600" />Échange avec l’équipe avant de vous engager</li>
                </ul>
                <ButtonLink href="/contact?sujet=devis" variant="secondary" size="lg" className="mt-8 w-full">Demander un devis</ButtonLink>
              </article>
            </div>

            <p className="mt-8 text-sm leading-6 text-slate-600">
              <Link href="/tarification" className="font-semibold text-indigo-600 hover:text-indigo-500">Calculer le coût exact et comparer les offres</Link>
            </p>
          </div>
        </section>

        {/* 7 · Revendeurs : le parcours B. */}
        <section data-reveal id="revendeurs" aria-labelledby="revendeurs-titre" className="relative scroll-mt-24 overflow-hidden bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-600 text-white">
          <div aria-hidden className="marketing-blob pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
          <div className="relative mx-auto grid max-w-[76rem] items-center gap-12 px-6 py-24 lg:grid-cols-2 lg:gap-20">
            <div>
              <p className={`${eyebrow} text-indigo-100`}>Revendeurs, cabinets, prestataires</p>
              <h2 id="revendeurs-titre" className="mt-4 text-balance text-3xl font-bold tracking-tight text-white sm:text-5xl">Un compte, tous vos clients.</h2>
              <p className="mt-5 max-w-xl text-lg leading-8 text-indigo-100">Pilotez la sensibilisation de chaque client depuis un seul compte, sans multiplier les identifiants.</p>
              <div className="mt-10 flex flex-col gap-3 sm:flex-row">
                <ButtonLink href="/partenaire" variant="inverse" size="lg">Découvrir l’offre partenaires</ButtonLink>
                <ButtonLink href="/contact?sujet=partenaire" variant="inverse-outline" size="lg">Parler à l’équipe</ButtonLink>
              </div>
              <p className="mt-5 text-sm text-indigo-100">Activé cabinet par cabinet, avec l’équipe Humely.</p>
            </div>
            {hasPartner ? (
              <ProductShot asset="partner-portfolio" sizes="(min-width: 1024px) 560px, 100vw" />
            ) : (
              <ul className="space-y-4">
                {[
                  ['Une organisation par client', 'Les données de chaque client restent strictement isolées de celles des autres.'],
                  ['Votre nom, votre logo', 'Le nom et le logo de votre cabinet s’affichent sur ce que voient les collaborateurs de vos clients.'],
                  ['Un rapport pour tout le portefeuille', 'Un rapport consolidé, en CSV ou en PDF, pour rendre compte à vos clients ou à votre direction.'],
                ].map(([title, text]) => (
                  <li key={title} className="rounded-2xl bg-white/10 p-6 ring-1 ring-white/20">
                    <h3 className="text-lg font-semibold text-white">{title}</h3>
                    <p className="mt-2 leading-7 text-indigo-100">{text}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* 8 · FAQ : les questions qui retiennent un acheteur. */}
        <section data-reveal aria-labelledby="faq-titre" className="mx-auto max-w-3xl px-6 py-24">
          <h2 id="faq-titre" className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Avant de vous lancer</h2>
          <div className="mt-10 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
            {FAQ.map((f) => (
              <details key={f.q} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-left font-semibold text-slate-900 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400">
                  {f.q}
                  <ChevronDown size={18} aria-hidden className="shrink-0 text-slate-600 transition-transform group-open:rotate-180" />
                </summary>
                <p className="px-6 pb-6 text-sm leading-6 text-slate-600">{f.a}</p>
              </details>
            ))}
          </div>
          <p className="mt-6 text-sm text-slate-600">Une autre question ? <Link href="/faq" className="font-semibold text-indigo-600 hover:text-indigo-500">Lire toute la FAQ</Link> ou <Link href="/contact" className="font-semibold text-indigo-600 hover:text-indigo-500">écrire à l’équipe</Link>.</p>
        </section>

        {/* 9 · Dernier appel : les deux canaux. */}
        <section data-reveal aria-labelledby="cta-titre" className="bg-white">
          <div className="mx-auto max-w-4xl px-6 pb-24 text-center">
            <h2 id="cta-titre" className="text-balance text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">Voyez ce que vos équipes feraient vraiment.</h2>
            <p className="mx-auto mt-6 max-w-xl text-lg text-slate-600">Lancez une première simulation pendant l’essai de 14 jours, ou parlez‑nous de votre situation.</p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <ButtonLink href="/signup" size="lg">Essayer 14 jours <ArrowRight size={16} aria-hidden /></ButtonLink>
              <ButtonLink href="/contact?sujet=devis" variant="secondary" size="lg">Demander un devis</ButtonLink>
            </div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
