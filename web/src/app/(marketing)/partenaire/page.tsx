import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Check, Minus } from 'lucide-react';
import { MarketingFooter } from '../../../components/marketing/MarketingFooter';
import { MarketingHeader } from '../../../components/marketing/MarketingHeader';
import { AppFrame } from '../../../components/marketing/home/AppFrame';
import { HomeFaq } from '../../../components/marketing/home/HomeFaq';
import { SentinelSheet } from '../../../components/marketing/nis2/NisVisuals';
import { BrandCompare } from '../../../components/marketing/partenaire/BrandCompare';
import {
  ADDS, BRAND_NOT, BRAND_SHOWS, CONSOLE, CONTACT_HREF, CYCLE, FAQ, HERO_FACTS, ISOLATION_FACTS, ISOLATION_LIMIT, PRODUCTS, PROFILES,
  REPORT_USES, SECTIONS, SENTINEL, STEPS, TERMS_DEFINED, TERMS_KNOWN, TODAY, VALUE,
} from '../../../components/marketing/partenaire/content';
import { IsolationExplorer } from '../../../components/marketing/partenaire/IsolationExplorer';
import { PartnerMotion } from '../../../components/marketing/partenaire/PartnerMotion';
import { SectionNav } from '../../../components/marketing/risque/SectionNav';
import { getAsset } from '../../../lib/marketing-assets';
import { OG_IMAGES } from '../../../lib/marketing-og';
import { SITE_URL } from '../../../lib/site';
import '../../../components/marketing/home/home.css';
import '../../../components/marketing/tarifs/tarifs.css';
import '../../../components/marketing/partenaire/partenaire.css';

const TITLE = 'Programme partenaires Humely : MSP, MSSP et cabinets cybersécurité';
const DESCRIPTION = 'Proposez à vos clients la simulation de phishing, la sensibilisation et le pilotage du risque humain : une organisation par client, un rapport consolidé, votre marque.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/partenaire' },
  openGraph: {
    images: OG_IMAGES,
    title: 'Humely pour les MSP, MSSP, ESN et cabinets',
    description: 'Une plateforme, tous vos clients : une organisation isolée par client, une vue consolidée de votre portefeuille et votre nom sur ce que voient vos clients.',
    url: '/partenaire',
    type: 'website',
    locale: 'fr_FR',
  },
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebPage', name: TITLE, description: DESCRIPTION, url: `${SITE_URL}/partenaire`, inLanguage: 'fr-FR', dateModified: '2026-12-08', isPartOf: { '@type': 'WebSite', name: 'Humely', url: SITE_URL } },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Partenaires', item: `${SITE_URL}/partenaire` },
      ],
    },
    { '@type': 'FAQPage', mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
  ],
};


const TONES: Record<string, { dot: string; text: string; link: string }> = {
  rose: { dot: 'bg-rose-500', text: 'text-rose-700', link: 'hm-link--rose' },
  sky: { dot: 'bg-sky-500', text: 'text-sky-700', link: 'hm-link--sky' },
  amber: { dot: 'bg-amber-500', text: 'text-amber-700', link: 'hm-link--amber' },
};

function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return <p className={`hm-eyebrow ${light ? 'text-mist' : 'text-slate-500'}`}><span className={light ? 'text-violet-300' : 'text-violet-700'}>—</span> {children}</p>;
}

function Lede({ id, eyebrow, title, text, light = false }: { id: string; eyebrow: string; title: string; text?: string; light?: boolean }) {
  return (
    <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:items-end lg:gap-16">
      <div>
        <Eyebrow light={light}>{eyebrow}</Eyebrow>
        <h2 id={id} data-split className={`hm-h2 hm-h2--md mt-5 max-w-[18ch] ${light ? 'text-white' : ''}`}>{title}</h2>
      </div>
      {text && <p data-up className={`hm-lead ${light ? 'text-mist' : 'text-slate-600'}`}>{text}</p>}
    </div>
  );
}

function Ctas({ light = false, discover = true, className = '' }: { light?: boolean; discover?: boolean; className?: string }) {
  return (
    <div className={`flex flex-col gap-3 sm:flex-row sm:items-center ${className}`}>
      <Link href={CONTACT_HREF} className="hm-btn hm-btn-primary whitespace-nowrap">Parler à l’équipe Humely <ArrowRight size={16} aria-hidden /></Link>
      {discover && <a href="#fonctionnement" className={`hm-btn whitespace-nowrap ${light ? 'hm-btn-ghost' : 'hm-btn-outline'}`}>Découvrir l’offre partenaires</a>}
    </div>
  );
}

export default function PartenairePage() {
  const before = getAsset('pt-portal-before');
  const after = getAsset('pt-portal-after');

  return (
    <main className="hm min-h-screen bg-paper text-ink">
      {/* Static, server-authored JSON, never user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-violet-700 focus:px-4 focus:py-2 focus:text-white">Aller au contenu</a>
      <MarketingHeader current="partenaire" />
      <PartnerMotion />

      <div id="contenu">
        {/* ============ 1 · Héros : un espace cabinet, tous les clients ============ */}
        <section aria-labelledby="hero-titre" className="relative overflow-hidden bg-ink text-white">
          <div className="relative mx-auto grid max-w-[78rem] items-center gap-14 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12 lg:pb-24 lg:pt-20">
            <div className="min-w-0">
              <p data-hero-in="eyebrow" className="hm-eyebrow text-mist"><span className="text-violet-300">Partenaires</span> · MSP, MSSP, ESN, cabinets</p>
              <h1 id="hero-titre" data-hero-title className="hm-h1 mt-6 max-w-[17ch] text-[clamp(2.3rem,3.9vw,3.45rem)]">
                Une plateforme. Tous vos clients. <span className="text-violet-300">Une offre cybersécurité à développer.</span>
              </h1>
              <p data-hero-in="copy" className="hm-lead mt-7 max-w-[46ch] text-mist">
                Proposez à vos clients la simulation de phishing, la sensibilisation et le pilotage du risque humain. Chaque client a son organisation ; vous gardez la vue d’ensemble.
              </p>
              <Ctas light className="mt-9" />
              <ul data-hero-in="facts" className="mt-8 grid gap-2 sm:grid-cols-1">
                {HERO_FACTS.map((f) => <li key={f} className="flex items-center gap-2.5 text-[15px] text-white/85"><Check size={16} aria-hidden className="text-violet-300" />{f}</li>)}
              </ul>
              <p data-hero-in="facts" className="mt-6 max-w-[46ch] text-[13.5px] leading-5 text-mist">L’accès multi-organisations est activé cabinet par cabinet, avec l’équipe Humely.</p>
            </div>

            {/* The cabinet's real client list, with the organisation switcher in front: one account, every client. */}
            <div className="relative lg:pb-16 lg:pl-10">
              <div data-hero-in="main">
                <AppFrame asset="pt-clients" title="Humely · Mes organisations" tone="dark" caption={false} priority sizes="(min-width: 1024px) 680px, 100vw" />
              </div>
              <div data-hero-in="switcher" className="mx-auto mt-5 w-[56%] max-w-[15rem] lg:absolute lg:-bottom-2 lg:-left-6 lg:mt-0 lg:w-[34%]">
                <AppFrame asset="pt-switcher" tone="dark" caption={false} sizes="(min-width: 1024px) 240px, 60vw" />
              </div>
              <p className="mt-4 text-xs leading-5 text-mist/80 lg:ml-[36%]">Captures de l’application : la liste des clients d’un cabinet et le sélecteur d’organisation. Cabinet et organisations de démonstration, logo et données fictifs.</p>
            </div>
          </div>
        </section>

        <SectionNav sections={SECTIONS} bg="bg-paper" border="border-hairline" focus="focus-visible:ring-violet-600" ring="rgb(124 58 237 / 0.3)" />

        {/* ============ 2 · Pourquoi : enrichir le catalogue, installer un suivi ============ */}
        <section id="pourquoi" aria-labelledby="pourquoi-titre" className="scroll-mt-28">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-28">
            <Lede id="pourquoi-titre" eyebrow="Pourquoi proposer Humely" title="Vos clients vous confient leur informatique. Ajoutez le facteur humain." text="Les comportements des collaborateurs restent une porte d’entrée des attaques. Humely vous donne de quoi en faire une prestation : observer, former, mesurer, vérifier." />
            <div className="mt-16 grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_auto_minmax(0,1.2fr)] lg:items-center lg:gap-10">
              <div data-up className="rounded-[20px] border border-dashed border-ink/15 p-6 sm:p-7">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Vos prestations aujourd’hui</p>
                <ul className="mt-4 space-y-2.5">
                  {TODAY.map((t) => <li key={t} className="flex items-center gap-2.5 text-[15px] text-slate-600"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-slate-400" />{t}</li>)}
                </ul>
              </div>
              <span aria-hidden className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-violet-600 text-white lg:rotate-0"><ArrowRight size={20} className="rotate-90 lg:rotate-0" /></span>
              <div className="rounded-[20px] bg-white p-6 ring-1 ring-hairline sm:p-7">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-violet-700">Ce que Humely ajoute</p>
                <ul className="mt-4 divide-y divide-hairline">
                  {ADDS.map((a) => (
                    <li key={a.name} data-add className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-baseline gap-3 py-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
                      <span className="text-[1.2rem] font-semibold tracking-[-0.03em]">{a.verb}</span>
                      <span className="text-[15px] leading-6 text-slate-700"><span className="inline-flex items-center gap-2 font-semibold text-ink"><span aria-hidden className={`h-2 w-2 rounded-full ${a.dot}`} />Humely {a.name}</span> · {a.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* A service that lasts: one cycle per client. */}
            <div data-cycle className="mt-20">
              <h3 className="text-[clamp(1.4rem,2.3vw,1.9rem)] font-semibold leading-tight tracking-[-0.03em]">Une relation suivie, pas une formation ponctuelle.</h3>
              <div className="relative mt-10">
                <span aria-hidden data-cycle-line className="pt-line absolute left-0 right-0 top-[1.35rem] hidden h-px bg-violet-300 lg:block" />
                <ol className="relative grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  {CYCLE.map((c, i) => (
                    <li key={c.verb} data-cycle-step>
                      <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-paper font-mono text-[13px] text-violet-700 ring-1 ring-violet-300">0{i + 1}</span>
                      <p className="mt-4 text-[1.3rem] font-semibold tracking-[-0.03em]">{c.verb}</p>
                      <p className="mt-1.5 text-[15px] leading-6 text-slate-600">{c.text}</p>
                    </li>
                  ))}
                </ol>
              </div>
              <p data-up className="mt-8 max-w-[70ch] text-[14.5px] leading-6 text-slate-600">Et, pour les clients qui le souhaitent, Humely Sentinel ajoute la vérification des comptes Microsoft 365 et Active Directory. Humely ne promet ni chiffre d’affaires ni marge : la valeur tient au service que vous construisez avec vos clients.</p>
            </div>
          </div>
        </section>

        {/* ============ 3 · Multi-clients ============ */}
        <section id="multi-clients" aria-labelledby="multi-titre" className="scroll-mt-28 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-28">
            <Lede id="multi-titre" eyebrow="Multi-clients" title="Un espace cabinet. Une organisation par client." text="Tous vos clients dans une liste, triés par ce qui demande votre attention. Vous entrez chez chacun avec le même compte, et votre rôle y est propre." />
            <div className="mt-14">
              <AppFrame asset="pt-clients-list" title="Humely · Mes organisations · Clients" motion="reveal" sizes="(min-width: 1280px) 1180px, 100vw" />
            </div>
            <div className="mt-16 grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
              <ol className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
                {CONSOLE.map((c, i) => (
                  <li key={c.title} data-up className="border-t border-hairline pt-4">
                    <p className="font-mono text-[12px] text-violet-700">0{i + 1}</p>
                    <p className="mt-2 font-semibold tracking-[-0.01em]">{c.title}</p>
                    <p className="mt-1.5 text-[14.5px] leading-6 text-slate-600">{c.text}</p>
                  </li>
                ))}
              </ol>
              <div className="space-y-6">
                <AppFrame asset="pt-client" title="Humely · Fiche d’un client" motion="rise" sizes="(min-width: 1024px) 580px, 100vw" />
                <AppFrame asset="pt-alerts" title="Humely · Alertes du cabinet" motion="rise" sizes="(min-width: 1024px) 580px, 100vw" />
              </div>
            </div>
          </div>
        </section>

        {/* ============ 4 · Isolation ============ */}
        <section id="isolation" aria-labelledby="isolation-titre" className="scroll-mt-28 bg-ink text-white">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-28">
            <Lede id="isolation-titre" light eyebrow="Isolation des données" title="Chaque client conserve son propre environnement." text="Gérer plusieurs clients ne veut pas dire mélanger leurs données. Voici comment Humely les sépare, et où s’arrête ce que nous affirmons." />
            <div className="mt-16 grid gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-start lg:gap-16">
              <IsolationExplorer />
              <div>
                <ul className="divide-y divide-white/10 border-y border-white/10">
                  {ISOLATION_FACTS.map((f) => (
                    <li key={f.title} data-up className="py-4">
                      <p className="flex items-center gap-2.5 font-semibold"><Check size={16} aria-hidden className="text-violet-300" />{f.title}</p>
                      <p className="mt-1.5 pl-[1.6rem] text-[14.5px] leading-6 text-mist">{f.text}</p>
                    </li>
                  ))}
                </ul>
                <p data-up className="mt-6 rounded-xl bg-white/[0.06] p-4 text-[13.5px] leading-5 text-white/80 ring-1 ring-white/10">{ISOLATION_LIMIT}</p>
              </div>
            </div>
          </div>
        </section>

        {/* ============ 5 · Votre marque ============ */}
        <section id="marque" aria-labelledby="marque-titre" className="scroll-mt-28">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-28">
            <Lede id="marque-titre" eyebrow="Votre marque" title="Faites vivre à vos clients une expérience qui vous ressemble." text="Votre nom et votre logo sur ce que voient les collaborateurs de vos clients. Basculez pour comparer : même collaborateur, même écran." />
            <div className="mt-14 grid gap-12 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-14">
              <div>
                {before && after && <BrandCompare before={before} after={after} />}
                <div className="mt-10"><AppFrame asset="pt-brand" title="Humely · Marque du cabinet" motion="rise" sizes="(min-width: 1024px) 700px, 100vw" /></div>
              </div>
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-violet-700">Où elle apparaît</p>
                <ul className="mt-4 space-y-4">
                  {BRAND_SHOWS.map((b) => (
                    <li key={b.where} data-up>
                      <p className="flex items-center gap-2.5 font-semibold"><Check size={16} aria-hidden className="text-violet-700" />{b.where}</p>
                      <p className="mt-1 pl-[1.6rem] text-[14.5px] leading-6 text-slate-600">{b.what}</p>
                    </li>
                  ))}
                </ul>
                <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Ce qui ne change pas</p>
                <ul className="mt-3 space-y-2.5">
                  {BRAND_NOT.map((b) => <li key={b} data-up className="flex gap-2.5 text-[14.5px] leading-6 text-slate-600"><Minus size={16} aria-hidden className="mt-1 shrink-0 text-slate-400" />{b}</li>)}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ============ 6 · Rapports ============ */}
        <section id="rapports" aria-labelledby="rapports-titre" className="scroll-mt-28 bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-28">
            <Lede id="rapports-titre" eyebrow="Rapports" title="Tout le portefeuille d’un coup d’œil, chaque client à part." text="Le rapport consolidé réunit vos clients sur un même périmètre, sans jamais additionner ce qui ne s’additionne pas. Le détail de chacun reste à portée de main." />
            <div className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)] lg:items-start lg:gap-12">
              <AppFrame asset="pt-report" title="Humely · Rapport consolidé" motion="reveal" sizes="(min-width: 1024px) 760px, 100vw" />
              <ul className="space-y-6">
                {REPORT_USES.map((u) => (
                  <li key={u.title} data-up className="border-t border-hairline pt-4">
                    <p className="font-semibold">{u.title}</p>
                    <p className="mt-1.5 text-[14.5px] leading-6 text-slate-600">{u.text}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-12 grid gap-8 lg:grid-cols-[minmax(0,0.65fr)_minmax(0,1.35fr)] lg:items-center lg:gap-12">
              <div className="lg:order-2"><AppFrame asset="pt-report-clients" title="Humely · Rapport consolidé · Chaque client" motion="rise" sizes="(min-width: 1024px) 760px, 100vw" /></div>
              <div data-up className="lg:order-1">
                <h3 className="text-[1.35rem] font-semibold tracking-[-0.02em]">La consolidation ne remplace pas le détail.</h3>
                <p className="mt-3 leading-7 text-slate-600">Les clients à accompagner en priorité, puis les chiffres de chacun. Un client sans chiffre exploitable est mis à part, et vous ouvrez sa fiche ou son espace en un clic.</p>
                <p className="mt-3 text-[14px] leading-6 text-slate-500">En ligne, en CSV ou en PDF, et en résumé mensuel par e-mail si vous l’activez.</p>
              </div>
            </div>
          </div>
        </section>

        {/* ============ 7 · Les quatre produits ============ */}
        <section id="produits" aria-labelledby="produits-titre" className="scroll-mt-28">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-28">
            <Lede id="produits-titre" eyebrow="Les produits" title="Quatre briques. Autant de services à proposer." text="Vous ne revendez pas un outil de phishing : vous proposez une démarche complète autour du risque humain, client par client, selon l’offre de chacun." />
            <div className="mt-16 space-y-20 lg:space-y-28">
              {PRODUCTS.map((p, i) => {
                const t = TONES[p.tone];
                return (
                  <article key={p.id} aria-labelledby={`prod-${p.id}`} className="grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-16">
                    <div className={i % 2 ? 'lg:order-2' : ''}>
                      <p className={`flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.14em] ${t.text}`}><span aria-hidden className={`h-2 w-2 rounded-full ${t.dot}`} />{p.name} · {p.verb}</p>
                      <h3 id={`prod-${p.id}`} className="mt-4 text-[clamp(1.6rem,2.8vw,2.3rem)] font-semibold leading-[1.1] tracking-[-0.035em]">{p.message}</h3>
                      <ul className="mt-6 space-y-2.5">
                        {p.points.map((pt) => <li key={pt} className="flex gap-2.5 text-[15px] leading-6 text-slate-700"><Check size={16} aria-hidden className={`mt-1 shrink-0 ${t.text}`} />{pt}</li>)}
                      </ul>
                      <p className="mt-6 border-l-2 border-violet-300 pl-4 text-[14.5px] leading-6 text-slate-600"><span className="font-semibold text-ink">Une prestation possible : </span>{p.service}</p>
                      <Link href={p.href} className={`hm-link ${t.link} mt-6 inline-flex text-[15px]`}>Découvrir {p.name}</Link>
                    </div>
                    <div className={i % 2 ? 'lg:order-1' : ''}>
                      <AppFrame asset={p.asset} title={p.title} motion="reveal" sizes="(min-width: 1024px) 600px, 100vw" />
                    </div>
                  </article>
                );
              })}
              <article aria-labelledby="prod-sentinel" className="grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start lg:gap-16">
                <div>
                  <p className="flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.14em] text-cyan-800"><span aria-hidden className="h-2 w-2 rounded-full bg-cyan-500" />{SENTINEL.name} · {SENTINEL.verb}</p>
                  <h3 id="prod-sentinel" className="mt-4 text-[clamp(1.6rem,2.8vw,2.3rem)] font-semibold leading-[1.1] tracking-[-0.035em]">{SENTINEL.message}</h3>
                  <ul className="mt-6 space-y-2.5">
                    {SENTINEL.points.map((pt) => <li key={pt} className="flex gap-2.5 text-[15px] leading-6 text-slate-700"><Check size={16} aria-hidden className="mt-1 shrink-0 text-cyan-800" />{pt}</li>)}
                  </ul>
                  <p className="mt-6 text-[14px] leading-6 text-slate-600">{SENTINEL.availability}</p>
                  <Link href={SENTINEL.href} className="hm-link mt-5 inline-flex text-[15px]">Découvrir Humely Sentinel</Link>
                </div>
                <SentinelSheet />
              </article>
            </div>
          </div>
        </section>

        {/* ============ 8 · Pour qui, et ce que vous y gagnez ============ */}
        <section aria-labelledby="profils-titre" className="bg-white">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-28">
            <Lede id="profils-titre" eyebrow="Pour qui" title="Pensé pour ceux qui accompagnent plusieurs organisations." />
            <ul className="mt-12 border-t border-hairline">
              {PROFILES.map((p) => (
                <li key={p.name} data-up className="grid gap-2 border-b border-hairline py-5 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:items-baseline md:gap-10">
                  <p className="text-[clamp(1.25rem,2vw,1.6rem)] font-semibold tracking-[-0.03em]">{p.name}</p>
                  <p className="text-[15.5px] leading-7 text-slate-600">{p.need}</p>
                </li>
              ))}
            </ul>

            <h3 className="mt-20 text-[clamp(1.4rem,2.3vw,1.9rem)] font-semibold leading-tight tracking-[-0.03em]">Concrètement, ce que Humely apporte à votre activité.</h3>
            <dl className="mt-8 grid gap-px overflow-hidden rounded-[20px] bg-hairline ring-1 ring-hairline sm:grid-cols-2 lg:grid-cols-3">
              {VALUE.map((v, i) => (
                <div key={v.title} data-up className={`p-6 sm:p-7 ${i === 0 ? 'bg-ink text-white' : 'bg-white'}`}>
                  <dt className="text-[1.1rem] font-semibold tracking-[-0.02em]">{v.title}</dt>
                  <dd className={`mt-2 text-[14.5px] leading-6 ${i === 0 ? 'text-mist' : 'text-slate-600'}`}>{v.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ============ 9 · Fonctionnement et modalités ============ */}
        <section id="fonctionnement" aria-labelledby="fonctionnement-titre" className="scroll-mt-28">
          <div className="mx-auto max-w-[78rem] px-5 py-20 sm:px-8 lg:py-28">
            <Lede id="fonctionnement-titre" eyebrow="Fonctionnement" title="Devenir partenaire, en trois étapes." text="L’activation se fait cabinet par cabinet, avec l’équipe Humely : pas d’inscription qui ouvre tout automatiquement, et pas de délai promis à l’avance." />
            <div data-steps className="relative mt-16">
              <span aria-hidden data-steps-line className="pt-line absolute left-0 right-0 top-[1.6rem] hidden h-px bg-violet-400 md:block" />
              <ol className="relative grid gap-10 md:grid-cols-3 md:gap-8">
                {STEPS.map((s) => (
                  <li key={s.n} data-step>
                    <span className="relative flex h-[3.2rem] w-[3.2rem] items-center justify-center rounded-full bg-violet-700 font-mono text-[14px] text-white ring-8 ring-paper">{s.n}</span>
                    <p className="mt-5 text-[1.35rem] font-semibold tracking-[-0.03em]">{s.title}</p>
                    <p className="mt-2 text-[15px] leading-6 text-slate-600">{s.text}</p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="mt-20 grid gap-px overflow-hidden rounded-[22px] bg-hairline ring-1 ring-hairline lg:grid-cols-2">
              <div data-up className="bg-white p-7 sm:p-9">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-violet-700">Modalités : ce qui est établi</p>
                <ul className="mt-5 space-y-3">
                  {TERMS_KNOWN.map((t) => <li key={t} className="flex gap-2.5 text-[15px] leading-6 text-slate-700"><Check size={16} aria-hidden className="mt-1 shrink-0 text-violet-700" />{t}</li>)}
                </ul>
                <Link href="/tarification" className="hm-link mt-6 inline-flex text-[15px]">Voir les offres et les prix</Link>
              </div>
              <div data-up className="bg-paper p-7 sm:p-9">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Ce qui se définit avec vous</p>
                <ul className="mt-5 space-y-3">
                  {TERMS_DEFINED.map((t) => <li key={t} className="flex gap-2.5 text-[15px] leading-6 text-slate-700"><ArrowUpRight size={16} aria-hidden className="mt-1 shrink-0 text-slate-400" />{t}</li>)}
                </ul>
                <p className="mt-6 text-[14px] leading-6 text-slate-600">Il n’existe pas de grille partenaire publique : ces points sont précisés avec l’équipe Humely lors de la mise en place.</p>
              </div>
            </div>
            <Ctas discover={false} className="mt-12" />
            <p className="mt-4 text-[14px] text-slate-600">Vous préférez commencer par votre propre espace ? <Link href="/signup" className="hm-link">Créez-le</Link> : il ouvre la conversation, pas un abonnement automatique.</p>
          </div>
        </section>

        {/* ============ 10 · Questions ============ */}
        <section id="faq" aria-labelledby="faq-titre" className="scroll-mt-28 bg-white">
          <div className="mx-auto grid max-w-[78rem] gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16 lg:py-24">
            <div className="lg:sticky lg:top-40 lg:self-start">
              <Eyebrow>Questions</Eyebrow>
              <h2 id="faq-titre" data-split className="hm-h2 hm-h2--sm mt-5 max-w-[14ch]">Les questions des partenaires.</h2>
              <p data-up className="mt-6 max-w-[40ch] leading-7 text-slate-600">Une autre question ? <Link href={CONTACT_HREF} className="hm-link">Écrivez à l’équipe Humely</Link>.</p>
            </div>
            <HomeFaq items={FAQ} />
          </div>
        </section>

        {/* ============ 11 · Conclusion ============ */}
        <section aria-labelledby="fin-titre" className="bg-ink text-white">
          <div className="mx-auto max-w-[78rem] px-5 py-24 sm:px-8 lg:py-28">
            <h2 id="fin-titre" data-split className="hm-h2 max-w-[19ch]">Vos clients ont besoin de mieux maîtriser le risque humain. Faites-en une force de votre offre.</h2>
            <p data-up className="hm-lead mt-6 max-w-[52ch] text-mist">L’équipe Humely vous accompagne dans la mise en place de votre offre partenaires, du premier échange à l’activation de votre cabinet.</p>
            <Ctas light className="mt-10" />
          </div>
        </section>
      </div>

      <MarketingFooter />
    </main>
  );
}
