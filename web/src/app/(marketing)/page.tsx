import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, Lock } from 'lucide-react';
import { MarketingFooter } from '../../components/marketing/MarketingFooter';
import { MarketingHeader } from '../../components/marketing/MarketingHeader';
import { AppFrame } from '../../components/marketing/home/AppFrame';
import { Approach } from '../../components/marketing/home/Approach';
import { ComplianceTabs } from '../../components/marketing/home/ComplianceTabs';
import { HomeFaq } from '../../components/marketing/home/HomeFaq';
import { HomeMotion } from '../../components/marketing/home/HomeMotion';
import { HomePricing } from '../../components/marketing/home/HomePricing';
import { Loop } from '../../components/marketing/home/Loop';
import {
  CHAPTERS, COMMITMENTS, FAQ, FORMATS, PARTNER_POINTS, REASSURANCE, RISK_BENEFITS, RISK_FEATURES, SENTINEL_CONTROLS,
  SENTINEL_GUARANTEES, SENTINEL_SECTIONS, SIMULATION_FEATURES, SIMULATION_PINS, TRAINING_BENEFITS, TRAINING_FLOW,
} from '../../components/marketing/home/content';
import { SENTINEL_AVAILABILITY } from '../../lib/commercial/catalog';
import { OG_IMAGES } from '../../lib/marketing-og';
import { ANNUAL_MONTHS_OFFERED } from '../../lib/pricing';
import '../../components/marketing/home/home.css';

const TITLE = 'Humely · Gestion du risque humain : simulation de phishing, formation et pilotage';
const DESCRIPTION = 'Mesurez et réduisez le risque humain de votre entreprise : simulations de phishing réalistes, formations ciblées, suivi du risque par comportement et contrôle des comptes. Prix affichés, essai de 14 jours sans carte bancaire.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: {
    images: OG_IMAGES,
    title: TITLE,
    description: 'Faites de vos collaborateurs un atout pour votre cybersécurité. Simulez des attaques, développez les bons réflexes et suivez concrètement les progrès de vos équipes.',
    url: '/',
    type: 'website',
    locale: 'fr_FR',
  },
};

/* Structured data. Deliberately without address, rating or offer: none of them is established. */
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
      description: 'Plateforme de gestion du risque humain : simulation de phishing, formation ciblée, suivi du risque par comportement et vérification de la sécurité des comptes Microsoft 365 et Active Directory.',
    },
    { '@type': 'FAQPage', mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
  ],
};

/* Runs while the HTML is parsed, before the first paint: marks the page as "motion pending" so the hero intro starts
 * from hidden instead of flashing. Static string, no user input. */

function ChapterMark({ index, dark = false }: { index: number; dark?: boolean }) {
  const c = CHAPTERS[index];
  return (
    <p className="flex items-center gap-4">
      <span className="font-mono text-sm font-medium" style={{ color: dark ? '#67e8f9' : c.accent }}>{c.index}</span>
      <span aria-hidden className={`h-px w-10 ${dark ? 'bg-white/25' : 'bg-ink/20'}`} />
      <span className={`hm-eyebrow ${dark ? 'text-mist' : 'text-slate-500'}`}>{c.verb} · Humely {c.name}</span>
    </p>
  );
}

function ProductLink({ href, children, dark = false }: { href: string; children: React.ReactNode; dark?: boolean }) {
  return <Link href={href} className={`hm-link inline-flex min-h-11 items-center gap-2 ${dark ? 'hm-link--light' : ''}`}>{children} <ArrowRight size={15} aria-hidden /></Link>;
}

export default function MarketingPage() {
  return (
    <main className="hm min-h-screen bg-paper text-ink">
      {/* Static, server-authored JSON, never user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-signal focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader overlay />
      <HomeMotion />

      <div id="contenu">
        {/* ============ 1 · Héros ============ */}
        <section data-hero aria-labelledby="hero-titre" className="relative isolate overflow-hidden bg-ink text-white">
          <div aria-hidden className="hm-hero-grid pointer-events-none absolute inset-0" />
          <div aria-hidden data-hero-in="orbit" className="pointer-events-none absolute left-1/2 top-[30%] w-[1400px] max-w-none -translate-x-1/2">
            <svg viewBox="0 0 1400 1400" className="h-auto w-full">
              <circle cx="700" cy="700" r="460" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              <circle cx="700" cy="700" r="640" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" strokeDasharray="2 10" />
            </svg>
          </div>

          <div className="relative mx-auto max-w-[78rem] px-5 pt-28 sm:px-8 sm:pt-36 lg:pt-36">
            <div className="mx-auto max-w-6xl text-center">
              <p data-hero-in="eyebrow" className="hm-eyebrow text-mist">Plateforme de gestion du risque humain · PME et ETI</p>
              <h1 id="hero-titre" data-hero-title className="hm-h1 mx-auto mt-6 max-w-[17ch] lg:max-w-none">
                Faites de vos collaborateurs <br className="hidden lg:block" /><span className="whitespace-nowrap text-[#c4b5fd]">un atout</span> pour votre cybersécurité.
              </h1>
              <p data-hero-in="copy" className="hm-lead mx-auto mt-7 max-w-[60ch] text-mist">
                Avec Humely, simulez des attaques, développez les bons réflexes et suivez concrètement les progrès de vos équipes.
              </p>
              <div data-hero-in="cta" className="mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                <Link href="/signup" className="hm-btn hm-btn-primary">Essayer gratuitement <ArrowRight size={16} aria-hidden /></Link>
                <a href="#tarifs" className="hm-btn hm-btn-ghost">Voir les prix</a>
              </div>
              <div data-hero-in="meta">
                <ul className="mt-7 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-mist">
                  {REASSURANCE.map((r) => <li key={r} className="flex items-center gap-2"><Check size={15} aria-hidden className="text-[#c4b5fd]" />{r}</li>)}
                </ul>
                <p className="mt-4 text-sm text-mist">Vous accompagnez plusieurs entreprises ? <Link href="/partenaire" className="hm-link hm-link--light">Voir l’offre partenaires</Link></p>
              </div>
            </div>

            {/* The stage: the real dashboard, with the moment after a click and the risk view in front of it. */}
            <div className="hm-stage relative mx-auto mt-14 max-w-[68rem] sm:mt-16">
              <div aria-hidden className="absolute left-1/2 top-[52%] -z-10 h-[300vh] w-[100vw] -translate-x-1/2 bg-paper" />
              <div data-hero-in="stage-main" className="relative w-[175%] sm:w-full">
                <div data-stage-tilt className="hm-tilt">
                  <AppFrame asset="hero-dashboard" title="Tableau de bord" priority caption={false} tone="dark" sizes="(min-width: 1120px) 1088px, 100vw" />
                </div>
              </div>
              <div data-hero-in="stage-left" className="absolute -left-[7%] bottom-[-9%] z-10 hidden w-[36%] lg:block">
                <div data-stage-side="left">
                  <AppFrame asset="post-simulation" title="Juste après un clic" caption={false} tone="dark" sizes="400px" />
                </div>
              </div>
              <div data-hero-in="stage-right" className="absolute -right-[8%] bottom-[14%] z-10 hidden w-[38%] lg:block">
                <div data-stage-side="right">
                  <AppFrame asset="risk-overview" title="Risque humain" caption={false} tone="dark" sizes="420px" />
                </div>
              </div>
            </div>
            <p className="relative mx-auto mt-6 max-w-3xl text-center text-xs leading-5 text-slate-500 lg:mt-28">
              Captures de l’application réelle, prises sur une organisation de démonstration aux données fictives.
            </p>

            {/* The four products, as a chapter index: the value proposition in one line each. */}
            <nav data-hero-in="index" aria-label="Les quatre produits" className="relative mb-4 mt-14 grid grid-cols-1 border-t border-hairline sm:grid-cols-2 lg:mt-16 lg:grid-cols-4">
              {CHAPTERS.map((c, i) => (
                <a key={c.id} href={`#${c.id}`} style={{ '--accent': c.accent } as React.CSSProperties} className={`hm-index-link group block px-1 py-7 sm:px-6 ${i > 0 ? 'border-t border-hairline sm:border-t-0' : ''} ${i % 2 === 1 ? 'sm:border-l sm:border-hairline' : ''} ${i >= 2 ? 'sm:border-t lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l lg:border-hairline' : ''} ${i === 0 ? 'sm:pl-0' : ''}`}>
                  <span className="flex items-center justify-between font-mono text-xs uppercase tracking-[0.14em] text-slate-500">
                    <span style={{ color: c.accent }}>{c.index}</span>
                    <span>{c.verb}</span>
                  </span>
                  <span className="mt-5 block text-xl font-semibold tracking-tight text-ink">Humely {c.name}</span>
                  {c.status && <span className="mt-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-cyan-800">{c.status}</span>}
                  <span className="mt-2 block text-sm leading-6 text-slate-600">{c.line}</span>
                  <span aria-hidden className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink opacity-60 transition-opacity group-hover:opacity-100">En savoir plus <ArrowRight size={14} /></span>
                </a>
              ))}
            </nav>
          </div>
        </section>

        {/* ============ 2 · L’approche ============ */}
        <Approach />

        {/* ============ 3 · La boucle ============ */}
        <Loop />

        {/* ============ 4 · Simulation ============ */}
        <section id="simulation" aria-labelledby="simulation-titre" className="scroll-mt-20 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <ChapterMark index={0} />
            <div className="mt-8 grid gap-8 lg:grid-cols-[1.45fr_1fr] lg:items-end lg:gap-16">
              <h2 id="simulation-titre" data-split className="hm-h2 hm-h2--md">Sachez qui clique et qui signale, avant qu’une vraie attaque ne vous l’apprenne.</h2>
              <p data-up className="hm-lead text-slate-600">Humely Simulation envoie des messages piégés crédibles, comme une facture fournisseur, un colis en attente ou une demande de connexion, puis mesure les clics, les identifiants saisis et les signalements. Personne n’est pris en faute et chacun en retient quelque chose.</p>
            </div>

            <div className="mt-16 grid gap-12 lg:mt-20 lg:grid-cols-[1.6fr_1fr] lg:items-center lg:gap-16">
              <div data-pins>
                <AppFrame asset="post-simulation" title="Page affichée juste après le clic" motion="reveal" sizes="(min-width: 1024px) 700px, 100vw">
                  {SIMULATION_PINS.map((p) => (
                    <span key={p.n} data-pin aria-hidden className="hm-pin" style={{ left: `${p.x}%`, top: `${p.y}%` }}>{p.n}</span>
                  ))}
                </AppFrame>
              </div>
              <div>
                <p className="hm-eyebrow text-rose-600">Le moment du clic</p>
                <h3 className="mt-4 text-3xl font-semibold leading-tight tracking-tight">Un clic devient une leçon, pas une faute.</h3>
                <ol className="mt-8 space-y-6">
                  {SIMULATION_PINS.map((p) => (
                    <li key={p.n} data-up className="grid grid-cols-[2rem_1fr] gap-4">
                      <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-signal font-mono text-xs font-semibold text-white">{p.n}</span>
                      <div>
                        <p className="font-semibold">{p.title}</p>
                        <p className="mt-1 leading-7 text-slate-600">{p.text}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <ul className="mt-24 grid gap-x-10 gap-y-12 border-t border-hairline pt-12 sm:grid-cols-2 lg:grid-cols-4">
              {SIMULATION_FEATURES.map((f) => (
                <li key={f.title} data-up>
                  {f.stat ? (
                    <p className="flex items-baseline gap-2"><span data-count={f.stat} className="text-5xl font-semibold tabular-nums tracking-[-0.04em]">{f.stat}</span><span className="font-mono text-xs uppercase tracking-[0.14em] text-slate-500">{f.statLabel}</span></p>
                  ) : (
                    <span aria-hidden className="block h-12" />
                  )}
                  <h3 className="mt-4 text-lg font-semibold tracking-tight">{f.title}</h3>
                  <p className="mt-2 leading-7 text-slate-600">{f.text}</p>
                </li>
              ))}
            </ul>

            <div className="mt-20 grid items-start gap-8 lg:grid-cols-[1.25fr_1fr]">
              <AppFrame asset="campaign-library" title="Bibliothèque de modèles · 3 modèles sur 20" motion="reveal" sizes="(min-width: 1024px) 680px, 100vw" />
              <AppFrame asset="simulation-report" title="Résultats de simulation" fade motion="reveal" sizes="(min-width: 1024px) 540px, 100vw" />
            </div>

            <div className="mt-10 flex justify-end"><ProductLink href="/produits/simulation">Tout savoir sur Humely Simulation</ProductLink></div>
          </div>
        </section>

        {/* ============ 5 · Sensibilisation ============ */}
        <section id="sensibilisation" aria-labelledby="sensibilisation-titre" className="scroll-mt-20 bg-paper">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <div className="grid gap-14 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-20">
              <div>
                <ChapterMark index={1} />
                <h2 id="sensibilisation-titre" data-split className="hm-h2 hm-h2--md mt-8">Chacun apprend ce qui lui a échappé, en quelques minutes.</h2>
                <p data-up className="hm-lead mt-7 max-w-[46ch] text-slate-600">Des cours courts et interactifs, assignés à ceux qui en ont besoin et ouverts d’un simple lien. Vous suivez qui a terminé, et chacun repart avec un certificat.</p>
                <ul className="mt-10 space-y-5">
                  {TRAINING_BENEFITS.map((b) => (
                    <li key={b.title} data-up className="grid grid-cols-[1.25rem_1fr] gap-3">
                      <Check size={18} aria-hidden className="mt-1 text-sky-700" />
                      <p className="leading-7 text-slate-600"><span className="font-semibold text-ink">{b.title}.</span> {b.text}</p>
                    </li>
                  ))}
                </ul>
              </div>
              <div data-parallax="0.06">
                <AppFrame asset="course-detail" title="Fiche d’un cours de la bibliothèque" motion="reveal" sizes="(min-width: 1024px) 600px, 100vw" />
              </div>
            </div>

            {/* The formats, as a typographic wall that lights up word by word. */}
            <div data-formats className="mt-28 border-t border-hairline pt-12 lg:mt-36">
              <p className="hm-eyebrow text-slate-500">On apprend en pratiquant · Les activités des cours</p>
              <p className="mt-6 text-[clamp(1.75rem,4.2vw,3.6rem)] font-semibold leading-[1.12] tracking-[-0.035em] text-[#cdc9e4]">
                {FORMATS.map((f, i) => (
                  <span key={f}>
                    <span data-format className="text-ink">{f}</span>
                    {i < FORMATS.length - 1 && <span aria-hidden className="mx-3 font-light text-sky-600/50">/</span>}
                  </span>
                ))}
              </p>
            </div>

            {/* From assignment to certificate. */}
            <div data-flow className="mt-24">
              <div className="relative hidden lg:block" aria-hidden>
                <span data-flow-line className="absolute left-0 right-0 top-[7px] h-px bg-ink/20" />
                <div className="relative grid grid-cols-5">
                  {TRAINING_FLOW.map((s) => <span key={s.title} data-flow-dot className="h-[15px] w-[15px] rounded-full border-[3px] border-paper bg-sky-700" />)}
                </div>
              </div>
              <ol className="grid gap-8 sm:grid-cols-2 lg:mt-6 lg:grid-cols-5 lg:gap-6">
                {TRAINING_FLOW.map((s, i) => (
                  <li key={s.title} data-up className="border-l border-hairline pl-5 lg:border-l-0 lg:pl-0 lg:pr-4">
                    <span className="font-mono text-xs text-slate-500">0{i + 1}</span>
                    <h3 className="mt-2 text-lg font-semibold tracking-tight">{s.title}</h3>
                    <p className="mt-1.5 text-[15px] leading-6 text-slate-600">{s.text}</p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="mt-16">
              <AppFrame asset="training-report" title="Rapport de formation" motion="reveal" sizes="(min-width: 1248px) 1184px, 100vw" />
            </div>
            <div className="mt-10 flex justify-end"><ProductLink href="/produits/sensibilisation">Tout savoir sur Humely Sensibilisation</ProductLink></div>
          </div>
        </section>

        {/* ============ 6 · Risque humain ============ */}
        <section id="risque-humain" aria-labelledby="risque-titre" className="scroll-mt-20 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <ChapterMark index={2} />
            <div className="mt-8 grid gap-8 lg:grid-cols-[1.45fr_1fr] lg:items-end lg:gap-16">
              <h2 id="risque-titre" data-split className="hm-h2 hm-h2--md">Sachez où agir en priorité, et si cela fonctionne.</h2>
              <p data-up className="hm-lead text-slate-600">Humely rassemble les résultats des simulations et des formations, les traduit en niveaux lisibles par comportement et vous indique la prochaine action, chiffres à l’appui.</p>
            </div>

            <div className="mt-16 lg:mt-20">
              <AppFrame asset="risk-overview" title="Risque humain · vue d’ensemble" motion="reveal" sizes="(min-width: 1248px) 1184px, 100vw" />
            </div>

            <ul className="mt-16 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {RISK_FEATURES.map((f) => (
                <li key={f.title} data-up className="border-t border-ink/80 pt-5">
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-amber-700">{f.label}</span>
                  <h3 className="mt-3 text-lg font-semibold tracking-tight">{f.title}</h3>
                  <p className="mt-2 leading-7 text-slate-600">{f.text}</p>
                </li>
              ))}
            </ul>

            {/* Privacy built into the calculation. */}
            <div className="mt-28 grid gap-14 lg:grid-cols-[1fr_1.15fr] lg:items-center lg:gap-20">
              <div>
                <p className="hm-eyebrow text-slate-500">La confidentialité, dès le calcul</p>
                <p className="mt-6 flex items-end gap-5">
                  <span data-count="5" className="text-[clamp(6rem,14vw,11rem)] font-semibold leading-[0.8] tracking-[-0.06em] text-ink">5</span>
                  <span className="pb-2 text-xl font-semibold leading-snug tracking-tight">personnes mesurées,<br />au minimum</span>
                </p>
                <p data-up className="mt-8 max-w-[48ch] leading-7 text-slate-600">Par défaut, une équipe n’obtient de score qu’à partir de cinq personnes mesurées. Le seuil s’applique avant tout affichage, si bien qu’aucun résultat individuel ne se déduit d’une comparaison.</p>
                <p data-up className="mt-5 flex max-w-[48ch] gap-3 leading-7 text-slate-600"><Lock size={18} aria-hidden className="mt-1 shrink-0 text-ink" /><span>Le suivi individuel reste réservé aux personnes habilitées, sous journal d’audit.</span></p>
                <ul className="mt-10 space-y-3">
                  {RISK_BENEFITS.map((b) => <li key={b} data-up className="flex gap-3 leading-7 text-slate-700"><Check size={18} aria-hidden className="mt-1 shrink-0 text-amber-700" />{b}</li>)}
                </ul>
              </div>
              <div data-parallax="0.05">
                <AppFrame asset="risk-actions" title="Actions prioritaires" fade motion="reveal" sizes="(min-width: 1024px) 620px, 100vw" />
              </div>
            </div>
            <div className="mt-12 flex flex-col gap-4 border-t border-hairline pt-8 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-[60ch] text-sm leading-6 text-slate-600">Toutes les offres incluent le score global et sa tendance. Le détail par comportement, les actions prioritaires et l’accompagnement individuel sont inclus dans Pro.</p>
              <ProductLink href="/produits/risques-humains">Tout savoir sur Humely Risque humain</ProductLink>
            </div>
          </div>
        </section>

        {/* ============ 7 · Sentinel ============ */}
        <section id="sentinel" aria-labelledby="sentinel-titre" className="relative scroll-mt-20 overflow-hidden bg-ink text-white">
          <div aria-hidden className="hm-hero-grid pointer-events-none absolute inset-0 opacity-70" />
          <div className="relative mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <ChapterMark index={3} dark />
              <span className="rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#67e8f9] ring-1 ring-[#67e8f9]/40">{SENTINEL_AVAILABILITY}</span>
            </div>
            <div className="mt-8 grid gap-8 lg:grid-cols-[1.45fr_1fr] lg:items-end lg:gap-16">
              <h2 id="sentinel-titre" data-split className="hm-h2 hm-h2--md text-white">Voyez quels comptes sécuriser en premier.</h2>
              <p data-up className="hm-lead text-mist">Un administrateur sans double authentification ne fait pas courir le même risque qu’un compte ordinaire. Sentinel examine vos comptes Microsoft 365 et Active Directory en lecture seule et vous montre par où commencer.</p>
            </div>

            <div className="mt-20 grid gap-16 lg:grid-cols-[1fr_1fr] lg:gap-20">
              {/* Read-only, stated as a guarantee. */}
              <div>
                <p className="text-[clamp(2.4rem,5vw,4.2rem)] font-semibold leading-none tracking-[-0.045em] text-[#67e8f9]">Lecture seule.</p>
                <ul className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2">
                  {SENTINEL_GUARANTEES.map((g) => (
                    <li key={g.title} data-up className="border-t border-white/15 pt-5">
                      <h3 className="flex items-center gap-2.5 font-semibold"><Check size={16} aria-hidden className="text-[#67e8f9]" />{g.title}</h3>
                      <p className="mt-2 leading-7 text-mist">{g.text}</p>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Coverage: cloud and on-premises, correlated. */}
              <div className="rounded-[22px] p-6 ring-1 ring-white/12 sm:p-8">
                <svg viewBox="0 0 520 150" className="block h-auto w-full" role="img" aria-labelledby="sentinel-schema">
                  <title id="sentinel-schema">Microsoft 365 et Active Directory observés séparément, puis rapprochés par les identifiants techniques de synchronisation.</title>
                  <rect x="1" y="35" width="180" height="80" rx="14" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.22)" />
                  <text x="91" y="70" textAnchor="middle" className="fill-white text-[17px] font-semibold">Microsoft 365</text>
                  <text x="91" y="94" textAnchor="middle" className="fill-[#aeaad0] font-mono text-[11px] uppercase tracking-[0.12em]">Cloud · Entra ID</text>
                  <rect x="339" y="35" width="180" height="80" rx="14" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.22)" />
                  <text x="429" y="70" textAnchor="middle" className="fill-white text-[17px] font-semibold">Active Directory</text>
                  <text x="429" y="94" textAnchor="middle" className="fill-[#aeaad0] font-mono text-[11px] uppercase tracking-[0.12em]">Local</text>
                  <path data-draw d="M 185 75 C 245 20, 275 130, 335 75" fill="none" stroke="#67e8f9" strokeWidth="2" strokeLinecap="round" pathLength={1} className="hm-draw" />
                  <text x="260" y="146" textAnchor="middle" className="fill-[#aeaad0] text-[12px]">Corrélations : comptes d’une même personne</text>
                </svg>
                <div className="mt-8 flex items-end gap-4 border-t border-white/12 pt-6">
                  <p className="text-6xl font-semibold leading-none tracking-[-0.05em]"><span data-count="25">25</span>+</p>
                  <p className="pb-1 text-sm leading-5 text-mist">contrôles, chacun avec<br />son constat et sa preuve</p>
                </div>
                <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/85">
                  {SENTINEL_CONTROLS.map((c) => <li key={c} className="flex items-center gap-2"><span aria-hidden className="h-1 w-1 rounded-full bg-[#67e8f9]" />{c}</li>)}
                </ul>
              </div>
            </div>

            <div className="mt-20">
              <p className="hm-eyebrow text-mist">Ce que vous y trouvez</p>
              <ul className="mt-6 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
                {SENTINEL_SECTIONS.map((s) => (
                  <li key={s.title} data-up className="border-t border-white/15 pt-5">
                    <h3 className="text-lg font-semibold tracking-tight">{s.title}</h3>
                    <p className="mt-2 leading-7 text-mist">{s.text}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-12 flex justify-end"><ProductLink href="/produits/sentinel" dark>Tout savoir sur Humely Sentinel</ProductLink></div>
          </div>
        </section>

        {/* ============ 8 · Vos équipes ============ */}
        <section id="equipes" aria-labelledby="equipes-titre" className="scroll-mt-20 bg-paper">
          <div className="mx-auto grid max-w-[78rem] gap-16 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1fr] lg:gap-20 lg:py-28">
            <div>
              <p className="hm-eyebrow text-slate-500"><span className="text-sky-700">—</span> Vos équipes</p>
              <h2 id="equipes-titre" data-split className="hm-h2 mt-5 max-w-[13ch]">Sensibiliser, sans culpabiliser.</h2>
              <p data-up className="hm-lead mt-7 max-w-[44ch] text-slate-600">Un test mal vécu abîme la confiance pour longtemps. Humely est conçu pour que vos collaborateurs le vivent comme un entraînement, pas comme un piège.</p>
              <ul className="mt-14">
                {COMMITMENTS.map((c) => (
                  <li key={c.title} data-up className="border-t border-hairline py-8">
                    <h3 className="text-[clamp(1.6rem,2.6vw,2.2rem)] font-semibold tracking-[-0.03em]">{c.title}</h3>
                    <p className="mt-3 max-w-[52ch] leading-7 text-slate-600">{c.text}</p>
                  </li>
                ))}
              </ul>
              <p className="flex gap-3 border-t border-hairline pt-6 text-sm leading-6 text-slate-600"><Lock size={16} aria-hidden className="mt-1 shrink-0" />Les actions sensibles sont journalisées, et les données de chaque organisation restent séparées de celles des autres.</p>
            </div>
            <div className="lg:sticky lg:top-28 lg:self-start">
              <AppFrame asset="hero-indices" title="Après un clic · l’enquête guidée" motion="reveal" sizes="(min-width: 1024px) 580px, 100vw" />
            </div>
          </div>
        </section>

        {/* ============ 9 · Conformité ============ */}
        <section id="conformite" aria-labelledby="conformite-titre" className="scroll-mt-20 bg-white">
          <div className="mx-auto grid max-w-[78rem] gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.5fr] lg:gap-20 lg:py-28">
            <div>
              <p className="hm-eyebrow text-slate-500"><span className="text-signal">—</span> Conformité</p>
              <h2 id="conformite-titre" data-split className="hm-h2 hm-h2--sm mt-5">Une démarche NIS2, RGPD ou ISO 27001 ?</h2>
              <p data-up className="mt-6 max-w-[40ch] leading-7 text-slate-600">Ces trois textes demandent de former les personnes et de pouvoir le démontrer. Humely vous aide sur ce volet, avec des traces datées et une mesure régulière. Il ne vous rend pas conforme à lui seul, et nous préférons vous dire précisément où il s’arrête.</p>
              <Link href="/conformite" className="hm-link mt-8 inline-flex min-h-11 items-center gap-2">Vue d’ensemble de la conformité <ArrowRight size={15} aria-hidden /></Link>
            </div>
            <div data-up><ComplianceTabs /></div>
          </div>
        </section>

        {/* ============ 10 · Tarifs ============ */}
        <section id="tarifs" aria-labelledby="tarifs-titre" className="scroll-mt-20 bg-paper">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-end lg:gap-16">
              <div>
                <p className="hm-eyebrow text-slate-500"><span className="text-signal">—</span> Tarifs</p>
                <h2 id="tarifs-titre" data-split className="hm-h2 mt-5">Des prix affichés. Un essai pour juger sur pièces.</h2>
              </div>
              <p data-up className="hm-lead text-slate-600">Un prix par collaborateur et par mois, hors taxes, avec un minimum mensuel. À l’année, {ANNUAL_MONTHS_OFFERED} mois sont offerts. Et pendant 14 jours, tout le produit est à vous, sans carte bancaire.</p>
            </div>
            <div className="mt-14"><HomePricing /></div>
          </div>
        </section>

        {/* ============ 11 · Partenaires ============ */}
        <section id="revendeurs" aria-labelledby="revendeurs-titre" className="scroll-mt-20 bg-ink-soft text-white">
          <div className="mx-auto grid max-w-[78rem] gap-16 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-20 lg:py-28">
            <div>
              <p className="hm-eyebrow text-mist"><span className="text-[#c4b5fd]">—</span> Revendeurs, cabinets, prestataires</p>
              <h2 id="revendeurs-titre" data-split className="hm-h2 mt-5 text-white">Un compte, tous vos clients.</h2>
              <p data-up className="hm-lead mt-7 max-w-[44ch] text-mist">Pour les prestataires informatiques, cabinets et revendeurs qui accompagnent plusieurs entreprises. Chaque client a son organisation, et vous les pilotez toutes depuis un seul compte.</p>
              <ul className="mt-10 grid gap-x-8 gap-y-6 sm:grid-cols-2">
                {PARTNER_POINTS.map((p) => (
                  <li key={p.title} data-up className="border-t border-white/15 pt-4">
                    <h3 className="font-semibold">{p.title}</h3>
                    <p className="mt-1.5 text-[15px] leading-6 text-mist">{p.text}</p>
                  </li>
                ))}
              </ul>
              <div className="mt-10 flex flex-col gap-3 sm:flex-row">
                <Link href="/partenaire" className="hm-btn hm-btn-light">Découvrir l’offre partenaires <ArrowRight size={16} aria-hidden /></Link>
                <Link href="/contact?sujet=partenaire" className="hm-btn hm-btn-ghost">Parler à l’équipe</Link>
              </div>
            </div>

            {/* Schematic of a portfolio: one firm, isolated client organisations, one consolidated report. */}
            <figure data-partner className="m-0">
              <div data-partner-root className="mx-auto max-w-sm rounded-2xl bg-white px-6 py-5 text-center text-ink shadow-[0_30px_60px_-30px_rgba(0,0,0,0.6)]">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Votre compte</p>
                <p className="mt-1 text-lg font-semibold tracking-tight">Votre cabinet · votre nom, votre logo</p>
              </div>
              <svg aria-hidden viewBox="0 0 400 60" preserveAspectRatio="none" className="block h-12 w-full">
                {[50, 150, 250, 350].map((x) => <path key={x} d={`M200 0 C200 30, ${x} 30, ${x} 60`} fill="none" stroke="rgba(196,181,253,0.5)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />)}
              </svg>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {['Client A', 'Client B', 'Client C', 'Client D'].map((c) => (
                  <li key={c} data-partner-node className="rounded-xl px-4 py-4 ring-1 ring-white/20">
                    <Lock size={14} aria-hidden className="text-[#c4b5fd]" />
                    <p className="mt-3 font-semibold">{c}</p>
                    <p className="mt-0.5 text-xs leading-5 text-mist">Organisation isolée</p>
                  </li>
                ))}
              </ul>
              <div data-partner-report className="mt-3 flex items-center justify-between rounded-xl bg-white/[0.06] px-5 py-4 ring-1 ring-white/10">
                <p className="font-semibold">Rapport consolidé du portefeuille</p>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-mist">CSV · PDF</p>
              </div>
              <figcaption className="mt-6 text-sm leading-6 text-mist">Schéma. L’offre est activée cabinet par cabinet, avec l’équipe Humely.</figcaption>
            </figure>
          </div>
        </section>

        {/* ============ 12 · FAQ ============ */}
        <section id="faq" aria-labelledby="faq-titre" className="scroll-mt-20 bg-white">
          <div className="mx-auto grid max-w-[78rem] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.6fr] lg:gap-20 lg:py-28">
            <div>
              <p className="hm-eyebrow text-slate-500"><span className="text-signal">—</span> Questions</p>
              <h2 id="faq-titre" data-split className="hm-h2 hm-h2--sm mt-5">Avant de vous lancer.</h2>
              <p data-up className="mt-6 max-w-[36ch] leading-7 text-slate-600">Une question qui n’est pas ici ? <Link href="/contact" className="hm-link">Écrivez à l’équipe</Link>, nous répondons généralement en moins d’un jour ouvré. Vous pouvez aussi consulter <Link href="/faq" className="hm-link">toute la FAQ</Link>.</p>
            </div>
            <HomeFaq items={FAQ} />
          </div>
        </section>

        {/* ============ 13 · Dernier appel ============ */}
        <section aria-labelledby="cta-titre" className="relative isolate overflow-hidden bg-ink text-white">
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 -z-10 w-[1100px] max-w-none -translate-x-1/2 -translate-y-1/2">
            <svg viewBox="0 0 1100 1100" className="h-auto w-full">
              <circle cx="550" cy="550" r="300" fill="none" stroke="rgba(255,255,255,0.08)" />
              <circle cx="550" cy="550" r="460" fill="none" stroke="rgba(255,255,255,0.05)" strokeDasharray="2 10" />
              <path data-draw d="M 550 250 A 300 300 0 1 1 549.9 250" fill="none" stroke="rgba(167,139,250,0.55)" strokeWidth="1.5" pathLength={1} className="hm-draw" />
            </svg>
          </div>
          <div className="mx-auto max-w-4xl px-5 py-32 text-center sm:px-8 lg:py-44">
            <h2 id="cta-titre" data-split className="hm-h2 mx-auto max-w-[16ch] text-white">Voyez ce que vos équipes feraient vraiment.</h2>
            <p data-up className="hm-lead mx-auto mt-7 max-w-[46ch] text-mist">Lancez une première simulation dès aujourd’hui. Quatorze jours, tout le produit, aucune carte bancaire.</p>
            <div data-up className="mt-10 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
              <Link href="/signup" className="hm-btn hm-btn-primary">Commencer l’essai gratuit <ArrowRight size={16} aria-hidden /></Link>
              <Link href="/contact?sujet=devis" className="hm-btn hm-btn-ghost">Demander un devis</Link>
            </div>
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
