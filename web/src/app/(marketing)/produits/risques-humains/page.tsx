import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { MarketingFooter } from '../../../../components/marketing/MarketingFooter';
import { MarketingHeader } from '../../../../components/marketing/MarketingHeader';
import { AppFrame } from '../../../../components/marketing/home/AppFrame';
import { HomeFaq } from '../../../../components/marketing/home/HomeFaq';
import {
  ACTION_POINTS, FAQ, METHOD, PROFILES, READING_RULES, REASSURANCE, SECTIONS,
} from '../../../../components/marketing/risque/content';
import { RiskMotion } from '../../../../components/marketing/risque/RiskMotion';
import { FragmentScene, LoopHub, ThresholdViz, Zoom } from '../../../../components/marketing/risque/RiskVisuals';
import { SectionNav } from '../../../../components/marketing/risque/SectionNav';
import { StageShot } from '../../../../components/marketing/simulation/StageShot';
import { OG_IMAGES } from '../../../../lib/marketing-og';
import { SITE_URL } from '../../../../lib/site';
import '../../../../components/marketing/home/home.css';

const TITLE = 'Pilotage du risque humain en cybersécurité · Humely Risque humain';
const DESCRIPTION = 'Mesurez le risque humain à partir de vos simulations de phishing et de vos formations : maturité, groupes, priorités et progrès, dans un cadre confidentiel.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/produits/risques-humains' },
  openGraph: {
    images: OG_IMAGES,
    title: 'Humely Risque humain · Sachez où agir en priorité, et si cela fonctionne',
    description: 'Les comportements observés en simulation et en formation, transformés en indicateurs lisibles, en priorités et en progrès mesurés.',
    url: '/produits/risques-humains',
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
      name: 'Humely Risque humain',
      applicationCategory: 'SecurityApplication',
      operatingSystem: 'Web',
      inLanguage: 'fr-FR',
      description: 'Pilotage du risque humain en cybersécurité : maturité comportementale, comparaison des groupes, actions prioritaires, effets observés et accompagnement individuel encadré.',
      url: `${SITE_URL}/produits/risques-humains`,
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Humely Risque humain', item: `${SITE_URL}/produits/risques-humains` },
      ],
    },
    { '@type': 'FAQPage', mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
  ],
};


const PAPER = 'bg-[#fbf8f2]';

function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return <p className={`hm-eyebrow ${light ? 'text-amber-100/80' : 'text-slate-500'}`}><span className={light ? 'text-amber-300' : 'text-amber-700'}>—</span> {children}</p>;
}

function Ctas({ className = '', light = false }: { className?: string; light?: boolean }) {
  return (
    <div className={`flex flex-col gap-3 sm:flex-row sm:items-center ${className}`}>
      <Link href="/signup" className="hm-btn hm-btn-amber">Essayer 14 jours <ArrowRight size={16} aria-hidden /></Link>
      <Link href="/contact?sujet=devis" className={`hm-btn ${light ? 'hm-btn-ghost' : 'hm-btn-outline'}`}>Demander un devis</Link>
    </div>
  );
}

function Lede({ id, eyebrow, title, text, light = false, wide = false }: { id: string; eyebrow: string; title: string; text: string; light?: boolean; wide?: boolean }) {
  return (
    <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:items-end lg:gap-16">
      <div>
        <Eyebrow light={light}>{eyebrow}</Eyebrow>
        <h2 id={id} data-split className={`hm-h2 hm-h2--md mt-5 ${wide ? 'max-w-[18ch]' : 'max-w-[16ch]'} ${light ? 'text-white' : ''}`}>{title}</h2>
      </div>
      <p data-up className={`hm-lead ${light ? 'text-mist' : 'text-slate-600'}`}>{text}</p>
    </div>
  );
}

export default function RisqueHumainPage() {
  return (
    <main className={`hm hm-tone-amber min-h-screen ${PAPER} text-ink`}>
      {/* Static, server-authored JSON, never user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-amber-700 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader current="produits" />
      <RiskMotion />

      <div id="contenu">
        {/* ============ 1 · Héros : où en sommes-nous, et que faire ============ */}
        <section aria-labelledby="hero-titre" className="relative overflow-hidden">
          <div aria-hidden className="hm-risk-grid pointer-events-none absolute inset-0" />
          <div aria-hidden className="hm-risk-ruler pointer-events-none absolute inset-x-0 bottom-0 h-6" />
          <div className="relative mx-auto grid max-w-[78rem] items-center gap-16 px-5 pb-24 pt-14 sm:px-8 lg:grid-cols-[minmax(0,0.84fr)_minmax(0,1.16fr)] lg:gap-12 lg:pb-32 lg:pt-20">
            <div className="min-w-0">
              <p data-hero-in="eyebrow" className="hm-eyebrow text-slate-500"><span className="text-amber-700">03</span> Piloter · Humely Risque humain</p>
              <h1 id="hero-titre" data-hero-title className="hm-h1 mt-6 max-w-[13ch] text-[clamp(2.5rem,4.8vw,4.1rem)]">
                Sachez où agir en priorité, <span className="text-amber-700">et si cela fonctionne.</span>
              </h1>
              <p data-hero-in="copy" className="hm-lead mt-7 max-w-[46ch] text-slate-600">
                Humely Risque humain transforme ce que vos équipes font face aux simulations de phishing et aux formations en indicateurs lisibles : où en est le risque comportemental, sur quoi agir d’abord, et ce qui change ensuite.
              </p>
              <div data-hero-in="cta"><Ctas className="mt-9" /></div>
              <ul data-hero-in="meta" className="mt-8 space-y-2 text-sm text-slate-600">
                {REASSURANCE.map((r) => <li key={r} className="flex items-center gap-2.5"><Check size={15} aria-hidden className="text-amber-700" />{r}</li>)}
              </ul>
            </div>

            {/* The real overview, then the first priority action in front of it: where we are, then what to do. */}
            <div data-hero-scene className="relative mx-auto aspect-[1.1] w-full max-w-[660px] lg:max-w-none">
              <div data-hero-drift="main" className="absolute left-0 top-0 w-[88%]">
                <div data-hero-in="main">
                  <AppFrame asset="rh-overview" title="Risque humain · Vue d’ensemble" caption={false} priority sizes="(min-width: 1024px) 620px, 88vw">
                    <span aria-hidden data-hero-ring className="pointer-events-none absolute rounded-[10px] border-2 border-amber-600 shadow-[0_0_0_4px_rgba(217,119,6,0.22)]" style={{ left: '2%', top: '25.2%', width: '28%', height: '10.4%' }} />
                  </AppFrame>
                </div>
                <span data-hero-in="tag" className="absolute -top-7 left-0 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500 max-sm:hidden">Où en sommes-nous · capture de l’application</span>
              </div>
              <div data-hero-drift="side" className="absolute bottom-0 right-0 w-[64%]">
                <div data-hero-in="side">
                  <Zoom asset="rh-actions" x={0} y={0.365} w={1} h={0.4} title="Actions prioritaires · la première" sizes="(min-width: 1024px) 460px, 64vw" className="shadow-[0_40px_80px_-30px_rgba(16,14,43,0.45)]" />
                </div>
                <span data-hero-in="tag" className="absolute -bottom-7 right-0 whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.14em] text-amber-800 max-sm:hidden">Que faire maintenant · capture</span>
              </div>
            </div>
          </div>
        </section>

        <SectionNav sections={SECTIONS} />

        {/* ============ 2 · Le problème ============ */}
        <section aria-labelledby="probleme-titre" className="bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <Lede id="probleme-titre" eyebrow="Le problème" title="Un taux de clic ne suffit pas à piloter le risque humain." text="Vous lancez des campagnes, vous organisez des formations, vous suivez des taux. Mais ces chiffres, pris un par un, ne disent ni ce qui progresse, ni par où commencer." wide />
            <div className="mt-16"><FragmentScene /></div>
          </div>
        </section>

        {/* ============ 3 · La méthode : observer, comprendre, agir, mesurer (scène fixe sur ordinateur) ============ */}
        <section id="methode" data-ps aria-labelledby="methode-titre" className="scroll-mt-28">
          <div className="mx-auto max-w-[78rem] px-5 pt-24 sm:px-8 lg:pt-28">
            <Eyebrow>De la donnée à la décision</Eyebrow>
            <h2 id="methode-titre" data-split className="hm-h2 mt-5 max-w-[17ch]">Observer, comprendre, agir, mesurer.</h2>
          </div>
          <div className="mx-auto mt-12 max-w-[78rem] px-5 pb-24 sm:px-8 lg:mt-4 lg:grid lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:gap-14 lg:pb-28">
            <ol data-ps-steps className="space-y-16 lg:space-y-0">
              {METHOD.map((s) => (
                <li key={s.index} data-ps-step className="hm-jstep lg:flex lg:min-h-[78vh] lg:items-center">
                  <div className="max-w-[25rem]">
                    <p className="font-mono text-sm text-amber-700">{s.index} · {s.verb}</p>
                    <h3 className="mt-3 text-[clamp(1.5rem,2.4vw,2rem)] font-semibold leading-tight tracking-[-0.03em]">{s.title}</h3>
                    <p className="mt-3 text-[1.05rem] leading-7 text-slate-600">{s.text}</p>
                  </div>
                  <div data-media="rise" className="mt-7 lg:hidden">
                    <AppFrame asset={s.asset} title={s.label} caption={false} sizes="100vw" />
                  </div>
                </li>
              ))}
            </ol>
            <div className="hidden lg:block">
              <div data-ps-stage className="sticky top-[14vh] h-[74vh] overflow-hidden rounded-[26px] border border-amber-900/10 bg-white/70">
                <div aria-hidden className="hm-jdots pointer-events-none absolute inset-0 opacity-70" />
                {METHOD.map((s, i) => (
                  <div key={s.index} data-ps-layer={i} className="absolute inset-0 flex items-center justify-center p-8">
                    <StageShot asset={s.asset} label={s.label} maxH="58vh" dot="bg-amber-600/70" />
                  </div>
                ))}
                <p aria-hidden className="pointer-events-none absolute left-5 top-4 font-mono text-xs text-slate-500"><span data-ps-count className="text-amber-700">01</span> / 04</p>
              </div>
            </div>
          </div>
        </section>

        {/* ============ 4 · La vue d'ensemble, en zoom éditorial ============ */}
        <section id="vue-ensemble" aria-labelledby="vue-titre" className="scroll-mt-28 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <Lede id="vue-titre" eyebrow="La vue d’ensemble" title="Où en sommes-nous, et peut-on s’y fier ?" text="Une maturité sur 100, quatre comportements, une courbe et la fiabilité de la mesure, toujours affichée à côté. De quoi répondre à la direction en une minute, sans surinterpréter." />

            <div className="mt-16 grid gap-6 lg:grid-cols-[minmax(0,2.6fr)_minmax(0,1fr)]">
              <figure className="m-0">
                <Zoom asset="rh-overview" x={0.005} y={0.205} w={0.725} h={0.335} title="Maturité cyber humaine" sizes="(min-width: 1024px) 860px, 100vw" />
                <figcaption className="mt-4 max-w-[60ch] text-[15px] leading-6 text-slate-600"><span className="font-semibold text-ink">Une maturité sur 100, en trois niveaux.</span> À renforcer sous 50, à pratiquer de 50 à 74, solide à partir de 75. Plus haut, c’est mieux.</figcaption>
              </figure>
              <figure className="m-0">
                <Zoom asset="rh-overview" x={0.722} y={0.205} w={0.273} h={0.335} title="Couverture et fiabilité" sizes="(min-width: 1024px) 330px, 100vw" />
                <figcaption className="mt-4 text-[15px] leading-6 text-slate-600"><span className="font-semibold text-ink">Toujours sa fiabilité.</span> Combien de personnes sont mesurées, et à quel point s’y fier.</figcaption>
              </figure>
            </div>

            <div className="mt-16 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.3fr)] lg:items-start lg:gap-14">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-amber-800">L’évolution</p>
                <h3 className="mt-3 text-[clamp(1.5rem,2.4vw,2rem)] font-semibold leading-tight tracking-[-0.03em]">Une tendance, pas une photo.</h3>
                <p data-up className="mt-4 leading-7 text-slate-600">La courbe se lit sur 30 jours, 90 jours, 180 jours ou un an, pour l’organisation ou un groupe. Sous la courbe, les jours de campagne et les interventions mesurées montrent ce qui a pu la faire bouger.</p>
                <ul className="mt-8 space-y-6">
                  {READING_RULES.map((r) => (
                    <li key={r.title} data-up className="border-l-2 border-amber-600 pl-4">
                      <h4 className="font-semibold tracking-tight">{r.title}</h4>
                      <p className="mt-1 text-[15px] leading-6 text-slate-600">{r.text}</p>
                    </li>
                  ))}
                </ul>
              </div>
              <Zoom asset="rh-overview" x={0.005} y={0.548} w={0.99} h={0.445} title="Évolution de la maturité · 90 jours" sizes="(min-width: 1024px) 820px, 100vw" />
            </div>
            <p className="mt-8 text-xs leading-5 text-slate-500">Zooms d’une capture de l’application : la vue d’ensemble du risque humain. Organisation de démonstration, données fictives.</p>
          </div>
        </section>

        {/* ============ 5 · Les groupes ============ */}
        <section id="groupes" aria-labelledby="groupes-titre" className="scroll-mt-28">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <Lede id="groupes-titre" eyebrow="Les groupes" title="Comprendre les besoins de chaque population." text="Les groupes sont comparés sur la même échelle, avec le comportement à travailler et leur couverture. Pour mieux accompagner, pas pour classer : un groupe sans assez de données n’est jamais comparé." />
            <div className="mt-16">
              <div className="lg:w-[86%]">
                <AppFrame asset="rh-groups" title="Risque humain · Groupes" caption={false} motion="reveal" sizes="(min-width: 1024px) 1020px, 100vw" />
              </div>
              <div data-parallax="0.06" className="relative mt-8 lg:-mt-3 lg:ml-auto lg:w-[54%]">
                <AppFrame asset="rh-groups-history" title="Évolution dans le temps" caption={false} motion="rise" sizes="(min-width: 1024px) 600px, 100vw" />
              </div>
            </div>
            <div className="mt-12 grid gap-10 md:grid-cols-3">
              {[
                ['La même échelle pour tous', 'Chaque groupe est situé de 0 à 100, avec le repère de l’organisation : l’écart se voit d’un coup d’œil.'],
                ['Une évolution par groupe', 'Un groupe en couleur, les autres en gris, l’organisation en pointillés : ce qui change ressort.'],
                ['Une action ciblée', 'Un programme de formation s’ouvre prérempli avec les groupes concernés ; vous vérifiez avant d’enregistrer.'],
              ].map(([t, d]) => (
                <div key={t} data-up className="border-t-2 border-amber-700 pt-5">
                  <h3 className="font-semibold tracking-tight">{t}</h3>
                  <p className="mt-2 leading-7 text-slate-600">{d}</p>
                </div>
              ))}
            </div>
            <p className="mt-8 text-xs leading-5 text-slate-500">Captures de l’application : la comparaison et l’évolution des groupes. Organisation de démonstration, données fictives.</p>
          </div>
        </section>

        {/* ============ 6 · Les actions prioritaires ============ */}
        <section id="actions" aria-labelledby="actions-titre" className="scroll-mt-28 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <Lede id="actions-titre" eyebrow="Les actions prioritaires" title="Ne vous contentez pas de mesurer. Sachez quoi faire ensuite." text="Chaque constat chiffré devient une action classée par priorité, avec son raisonnement et le bouton pour la lancer. Des règles fixes et documentées, sans boîte noire." wide />
            <div className="mt-16 grid gap-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start lg:gap-12">
              <AppFrame asset="rh-actions" title="Risque humain · Actions prioritaires" caption={false} motion="reveal" sizes="(min-width: 1024px) 740px, 100vw" />
              <div>
                <ol className="space-y-6">
                  {ACTION_POINTS.map((p, i) => (
                    <li key={p.title} data-up className="grid grid-cols-[2rem_1fr] gap-3">
                      <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-700 font-mono text-xs font-semibold text-white">{i + 1}</span>
                      <p className="leading-7 text-slate-600"><span className="font-semibold text-ink">{p.title}.</span> {p.text}</p>
                    </li>
                  ))}
                </ol>
                <div data-parallax="0.06" className="mt-10">
                  <AppFrame asset="rh-priority" title="Comment est calculée la priorité ?" caption={false} motion="rise" sizes="(min-width: 1024px) 420px, 100vw" />
                </div>
              </div>
            </div>
            <p className="mt-8 text-xs leading-5 text-slate-500">Captures de l’application : les actions prioritaires et l’explication du calcul de priorité. Organisation de démonstration, données fictives.</p>
            <div data-up className="mt-16 flex flex-col gap-6 rounded-[22px] bg-ink px-7 py-8 text-white sm:flex-row sm:items-center sm:justify-between sm:px-10">
              <p className="max-w-[44ch] text-xl font-semibold leading-snug tracking-tight">Voyez vos premières priorités pendant l’essai : la mesure démarre dès votre première simulation.</p>
              <Link href="/signup" className="hm-btn hm-btn-amber shrink-0">Essayer 14 jours <ArrowRight size={16} aria-hidden /></Link>
            </div>
          </div>
        </section>

        {/* ============ 7 · Confidentialité : deux niveaux de lecture ============ */}
        <section id="confidentialite" aria-labelledby="confid-titre" className="scroll-mt-28 bg-ink text-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-32">
            <Lede id="confid-titre" eyebrow="Confidentialité" title="Mesurer pour accompagner. Pas pour surveiller." text="Deux niveaux de lecture, jamais mélangés : le pilotage collectif pour tous ceux qui suivent le programme, l’accompagnement individuel pour les seules personnes habilitées, sous journal d’audit." light />

            <div className="mt-16 grid gap-16 lg:grid-cols-2 lg:gap-14">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-amber-300">Niveau 1 · Le pilotage collectif</p>
                <h3 className="mt-3 text-[clamp(1.4rem,2.3vw,1.9rem)] font-semibold leading-tight tracking-[-0.03em]">Aucun chiffre collectif sous le seuil.</h3>
                <p data-up className="mt-4 leading-7 text-mist">En dessous d’un nombre de personnes mesurées, 5 par défaut, un groupe comme l’organisation n’affiche rien, exports compris. Un groupe est aussi masqué si on pouvait retrouver ses résultats par différence avec d’autres chiffres.</p>
                <div className="mt-8"><ThresholdViz /></div>
                <div className="mt-8">
                  <AppFrame asset="rh-threshold" title="Données & confidentialité · Risque humain" tone="dark" motion="reveal" sizes="(min-width: 1024px) 560px, 100vw" />
                </div>
              </div>
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-amber-300">Niveau 2 · L’accompagnement individuel</p>
                <h3 className="mt-3 text-[clamp(1.4rem,2.3vw,1.9rem)] font-semibold leading-tight tracking-[-0.03em]">Réservé aux personnes habilitées.</h3>
                <p data-up className="mt-4 leading-7 text-mist">La fiche d’une personne dit ce qui fonctionne, ce qui peut être renforcé et comment préparer l’échange. Elle demande une permission distincte : le rôle Analyste, par exemple, ne la voit pas.</p>
                <div className="relative mt-8 lg:pb-24">
                  <AppFrame asset="rh-person" title="Accompagnement individuel · fiche" caption={false} tone="dark" motion="reveal" sizes="(min-width: 1024px) 560px, 100vw" />
                  <div data-parallax="0.1" className="mt-6 lg:absolute lg:-bottom-2 lg:-left-10 lg:mt-0 lg:w-[62%]">
                    <AppFrame asset="rh-denied" title="Sans la permission" caption={false} tone="dark" motion="rise" sizes="(min-width: 1024px) 350px, 100vw" />
                  </div>
                </div>
                <p className="mt-6 text-xs leading-5 text-mist/80">Captures de l’application : la fiche d’accompagnement d’une collaboratrice fictive, et la même fiche ouverte sans la permission. Organisation de démonstration, données fictives.</p>
              </div>
            </div>

            <div className="mt-20 grid gap-12 border-t border-white/10 pt-14 lg:grid-cols-2 lg:gap-14">
              <div>
                <h3 className="text-xl font-semibold tracking-tight">Chaque consultation est tracée.</h3>
                <p data-up className="mt-3 leading-7 text-mist">L’ouverture d’une liste ou d’une fiche individuelle, l’export du rapport : tout entre au journal d’audit, avec la date et l’auteur.</p>
                <div className="mt-6"><AppFrame asset="rh-audit" title="Journal d’audit · filtré sur le risque" tone="dark" motion="reveal" sizes="(min-width: 1024px) 560px, 100vw" /></div>
              </div>
              <div>
                <h3 className="text-xl font-semibold tracking-tight">Pour accompagner, jamais pour sanctionner.</h3>
                <p data-up className="mt-3 leading-7 text-mist">Le plan d’accompagnement propose une formation ou une nouvelle simulation, et prépare un échange qui commence par ce qui progresse. Les évaluations ne justifient pas à elles seules une décision à l’égard d’une personne.</p>
                <div className="mt-6"><AppFrame asset="rh-plan" title="Plan d’accompagnement" tone="dark" motion="reveal" sizes="(min-width: 1024px) 560px, 100vw" /></div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ 8 · La boucle avec les autres produits ============ */}
        <section id="boucle" aria-labelledby="boucle-titre">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <Lede id="boucle-titre" eyebrow="Dans Humely" title="La couche de pilotage de votre sensibilisation." text="Simulation observe, Sensibilisation forme, Risque humain donne du sens aux deux : il dit où agir, puis ce qui a changé. C’est dans cette boucle qu’il prend toute sa valeur." />
            <div className="mt-16"><LoopHub /></div>
            <p className="mt-10 text-center text-[15px] leading-6 text-slate-600">Et pour la sécurité des comptes Microsoft 365 et Active Directory : <Link href="/produits/sentinel" className="hm-link hm-link--amber">Humely Sentinel</Link>, disponible à la commercialisation.</p>
          </div>
        </section>

        {/* ============ 9 · Pour qui ============ */}
        <section id="profils" aria-labelledby="profils-titre" className="scroll-mt-28 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <Lede id="profils-titre" eyebrow="Pour qui" title="Une même mesure, quatre façons de s’en servir." text="Chacun y trouve ce dont il a besoin, dans les limites des droits que vous lui attribuez." />
            <div className="mt-16 grid gap-x-10 gap-y-12 md:grid-cols-2 lg:grid-cols-4">
              {PROFILES.map((p) => (
                <div key={p.who} data-up className="border-t border-ink/80 pt-5">
                  <h3 className="text-xl font-semibold tracking-tight">{p.who}</h3>
                  <p className="mt-1 text-[15px] text-amber-800">{p.lead}</p>
                  <ul className="mt-5 space-y-3">
                    {p.points.map((pt) => <li key={pt} className="flex gap-2.5 text-[15px] leading-6 text-slate-600"><Check size={16} aria-hidden className="mt-1 shrink-0 text-amber-700" />{pt}</li>)}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-12 max-w-[70ch] text-[15px] leading-6 text-slate-600">L’offre Essentiel donne la maturité globale et sa tendance. Les comportements, les actions prioritaires, les groupes, l’accompagnement individuel et le rapport direction font partie de l’offre Pro, incluse dans l’essai.</p>
          </div>
        </section>

        {/* ============ 10 · FAQ ============ */}
        <section id="faq" aria-labelledby="faq-titre" className="scroll-mt-28">
          <div className="mx-auto grid max-w-[78rem] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.6fr] lg:gap-20 lg:py-28">
            <div>
              <Eyebrow>Questions</Eyebrow>
              <h2 id="faq-titre" data-split className="hm-h2 hm-h2--sm mt-5">Ce qu’on nous demande sur le risque humain.</h2>
              <p data-up className="mt-6 max-w-[36ch] leading-7 text-slate-600">Une autre question ? <Link href="/contact" className="hm-link hm-link--amber">Écrivez à l’équipe</Link>, nous répondons généralement en moins d’un jour ouvré.</p>
            </div>
            <HomeFaq items={FAQ} />
          </div>
        </section>

        {/* ============ 11 · Conclusion ============ */}
        <section aria-labelledby="cta-titre" className="relative overflow-hidden bg-ink text-white">
          <div aria-hidden className="hm-risk-ruler pointer-events-none absolute inset-x-0 top-0 h-6 rotate-180 opacity-60" />
          <div className="relative mx-auto grid max-w-[78rem] items-center gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:py-32">
            <div>
              <h2 id="cta-titre" data-split className="hm-h2 max-w-[15ch] text-white">Ne pilotez plus votre sensibilisation à l’aveugle.</h2>
              <p data-up className="hm-lead mt-7 max-w-[44ch] text-mist">Comprenez vos risques, choisissez vos priorités, mesurez vos progrès. Quatorze jours, tout le produit, aucune carte bancaire.</p>
              <div data-up className="mt-10"><Ctas light /></div>
            </div>
            <div className="relative">
              <Zoom asset="rh-overview" x={0.005} y={0.548} w={0.99} h={0.445} title="Évolution de la maturité · 90 jours" sizes="(min-width: 1024px) 600px, 100vw" className="ring-white/15 lg:ml-10" />
              <div data-parallax="0.1" className="relative mt-6 lg:-mt-16 lg:mr-16">
                <AppFrame asset="rh-effects" title="Ce que les interventions ont produit" caption={false} tone="dark" motion="rise" sizes="(min-width: 1024px) 560px, 100vw" />
              </div>
              <p className="mt-4 text-xs leading-5 text-mist/80">Captures de l’application : l’évolution de la maturité et les effets observés après les formations. Organisation de démonstration, données fictives.</p>
            </div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
