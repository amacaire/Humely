import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { MarketingFooter } from '../../../../components/marketing/MarketingFooter';
import { MarketingHeader } from '../../../../components/marketing/MarketingHeader';
import { AppFrame } from '../../../../components/marketing/home/AppFrame';
import { HomeFaq } from '../../../../components/marketing/home/HomeFaq';
import { FormatTabs, type FormatItem } from '../../../../components/marketing/sensibilisation/FormatTabs';
import { SensibilisationMotion } from '../../../../components/marketing/sensibilisation/SensibilisationMotion';
import {
  CREATE_WAYS, DELIVERY, FAQ, FORMATS, LEARNER_POINTS, MORE_FORMATS, PROBLEMS, READINGS, REASSURANCE, SIBLINGS, THEMES,
} from '../../../../components/marketing/sensibilisation/content';
import { StageShot } from '../../../../components/marketing/simulation/StageShot';
import { getAsset } from '../../../../lib/marketing-assets';
import { OG_IMAGES } from '../../../../lib/marketing-og';
import { SITE_URL } from '../../../../lib/site';
import '../../../../components/marketing/home/home.css';

const TITLE = 'Formation cybersécurité des collaborateurs · Humely Sensibilisation';
const DESCRIPTION = 'Formez vos collaborateurs à la cybersécurité : formations courtes et interactives, assignées, relancées et suivies, sans compte à créer. Essai de 14 jours.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/produits/sensibilisation' },
  openGraph: {
    images: OG_IMAGES,
    title: 'Humely Sensibilisation · La cybersécurité s’apprend, un réflexe à la fois',
    description: 'Des formations courtes et interactives pour vos collaborateurs : prêtes à l’emploi ou créées par vous, assignées à ceux qui en ont besoin et suivies jusqu’à leur réussite.',
    url: '/produits/sensibilisation',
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
      name: 'Humely Sensibilisation',
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Web',
      inLanguage: 'fr-FR',
      description: 'Plateforme de sensibilisation et de formation à la cybersécurité pour les collaborateurs : formations interactives, studio de création, assignation, relances et suivi des résultats.',
      url: `${SITE_URL}/produits/sensibilisation`,
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Humely Sensibilisation', item: `${SITE_URL}/produits/sensibilisation` },
      ],
    },
    { '@type': 'FAQPage', mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
  ],
};


const PAPER = 'bg-[#f3f9fd]';

function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return <p className={`hm-eyebrow ${light ? 'text-sky-200' : 'text-slate-500'}`}><span className={light ? 'text-sky-300' : 'text-sky-700'}>—</span> {children}</p>;
}

function Pro({ light = false }: { light?: boolean }) {
  return <span className={`ml-2 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] ring-1 ${light ? 'text-sky-200 ring-sky-300/40' : 'text-sky-800 ring-sky-700/25'}`}>Offre Pro</span>;
}

function Ctas({ className = '', light = false }: { className?: string; light?: boolean }) {
  return (
    <div className={`flex flex-col gap-3 sm:flex-row sm:items-center ${className}`}>
      <Link href="/signup" className="hm-btn hm-btn-sky">Essayer 14 jours <ArrowRight size={16} aria-hidden /></Link>
      <Link href="/contact?sujet=devis" className={`hm-btn ${light ? 'hm-btn-ghost' : 'hm-btn-outline'}`}>Demander un devis</Link>
    </div>
  );
}

function CtaBand({ children }: { children: React.ReactNode }) {
  return (
    <div data-up className="flex flex-col gap-6 rounded-[22px] bg-ink px-7 py-8 text-white sm:flex-row sm:items-center sm:justify-between sm:px-10">
      <p className="max-w-[44ch] text-xl font-semibold leading-snug tracking-tight">{children}</p>
      <Link href="/signup" className="hm-btn hm-btn-sky shrink-0">Essayer 14 jours <ArrowRight size={16} aria-hidden /></Link>
    </div>
  );
}

function Phone({ asset, sizes, priority = false }: { asset: 'sen-portal-m'; sizes: string; priority?: boolean }) {
  const a = getAsset(asset);
  if (!a) return null;
  return (
    <div className="hm-phone">
      <div><Image src={a.src} width={a.width} height={a.height} alt={a.alt} sizes={sizes} preload={priority} className="block h-auto w-full" /></div>
    </div>
  );
}

export default function SensibilisationPage() {
  const formats: FormatItem[] = FORMATS.flatMap((f) => {
    const a = getAsset(f.asset);
    return a ? [{ key: f.key, tab: f.tab, verb: f.verb, title: f.title, text: f.text, img: { src: a.src, width: a.width, height: a.height, alt: a.alt } }] : [];
  });

  return (
    <main className={`hm hm-tone-sky min-h-screen ${PAPER} text-ink`}>
      {/* Static, server-authored JSON, never user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-sky-700 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader current="produits" />
      <SensibilisationMotion />

      <div id="contenu">
        {/* ============ 1 · Héros : ce que vit un collaborateur ============ */}
        <section aria-labelledby="hero-titre" className="relative overflow-hidden">
          <div aria-hidden className="hm-sen-lines pointer-events-none absolute inset-0" />
          <div className="relative mx-auto grid max-w-[78rem] items-center gap-16 px-5 pb-24 pt-14 sm:px-8 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] lg:gap-12 lg:pb-32 lg:pt-20">
            <div className="min-w-0">
              <p data-hero-in="eyebrow" className="hm-eyebrow text-slate-500"><span className="text-sky-700">02</span> Renforcer · Humely Sensibilisation</p>
              <h1 id="hero-titre" data-hero-title className="hm-h1 mt-6 max-w-[14ch] text-[clamp(2.5rem,4.9vw,4.15rem)]">
                La cybersécurité s’apprend. <span className="block text-sky-700">Un réflexe à la fois.</span>
              </h1>
              <p data-hero-in="copy" className="hm-lead mt-7 max-w-[46ch] text-slate-600">
                Des formations de sensibilisation courtes et interactives, prêtes à l’emploi ou écrites par vous. Elles partent à ceux qui en ont besoin, se relancent seules, et vous voyez qui progresse.
              </p>
              <div data-hero-in="cta"><Ctas className="mt-9" /></div>
              <ul data-hero-in="meta" className="mt-8 space-y-2 text-sm text-slate-600">
                {REASSURANCE.map((r) => <li key={r} className="flex items-center gap-2.5"><Check size={15} aria-hidden className="text-sky-700" />{r}</li>)}
              </ul>
            </div>

            {/* An exercise and the learner's own space: what a collaborator lives, in one composition. */}
            <div data-hero-scene className="relative mx-auto aspect-[1.06] w-full max-w-[640px] lg:max-w-none">
              <div data-hero-drift="main" className="absolute right-0 top-0 w-[88%]">
                <div data-hero-in="main">
                  <AppFrame asset="sen-scenario" title="Formation · Mise en situation" caption={false} priority sizes="(min-width: 1024px) 600px, 88vw">
                    <span aria-hidden data-hero-ring className="hm-hero-ring pointer-events-none absolute rounded-[10px] border-2 border-sky-600" style={{ left: '13.6%', top: '63.6%', width: '72.8%', height: '23%' }} />
                  </AppFrame>
                </div>
                <span data-hero-in="tag" className="absolute -top-7 right-0 max-sm:hidden font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Un exercice · capture de l’application</span>
              </div>
              <div data-hero-drift="phone" className="absolute bottom-0 left-0 w-[25%] max-w-[180px]">
                <div data-hero-in="phone"><Phone asset="sen-portal-m" sizes="(min-width: 1024px) 180px, 25vw" priority /></div>
                <span data-hero-in="tag" className="absolute -bottom-7 left-0 max-sm:hidden whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.14em] text-sky-800">Son espace · sur téléphone</span>
              </div>
            </div>
          </div>
        </section>

        {/* ============ 2 · Le constat ============ */}
        <section aria-labelledby="constat-titre" className="border-y border-sky-100 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:items-end lg:gap-16">
              <div>
                <Eyebrow>Le constat</Eyebrow>
                <h2 id="constat-titre" data-split className="hm-h2 hm-h2--md mt-5 max-w-[16ch]">Une formation suivie n’est pas un réflexe acquis.</h2>
              </div>
              <p data-up className="hm-lead text-slate-600">La formation annuelle pose les bases, et elle reste utile. Mais un réflexe s’installe en pratiquant, régulièrement, sur des situations proches du quotidien.</p>
            </div>

            <div className="mt-16">
              <div aria-hidden className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-12 pb-4 font-mono text-[11px] uppercase tracking-[0.14em] md:grid">
                <span className="pl-12 text-slate-500">Une formation ponctuelle</span>
                <span className="text-sky-800">Avec Humely Sensibilisation</span>
              </div>
              <ol>
                {PROBLEMS.map((p, i) => (
                  <li key={p.title} data-up className="grid gap-5 border-t border-hairline py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-12">
                    <div className="grid grid-cols-[2.25rem_1fr] gap-3">
                      <span className="pt-1 font-mono text-sm text-slate-400">{String(i + 1).padStart(2, '0')}</span>
                      <div>
                        <h3 className="text-xl font-semibold tracking-tight">{p.title}</h3>
                        <p className="mt-2 leading-7 text-slate-500">{p.before}</p>
                      </div>
                    </div>
                    <div className="relative pl-12 md:pl-0">
                      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-sky-800 md:hidden">Avec Humely</p>
                      <p className="mt-2 text-[1.05rem] leading-7 text-ink md:mt-1">{p.after}</p>
                      <span aria-hidden data-sweep className="hm-sweep mt-4 block h-0.5 w-16 bg-sky-600" />
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ============ 3 · Les formats (signature) ============ */}
        <section id="formats" aria-labelledby="formats-titre" className="scroll-mt-20 bg-ink text-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-32">
            <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:items-end lg:gap-16">
              <div>
                <Eyebrow light>Les formats</Eyebrow>
                <h2 id="formats-titre" data-split className="hm-h2 hm-h2--md mt-5 max-w-[15ch] text-white">Apprendre en faisant, pas seulement en lisant.</h2>
              </div>
              <p data-up className="hm-lead text-mist">Chaque formation alterne explications courtes et exercices où le collaborateur repère, décide, et se trompe sans conséquence. Choisissez un format pour le voir tel qu’il le vit.</p>
            </div>
            <div className="mt-14 lg:mt-20">
              <FormatTabs items={formats} caption="Captures de l’application : exercices de la formation Humely « Comment déjouer la fraude au président et le faux RIB ? », côté collaborateur (aperçu)." />
            </div>
            <div className="mt-14 grid gap-8 border-t border-white/10 pt-10 lg:grid-cols-[1fr_1fr] lg:gap-16">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-mist">Et aussi</p>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {MORE_FORMATS.map((m) => <li key={m} className="rounded-full bg-white/[0.06] px-3 py-1.5 text-sm text-white/85 ring-1 ring-white/10">{m}</li>)}
                </ul>
              </div>
              <p data-up className="leading-7 text-mist">Ces exercices se font dans la formation, à l’écran : aucun e-mail n’est envoyé, rien ne peut être cliqué pour de vrai. Les campagnes de phishing simulées, envoyées dans les vraies boîtes de réception, relèvent de <Link href="/produits/simulation" className="hm-link text-sky-300 decoration-sky-300/40">Humely Simulation</Link>.</p>
            </div>
          </div>
        </section>

        {/* ============ 4 · La bibliothèque ============ */}
        <section id="bibliotheque" aria-labelledby="biblio-titre" className="scroll-mt-20">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <div className="grid gap-14 lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)] lg:items-center lg:gap-16">
              <div>
                <Eyebrow>La bibliothèque</Eyebrow>
                <h2 id="biblio-titre" data-split className="hm-h2 hm-h2--md mt-5 max-w-[14ch]">La bonne formation, prête à partir.</h2>
                <p data-up className="mt-6 max-w-[44ch] leading-7 text-slate-600">Des formations écrites et tenues à jour par Humely, de 4 à 14 minutes. Chacune a sa fiche : ce qu’on y apprend, sa durée, son niveau. Suivez-la vous-même avant de l’assigner : l’aperçu est exactement ce que verront vos équipes.</p>
                <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Les thèmes couverts</p>
                <ul data-up aria-label="Thèmes des formations Humely" className="mt-3 flex flex-wrap gap-2">
                  {THEMES.map((t) => <li key={t} className="rounded-full bg-white px-3 py-1.5 text-[13.5px] font-medium text-slate-700 ring-1 ring-sky-100">{t}</li>)}
                </ul>
              </div>
              <div className="relative lg:pb-28">
                <AppFrame asset="sen-library" title="Bibliothèque de formations" caption={false} motion="reveal" sizes="(min-width: 1024px) 720px, 100vw" />
                <div data-parallax="0.08" className="mt-8 lg:absolute lg:-bottom-2 lg:-left-16 lg:mt-0 lg:w-[46%]">
                  <AppFrame asset="course-detail" title="Fiche d’une formation" caption={false} motion="rise" sizes="(min-width: 1024px) 360px, 100vw" />
                </div>
                <p className="mt-6 text-xs leading-5 text-slate-500 lg:absolute lg:bottom-0 lg:left-[34%] lg:right-0 lg:mt-0">Captures de l’application : la bibliothèque des formations Humely et la fiche d’une formation. Organisation de démonstration, données fictives.</p>
              </div>
            </div>
          </div>
        </section>

        {/* ============ 5 · Le studio (Pro) ============ */}
        <section id="studio" aria-labelledby="studio-titre" className="scroll-mt-20 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:items-end lg:gap-16">
              <div>
                <p className="hm-eyebrow flex items-center text-slate-500"><span className="text-sky-700">—</span>&nbsp;Le studio <Pro /></p>
                <h2 id="studio-titre" data-split className="hm-h2 hm-h2--md mt-5 max-w-[16ch]">Vos propres formations. Votre pédagogie.</h2>
              </div>
              <p data-up className="hm-lead text-slate-600">Les formations Humely couvrent l’essentiel. Pour vos procédures, vos outils et votre politique de sécurité, le studio vous laisse écrire les vôtres, sans compétence technique.</p>
            </div>

            <div className="relative mt-16 lg:pb-16">
              <div className="lg:w-[74%]">
                <AppFrame asset="sen-studio" title="Studio · Contenu de la formation" caption={false} motion="reveal" sizes="(min-width: 1024px) 880px, 100vw" />
              </div>
              <div data-parallax="0.07" className="mt-8 lg:absolute lg:right-0 lg:top-16 lg:mt-0 lg:w-[36%]">
                <AppFrame asset="sen-ai" title="Studio · Générer avec l’IA" caption={false} motion="rise" sizes="(min-width: 1024px) 430px, 100vw" />
              </div>
            </div>
            <p className="mt-6 max-w-[74%] text-xs leading-5 text-slate-500">Captures de l’application : le studio de création, sur une formation copiée d’un modèle Humely, et la génération d’un brouillon avec l’IA (offre Pro). Organisation de démonstration, données fictives.</p>

            <ol className="mt-16 grid gap-10 md:grid-cols-3">
              {CREATE_WAYS.map((w, i) => (
                <li key={w.title} data-up className="border-t-2 border-sky-700 pt-5">
                  <p className="font-mono text-xs text-sky-800">{String(i + 1).padStart(2, '0')}</p>
                  <h3 className="mt-2 text-lg font-semibold tracking-tight">{w.title}</h3>
                  <p className="mt-2 leading-7 text-slate-600">{w.text}</p>
                </li>
              ))}
            </ol>
            <p data-up className="mt-12 max-w-[70ch] leading-7 text-slate-600">« Prévisualiser » montre la formation exactement comme le collaborateur la verra. Elle se publie quand chaque contenu est prêt : le studio indique ce qu’il reste à compléter, et l’enregistrement est automatique.</p>
          </div>
        </section>

        {/* ============ 6 · Diffuser, automatiser, suivre (scène fixe sur ordinateur) ============ */}
        <section id="diffuser" data-ps aria-labelledby="diffuser-titre" className="scroll-mt-20">
          <div className="mx-auto max-w-[78rem] px-5 pt-24 sm:px-8 lg:pt-28">
            <Eyebrow>Diffuser et suivre</Eyebrow>
            <h2 id="diffuser-titre" data-split className="hm-h2 mt-5 max-w-[17ch]">La bonne formation, aux bonnes personnes, au bon moment.</h2>
          </div>
          <div className="mx-auto mt-12 max-w-[78rem] px-5 pb-20 sm:px-8 lg:mt-4 lg:grid lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:gap-14 lg:pb-24">
            <ol data-ps-steps className="space-y-16 lg:space-y-0">
              {DELIVERY.map((s) => (
                <li key={s.index} data-ps-step className="hm-jstep lg:flex lg:min-h-[78vh] lg:items-center">
                  <div className="max-w-[25rem]">
                    <p className="flex items-center font-mono text-sm text-sky-700">{s.index}{s.pro && <Pro />}</p>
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
              <div data-ps-stage className="sticky top-[12vh] h-[76vh] overflow-hidden rounded-[26px] border border-sky-100 bg-white/70">
                <div aria-hidden className="hm-jdots pointer-events-none absolute inset-0 opacity-70" />
                {DELIVERY.map((s, i) => (
                  <div key={s.index} data-ps-layer={i} className="absolute inset-0 flex items-center justify-center p-8">
                    <StageShot asset={s.asset} label={s.label} dot="bg-sky-600/70" />
                  </div>
                ))}
                <p aria-hidden className="pointer-events-none absolute left-5 top-4 font-mono text-xs text-slate-500"><span data-ps-count className="text-sky-700">01</span> / 0{DELIVERY.length}</p>
              </div>
            </div>
          </div>

          <div className="mx-auto max-w-[78rem] px-5 pb-24 sm:px-8 lg:pb-28">
            {/* The continuity with Simulation: observation, then learning. */}
            <div data-up className="grid gap-6 rounded-[22px] border border-sky-100 bg-white p-7 sm:p-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-14">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-rose-700">Après une simulation</p>
                <h3 className="mt-3 text-[clamp(1.4rem,2.3vw,1.9rem)] font-semibold leading-tight tracking-[-0.03em]">La leçon arrive quand elle a le plus de sens.</h3>
              </div>
              <p className="leading-7 text-slate-600">Avec <Link href="/produits/simulation" className="hm-link hm-link--sky">Humely Simulation</Link>, une campagne de phishing simulé peut proposer une formation aux personnes qui cliquent. Celle-ci rejoint leur espace et votre rapport comme toutes les autres : l’observation d’un côté, l’apprentissage de l’autre.</p>
            </div>

            <p className="mt-20 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Trois façons de lire les résultats</p>
            <ul className="mt-6 grid gap-x-10 gap-y-10 md:grid-cols-3">
              {READINGS.map((r) => (
                <li key={r.level} data-up className="border-t border-ink/80 pt-5">
                  <h3 className="font-semibold tracking-tight">{r.level}</h3>
                  <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-sky-800">{r.where}</p>
                  <p className="mt-3 leading-7 text-slate-600">{r.text}</p>
                  {r.href && <Link href={r.href} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-ink hover:text-sky-800">Découvrir Risque humain <ArrowRight size={14} aria-hidden /></Link>}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ============ 7 · L'expérience collaborateur ============ */}
        <section id="collaborateur" aria-labelledby="collab-titre" className="scroll-mt-20 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:items-end lg:gap-16">
              <div>
                <Eyebrow>Côté collaborateur</Eyebrow>
                <h2 id="collab-titre" data-split className="hm-h2 hm-h2--md mt-5 max-w-[16ch]">Une expérience simple, sans compte à créer.</h2>
              </div>
              <p data-up className="hm-lead text-slate-600">Vos équipes n’ont ni logiciel à installer ni mot de passe à retenir. Un lien les mène à leur espace, sur ordinateur comme sur téléphone.</p>
            </div>

            <div className="mt-16 grid gap-14 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] lg:items-center lg:gap-16">
              <div className="relative lg:pr-16">
                <AppFrame asset="sen-portal" title="Mon espace" caption={false} motion="reveal" sizes="(min-width: 1024px) 760px, 100vw" />
                <div data-parallax="0.1" className="absolute -bottom-10 right-0 hidden w-[24%] max-w-[190px] lg:block">
                  <Phone asset="sen-portal-m" sizes="190px" />
                </div>
                <p className="mt-4 text-xs leading-5 text-slate-500 lg:max-w-[70%]">Captures de l’application : l’espace personnel d’un collaborateur, sur ordinateur et sur téléphone, ouvert par un lien sans mot de passe. Organisation de démonstration, données fictives.</p>
              </div>
              <ul className="space-y-8">
                {LEARNER_POINTS.map((p) => (
                  <li key={p.title} data-up className="border-l-2 border-sky-700 pl-5">
                    <h3 className="font-semibold tracking-tight">{p.title}</h3>
                    <p className="mt-1.5 leading-7 text-slate-600">{p.text}</p>
                  </li>
                ))}
              </ul>
            </div>

            {/* Motivation: an invitation, never an obligation. */}
            <div className="mt-24 grid gap-10 rounded-[26px] bg-[#f3f9fd] p-7 sm:p-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16 lg:p-14">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-sky-800">L’envie d’apprendre</p>
                <h3 className="mt-3 text-[clamp(1.5rem,2.6vw,2.1rem)] font-semibold leading-tight tracking-[-0.03em]">Donnez envie d’apprendre, plutôt que d’imposer une formation de plus.</h3>
              </div>
              <ul className="grid gap-8 sm:grid-cols-3 sm:gap-6">
                <li data-up>
                  <h4 className="font-semibold tracking-tight">Des niveaux qui avancent</h4>
                  <p className="mt-2 text-[15px] leading-6 text-slate-600">Chaque formation terminée fait progresser. Le niveau reflète les actions de chacun, pas ses compétences.</p>
                </li>
                <li data-up>
                  <h4 className="flex flex-wrap items-center font-semibold tracking-tight">La Cyber League<Pro /></h4>
                  <p className="mt-2 text-[15px] leading-6 text-slate-600">Un classement mensuel et l’« Employé Cyber du Mois », sur adhésion volontaire.</p>
                </li>
                <li data-up>
                  <h4 className="font-semibold tracking-tight">Jamais de reproche</h4>
                  <p className="mt-2 text-[15px] leading-6 text-slate-600">Une erreur mène à une explication. Les rappels s’arrêtent dès que c’est terminé, et chacun peut les couper depuis son espace.</p>
                </li>
              </ul>
            </div>

            <div className="mt-16"><CtaBand>Suivez une formation Humely vous-même pendant l’essai, puis assignez-la à une première équipe.</CtaBand></div>
          </div>
        </section>

        {/* ============ 8 · Avec le reste de Humely ============ */}
        <section aria-labelledby="suite-titre">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-24">
            <div className="grid gap-8 lg:grid-cols-[1fr_2fr] lg:gap-16">
              <div>
                <Eyebrow>Dans Humely</Eyebrow>
                <h2 id="suite-titre" className="mt-5 text-[clamp(1.6rem,2.8vw,2.3rem)] font-semibold leading-tight tracking-[-0.03em]">Sensibilisation renforce. Le reste de Humely l’entoure.</h2>
                <p className="mt-4 max-w-[36ch] leading-7 text-slate-600">Simulation repère ce qui échappe à vos équipes, Sensibilisation le travaille, Risque humain mesure ce qui change. Sentinel vérifie les comptes.</p>
              </div>
              <ul className="grid gap-px self-start overflow-hidden rounded-[18px] border border-hairline bg-hairline sm:grid-cols-3">
                {SIBLINGS.map((p) => (
                  <li key={p.href} className="bg-white">
                    <Link href={p.href} className="group flex h-full flex-col p-6 outline-none transition-colors hover:bg-[#f3f9fd] focus-visible:bg-[#f3f9fd] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-600">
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

        {/* ============ 9 · FAQ ============ */}
        <section id="faq" aria-labelledby="faq-titre" className="scroll-mt-20 border-t border-sky-100 bg-white">
          <div className="mx-auto grid max-w-[78rem] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.6fr] lg:gap-20 lg:py-28">
            <div>
              <Eyebrow>Questions</Eyebrow>
              <h2 id="faq-titre" data-split className="hm-h2 hm-h2--sm mt-5">Ce qu’on nous demande sur la sensibilisation.</h2>
              <p data-up className="mt-6 max-w-[36ch] leading-7 text-slate-600">Une autre question ? <Link href="/contact" className="hm-link hm-link--sky">Écrivez à l’équipe</Link>, nous répondons généralement en moins d’un jour ouvré.</p>
            </div>
            <HomeFaq items={FAQ} />
          </div>
        </section>

        {/* ============ 10 · Dernier appel ============ */}
        <section aria-labelledby="cta-titre" className="relative overflow-hidden">
          <div aria-hidden className="hm-sen-lines pointer-events-none absolute inset-0 rotate-180" />
          <div className="relative mx-auto max-w-4xl px-5 py-28 text-center sm:px-8 lg:py-36">
            <h2 id="cta-titre" data-split className="hm-h2 mx-auto max-w-[16ch]">Faites de chaque formation un pas vers de meilleurs réflexes.</h2>
            <p data-up className="hm-lead mx-auto mt-7 max-w-[46ch] text-slate-600">Découvrez comment Humely transforme la sensibilisation à la cybersécurité en une expérience continue, interactive et adaptée à vos équipes. Quatorze jours, tout le produit, aucune carte bancaire.</p>
            <div data-up className="mt-10 flex justify-center"><Ctas /></div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
