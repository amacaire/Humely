import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Check, Minus } from 'lucide-react';
import { MarketingFooter } from '../../../../components/marketing/MarketingFooter';
import { MarketingHeader } from '../../../../components/marketing/MarketingHeader';
import { AppFrame } from '../../../../components/marketing/home/AppFrame';
import { HomeFaq } from '../../../../components/marketing/home/HomeFaq';
import {
  COVERS, EVIDENCE, FAQ, HERO_NOTES, HERO_VERBS, HUMAN_SITUATIONS, HUMAN_STAKES, LEVELS, NOT_COVERS, PILLARS, PRINCIPLES, PRODUCTS,
  REFERENCES, SECTIONS, SECTORS, STATUS_AS_OF, STEPS,
} from '../../../../components/marketing/nis2/content';
import { NisMatrix } from '../../../../components/marketing/nis2/NisMatrix';
import { NisMotion } from '../../../../components/marketing/nis2/NisMotion';
import { Ladder, MeasuresBoard, SentinelSheet, Timeline } from '../../../../components/marketing/nis2/NisVisuals';
import { SectionNav } from '../../../../components/marketing/risque/SectionNav';
import { OG_IMAGES } from '../../../../lib/marketing-og';
import { SITE_URL } from '../../../../lib/site';
import '../../../../components/marketing/home/home.css';

const TITLE = 'NIS2 : préparez le facteur humain de votre cybersécurité · Humely';
const DESCRIPTION = 'Comprendre NIS2 et préparer le facteur humain : simulations de phishing, formation, mesure du risque humain et vérification des comptes, avec leurs limites.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/conformite/nis2' },
  openGraph: {
    images: OG_IMAGES,
    title: 'NIS2 · Préparez votre organisation en commençant par le facteur humain',
    description: 'Ce que demande NIS2, qui est concerné, et ce que Humely apporte réellement à votre préparation : sensibilisation, simulations, pilotage du risque humain, vérification des comptes.',
    url: '/conformite/nis2',
    type: 'website',
    locale: 'fr_FR',
  },
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebPage', name: TITLE, description: DESCRIPTION, url: `${SITE_URL}/conformite/nis2`, inLanguage: 'fr-FR', dateModified: '2026-12-06', isPartOf: { '@type': 'WebSite', name: 'Humely', url: SITE_URL } },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Conformité', item: `${SITE_URL}/conformite` },
        { '@type': 'ListItem', position: 3, name: 'NIS2', item: `${SITE_URL}/conformite/nis2` },
      ],
    },
    { '@type': 'FAQPage', mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
  ],
};


function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return <p className={`hm-eyebrow ${light ? 'text-mist' : 'text-slate-500'}`}><span className={light ? 'text-violet-300' : 'text-violet-700'}>—</span> {children}</p>;
}

function Lede({ id, eyebrow, title, text, light = false, wide = false }: { id: string; eyebrow: string; title: string; text?: string; light?: boolean; wide?: boolean }) {
  return (
    <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:items-end lg:gap-16">
      <div>
        <Eyebrow light={light}>{eyebrow}</Eyebrow>
        <h2 id={id} data-split className={`hm-h2 hm-h2--md mt-5 ${wide ? 'max-w-[19ch]' : 'max-w-[16ch]'} ${light ? 'text-white' : ''}`}>{title}</h2>
      </div>
      {text && <p data-up className={`hm-lead ${light ? 'text-mist' : 'text-slate-600'}`}>{text}</p>}
    </div>
  );
}

function External({ href, children, className = '' }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}<span className="sr-only"> (nouvel onglet)</span>
    </a>
  );
}

function Ctas({ light = false, className = '' }: { light?: boolean; className?: string }) {
  return (
    <div className={`flex flex-col gap-3 sm:flex-row sm:items-center ${className}`}>
      <Link href="/signup" className="hm-btn hm-btn-primary">Essayer 14 jours <ArrowRight size={16} aria-hidden /></Link>
      <Link href="/contact?sujet=devis" className={`hm-btn ${light ? 'hm-btn-ghost' : 'hm-btn-outline'}`}>Demander un devis</Link>
    </div>
  );
}

export default function Nis2Page() {
  return (
    <main className="hm min-h-screen bg-paper text-ink">
      {/* Static, server-authored JSON, never user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-violet-700 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader current="conformite" />
      <NisMotion />

      <div id="contenu">
        {/* ============ 1 · Héros : NIS2, lu dans la marge ============ */}
        <section aria-labelledby="hero-titre" className="relative overflow-hidden">
          <div className="relative mx-auto grid max-w-[78rem] items-center gap-16 px-5 pb-24 pt-14 sm:px-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-10 lg:pb-28 lg:pt-20">
            <div className="min-w-0">
              <p data-hero-in="eyebrow" className="hm-eyebrow text-slate-500"><span className="text-violet-700">Conformité</span> · Directive NIS2</p>
              <h1 id="hero-titre" data-hero-title className="hm-h1 mt-6 max-w-[17ch] text-[clamp(2.3rem,3.9vw,3.35rem)]">
                Préparez votre organisation à NIS2, <span className="text-violet-700">en commençant par le facteur humain.</span>
              </h1>
              <p data-hero-in="copy" className="hm-lead mt-7 max-w-[46ch] text-slate-600">NIS2 attend une cybersécurité qui tienne aussi par les personnes. Humely vous aide à :</p>
              <ul data-hero-in="verbs" className="mt-4 grid max-w-[34rem] gap-x-6 gap-y-1.5 sm:grid-cols-2">
                {HERO_VERBS.map((v) => <li key={v.verb} className="flex gap-2 text-[15px] leading-7 text-slate-700"><Check size={16} aria-hidden className="mt-1.5 shrink-0 text-violet-700" /><span><span className="font-semibold text-ink">{v.verb}</span> {v.text}</span></li>)}
              </ul>
              <div data-hero-in="cta" className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link href="/signup" className="hm-btn hm-btn-primary">Essayer 14 jours <ArrowRight size={16} aria-hidden /></Link>
                <Link href="/" className="hm-btn hm-btn-outline">Découvrir Humely</Link>
              </div>
              <p data-hero-in="status" className="mt-7 flex max-w-[46ch] items-start gap-2.5 text-[13.5px] leading-5 text-slate-600">
                <span aria-hidden className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                <span>Au {STATUS_AS_OF}, la loi française de transposition n’est pas encore promulguée. <a href="#references" className="hm-link">Voir le calendrier</a></span>
              </p>
            </div>

            {/* The platform, read with its margin notes: three articles where Humely has a stated contribution. */}
            <div className="relative">
              <div data-hero-in="main">
                <AppFrame asset="hero-dashboard" title="Humely · Tableau de bord" caption={false} priority sizes="(min-width: 1024px) 640px, 100vw" />
              </div>
              <ol aria-label="Trois articles de NIS2 où Humely contribue" className="relative mt-6 grid gap-3 sm:grid-cols-3 lg:-mt-10 lg:px-4">
                {HERO_NOTES.map((n) => (
                  <li key={n.ref} data-hero-note className="relative rounded-xl bg-white p-4 ring-1 ring-violet-200 shadow-[0_20px_40px_-24px_rgba(30,27,75,0.45)]">
                    <span aria-hidden data-hero-rule className="absolute -top-6 left-6 hidden h-6 w-px origin-bottom bg-violet-400 lg:block" />
                    <p className="hm-ref text-violet-700">{n.ref}</p>
                    <p className="mt-1 font-semibold leading-snug tracking-tight">{n.title}</p>
                    <p className="mt-1 text-[13px] text-slate-500">{n.product}</p>
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-xs leading-5 text-slate-500">Capture de l’application : le tableau de bord. Organisation de démonstration, données fictives. Articles de la directive (UE) 2022/2555, en substance.</p>
            </div>
          </div>
        </section>

        <SectionNav sections={SECTIONS} bg="bg-paper" border="border-hairline" focus="focus-visible:ring-violet-600" ring="rgb(124 58 237 / 0.3)" />

        {/* ============ 2 · Comprendre NIS2 ============ */}
        <section id="comprendre" aria-labelledby="comprendre-titre" className="scroll-mt-28 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <Lede id="comprendre-titre" eyebrow="Comprendre NIS2" title="Une directive pour élever le niveau de cybersécurité dans toute l’Union." text="La directive (UE) 2022/2555 succède à la première directive NIS. Elle couvre beaucoup plus de secteurs et d’organisations, et demande moins des outils qu’une démarche : décider, mesurer, se former, notifier." wide />
            <div className="mt-16 grid gap-px overflow-hidden rounded-[20px] bg-hairline ring-1 ring-hairline lg:grid-cols-3">
              {PILLARS.map((p) => (
                <div key={p.ref} data-up className="bg-white p-7 sm:p-8">
                  <p className="hm-ref text-violet-700">{p.ref}</p>
                  <h3 className="mt-3 text-xl font-semibold tracking-tight">{p.title}</h3>
                  <p className="mt-3 leading-7 text-slate-600">{p.text}</p>
                </div>
              ))}
            </div>
            <div className="mt-20">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <h3 className="text-[clamp(1.4rem,2.3vw,1.9rem)] font-semibold leading-tight tracking-[-0.03em]">Les dix domaines de mesures de l’article 21</h3>
                <a href="#matrice" className="hm-link text-[15px]">Voir les correspondances détaillées</a>
              </div>
              <div className="mt-8"><MeasuresBoard /></div>
            </div>
          </div>
        </section>

        {/* ============ 3 · Qui est concerné ============ */}
        <section id="perimetre" aria-labelledby="perimetre-titre" className="scroll-mt-28">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <Lede id="perimetre-titre" eyebrow="Qui est concerné" title="Deux catégories d’entités, dans dix-huit secteurs." text="La directive distingue les entités essentielles et les entités importantes. Le secteur et la taille comptent d’abord, mais pas seulement." />
            <div className="mt-16 grid gap-6 lg:grid-cols-2">
              <div data-up className="rounded-[20px] bg-ink p-7 text-white sm:p-9">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-violet-300">Entités essentielles</p>
                <p className="mt-3 leading-7 text-white/90">En règle générale, les grandes entités des secteurs hautement critiques, ainsi que certaines entités désignées quelle que soit leur taille. Elles font l’objet d’une supervision a priori et a posteriori.</p>
              </div>
              <div data-up className="rounded-[20px] bg-white p-7 ring-1 ring-hairline sm:p-9">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-violet-800">Entités importantes</p>
                <p className="mt-3 leading-7 text-slate-700">En règle générale, les autres moyennes et grandes entités des secteurs concernés. Elles appliquent les mêmes mesures, avec une supervision a posteriori et des plafonds de sanction plus bas.</p>
              </div>
            </div>
            <div className="mt-12 grid gap-10 lg:grid-cols-2">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">11 secteurs hautement critiques</p>
                <ul className="mt-4 flex flex-wrap gap-2">{SECTORS.high.map((s) => <li key={s} className="rounded-full bg-white px-3 py-1.5 text-[13.5px] text-slate-700 ring-1 ring-hairline">{s}</li>)}</ul>
              </div>
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">7 autres secteurs critiques</p>
                <ul className="mt-4 flex flex-wrap gap-2">{SECTORS.other.map((s) => <li key={s} className="rounded-full bg-white px-3 py-1.5 text-[13.5px] text-slate-700 ring-1 ring-hairline">{s}</li>)}</ul>
              </div>
            </div>
            <div data-up className="mt-12 grid gap-6 rounded-[20px] border border-amber-200 bg-amber-50/60 p-6 sm:p-8 lg:grid-cols-[1.4fr_1fr] lg:items-center">
              <p className="leading-7 text-slate-700"><span className="font-semibold text-ink">Un seuil d’effectif ou de chiffre d’affaires ne suffit pas à trancher.</span> Certaines entités sont concernées quelle que soit leur taille, des règles sectorielles s’appliquent, et la loi française précisera le périmètre. Déterminer si votre organisation est concernée demande une analyse de sa situation juridique et sectorielle.</p>
              <External href="https://messervices.cyber.gouv.fr/nis2" className="hm-btn hm-btn-outline justify-self-start">Faire le test de l’ANSSI <ArrowUpRight size={16} aria-hidden /></External>
            </div>
            <p className="mt-3 text-[13px] text-slate-500">Le test de l’ANSSI donne une première orientation, pas une décision juridique.</p>
          </div>
        </section>

        {/* ============ 4 · Le facteur humain ============ */}
        <section id="facteur-humain" aria-labelledby="humain-titre" className="scroll-mt-28 bg-ink text-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-32">
            <Lede id="humain-titre" eyebrow="Le facteur humain" title="La cybersécurité ne repose pas uniquement sur la technologie." text="La directive cite la cyberhygiène et la formation parmi les mesures minimales, et impose une formation aux dirigeants. Parce que beaucoup d’attaques passent par une personne." light />
            <ul className="mt-16 grid gap-px overflow-hidden rounded-[20px] bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
              {HUMAN_SITUATIONS.map((h, i) => (
                <li key={h.title} data-up className="bg-ink p-7">
                  <span className="font-mono text-xs text-violet-300">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="mt-3 text-lg font-semibold tracking-tight">{h.title}</h3>
                  <p className="mt-2 leading-7 text-mist">{h.text}</p>
                </li>
              ))}
            </ul>
            <div className="mt-20 grid gap-10 md:grid-cols-3">
              {HUMAN_STAKES.map((s) => (
                <div key={s.verb} data-up className="border-t-2 pt-6" style={{ borderColor: s.accent }}>
                  <p className="text-2xl font-semibold tracking-tight"><span style={{ color: s.accent === '#0369a1' ? '#7dd3fc' : s.accent === '#e11d48' ? '#fda4af' : '#fcd34d' }}>{s.verb}</span> {s.title}</p>
                  <p className="mt-3 leading-7 text-mist">{s.text}</p>
                  <Link href={s.href} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:text-violet-200">{s.product} <ArrowRight size={14} aria-hidden /></Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ============ 5 · Les quatre leviers ============ */}
        <section id="produits" aria-labelledby="produits-titre" className="scroll-mt-28 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 pt-24 sm:px-8 lg:pt-28">
            <Lede id="produits-titre" eyebrow="Les quatre leviers" title="Quatre produits, une même préparation du facteur humain." text="Chacun traite une part précise de l’enjeu. Ensemble, ils forment une boucle : observer, former, mesurer, vérifier." />
          </div>
          {PRODUCTS.map((p, i) => (
            <article key={p.key} aria-labelledby={`p-${p.key}`} className={`${i % 2 ? 'bg-paper' : 'bg-white'}`}>
              <div className={`mx-auto grid max-w-[78rem] gap-12 px-5 py-20 sm:px-8 lg:items-center lg:gap-16 lg:py-24 ${p.assets ? (i % 2 ? 'lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]' : 'lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]') : ''}`}>
                <div className={`min-w-0 ${p.assets && i % 2 ? 'lg:order-2' : ''}`}>
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em]" style={{ color: p.accent }}>{String(i + 1).padStart(2, '0')} · {p.verb}{p.status ? ` · ${p.status}` : ''}</p>
                  <h3 id={`p-${p.key}`} className="mt-3 text-[clamp(1.6rem,2.8vw,2.3rem)] font-semibold leading-tight tracking-[-0.03em]">{p.name}</h3>
                  <p className="mt-2 text-lg font-medium text-ink/80">{p.headline}</p>
                  <p data-up className="mt-4 max-w-[48ch] leading-7 text-slate-600">{p.text}</p>
                  <div className={`mt-8 grid gap-8 ${p.assets ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
                    <div>
                      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Ce qu’il fait</p>
                      <ul className="mt-3 space-y-2">{p.features.map((f) => <li key={f} className="flex gap-2 text-[14.5px] leading-6 text-slate-700"><Check size={15} aria-hidden className="mt-1 shrink-0" style={{ color: p.accent }} />{f}</li>)}</ul>
                    </div>
                    <div>
                      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Ce qu’il apporte à votre préparation</p>
                      <ul className="mt-3 space-y-2">{p.brings.map((f) => <li key={f} className="flex gap-2 text-[14.5px] leading-6 text-slate-700"><ArrowRight size={15} aria-hidden className="mt-1 shrink-0 text-slate-400" />{f}</li>)}</ul>
                    </div>
                    {!p.assets && (
                      <div className="rounded-xl bg-slate-50 p-4">
                        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Sa limite</p>
                        <p className="mt-2 text-[14.5px] leading-6 text-slate-700">{p.limit}</p>
                      </div>
                    )}
                  </div>
                  {p.assets && <p className="mt-8 max-w-[52ch] border-l-2 border-slate-300 pl-4 text-[14.5px] leading-6 text-slate-600"><span className="font-semibold text-ink">Sa limite.</span> {p.limit}</p>}
                  <Link href={p.href} className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-ink hover:text-violet-700">Découvrir {p.name} <ArrowRight size={14} aria-hidden /></Link>
                </div>
                {p.assets ? (
                  <div className={`relative ${i % 2 ? 'lg:order-1' : ''}`}>
                    <div className={i % 2 ? 'lg:mr-[12%]' : 'lg:ml-[12%]'}>
                      <AppFrame asset={p.assets[0]} title={p.name} caption={false} motion="reveal" sizes="(min-width: 1024px) 620px, 100vw" />
                    </div>
                    <div data-parallax="0.08" className={`relative mt-6 lg:-mt-24 lg:w-[62%] ${i % 2 ? 'lg:ml-auto' : ''}`}>
                      <AppFrame asset={p.assets[1]} caption={false} motion="rise" sizes="(min-width: 1024px) 420px, 100vw" />
                    </div>
                    <p className="mt-4 text-xs leading-5 text-slate-500">Captures de l’application, {p.name}. Organisation de démonstration, données fictives.</p>
                  </div>
                ) : (
                  <div className="mt-2"><SentinelSheet /></div>
                )}
              </div>
            </article>
          ))}
        </section>

        {/* ============ 6 · La matrice de correspondance ============ */}
        <section id="matrice" aria-labelledby="matrice-titre" className="scroll-mt-28">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <Lede id="matrice-titre" eyebrow="Correspondances NIS2 et Humely" title="Ce que Humely apporte, dimension par dimension." text="Choisissez une dimension : l’enjeu, ce que l’organisation doit mettre en place, ce que Humely permet vraiment et où sa contribution s’arrête." />
            <dl className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(Object.keys(LEVELS) as Array<keyof typeof LEVELS>).map((k) => (
                <div key={k} className="rounded-xl bg-white p-4 ring-1 ring-hairline">
                  <dt className="flex items-center gap-2 text-sm font-semibold"><span aria-hidden className={`h-3 w-3 rounded-full ${LEVELS[k].dot}`} />{LEVELS[k].label}</dt>
                  <dd className="mt-1.5 text-[13.5px] leading-5 text-slate-600">{LEVELS[k].text}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-[13.5px] text-slate-600">Ces niveaux qualifient une contribution fonctionnelle. Ce ne sont pas des niveaux de conformité.</p>
            <div className="mt-12"><NisMatrix /></div>
          </div>
        </section>

        {/* ============ 7 · La démarche ============ */}
        <section id="demarche" aria-labelledby="demarche-titre" className="scroll-mt-28 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <Lede id="demarche-titre" eyebrow="La démarche" title="La préparation à NIS2 commence par une démarche structurée." text="Cinq étapes, menées par l’organisation. Humely intervient là où ses fonctions apportent une valeur réelle, et nulle part ailleurs." wide />
            <ol className="mt-16 grid gap-px overflow-hidden rounded-[20px] bg-hairline ring-1 ring-hairline lg:grid-cols-5">
              {STEPS.map((s) => (
                <li key={s.n} data-up className="flex flex-col bg-white p-6">
                  <span className="font-mono text-sm text-violet-700">Étape {s.n}</span>
                  <h3 className="mt-2 text-lg font-semibold leading-snug tracking-tight">{s.title}</h3>
                  <p className="mt-2 flex-1 text-[15px] leading-6 text-slate-600">{s.text}</p>
                  <p className={`mt-5 rounded-lg p-3 text-[13.5px] leading-5 ${s.humely ? 'bg-violet-50 text-violet-950' : 'bg-slate-50 text-slate-500'}`}>
                    <span className="font-semibold">{s.humely ? 'Avec Humely · ' : 'Hors Humely · '}</span>{s.humely ?? 'Relève de votre analyse, de votre conseil et des ressources de l’ANSSI.'}
                  </p>
                </li>
              ))}
            </ol>
            <p className="mt-6 max-w-[70ch] text-[15px] leading-6 text-slate-600">Humely ne réalise ni audit NIS2, ni analyse de risques globale, ni diagnostic réglementaire complet. Il outille une partie de la démarche.</p>
          </div>
        </section>

        {/* ============ 8 · Preuves et pilotage ============ */}
        <section id="pilotage" aria-labelledby="pilotage-titre" className="scroll-mt-28 bg-ink text-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-32">
            <Lede id="pilotage-titre" eyebrow="Pilotage et éléments documentés" title="Ne vous contentez pas d’agir. Mesurez ce qui progresse." text="Humely garde la trace de ce qui a été fait et de ce qui a changé. Ces éléments alimentent votre pilotage et votre dossier, sans constituer à eux seuls une preuve de conformité." light wide />
            <div className="mt-16 grid gap-14 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-violet-300">De l’action à l’obligation</p>
                <div className="mt-6"><Ladder /></div>
              </div>
              <div>
                <div className="relative lg:pb-28">
                  <AppFrame asset="sen-report" title="Rapport de formation" caption={false} tone="dark" motion="reveal" sizes="(min-width: 1024px) 620px, 100vw" />
                  <div data-parallax="0.1" className="relative mt-6 lg:absolute lg:-bottom-4 lg:right-0 lg:mt-0 lg:w-[66%]">
                    <AppFrame asset="rh-audit" title="Journal d’audit" caption={false} tone="dark" motion="rise" sizes="(min-width: 1024px) 420px, 100vw" />
                  </div>
                </div>
                <p className="mt-6 text-xs leading-5 text-mist/80">Captures de l’application : le rapport de formation et le journal d’audit. Organisation de démonstration, données fictives.</p>
                <ul className="mt-10 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                  {EVIDENCE.map((e) => <li key={e} className="flex gap-2.5 text-[15px] leading-6 text-white/85"><Check size={16} aria-hidden className="mt-1 shrink-0 text-violet-300" />{e}</li>)}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ============ 9 · Limites ============ */}
        <section id="limites" aria-labelledby="limites-titre" className="scroll-mt-28 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <Lede id="limites-titre" eyebrow="Le périmètre de Humely" title="Une plateforme spécialisée, au service d’une démarche plus globale." text="NIS2 repose sur de nombreuses dimensions. Humely en traite une partie, précisément, et le dit. Une promesse honnête vaut mieux qu’une promesse large." wide />
            <div className="mt-16 grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
              <div data-up className="rounded-[20px] bg-violet-50/70 p-7 ring-1 ring-violet-200 sm:p-9">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-violet-800">Humely intervient sur</p>
                <ul className="mt-5 space-y-3">{COVERS.map((c) => <li key={c} className="flex gap-3 leading-7 text-ink"><Check size={18} aria-hidden className="mt-1 shrink-0 text-violet-700" />{c}</li>)}</ul>
              </div>
              <div data-up className="rounded-[20px] bg-paper p-7 ring-1 ring-hairline sm:p-9">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Humely ne remplace pas</p>
                <ul className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">{NOT_COVERS.map((c) => <li key={c} className="flex gap-3 leading-6 text-slate-600"><Minus size={16} aria-hidden className="mt-1 shrink-0 text-slate-400" />{c}</li>)}</ul>
              </div>
            </div>

            <div className="mt-20">
              <h3 className="text-[clamp(1.4rem,2.3vw,1.9rem)] font-semibold leading-tight tracking-[-0.03em]">La sécurité doit devenir un réflexe collectif.</h3>
              <div className="mt-8 grid gap-10 md:grid-cols-3">
                {PRINCIPLES.map((p) => (
                  <div key={p.title} data-up className="border-t border-ink/80 pt-5">
                    <h4 className="font-semibold tracking-tight">{p.title}</h4>
                    <p className="mt-2 leading-7 text-slate-600">{p.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ============ 10 · Calendrier et références ============ */}
        <section id="references" aria-labelledby="references-titre" className="scroll-mt-28">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <Lede id="references-titre" eyebrow="Calendrier et références" title="Où en est la transposition en France." text={`Point de situation au ${STATUS_AS_OF}, d’après les dossiers législatifs officiels. Ce calendrier évolue : vérifiez-le sur les sources ci-dessous.`} />
            <div className="mt-16 grid gap-14 lg:grid-cols-[1fr_1fr] lg:gap-16">
              <div>
                <Timeline />
                <div data-up className="mt-10 rounded-[18px] bg-white p-6 ring-1 ring-hairline">
                  <p className="font-semibold tracking-tight">Le Référentiel Cyber France (ReCyF)</p>
                  <p className="mt-2 text-[15px] leading-6 text-slate-600">L’ANSSI a publié en mars 2026 une version de travail de ce référentiel (v2.5), qui a vocation à devenir le socle de la réglementation cyber française. Il peut encore évoluer avec les débats parlementaires : ce n’est pas, à ce jour, une obligation définitive.</p>
                </div>
              </div>
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Sources officielles</p>
                <ul className="mt-4 divide-y divide-hairline border-y border-hairline">
                  {REFERENCES.map((r) => (
                    <li key={r.href}>
                      <External href={r.href} className="group flex items-center justify-between gap-4 py-4 outline-none focus-visible:bg-violet-50">
                        <span>
                          <span className="block font-medium text-ink group-hover:text-violet-700">{r.label}</span>
                          <span className="text-[13px] text-slate-500">{r.source}</span>
                        </span>
                        <ArrowUpRight size={18} aria-hidden className="shrink-0 text-slate-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-violet-700" />
                      </External>
                    </li>
                  ))}
                </ul>
                <p className="mt-6 text-[13.5px] leading-5 text-slate-600">Cette page est pédagogique et commerciale. Elle ne constitue pas un conseil juridique ; pour votre situation, rapprochez-vous de votre conseil ou de l’ANSSI.</p>
                <p className="mt-4 text-[13.5px] leading-5 text-slate-600">Voir aussi : <Link href="/conformite/rgpd" className="hm-link">RGPD</Link> · <Link href="/conformite/iso-27001" className="hm-link">ISO 27001</Link> · <Link href="/conformite" className="hm-link">l’espace Conformité</Link></p>
              </div>
            </div>
          </div>
        </section>

        {/* ============ 11 · FAQ ============ */}
        <section id="faq" aria-labelledby="faq-titre" className="scroll-mt-28 bg-white">
          <div className="mx-auto grid max-w-[78rem] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.6fr] lg:gap-20 lg:py-28">
            <div>
              <Eyebrow>Questions</Eyebrow>
              <h2 id="faq-titre" data-split className="hm-h2 hm-h2--sm mt-5">Ce qu’on nous demande sur NIS2.</h2>
              <p data-up className="mt-6 max-w-[36ch] leading-7 text-slate-600">Une autre question ? <Link href="/contact" className="hm-link">Écrivez à l’équipe</Link>, nous répondons généralement en moins d’un jour ouvré.</p>
            </div>
            <HomeFaq items={FAQ} />
          </div>
        </section>

        {/* ============ 12 · Conclusion ============ */}
        <section aria-labelledby="cta-titre" className="relative overflow-hidden bg-ink text-white">
          <div className="relative mx-auto grid max-w-[78rem] items-center gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:py-32">
            <div>
              <h2 id="cta-titre" data-split className="hm-h2 max-w-[15ch] text-white">Faites du facteur humain un pilier de votre préparation à NIS2.</h2>
              <ul className="mt-8 grid gap-2 sm:grid-cols-2">
                {HERO_VERBS.map((v) => <li key={v.verb} data-up className="flex gap-2 text-[15px] leading-7 text-white/85"><Check size={16} aria-hidden className="mt-1.5 shrink-0 text-violet-300" /><span><span className="font-semibold text-white">{v.verb}</span> {v.text}</span></li>)}
              </ul>
              <div data-up className="mt-10"><Ctas light /></div>
            </div>
            <div className="relative">
              <div className="lg:ml-12"><AppFrame asset="rh-overview" title="Risque humain · Vue d’ensemble" caption={false} tone="dark" motion="reveal" sizes="(min-width: 1024px) 560px, 100vw" /></div>
              <div data-parallax="0.1" className="relative mt-6 lg:-mt-20 lg:w-[58%]">
                <AppFrame asset="post-simulation" title="Juste après le clic" caption={false} tone="dark" motion="rise" sizes="(min-width: 1024px) 340px, 100vw" />
              </div>
              <p className="mt-4 text-xs leading-5 text-mist/80">Captures de l’application. Organisation de démonstration, données fictives.</p>
            </div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
