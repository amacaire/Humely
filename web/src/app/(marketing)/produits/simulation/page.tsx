import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { MarketingFooter } from '../../../../components/marketing/MarketingFooter';
import { MarketingHeader } from '../../../../components/marketing/MarketingHeader';
import { AppFrame } from '../../../../components/marketing/home/AppFrame';
import { Fit } from '../../../../components/marketing/home/Fit';
import { HomeFaq } from '../../../../components/marketing/home/HomeFaq';
import { MailScene, SCENE_W } from '../../../../components/marketing/home/journey-scenes';
import { SimulationMotion } from '../../../../components/marketing/simulation/SimulationMotion';
import { StageShot } from '../../../../components/marketing/simulation/StageShot';
import {
  CONTEXTS, CREATE_MODES, FAQ, LESSON_PINS, PRINCIPLES, PROCESS, PROFILES, REASSURANCE, REPORT_POINTS, SIBLINGS, STUDIO_PINS,
} from '../../../../components/marketing/simulation/content';
import { OG_IMAGES } from '../../../../lib/marketing-og';
import { SITE_URL } from '../../../../lib/site';
import '../../../../components/marketing/home/home.css';

const TITLE = 'Simulation de phishing pour les entreprises · Humely Simulation';
const DESCRIPTION = 'Testez vos équipes avec des simulations de phishing réalistes : une explication au moment du clic, un rapport clair, une vingtaine de modèles. Essai de 14 jours.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/produits/simulation' },
  openGraph: {
    images: OG_IMAGES,
    title: 'Humely Simulation · Chaque simulation de phishing devient une leçon',
    description: 'Des campagnes de phishing simulées réalistes, une explication au moment du clic et des résultats qui disent quoi faire ensuite.',
    url: '/produits/simulation',
    type: 'website',
    locale: 'fr_FR',
  },
};

/* Structured data: the product, its FAQ and its place in the site. No rating, no offer price: none is established here. */
const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'SoftwareApplication',
      name: 'Humely Simulation',
      applicationCategory: 'SecurityApplication',
      operatingSystem: 'Web',
      inLanguage: 'fr-FR',
      description: 'Simulation de phishing pour les entreprises : campagnes réalistes, explication pédagogique après un clic, rapports de comportement et automatisation des campagnes.',
      url: `${SITE_URL}/produits/simulation`,
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Humely Simulation', item: `${SITE_URL}/produits/simulation` },
      ],
    },
    { '@type': 'FAQPage', mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
  ],
};


const PAPER = 'bg-[#fff6f7]';

function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return <p className={`hm-eyebrow ${light ? 'text-rose-200' : 'text-slate-500'}`}><span className="text-rose-600">—</span> {children}</p>;
}

function Ctas({ className = '' }: { className?: string }) {
  return (
    <div className={`flex flex-col gap-3 sm:flex-row sm:items-center ${className}`}>
      <Link href="/signup" className="hm-btn hm-btn-rose">Essayer 14 jours <ArrowRight size={16} aria-hidden /></Link>
      <Link href="/contact?sujet=devis" className="hm-btn hm-btn-outline">Demander un devis</Link>
    </div>
  );
}

/* Steps whose screen has its own section further down: on a phone, shown there only, not twice in a row. */
const OWN_SECTION = new Set(['02', '05', '06']);

function Pin({ n, x, y }: { n: number; x: number; y: number }) {
  return <span data-pin aria-hidden className="hm-pin bg-rose-600 shadow-[0_0_0_5px_rgba(225,29,72,0.2)] max-sm:h-6 max-sm:w-6 max-sm:text-[11px] max-sm:shadow-[0_0_0_3px_rgba(225,29,72,0.2)]" style={{ left: `${x}%`, top: `${y}%` }}>{n}</span>;
}

export default function SimulationPage() {
  return (
    <main className={`hm hm-tone-rose min-h-screen ${PAPER} text-ink`}>
      {/* Static, server-authored JSON, never user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-rose-600 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader current="produits" />
      <SimulationMotion />

      <div id="contenu">
        {/* ============ 1 · Héros : le message, le clic, la leçon ============ */}
        <section aria-labelledby="hero-titre" className="relative overflow-hidden">
          <div aria-hidden className="hm-sim-grid pointer-events-none absolute inset-0" />
          <div className="relative mx-auto grid max-w-[78rem] items-center gap-14 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-12 lg:pb-28 lg:pt-20">
            <div className="min-w-0">
              <p data-hero-in="eyebrow" className="hm-eyebrow text-slate-500"><span className="text-rose-600">01</span> Repérer · Humely Simulation</p>
              <h1 id="hero-titre" data-hero-title className="hm-h1 mt-6 max-w-[13ch] text-[clamp(2.6rem,5.2vw,4.4rem)]">
                Chaque simulation de phishing devient <span className="text-rose-600">une leçon.</span>
              </h1>
              <p data-hero-in="copy" className="hm-lead mt-7 max-w-[46ch] text-slate-600">
                Envoyez à vos équipes de faux messages crédibles. Voyez qui clique, qui saisit ses identifiants et qui signale. Et montrez à chacun, au moment du clic, ce qu’il fallait repérer.
              </p>
              <div data-hero-in="cta"><Ctas className="mt-9" /></div>
              <ul data-hero-in="meta" className="mt-8 space-y-2 text-sm text-slate-600">
                {REASSURANCE.map((r) => <li key={r} className="flex items-center gap-2.5"><Check size={15} aria-hidden className="text-rose-600" />{r}</li>)}
              </ul>
            </div>

            {/* The message, the click, the lesson: one composition. */}
            <div className="relative mx-auto aspect-[1.05] w-full max-w-[640px] lg:max-w-none">
              <div data-hero-in="mail" data-sh-cursor className="absolute left-0 top-0 w-[82%]">
                <Fit width={SCENE_W}><MailScene /></Fit>
                <span aria-hidden data-sh-ripple className="absolute left-[52.5%] top-[68%] h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-rose-500 opacity-0" />
                <span data-hero-in="tag" className="absolute -top-7 left-0 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Le message reçu · illustration</span>
              </div>
              <div data-hero-in="lesson" className="absolute bottom-0 right-0 z-10 w-[64%]">
                <AppFrame asset="post-simulation" title="Juste après le clic" caption={false} priority sizes="(min-width: 1024px) 460px, 64vw" />
                <span data-hero-in="tag" className="absolute -bottom-7 right-0 font-mono text-[11px] uppercase tracking-[0.14em] text-rose-700">La leçon · capture de l’application</span>
              </div>
            </div>
          </div>
        </section>

        {/* ============ 2 · Pourquoi simuler ============ */}
        <section aria-labelledby="pourquoi-titre" className="border-y border-rose-100 bg-white">
          <div className="mx-auto grid max-w-[78rem] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:gap-20 lg:py-28">
            <div>
              <Eyebrow>Pourquoi simuler</Eyebrow>
              <h2 id="pourquoi-titre" data-split className="hm-h2 hm-h2--md mt-5">On ne connaît les réflexes de ses équipes qu’en les voyant à l’œuvre.</h2>
            </div>
            <div className="lg:pt-12">
              <p data-up className="hm-lead text-slate-600">Une charte ou une présentation ne dit pas comment votre comptable réagira devant une fausse facture urgente. Une simulation le montre, sans risque, et transforme l’erreur en apprentissage plutôt qu’en incident.</p>
              <dl className="mt-10 grid gap-6 sm:grid-cols-3 lg:gap-5">
                {[['Réaliste', 'des messages que vos équipes croiseraient vraiment'], ['Pédagogique', 'une explication à chaud, jamais un reproche'], ['Répétée', 'une mesure qui se suit dans le temps']].map(([k, v]) => (
                  <div key={k} data-up className="border-t-2 border-rose-600 pt-4">
                    <dt className="font-semibold">{k}</dt>
                    <dd className="mt-1 text-[15px] leading-6 text-slate-600">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* ============ 3 · Le déroulé d'une campagne (scène fixe sur ordinateur) ============ */}
        <section id="deroule" data-ps aria-labelledby="deroule-titre" className="scroll-mt-20">
          <div className="mx-auto max-w-[78rem] px-5 pt-24 sm:px-8 lg:pt-28">
            <Eyebrow>Comment ça se passe</Eyebrow>
            <h2 id="deroule-titre" data-split className="hm-h2 mt-5 max-w-[18ch]">Une campagne, du premier clic au rapport.</h2>
          </div>
          <div className="mx-auto mt-12 max-w-[78rem] px-5 pb-24 sm:px-8 lg:mt-4 lg:grid lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:gap-14 lg:pb-28">
            <ol data-ps-steps className="space-y-16 lg:space-y-0">
              {PROCESS.map((s) => (
                <li key={s.index} data-ps-step className="hm-jstep lg:flex lg:min-h-[78vh] lg:items-center">
                  <div className="max-w-[25rem]">
                    <p className="font-mono text-sm text-rose-600">{s.index}</p>
                    <h3 className="mt-3 text-[clamp(1.5rem,2.4vw,2rem)] font-semibold leading-tight tracking-[-0.03em]">{s.title}</h3>
                    <p className="mt-3 text-[1.05rem] leading-7 text-slate-600">{s.text}</p>
                  </div>
                  <div data-media="rise" className={`mt-7 lg:hidden ${OWN_SECTION.has(s.index) ? 'hidden' : ''}`}>
                    {s.mail ? <Fit width={SCENE_W} minScale={0.62} focusX={1} className="rounded-[14px]"><MailScene /></Fit> : s.asset && <AppFrame asset={s.asset} title={s.label} caption={false} sizes="100vw" />}
                  </div>
                </li>
              ))}
            </ol>
            <div className="hidden lg:block">
              <div data-ps-stage className="sticky top-[12vh] h-[76vh] overflow-hidden rounded-[26px] border border-rose-100 bg-white/70">
                <div aria-hidden className="hm-jdots pointer-events-none absolute inset-0 opacity-70" />
                {PROCESS.map((s, i) => (
                  <div key={s.index} data-ps-layer={i} className="absolute inset-0 flex items-center justify-center p-8">
                    {s.mail
                      ? <div style={{ width: 'min(100%, calc(62vh * 1.59))' }}><Fit width={SCENE_W}><MailScene /></Fit></div>
                      : s.asset && <StageShot asset={s.asset} label={s.label} />}
                  </div>
                ))}
                <p aria-hidden className="pointer-events-none absolute left-5 top-4 font-mono text-xs text-slate-500"><span data-ps-count className="text-rose-600">01</span> / 06</p>
              </div>
            </div>
          </div>
          <div className="mx-auto max-w-[78rem] px-5 pb-24 sm:px-8">
            <div data-up className="flex flex-col gap-6 rounded-[22px] bg-ink px-7 py-8 text-white sm:flex-row sm:items-center sm:justify-between sm:px-10">
              <p className="max-w-[40ch] text-xl font-semibold leading-snug tracking-tight">Votre première campagne peut partir aujourd’hui. Comptez une trentaine de minutes, réglage de l’envoi compris.</p>
              <Link href="/signup" className="hm-btn hm-btn-rose shrink-0">Essayer 14 jours <ArrowRight size={16} aria-hidden /></Link>
            </div>
          </div>
        </section>

        {/* ============ 4 · Créer : bibliothèque et éditeur ============ */}
        <section id="creer" aria-labelledby="creer-titre" className="scroll-mt-20 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <Eyebrow>Créer</Eyebrow>
            <h2 id="creer-titre" data-split className="hm-h2 mt-5">Partez d’un modèle. Ou créez le vôtre.</h2>

            <div className="mt-16 grid gap-12 lg:grid-cols-[1fr_1.35fr] lg:items-center lg:gap-16">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-rose-600">La bibliothèque</p>
                <h3 className="mt-3 text-[clamp(1.6rem,2.6vw,2.2rem)] font-semibold leading-tight tracking-[-0.03em]">Une vingtaine de scénarios, prêts à partir.</h3>
                <p data-up className="mt-4 max-w-[46ch] leading-7 text-slate-600">Du faux document partagé à la fausse facture fournisseur, classés par contexte et par difficulté. Chacun contient l’e-mail, la page affichée après le clic et les indices à repérer. Prévisualisez sans rien envoyer, dupliquez pour adapter.</p>
                <ul data-up aria-label="Contextes couverts" className="mt-6 flex max-w-[52ch] flex-wrap gap-2">
                  {CONTEXTS.map((c) => <li key={c} className="rounded-full bg-rose-50 px-3 py-1.5 text-[13.5px] font-medium text-slate-700 ring-1 ring-rose-100">{c}</li>)}
                </ul>
              </div>
              <div data-parallax="0.04">
                <AppFrame asset="sim-picker" title="Choisir un scénario" motion="reveal" sizes="(min-width: 1024px) 700px, 100vw" />
              </div>
            </div>

            <div className="mt-28 lg:mt-36">
              <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-end lg:gap-16">
                <div>
                  <p className="font-mono text-xs uppercase tracking-[0.14em] text-rose-600">L’éditeur</p>
                  <h3 className="mt-3 text-[clamp(1.6rem,2.6vw,2.2rem)] font-semibold leading-tight tracking-[-0.03em]">Votre propre scénario, sans développeur.</h3>
                </div>
                <p data-up className="max-w-[46ch] leading-7 text-slate-600">Quand un modèle ne colle pas à votre réalité, un prestataire que vous utilisez, un format interne, vous créez l’e-mail et la page de simulation vous-même.</p>
              </div>
              <div data-pins className="mt-12">
                <AppFrame asset="sim-studio" motion="reveal" sizes="(min-width: 1248px) 1184px, 100vw">
                  {STUDIO_PINS.map((p) => <Pin key={p.n} {...p} />)}
                </AppFrame>
              </div>
              <div className="mt-12 grid gap-10 lg:grid-cols-[1fr_1fr]">
                <ol className="grid gap-6 sm:grid-cols-3 lg:col-span-1 lg:grid-cols-1">
                  {STUDIO_PINS.map((p) => (
                    <li key={p.n} data-up className="grid grid-cols-[2rem_1fr] gap-3">
                      <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-600 font-mono text-xs font-semibold text-white">{p.n}</span>
                      <p className="leading-6 text-slate-600"><span className="font-semibold text-ink">{p.title}.</span> {p.text}</p>
                    </li>
                  ))}
                </ol>
                <div className="lg:border-l lg:border-rose-100 lg:pl-10">
                  <p className="font-mono text-xs uppercase tracking-[0.14em] text-slate-500">Trois façons de créer</p>
                  <ul className="mt-4 space-y-4">
                    {CREATE_MODES.map((m) => (
                      <li key={m.title} data-up className="leading-6 text-slate-600"><span className="font-semibold text-ink">{m.title}.</span> {m.text}</li>
                    ))}
                  </ul>
                  <p data-up className="mt-5 text-[15px] leading-6 text-slate-600">La page affichée après le clic se crée de la même façon, avec des blocs de connexion, de code de vérification ou de connexion unique pour reproduire les pièges les plus courants.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ 5 · Après le clic : la signature ============ */}
        <section id="apres-le-clic" aria-labelledby="clic-titre" className="scroll-mt-20">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-32">
            <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-end lg:gap-16">
              <div>
                <Eyebrow>Après le clic</Eyebrow>
                <h2 id="clic-titre" data-split className="hm-h2 hm-h2--md mt-5">Un clic n’est pas une faute. C’est le meilleur moment pour apprendre.</h2>
              </div>
              <p data-up className="hm-lead text-slate-600">L’attention n’est jamais aussi grande qu’à la seconde où l’on comprend s’être fait avoir. Humely en profite pour expliquer, sur le message reçu, ce qu’il fallait voir.</p>
            </div>

            <div className="mt-16 grid gap-10 lg:grid-cols-[0.62fr_1.38fr] lg:items-center lg:gap-12">
              {/* A plain end screen, for contrast. Illustrative, generic. */}
              <figure data-up className="m-0">
                <figcaption className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Un simple écran de fin</figcaption>
                <div className="mt-3 rounded-[14px] border border-slate-200 bg-white px-6 py-10 text-center">
                  <p className="text-lg font-semibold text-slate-700">Ceci était un test.</p>
                  <p className="mt-2 text-sm text-slate-500">Vous avez cliqué sur un lien de simulation.</p>
                </div>
                <p className="mt-4 text-[15px] leading-6 text-slate-600">La personne sait qu’elle s’est trompée. Elle ne sait pas sur quoi.</p>
              </figure>
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-rose-700">Avec Humely · l’enquête guidée</p>
                <div data-pins className="mt-3">
                  <AppFrame asset="hero-indices" motion="reveal" sizes="(min-width: 1024px) 760px, 100vw">
                    {LESSON_PINS.map((p) => <Pin key={p.n} {...p} />)}
                  </AppFrame>
                </div>
              </div>
            </div>

            <ol className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {LESSON_PINS.map((p) => (
                <li key={p.n} data-up className="grid grid-cols-[2rem_1fr] gap-3">
                  <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-600 font-mono text-xs font-semibold text-white">{p.n}</span>
                  <p className="leading-6 text-slate-600"><span className="font-semibold text-ink">{p.title}.</span> {p.text}</p>
                </li>
              ))}
            </ol>
            <p data-up className="mt-12 max-w-[64ch] leading-7 text-slate-600">Vous pouvez aussi proposer une formation courte aux personnes qui cliquent : elle leur arrive automatiquement après la simulation, et ses résultats rejoignent le suivi de vos équipes.</p>
          </div>
        </section>

        {/* ============ 6 · Les résultats ============ */}
        <section id="resultats" aria-labelledby="resultats-titre" className="scroll-mt-20 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-end lg:gap-16">
              <div>
                <Eyebrow>Analyser</Eyebrow>
                <h2 id="resultats-titre" data-split className="hm-h2 mt-5">Bien plus qu’un taux de clic.</h2>
              </div>
              <p data-up className="hm-lead text-slate-600">Chaque campagne a son rapport : ce que chacun a fait, ce qui va bien, ce qui demande de l’attention, et la suite à donner.</p>
            </div>
            <div className="relative mt-16 lg:pb-24">
              <div className="lg:w-[78%]">
                <AppFrame asset="sim-report" title="Rapport de campagne · synthèse" motion="reveal" sizes="(min-width: 1024px) 920px, 100vw" />
              </div>
              <div data-parallax="0.08" className="mt-8 lg:absolute lg:bottom-0 lg:right-0 lg:mt-0 lg:w-[52%]">
                <AppFrame asset="sim-behaviours" title="Rapport de campagne · comportements" motion="rise" sizes="(min-width: 1024px) 620px, 100vw" />
              </div>
            </div>
            <ul className="mt-16 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {REPORT_POINTS.map((r) => (
                <li key={r.title} data-up className="border-t border-ink/80 pt-5">
                  <h3 className="font-semibold tracking-tight">{r.title}</h3>
                  <p className="mt-2 leading-7 text-slate-600">{r.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ============ 7 · Dans la durée : automatisation (Pro) ============ */}
        <section id="automatisation" aria-labelledby="auto-titre" className="scroll-mt-20">
          <div className="mx-auto grid max-w-[78rem] gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-20 lg:py-28">
            <div>
              <Eyebrow>Dans la durée · offre Pro</Eyebrow>
              <h2 id="auto-titre" data-split className="hm-h2 hm-h2--md mt-5">Réglez le rythme une fois. Les campagnes suivent.</h2>
              <p data-up className="mt-6 max-w-[46ch] leading-7 text-slate-600">Une automatisation prépare une campagne à chaque cycle, chaque semaine, toutes les deux semaines, chaque mois ou chaque trimestre. Humely choisit le scénario et la difficulté selon vos résultats, et peut attendre votre accord avant chaque envoi.</p>
              {/* The loop, as a strip: simulation → observation → learning → next simulation. */}
              <figure data-up className="m-0 mt-10 max-w-[520px]">
                <ol className="relative grid grid-cols-4 gap-2" aria-label="Un cycle d’automatisation">
                  <span aria-hidden className="absolute left-[12.5%] right-[12.5%] top-[7px] h-0.5 bg-rose-200" />
                  {['Envoi', 'Leçon au clic', 'Rapport', 'Ajustement'].map((label, i) => (
                    <li key={label} className="relative flex flex-col items-center text-center">
                      <span aria-hidden className={`h-4 w-4 rounded-full border-[2.5px] border-rose-600 ${i === 0 ? 'bg-rose-600' : 'bg-white'}`} />
                      <span className="mt-3 text-[13px] font-semibold text-ink sm:text-sm">{label}</span>
                    </li>
                  ))}
                </ol>
                <figcaption className="mt-5 flex items-center justify-center gap-2 rounded-full bg-white/70 px-4 py-2 text-[13px] text-slate-600 ring-1 ring-rose-100">
                  <span aria-hidden className="text-base leading-none text-rose-600">↺</span>
                  Puis la campagne suivante, au scénario et à la difficulté ajustés.
                </figcaption>
              </figure>
              <ul className="mt-8 space-y-3">
                {['Moins de campagnes à préparer à la main.', 'Une sensibilisation régulière, plutôt qu’un exercice isolé.', 'Des scénarios ajustés à ce que vos équipes maîtrisent déjà.'].map((b) => (
                  <li key={b} data-up className="flex gap-3 leading-7 text-slate-700"><Check size={18} aria-hidden className="mt-1 shrink-0 text-rose-600" />{b}</li>
                ))}
              </ul>
            </div>
            <div data-parallax="0.05">
              <AppFrame asset="sim-automation" title="Nouvelle automatisation" motion="reveal" sizes="(min-width: 1024px) 620px, 100vw" />
            </div>
          </div>
        </section>

        {/* ============ 8 · L'approche humaine, et pour qui ============ */}
        <section id="approche" aria-labelledby="humain-titre" className="scroll-mt-20 bg-ink text-white">
          <div className="mx-auto grid max-w-[78rem] gap-16 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1fr] lg:gap-20 lg:py-28">
            <div>
              <Eyebrow light>L’approche</Eyebrow>
              <h2 id="humain-titre" data-split className="hm-h2 hm-h2--md mt-5 text-white">Conçu pour former, pas pour piéger.</h2>
              <p data-up className="mt-6 max-w-[44ch] leading-7 text-mist">Une simulation mal vécue abîme la confiance entre l’entreprise et ses équipes. Humely est construit pour l’éviter.</p>
              <ul className="mt-10 space-y-4">
                {PRINCIPLES.map((p) => <li key={p} data-up className="flex gap-3 leading-7 text-white/90"><Check size={18} aria-hidden className="mt-1 shrink-0 text-rose-300" />{p}</li>)}
              </ul>
            </div>
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-mist">Pour qui</p>
              <ul className="mt-5">
                {PROFILES.map((p) => (
                  <li key={p.who} data-up className="grid gap-2 border-t border-white/15 py-6 sm:grid-cols-[11rem_1fr] sm:gap-6">
                    <h3 className="text-lg font-semibold tracking-tight">{p.who}</h3>
                    <p className="leading-7 text-mist">{p.text}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ============ 9 · Avec le reste de Humely ============ */}
        <section aria-labelledby="suite-titre" className="bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-24">
            <div className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:gap-16">
              <div>
                <Eyebrow>Et ensuite</Eyebrow>
                <h2 id="suite-titre" className="mt-5 text-[clamp(1.6rem,2.8vw,2.3rem)] font-semibold leading-tight tracking-[-0.03em]">Simulation repère. Le reste de Humely prend le relais.</h2>
              </div>
              <ul className="grid gap-px overflow-hidden rounded-[18px] border border-hairline bg-hairline sm:grid-cols-3">
                {SIBLINGS.map((p) => (
                  <li key={p.href} className="bg-white">
                    <Link href={p.href} className="group flex h-full flex-col p-6 outline-none transition-colors hover:bg-[#fff6f7] focus-visible:bg-[#fff6f7] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-500">
                      <span className="font-mono text-[11px] uppercase tracking-[0.14em]" style={{ color: p.accent }}>{p.verb}</span>
                      <span className="mt-3 text-lg font-semibold tracking-tight">{p.name}</span>
                      <span className="mt-2 flex-1 text-[15px] leading-6 text-slate-600">{p.text}</span>
                      <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink">En savoir plus <ArrowRight size={14} aria-hidden className="transition-transform group-hover:translate-x-0.5" /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ============ 10 · FAQ ============ */}
        <section id="faq" aria-labelledby="faq-titre" className="scroll-mt-20">
          <div className="mx-auto grid max-w-[78rem] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.6fr] lg:gap-20 lg:py-28">
            <div>
              <Eyebrow>Questions</Eyebrow>
              <h2 id="faq-titre" data-split className="hm-h2 hm-h2--sm mt-5">Ce qu’on nous demande sur la simulation.</h2>
              <p data-up className="mt-6 max-w-[36ch] leading-7 text-slate-600">Une autre question ? <Link href="/contact" className="hm-link hm-link--rose">Écrivez à l’équipe</Link>, nous répondons généralement en moins d’un jour ouvré.</p>
            </div>
            <HomeFaq items={FAQ} />
          </div>
        </section>

        {/* ============ 11 · Dernier appel ============ */}
        <section aria-labelledby="cta-titre" className="border-t border-rose-100 bg-white">
          <div className="mx-auto max-w-4xl px-5 py-28 text-center sm:px-8 lg:py-36">
            <h2 id="cta-titre" data-split className="hm-h2 mx-auto max-w-[17ch]">Et si vous découvriez comment vos équipes réagissent vraiment ?</h2>
            <p data-up className="hm-lead mx-auto mt-7 max-w-[44ch] text-slate-600">Lancez une première simulation pendant l’essai. Quatorze jours, tout le produit, aucune carte bancaire.</p>
            <div data-up className="mt-10 flex justify-center"><Ctas /></div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
